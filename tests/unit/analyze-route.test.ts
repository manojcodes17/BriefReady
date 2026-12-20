// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_CLIENT_REQUEST_CHARS } from "@/lib/security/config";
import type { RawGeminiExtraction } from "@/types/brief";

const generateContentMock = vi.fn();

vi.mock("@google/genai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@google/genai")>();
  class MockGoogleGenAI {
    models = {
      generateContent: generateContentMock,
    };
  }
  return {
    ...actual,
    GoogleGenAI: MockGoogleGenAI,
  };
});

import { POST } from "@/app/api/analyze/route";

const originalApiKey = process.env.GEMINI_API_KEY;
const originalModel = process.env.GEMINI_MODEL;
const originalRetries = process.env.BRIEFREADY_AI_MAX_RETRIES;

const VALID_GEMINI_EXTRACTION: RawGeminiExtraction = {
  projectCategory: "Business website",
  summaryNotice: "Client requests a five-page website with a contact form.",
  candidateRequirements: [
    {
      category: "pages_screens",
      title: "Five-page website with contact form",
      description: "Build a five-page business website including a contact form.",
      proposedStatus: "confirmed",
      supportingQuotes: ["five-page website with a contact form"],
      clarificationReason: "",
      isNegated: false,
      isConditional: false,
    },
    {
      category: "budget",
      title: "Budget specification",
      description: "Stated project budget of ₹25,000.",
      proposedStatus: "confirmed",
      supportingQuotes: ["Budget is ₹25,000"],
      clarificationReason: "",
      isNegated: false,
      isConditional: false,
    },
  ],
  conditionalRequirements: [],
  explicitExclusions: [],
  ambiguousWording: [],
  missingDecisions: [
    {
      category: "hosting_deployment",
      title: "Hosting and domain ownership",
      description: "Hosting provider and domain ownership are unspecified.",
      rationale: "Confirm account ownership and hosting payment responsibility.",
    },
  ],
  potentialContradictions: [],
  clarificationQuestions: [
    {
      priority: "high",
      impactArea: "client_responsibility",
      category: "hosting_deployment",
      question: "Who will own and pay for the domain and hosting accounts?",
      rationale: "Required before deployment architecture setup.",
    },
  ],
};

beforeEach(() => {
  generateContentMock.mockReset();
  process.env.BRIEFREADY_AI_MAX_RETRIES = "0";
});

afterEach(() => {
  if (originalApiKey === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = originalApiKey;
  }

  if (originalModel === undefined) {
    delete process.env.GEMINI_MODEL;
  } else {
    process.env.GEMINI_MODEL = originalModel;
  }

  if (originalRetries === undefined) {
    delete process.env.BRIEFREADY_AI_MAX_RETRIES;
  } else {
    process.env.BRIEFREADY_AI_MAX_RETRIES = originalRetries;
  }
});

