import { ApiError, GoogleGenAI, type GenerateContentParameters, type GenerateContentResponse } from "@google/genai";
import { buildExtractionPrompt, EXTRACTION_SYSTEM_INSTRUCTION } from "@/lib/ai/prompt";
import { GEMINI_EXTRACTION_RESPONSE_SCHEMA } from "@/lib/ai/schema";
import {
  getGeminiApiKey,
  getServerAiConfig,
  type ServerAiConfig,
} from "@/lib/security/config";
import { RawGeminiExtractionSchema } from "@/lib/validation/schemas";
import type { AnalysisError, RawGeminiExtraction } from "@/types/brief";

export class GeminiPipelineError extends Error {
  readonly httpStatus: number;
  readonly analysisError: AnalysisError;

  constructor(httpStatus: number, analysisError: AnalysisError) {
    super(analysisError.message);
    this.name = "GeminiPipelineError";
    this.httpStatus = httpStatus;
    this.analysisError = analysisError;
  }
}

export type GenerateContentCallable = (
  params: GenerateContentParameters
) => Promise<GenerateContentResponse>;

export interface CallGeminiOptions {
  readonly config?: ServerAiConfig;
  readonly apiKey?: string | null;
  readonly generateContentFn?: GenerateContentCallable;
  readonly retryDelayMs?: number;
}

function getHttpStatusFromError(err: unknown): number | undefined {
  if (err instanceof ApiError) {
    return err.status;
  }
  if (
    typeof err === "object" &&
    err !== null &&
    "status" in err &&
    typeof (err as { status?: unknown }).status === "number"
  ) {
    return (err as { status: number }).status;
  }
  return undefined;
}

function isAbortOrTimeoutError(err: unknown): boolean {
  const status = getHttpStatusFromError(err);
  if (status === 504) return true;
  if (!(err instanceof Error)) return false;
  const lowerMsg = err.message.toLowerCase();
  return (
    err.name === "AbortError" ||
    err.name === "TimeoutError" ||
    lowerMsg.includes("abort") ||
    lowerMsg.includes("timed out") ||
    lowerMsg.includes("timeout") ||
    lowerMsg.includes("deadline_exceeded") ||
    lowerMsg.includes("deadline expired")
  );
}

function isTransientNetworkError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    err.name === "TypeError" ||
    msg.includes("fetch failed") ||
    msg.includes("econnreset") ||
    msg.includes("econnrefused") ||
    msg.includes("etimedout") ||
    msg.includes("enotfound") ||
    msg.includes("eai_again") ||
    msg.includes("network")
  );
}

function mapProviderError(err: unknown, timedOut: boolean): GeminiPipelineError {
  if (err instanceof GeminiPipelineError) {
    return err;
  }

  if (timedOut || isAbortOrTimeoutError(err)) {
    return new GeminiPipelineError(504, {
      code: "TIMEOUT",
      message:
        "AI analysis timed out before completing. Your input has been preserved so you can retry.",
      retryable: true,
    });
  }

  const status = getHttpStatusFromError(err);
  const message = err instanceof Error ? err.message.toLowerCase() : "";

  if (status === 429 || message.includes("resource_exhausted") || message.includes("quota")) {
    return new GeminiPipelineError(429, {
      code: "RATE_LIMITED",
      message:
        "Gemini API rate limit or quota reached. Please wait briefly and try again.",
      retryable: true,
      retryAfterSeconds: 15,
    });
  }

  if (
    status === 401 ||
    status === 403 ||
    message.includes("api key not valid") ||
    message.includes("api_key_invalid") ||
    message.includes("permission denied") ||
    message.includes("unauthenticated")
  ) {
    return new GeminiPipelineError(502, {
      code: "AI_ERROR",
      message:
        "Gemini API authentication failed. Verify the server GEMINI_API_KEY configuration.",
      retryable: false,
    });
  }

  if (status === 404 || message.includes("not found")) {
    return new GeminiPipelineError(502, {
      code: "AI_ERROR",
      message:
        "Configured Gemini model is unavailable or unsupported. Check GEMINI_MODEL configuration.",
      retryable: false,
    });
  }

  if (status === 400) {
    return new GeminiPipelineError(502, {
      code: "AI_ERROR",
      message:
        "The AI provider rejected the request payload format. Please adjust input or retry.",
      retryable: false,
    });
  }

  if (isTransientNetworkError(err)) {
    return new GeminiPipelineError(502, {
      code: "AI_ERROR",
      message:
        "Unable to reach Google Gemini servers. Check server network connectivity and retry.",
      retryable: true,
    });
  }

  return new GeminiPipelineError(502, {
    code: "AI_ERROR",
    message:
      "The AI analysis provider encountered a temporary error. Your request was preserved so you can retry.",
    retryable: true,
  });
}

