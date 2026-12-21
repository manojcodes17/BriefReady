// @vitest-environment node
import { ApiError, type GenerateContentResponse } from "@google/genai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RawGeminiExtraction } from "@/types/brief";

const generateContentMock = vi.fn();
const sdkConstructorSpy = vi.fn();

vi.mock("@google/genai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@google/genai")>();
  class MockGoogleGenAI {
    constructor(options: unknown) {
      sdkConstructorSpy(options);
    }
    models = {
      generateContent: generateContentMock,
    };
  }
  return {
    ...actual,
    GoogleGenAI: MockGoogleGenAI,
  };
});

import { POST, maxDuration } from "@/app/api/analyze/route";
import { callGeminiExtraction, GeminiPipelineError } from "@/lib/ai";
import { getServerAiConfig } from "@/lib/security/config";
import { resetAnalyzeRateLimitStore } from "@/lib/security/rate-limit";
import { useBriefStore } from "@/store/brief-store";

const VALID_EXTRACTION: RawGeminiExtraction = {
  projectCategory: "Business website",
  summaryNotice: "Client wants a five-page business website.",
  candidateRequirements: [
    {
      category: "project_type",
      title: "Business website",
      description: "Build a business website.",
      proposedStatus: "confirmed",
      supportingQuotes: ["business website"],
      clarificationReason: "",
      isNegated: false,
      isConditional: false,
    },
  ],
  conditionalRequirements: [],
  explicitExclusions: [],
  ambiguousWording: [],
  missingDecisions: [],
  potentialContradictions: [],
  clarificationQuestions: [],
};

function okResponse(data: unknown = VALID_EXTRACTION): GenerateContentResponse {
  return {
    text: typeof data === "string" ? data : JSON.stringify(data),
  } as GenerateContentResponse;
}

const originalEnv = {
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  GEMINI_MODEL: process.env.GEMINI_MODEL,
  BRIEFREADY_AI_TIMEOUT_MS: process.env.BRIEFREADY_AI_TIMEOUT_MS,
  BRIEFREADY_AI_MAX_RETRIES: process.env.BRIEFREADY_AI_MAX_RETRIES,
};

const BASE_CONFIG = {
  hasApiKey: true,
  model: "gemini-3.5-flash-lite",
  maxInputChars: 8000,
  timeoutMs: 25_000,
  maxRetries: 2,
} as const;

beforeEach(() => {
  generateContentMock.mockReset();
  sdkConstructorSpy.mockReset();
  resetAnalyzeRateLimitStore();
  useBriefStore.getState().clearWorkspace();
  process.env.GEMINI_API_KEY = "test-server-key-never-leak";
  process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
  delete process.env.BRIEFREADY_AI_TIMEOUT_MS;
  delete process.env.BRIEFREADY_AI_MAX_RETRIES;
});

afterEach(() => {
  vi.restoreAllMocks();
  for (const [k, v] of Object.entries(originalEnv)) {
    if (v === undefined) {
      delete process.env[k];
    } else {
      process.env[k] = v;
    }
  }
});