describe("POST /api/analyze (Phase 3 mocked SDK & server validation)", () => {
  it("returns HTTP 400 for malformed JSON", async () => {
    const request = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad-json",
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("INVALID_INPUT");
  });

  it("returns HTTP 400 EMPTY_INPUT for blank requestText", async () => {
    const request = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestText: "   " }),
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("EMPTY_INPUT");
  });

  it("returns HTTP 413 INPUT_TOO_LONG when exceeding max characters", async () => {
    const request = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requestText: "x".repeat(MAX_CLIENT_REQUEST_CHARS + 5),
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(413);
    const body = await response.json();
    expect(body.error.code).toBe("INPUT_TOO_LONG");
  });

  it("returns safe HTTP 503 error when GEMINI_API_KEY is missing", async () => {
    delete process.env.GEMINI_API_KEY;

    const request = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requestText: "We need a five-page website with a contact form.",
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error.code).toBe("AI_ERROR");
    expect(body.error.retryable).toBe(false);
    expect(generateContentMock).not.toHaveBeenCalled();
  });

  it("maps invalid Gemini API key errors (401/403) without leaking secrets", async () => {
    process.env.GEMINI_API_KEY = "super-secret-invalid-key-never-leak";
    generateContentMock.mockRejectedValueOnce(
      Object.assign(new Error("API_KEY_INVALID for super-secret-invalid-key-never-leak"), {
        status: 403,
      })
    );

    const request = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requestText: "We need a five-page website with a contact form.",
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(502);
    const raw = await response.text();
    expect(raw).not.toContain("super-secret-invalid-key-never-leak");
    const body = JSON.parse(raw);
    expect(body.error.code).toBe("AI_ERROR");
    expect(body.error.retryable).toBe(false);
  });

  it("returns HTTP 429 RATE_LIMITED on quota exhaustion", async () => {
    process.env.GEMINI_API_KEY = "mock-test-key";
    generateContentMock.mockRejectedValueOnce(
      Object.assign(new Error("RESOURCE_EXHAUSTED"), { status: 429 })
    );

    const request = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requestText: "We need a five-page website with a contact form.",
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(429);
    const body = await response.json();
    expect(body.error.code).toBe("RATE_LIMITED");
    expect(body.error.retryable).toBe(true);
    expect(body.error.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("returns HTTP 504 TIMEOUT when Gemini upstream exceeds deadline (504 DEADLINE_EXCEEDED)", async () => {
    process.env.GEMINI_API_KEY = "mock-test-key";
    generateContentMock.mockRejectedValueOnce(
      Object.assign(
        new Error("Deadline expired before operation could complete."),
        { status: 504 }
      )
    );

    const request = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requestText: "We need a five-page website with a contact form.",
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(504);
    const body = await response.json();
    expect(body.error.code).toBe("TIMEOUT");
    expect(body.error.retryable).toBe(true);
  });

  it("returns HTTP 502 INVALID_AI_RESPONSE when Gemini returns malformed JSON", async () => {
    process.env.GEMINI_API_KEY = "mock-test-key";
    generateContentMock.mockResolvedValueOnce({ text: "{not-json" });

    const request = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requestText: "We need a five-page website with a contact form.",
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(502);
    const body = await response.json();
    expect(body.error.code).toBe("INVALID_AI_RESPONSE");
    expect(body.error.retryable).toBe(true);
  });

  it("returns HTTP 502 INVALID_AI_RESPONSE when Gemini fails Zod schema validation", async () => {
    process.env.GEMINI_API_KEY = "mock-test-key";
    generateContentMock.mockResolvedValueOnce({
      text: JSON.stringify({ projectCategory: "Website", unexpected: true }),
    });

    const request = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requestText: "We need a five-page website with a contact form.",
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(502);
    const body = await response.json();
    expect(body.error.code).toBe("INVALID_AI_RESPONSE");
  });

  it("returns HTTP 200 with deterministically verified confirmed scope and separates missing hosting gaps (mocked SDK)", async () => {
    process.env.GEMINI_API_KEY = "super-secret-live-mock-key";
    process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
    generateContentMock.mockResolvedValueOnce({
      text: JSON.stringify(VALID_GEMINI_EXTRACTION),
    });

    const inputText =
      "We need a five-page website with a contact form. Budget is ₹25,000.";
    const request = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestText: inputText }),
    });

    const response = await POST(request);
    expect(response.status).toBe(200);
    const raw = await response.text();
    expect(raw).not.toContain("super-secret-live-mock-key");

    const body = JSON.parse(raw);
    expect(body.meta.processingMode).toBe("gemini");
    expect(body.meta.configuredModel).toBe("gemini-3.5-flash-lite");
    expect(body.result.request.rawText).toBe(inputText);
    expect(body.result.deliverables).toHaveLength(1);
    expect(body.result.deliverables[0].title).toBe(
      "Five-page website with contact form"
    );
    expect(body.result.brief.scopeOfWork.confirmedScope).toHaveLength(1);
    expect(body.result.brief.budget.sourceType).toBe("client_stated");
    expect(body.result.brief.budget.value).toContain("₹25,000");
    expect(
      body.result.requirements.some(
        (r: { status: string; category: string }) =>
          r.status === "missing" && r.category === "hosting_deployment"
      )
    ).toBe(true);
  });
});