function isRetryableFailure(err: unknown, timedOut: boolean): boolean {
  if (timedOut || isAbortOrTimeoutError(err)) return false;
  if (err instanceof GeminiPipelineError) {
    return err.analysisError.code === "RATE_LIMITED";
  }

  const status = getHttpStatusFromError(err);
  if (status === 429 || (status !== undefined && status >= 500)) {
    return true;
  }

  return isTransientNetworkError(err);
}

function sleepWithAbort(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }

    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    function onAbort() {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    }

    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function parseAndValidateGeminiResponse(
  response: GenerateContentResponse
): RawGeminiExtraction {
  const blockReason = response.promptFeedback?.blockReason;
  if (blockReason && (!response.text || !response.text.trim())) {
    throw new GeminiPipelineError(502, {
      code: "INVALID_AI_RESPONSE",
      message:
        "The AI provider withheld output due to a safety filter. Rephrase the request or review manually.",
      retryable: false,
    });
  }

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new GeminiPipelineError(502, {
      code: "INVALID_AI_RESPONSE",
      message:
        "The AI provider returned an empty response. Your request has been preserved so you can retry.",
      retryable: true,
    });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new GeminiPipelineError(502, {
      code: "INVALID_AI_RESPONSE",
      message:
        "The AI provider returned invalid JSON output that failed validation.",
      retryable: true,
    });
  }

  const validated = RawGeminiExtractionSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new GeminiPipelineError(502, {
      code: "INVALID_AI_RESPONSE",
      message:
        "The AI output did not match BriefReady's required structured JSON schema.",
      retryable: true,
    });
  }

  return validated.data;
}

/**
 * Calls Google Gemini on the server using structured JSON extraction with
 * deadline enforcement, bounded retries, prompt-injection defense, and Zod validation.
 * Never logs raw client text, full AI output, or API credentials.
 */
export async function callGeminiExtraction(
  requestText: string,
  options: CallGeminiOptions = {}
): Promise<RawGeminiExtraction> {
  if (typeof window !== "undefined") {
    throw new Error("Gemini client can only run on the server.");
  }

  const config = options.config ?? getServerAiConfig();
  const apiKey =
    options.apiKey !== undefined ? options.apiKey : getGeminiApiKey();

  if (!apiKey || !apiKey.trim()) {
    throw new GeminiPipelineError(503, {
      code: "AI_ERROR",
      message:
        "Google Gemini API key is not configured on the server. Add GEMINI_API_KEY to .env.local to enable live analysis.",
      retryable: false,
    });
  }

  const generateContentFn: GenerateContentCallable =
    options.generateContentFn ??
    ((params) => {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          timeout: config.timeoutMs,
          retryOptions: { attempts: 1 },
        },
      });
      return ai.models.generateContent(params);
    });

  const controller = new AbortController();
  let timedOut = false;
  const deadlineAt = Date.now() + config.timeoutMs;
  const timeoutTimer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, config.timeoutMs);

  const retryDelayMs = options.retryDelayMs ?? 600;
  const prompt = buildExtractionPrompt(requestText);

  try {
    let lastError: unknown;

    for (let attempt = 0; attempt <= config.maxRetries; attempt += 1) {
      const remainingMs = deadlineAt - Date.now();
      if (remainingMs <= 0 || timedOut) {
        throw new GeminiPipelineError(504, {
          code: "TIMEOUT",
          message:
            "AI analysis timed out before completing. Your input has been preserved so you can retry.",
          retryable: true,
        });
      }

      try {
        const timeoutPromise = new Promise<never>((_, reject) => {
          const onAbort = () =>
            reject(new DOMException("AI request timed out", "AbortError"));
          if (controller.signal.aborted) {
            onAbort();
            return;
          }
          controller.signal.addEventListener("abort", onAbort, { once: true });
        });

        const response = await Promise.race([
          generateContentFn({
            model: config.model,
            contents: prompt,
            config: {
              systemInstruction: EXTRACTION_SYSTEM_INSTRUCTION,
              temperature: 0,
              responseMimeType: "application/json",
              responseSchema: GEMINI_EXTRACTION_RESPONSE_SCHEMA,
              abortSignal: controller.signal,
            },
          }),
          timeoutPromise,
        ]);

        return parseAndValidateGeminiResponse(response);
      } catch (error) {
        lastError = error;

        if (error instanceof GeminiPipelineError) {
          throw error;
        }

        const canRetry =
          attempt < config.maxRetries &&
          isRetryableFailure(error, timedOut) &&
          deadlineAt - Date.now() > retryDelayMs + 1000;

        if (!canRetry) {
          throw mapProviderError(error, timedOut);
        }

        await sleepWithAbort(retryDelayMs * (attempt + 1), controller.signal);
      }
    }

    throw mapProviderError(lastError, timedOut);
  } finally {
    clearTimeout(timeoutTimer);
  }
}