describe("P0 Gemini API reliability, error categorization, retry bounds, and safe logging", () => {
  it("1. enforces intended defaults, handles blank env overrides safely, and declares compatible Vercel maxDuration", () => {
    expect(maxDuration).toBeGreaterThanOrEqual(25);
    expect(maxDuration).toBeLessThanOrEqual(60);

    // Unset -> defaults to 25s & maxRetries=2
    const defaults = getServerAiConfig();
    expect(defaults.timeoutMs).toBe(25_000);
    expect(defaults.maxRetries).toBe(2);

    // Empty / whitespace env vars must NEVER turn Number("") === 0 into 0 retries
    process.env.BRIEFREADY_AI_MAX_RETRIES = "";
    process.env.BRIEFREADY_AI_TIMEOUT_MS = "   ";
    const withEmptyEnv = getServerAiConfig();
    expect(withEmptyEnv.maxRetries).toBe(2);
    expect(withEmptyEnv.timeoutMs).toBe(25_000);

    // Explicit bounds still apply safely
    process.env.BRIEFREADY_AI_MAX_RETRIES = "0";
    expect(getServerAiConfig().maxRetries).toBe(0);

    process.env.BRIEFREADY_AI_MAX_RETRIES = "99";
    process.env.BRIEFREADY_AI_TIMEOUT_MS = "90000";
    const clamped = getServerAiConfig();
    expect(clamped.maxRetries).toBe(2);
    expect(clamped.timeoutMs).toBe(25_000);
  });

  it("2. succeeds cleanly on valid Gemini structured JSON and disables overlapping SDK retries", async () => {
    generateContentMock.mockResolvedValueOnce(okResponse());

    const req = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestText: "I need a business website" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("x-request-id")).toBeTruthy();
    const json = await res.json();
    expect(json.result.projectType).toBe("Business website");

    // Verify SDK pRetry is disabled (`attempts: 1`) so BriefReady's single deadline loop governs retries
    expect(sdkConstructorSpy).toHaveBeenCalledTimes(1);
    expect(sdkConstructorSpy.mock.calls[0]?.[0]).toMatchObject({
      httpOptions: { retryOptions: { attempts: 1 } },
    });
  });

  it("3. recovers from temporary 503 UNAVAILABLE errors within the 2-retry budget", async () => {
    const unavailableError = new ApiError({
      status: 503,
      message: JSON.stringify({
        error: {
          code: 503,
          message:
            "This model is currently experiencing high demand. Spikes in demand are usually temporary.",
          status: "UNAVAILABLE",
        },
      }),
    });

    const generateContentFn = vi
      .fn()
      .mockRejectedValueOnce(unavailableError)
      .mockRejectedValueOnce(unavailableError)
      .mockResolvedValueOnce(okResponse());

    const extracted = await callGeminiExtraction("I need a business website.", {
      config: BASE_CONFIG,
      apiKey: "test-key",
      generateContentFn,
      retryDelayMs: 0,
    });

    expect(generateContentFn).toHaveBeenCalledTimes(3);
    expect(extracted.projectCategory).toBe("Business website");
  });

  it("4. maps persistent 503 UNAVAILABLE failure to HTTP 503 with explicit high-demand category after max 2 retries", async () => {
    const unavailableError = new ApiError({
      status: 503,
      message: JSON.stringify({
        error: {
          code: 503,
          message: "Model overloaded.",
          status: "UNAVAILABLE",
        },
      }),
    });

    const generateContentFn = vi.fn().mockRejectedValue(unavailableError);

    let caught: unknown;
    try {
      await callGeminiExtraction("I need a business website.", {
        config: BASE_CONFIG,
        apiKey: "test-key",
        generateContentFn,
        retryDelayMs: 0,
      });
    } catch (err) {
      caught = err;
    }

    expect(generateContentFn).toHaveBeenCalledTimes(3);
    expect(caught).toBeInstanceOf(GeminiPipelineError);
    const pipelineErr = caught as GeminiPipelineError;
    expect(pipelineErr.httpStatus).toBe(503);
    expect(pipelineErr.analysisError.code).toBe("AI_ERROR");
    expect(pipelineErr.analysisError.retryable).toBe(true);
    expect(pipelineErr.analysisError.message).toContain("HTTP 503");
    expect(pipelineErr.diagnostic).toMatchObject({
      errorCategory: "provider_unavailable",
      providerHttpStatus: 503,
      providerStatus: "UNAVAILABLE",
      attemptCount: 3,
    });
  });

  it("5. distinguishes Gemini 500 and 502 upstream errors cleanly with bounded retries", async () => {
    for (const status of [500, 502] as const) {
      const serverErr = new ApiError({
        status,
        message: JSON.stringify({
          error: {
            code: status,
            message: "Internal error encountered.",
            status: "INTERNAL",
          },
        }),
      });
      const fn = vi.fn().mockRejectedValue(serverErr);

      let caught: unknown;
      try {
        await callGeminiExtraction("I need a business website.", {
          config: BASE_CONFIG,
          apiKey: "test-key",
          generateContentFn: fn,
          retryDelayMs: 0,
        });
      } catch (err) {
        caught = err;
      }

      expect(fn).toHaveBeenCalledTimes(3);
      const pe = caught as GeminiPipelineError;
      expect(pe.httpStatus).toBe(502);
      expect(pe.analysisError.message).toContain(`HTTP ${status}`);
      expect(pe.diagnostic.errorCategory).toBe("provider_internal");
      expect(pe.diagnostic.providerHttpStatus).toBe(status);
    }
  });

  it("6. parses RetryInfo guidance: retries short delays and fails fast on long delays", async () => {
    // Case A: short 20ms retryDelay recovers on retry
    const shortRateErr = new ApiError({
      status: 429,
      message: JSON.stringify({
        error: {
          code: 429,
          message: "Rate limit exceeded.",
          status: "RESOURCE_EXHAUSTED",
          details: [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "0.02s" }],
        },
      }),
    });

    const recoverFn = vi
      .fn()
      .mockRejectedValueOnce(shortRateErr)
      .mockResolvedValueOnce(okResponse());

    const ok = await callGeminiExtraction("I need a business website.", {
      config: BASE_CONFIG,
      apiKey: "test-key",
      generateContentFn: recoverFn,
      retryDelayMs: 10,
      jitterRandomFn: () => 0.5,
    });
    expect(recoverFn).toHaveBeenCalledTimes(2);
    expect(ok.projectCategory).toBe("Business website");

    // Case B: long 22s RetryInfo exceeds in-request cap -> stops immediately without hammering quota
    const longRateErr = new ApiError({
      status: 429,
      message: JSON.stringify({
        error: {
          code: 429,
          message: "Quota exceeded. Please retry in 22s.",
          status: "RESOURCE_EXHAUSTED",
          details: [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "22s" }],
        },
      }),
    });

    const longFn = vi.fn().mockRejectedValue(longRateErr);
    let caught: unknown;
    try {
      await callGeminiExtraction("I need a business website.", {
        config: BASE_CONFIG,
        apiKey: "test-key",
        generateContentFn: longFn,
        retryDelayMs: 10,
      });
    } catch (err) {
      caught = err;
    }

    expect(longFn).toHaveBeenCalledTimes(1);
    const pe = caught as GeminiPipelineError;
    expect(pe.httpStatus).toBe(429);
    expect(pe.analysisError.code).toBe("RATE_LIMITED");
    expect(pe.analysisError.retryable).toBe(true);
    expect(pe.analysisError.retryAfterSeconds).toBe(22);
    expect(pe.diagnostic.errorCategory).toBe("provider_rate_limit");
  });

  it("7. detects daily quota exhaustion and refuses useless retries", async () => {
    const dailyQuotaErr = new ApiError({
      status: 429,
      message: JSON.stringify({
        error: {
          code: 429,
          message: "Quota exceeded for GenerateRequestsPerDayPerProjectPerModel.",
          status: "RESOURCE_EXHAUSTED",
          details: [
            {
              "@type": "type.googleapis.com/google.rpc.QuotaFailure",
              violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel", quotaValue: "0" }],
            },
          ],
        },
      }),
    });

    const fn = vi.fn().mockRejectedValue(dailyQuotaErr);
    let caught: unknown;
    try {
      await callGeminiExtraction("I need a business website.", {
        config: BASE_CONFIG,
        apiKey: "test-key",
        generateContentFn: fn,
        retryDelayMs: 0,
      });
    } catch (err) {
      caught = err;
    }

    expect(fn).toHaveBeenCalledTimes(1);
    const pe = caught as GeminiPipelineError;
    expect(pe.httpStatus).toBe(429);
    expect(pe.analysisError.code).toBe("RATE_LIMITED");
    expect(pe.analysisError.retryable).toBe(false);
    expect(pe.diagnostic.errorCategory).toBe("daily_quota_exhausted");
  });

  it("8. never retries invalid credentials (401/403), unsupported models (404), or invalid payloads (400)", async () => {
    for (const [status, expectedCategory] of [
      [401, "provider_auth"],
      [403, "provider_auth"],
      [404, "provider_model_unavailable"],
      [400, "provider_bad_request"],
    ] as const) {
      const fn = vi.fn().mockRejectedValue(new ApiError({ status, message: `status ${status}` }));
      let caught: unknown;
      try {
        await callGeminiExtraction("I need a business website.", {
          config: BASE_CONFIG,
          apiKey: "test-key",
          generateContentFn: fn,
          retryDelayMs: 0,
        });
      } catch (err) {
        caught = err;
      }

      expect(fn).toHaveBeenCalledTimes(1);
      const pe = caught as GeminiPipelineError;
      expect(pe.httpStatus).toBe(502);
      expect(pe.analysisError.retryable).toBe(false);
      expect(pe.diagnostic.errorCategory).toBe(expectedCategory);
    }
  });

  it("9. handles network & Undici socket failures via bounded retry and accurate transport categorization", async () => {
    const socketErr = Object.assign(new Error("terminated"), {
      cause: Object.assign(new Error("other side closed"), { code: "UND_ERR_SOCKET" }),
    });

    const recoverFn = vi
      .fn()
      .mockRejectedValueOnce(socketErr)
      .mockResolvedValueOnce(okResponse());

    const ok = await callGeminiExtraction("I need a business website.", {
      config: BASE_CONFIG,
      apiKey: "test-key",
      generateContentFn: recoverFn,
      retryDelayMs: 0,
    });
    expect(recoverFn).toHaveBeenCalledTimes(2);
    expect(ok.projectCategory).toBe("Business website");

    const persistentFn = vi.fn().mockRejectedValue(socketErr);
    let caught: unknown;
    try {
      await callGeminiExtraction("I need a business website.", {
        config: BASE_CONFIG,
        apiKey: "test-key",
        generateContentFn: persistentFn,
        retryDelayMs: 0,
      });
    } catch (err) {
      caught = err;
    }

    expect(persistentFn).toHaveBeenCalledTimes(3);
    const pe = caught as GeminiPipelineError;
    expect(pe.httpStatus).toBe(502);
    expect(pe.diagnostic.errorCategory).toBe("network_transport");
    expect(pe.diagnostic.transportCode).toBe("UND_ERR_SOCKET");
  });

  it("10. enforces single overall timeout across attempts & backoff delays and cancels active attempts + request timeouts", async () => {
    // Direct upstream request timeout (TimeoutError / 504 DEADLINE_EXCEEDED) -> zero retries, HTTP 504
    const timeoutErr = new DOMException("Request timed out", "TimeoutError");
    const timeoutFn = vi.fn().mockRejectedValue(timeoutErr);
    let caughtDirect: unknown;
    try {
      await callGeminiExtraction("I need a business website.", {
        config: BASE_CONFIG,
        apiKey: "test-key",
        generateContentFn: timeoutFn,
        retryDelayMs: 10,
      });
    } catch (err) {
      caughtDirect = err;
    }
    expect(timeoutFn).toHaveBeenCalledTimes(1);
    expect((caughtDirect as GeminiPipelineError).httpStatus).toBe(504);
    expect((caughtDirect as GeminiPipelineError).diagnostic.errorCategory).toBe("timeout");

    // Overall timeout triggers when retry backoff exceeds remaining overall execution budget
    let receivedAbortSignal: AbortSignal | undefined;
    const fn = vi.fn(async ({ config }: { config?: { abortSignal?: AbortSignal } }) => {
      receivedAbortSignal = config?.abortSignal;
      throw new ApiError({ status: 503, message: "UNAVAILABLE" });
    });

    let caught: unknown;
    const t0 = Date.now();
    try {
      await callGeminiExtraction("I need a business website.", {
        config: { ...BASE_CONFIG, timeoutMs: 120 },
        apiKey: "test-key",
        generateContentFn: fn,
        retryDelayMs: 500, // backoff exceeds remaining overall timeout
        jitterRandomFn: () => 0.5,
      });
    } catch (err) {
      caught = err;
    }

    expect(Date.now() - t0).toBeLessThan(1000);
    // Insufficient execution budget prevents launching a second retry or hanging
    expect(fn).toHaveBeenCalledTimes(1);
    expect(receivedAbortSignal).toBeDefined();
    expect(caught).toBeInstanceOf(GeminiPipelineError);

    // Overall deadline cancels an active slow attempt strictly at timeoutMs (HTTP 504 TIMEOUT)
    let activeAborted = false;
    const abortingAttemptFn = vi.fn(
      ({ config }: { config?: { abortSignal?: AbortSignal } }) =>
        new Promise<GenerateContentResponse>((_, reject) => {
          config?.abortSignal?.addEventListener(
            "abort",
            () => {
              activeAborted = true;
              reject(new DOMException("Aborted", "AbortError"));
            },
            { once: true }
          );
        })
    );

    let caughtTimeout: unknown;
    try {
      await callGeminiExtraction("I need a business website.", {
        config: { ...BASE_CONFIG, timeoutMs: 50 },
        apiKey: "test-key",
        generateContentFn: abortingAttemptFn,
        retryDelayMs: 10,
      });
    } catch (err) {
      caughtTimeout = err;
    }

    expect(activeAborted).toBe(true);
    expect((caughtTimeout as GeminiPipelineError).httpStatus).toBe(504);
    expect((caughtTimeout as GeminiPipelineError).analysisError.code).toBe("TIMEOUT");
  });

  it("10b. applies bounded exponential backoff with jitter on eligible retries", async () => {
    const delaysObserved: number[] = [];
    const origSetTimeout = globalThis.setTimeout;
    const timeoutSpy = vi
      .spyOn(globalThis, "setTimeout")
      .mockImplementation(((fn: (...args: unknown[]) => void, ms?: number, ...args: unknown[]) => {
        if (typeof ms === "number" && ms > 0 && ms < 10_000) {
          delaysObserved.push(ms);
          return origSetTimeout(fn, 1, ...args);
        }
        return origSetTimeout(fn, ms, ...args);
      }) as typeof setTimeout);

    try {
      const fn = vi
        .fn()
        .mockRejectedValueOnce(new ApiError({ status: 503, message: "UNAVAILABLE" }))
        .mockRejectedValueOnce(new ApiError({ status: 500, message: "INTERNAL" }))
        .mockResolvedValueOnce(okResponse());

      await callGeminiExtraction("I need a business website.", {
        config: BASE_CONFIG,
        apiKey: "test-key",
        generateContentFn: fn,
        retryDelayMs: 500,
        jitterRandomFn: () => 0.5, // factor = 1.0 -> exact 500ms then 1000ms
      });

      expect(fn).toHaveBeenCalledTimes(3);
      expect(delaysObserved).toEqual([500, 1000]);
    } finally {
      timeoutSpy.mockRestore();
    }
  });

  it("11. enforces invalid structured AI response error contract without retrying bad JSON/schema", async () => {
    generateContentMock.mockResolvedValueOnce(okResponse({ unexpected: true }));

    const res = await POST(
      new Request("http://localhost/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestText: "I need a business website." }),
      })
    );

    expect(generateContentMock).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(502);
    const json = await res.json();
    expect(json.error.code).toBe("INVALID_AI_RESPONSE");
    expect(json.error.retryable).toBe(true);
  });

  it("12. preserves raw client request verbatim in store across all provider error states", () => {
    const store = useBriefStore.getState();
    const clientPrompt = "I need a five-page business website with booking.";
    store.setRawRequest(clientPrompt);
    store.startAnalysis();
    store.setAnalysisError({
      code: "AI_ERROR",
      message: "Google Gemini is temporarily unavailable or experiencing high demand (HTTP 503).",
      retryable: true,
    });

    expect(useBriefStore.getState().rawRequest).toBe(clientPrompt);
    expect(useBriefStore.getState().analysisStatus).toBe("error");

    store.setAnalysisError({
      code: "RATE_LIMITED",
      message: "Gemini daily API quota appears to be exhausted.",
      retryable: false,
      retryAfterSeconds: 60,
    });

    expect(useBriefStore.getState().rawRequest).toBe(clientPrompt);
  });

  it("13. logs strictly sanitized diagnostic metadata on failures with zero secrets, headers, prompts, or client text", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const syntheticCredential = "briefready-synthetic-test-credential-do-not-use";
    const confidentialClientText =
      "CONFIDENTIAL_PROJECT_PROMPT_SECRET Build an internal payroll tool.";
    process.env.GEMINI_API_KEY = syntheticCredential;

    generateContentMock.mockRejectedValue(
      new ApiError({
        status: 503,
        message: JSON.stringify({
          error: {
            code: 503,
            message: `Authorization Bearer ${syntheticCredential} failed echoing ${confidentialClientText}`,
            status: "UNAVAILABLE",
          },
        }),
      })
    );

    const res = await POST(
      new Request("http://localhost/api/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${syntheticCredential}`,
        },
        body: JSON.stringify({ requestText: confidentialClientText }),
      })
    );

    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toBe("no-store, max-age=0");
    const reqId = res.headers.get("x-request-id");
    expect(reqId).toBeTruthy();

    const responseText = await res.text();
    expect(responseText).not.toContain(syntheticCredential);
    expect(responseText).not.toContain("CONFIDENTIAL_PROJECT_PROMPT_SECRET");

    expect(errSpy).toHaveBeenCalledTimes(1);
    const loggedArgs = errSpy.mock.calls[0]?.map((a) => String(a)).join(" ") ?? "";
    expect(loggedArgs).not.toContain(syntheticCredential);
    expect(loggedArgs).not.toContain("Bearer");
    expect(loggedArgs).not.toContain("CONFIDENTIAL_PROJECT_PROMPT_SECRET");
    expect(loggedArgs).not.toContain("systemInstruction");

    const jsonPart = JSON.parse(errSpy.mock.calls[0]?.[1] as string);
    expect(jsonPart).toMatchObject({
      correlationId: reqId,
      appErrorCode: "AI_ERROR",
      httpStatus: 503,
      providerStatus: "UNAVAILABLE",
      errorCategory: "provider_unavailable",
      model: "gemini-3.5-flash-lite",
      attemptCount: 3,
    });
    expect(typeof jsonPart.elapsedMs).toBe("number");
  }, 10_000);
});
