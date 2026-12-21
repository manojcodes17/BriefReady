import {
  ApiError,
  GoogleGenAI,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from "@google/genai";
import { buildExtractionPrompt, EXTRACTION_SYSTEM_INSTRUCTION } from "@/lib/ai/prompt";
import { GEMINI_EXTRACTION_RESPONSE_SCHEMA } from "@/lib/ai/schema";
import {
  getGeminiApiKey,
  getServerAiConfig,
  type ServerAiConfig,
} from "@/lib/security/config";
import { RawGeminiExtractionSchema } from "@/lib/validation/schemas";
import type {
  AnalysisError,
  AnalysisErrorCode,
  RawGeminiExtraction,
} from "@/types/brief";

export type AiFailureCategory =
  | "unconfigured"
  | "timeout"
  | "provider_rate_limit"
  | "daily_quota_exhausted"
  | "provider_auth"
  | "provider_model_unavailable"
  | "provider_bad_request"
  | "provider_unavailable"
  | "provider_internal"
  | "network_transport"
  | "invalid_ai_response"
  | "safety_blocked"
  | "unexpected_provider_error";

export interface SanitizedAiDiagnosticMetadata {
  readonly errorCategory: AiFailureCategory;
  readonly appErrorCode: AnalysisErrorCode;
  readonly httpStatus: number;
  readonly providerHttpStatus: number | null;
  readonly providerStatus: string | null;
  readonly transportCode: string | null;
  readonly model: string;
  readonly attemptCount: number;
  readonly elapsedMs: number;
  readonly timedOut: boolean;
  readonly retryable: boolean;
}

export class GeminiPipelineError extends Error {
  readonly httpStatus: number;
  readonly analysisError: AnalysisError;
  readonly diagnostic: SanitizedAiDiagnosticMetadata;

  constructor(
    httpStatus: number,
    analysisError: AnalysisError,
    diagnostic?: Partial<SanitizedAiDiagnosticMetadata>
  ) {
    super(analysisError.message);
    this.name = "GeminiPipelineError";
    this.httpStatus = httpStatus;
    this.analysisError = analysisError;
    this.diagnostic = {
      errorCategory: diagnostic?.errorCategory ?? "unexpected_provider_error",
      appErrorCode: diagnostic?.appErrorCode ?? analysisError.code,
      httpStatus,
      providerHttpStatus: diagnostic?.providerHttpStatus ?? null,
      providerStatus: diagnostic?.providerStatus ?? null,
      transportCode: diagnostic?.transportCode ?? null,
      model: diagnostic?.model ?? "unknown",
      attemptCount: diagnostic?.attemptCount ?? 1,
      elapsedMs: diagnostic?.elapsedMs ?? 0,
      timedOut: diagnostic?.timedOut ?? false,
      retryable: analysisError.retryable,
    };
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
  readonly maxInRequestRetryWaitMs?: number;
  readonly jitterRandomFn?: () => number;
}

interface ParsedGoogleErrorEnvelope {
  readonly code: number | null;
  readonly status: string | null;
  readonly message: string | null;
  readonly details: readonly Record<string, unknown>[];
}

export interface ExtractedProviderError {
  readonly httpStatus: number | null;
  readonly providerStatus: string | null;
  readonly transportCode: string | null;
  readonly retryDelayMs: number | null;
  readonly retryAfterSeconds: number | null;
  readonly isDailyQuota: boolean;
  readonly isTimeout: boolean;
  readonly isAuthError: boolean;
  readonly isModelNotFound: boolean;
  readonly isInvalidArgument: boolean;
  readonly isRateLimited: boolean;
  readonly isServiceUnavailable: boolean;
  readonly isInternalServerError: boolean;
  readonly isTransportFailure: boolean;
}

interface AttemptContext {
  readonly model: string;
  readonly attemptCount: number;
  readonly elapsedMs: number;
}

const DEFAULT_RETRY_BASE_MS = 750;
const DEFAULT_MAX_IN_REQUEST_RETRY_WAIT_MS = 4_000;
const MIN_REMAINING_ATTEMPT_BUDGET_MS = 2_000;

const RETRYABLE_TRANSPORT_CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EPIPE",
  "ECONNABORTED",
  "UND_ERR_SOCKET",
]);

const TIMEOUT_TRANSPORT_CODES = new Set([
  "ETIMEDOUT",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_BODY_TIMEOUT",
]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeHttpStatus(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value >= 400 && value < 600) {
    return value;
  }
  return null;
}

function parseGoogleErrorEnvelope(err: unknown): ParsedGoogleErrorEnvelope | null {
  if (isPlainRecord(err) && isPlainRecord(err.error)) {
    const inner = err.error;
    return {
      code: normalizeHttpStatus(inner.code),
      status: typeof inner.status === "string" ? inner.status : null,
      message: typeof inner.message === "string" ? inner.message : null,
      details: Array.isArray(inner.details)
        ? inner.details.filter(isPlainRecord)
        : [],
    };
  }

  const rawMessage = err instanceof Error ? err.message.trim() : "";
  if (!rawMessage.startsWith("{")) {
    return null;
  }

  try {
    const parsed = JSON.parse(rawMessage) as unknown;
    if (!isPlainRecord(parsed)) return null;
    const inner = isPlainRecord(parsed.error) ? parsed.error : parsed;
    return {
      code: normalizeHttpStatus(inner.code),
      status: typeof inner.status === "string" ? inner.status : null,
      message: typeof inner.message === "string" ? inner.message : null,
      details: Array.isArray(inner.details)
        ? inner.details.filter(isPlainRecord)
        : [],
    };
  } catch {
    return null;
  }
}

function readHeaderValue(headers: unknown, headerName: string): string | null {
  if (!headers || typeof headers !== "object") return null;
  if ("get" in headers && typeof (headers as { get?: unknown }).get === "function") {
    const val = (headers as { get: (name: string) => string | null }).get(headerName);
    return typeof val === "string" && val.trim() ? val.trim() : null;
  }
  if (isPlainRecord(headers)) {
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === headerName.toLowerCase() && typeof v === "string" && v.trim()) {
        return v.trim();
      }
    }
  }
  return null;
}

function parseDurationMs(value: unknown): number | null {
  if (typeof value === "string") {
    const match = value.trim().match(/^([0-9]+(?:\.[0-9]+)?)\s*(ms|s|m)?$/i);
    if (!match) return null;
    const num = Number(match[1]);
    if (!Number.isFinite(num) || num <= 0) return null;
    const unit = (match[2] ?? "s").toLowerCase();
    if (unit === "ms") return Math.ceil(num);
    if (unit === "m") return Math.ceil(num * 60_000);
    return Math.ceil(num * 1_000);
  }

  if (isPlainRecord(value)) {
    const secs = Number(value.seconds ?? 0);
    const nanos = Number(value.nanos ?? 0);
    if (Number.isFinite(secs) && Number.isFinite(nanos)) {
      const total = secs * 1_000 + nanos / 1_000_000;
      return total > 0 ? Math.ceil(total) : null;
    }
  }

  return null;
}

function extractRetryDelayMs(
  err: unknown,
  envelope: ParsedGoogleErrorEnvelope | null,
  rawMessage: string
): number | null {
  // 1. Google RPC RetryInfo detail
  if (envelope) {
    for (const detail of envelope.details) {
      if ("retryDelay" in detail) {
        const ms = parseDurationMs(detail.retryDelay);
        if (ms !== null) return ms;
      }
    }
  }

  // 2. HTTP Retry-After header if attached to SDK error
  if (isPlainRecord(err)) {
    const headerVal =
      readHeaderValue(err.headers, "retry-after") ??
      readHeaderValue(
        isPlainRecord(err.rawResponse) ? err.rawResponse.headers : null,
        "retry-after"
      );
    if (headerVal) {
      const numericSeconds = Number(headerVal);
      if (Number.isFinite(numericSeconds) && numericSeconds > 0) {
        return Math.ceil(numericSeconds * 1_000);
      }
      const dateMs = Date.parse(headerVal);
      if (Number.isFinite(dateMs)) {
        const delta = dateMs - Date.now();
        if (delta > 0) return Math.ceil(delta);
      }
    }
  }

  // 3. Inline provider wording (e.g., "Please retry in 18.5s.")
  const inlineMatch = rawMessage.match(
    /(?:retry\s+(?:in|after)|try\s+again\s+in)\s+([0-9]+(?:\.[0-9]+)?)\s*(ms|milliseconds?|s|sec|seconds?|m|minutes?)/i
  );
  if (inlineMatch) {
    const num = Number(inlineMatch[1]);
    const unit = inlineMatch[2]!.toLowerCase();
    if (Number.isFinite(num) && num > 0) {
      if (unit.startsWith("ms") || unit.startsWith("milli")) return Math.ceil(num);
      if (unit === "m" || unit.startsWith("min")) return Math.ceil(num * 60_000);
      return Math.ceil(num * 1_000);
    }
  }

  return null;
}

function detectDailyQuota(
  envelope: ParsedGoogleErrorEnvelope | null,
  lowerMsg: string
): boolean {
  if (envelope) {
    for (const detail of envelope.details) {
      const serialized = JSON.stringify(detail).toLowerCase();
      if (
        serialized.includes("perday") ||
        serialized.includes("per_day") ||
        serialized.includes("daily") ||
        /"quotavalue"\s*:\s*"0"/.test(serialized)
      ) {
        return true;
      }
    }
  }

  return (
    /per\s*day|daily\s+quota|perday|limit:\s*0|plan\s+and\s+billing|free\s+tier\s+limit/i.test(
      lowerMsg
    )
  );
}

/**
 * Extracts normalized, sanitized status and failure signals from an upstream Gemini
 * SDK error or Undici/Fetch transport error without retaining raw request secrets.
 */
export function extractProviderErrorDetails(
  err: unknown,
  timedOut: boolean = false
): ExtractedProviderError {
  const envelope = parseGoogleErrorEnvelope(err);
  const record = isPlainRecord(err) ? err : null;
  const causeRecord = record && isPlainRecord(record.cause) ? record.cause : null;

  const rawHttpStatus =
    (err instanceof ApiError ? normalizeHttpStatus(err.status) : null) ??
    normalizeHttpStatus(record?.status) ??
    normalizeHttpStatus(record?.statusCode) ??
    envelope?.code ??
    normalizeHttpStatus(causeRecord?.status) ??
    normalizeHttpStatus(causeRecord?.statusCode);

  const providerStatus =
    envelope?.status ??
    (record && typeof record.providerStatus === "string"
      ? record.providerStatus
      : null);

  const transportCodeRaw =
    (record && typeof record.code === "string" ? record.code : null) ??
    (causeRecord && typeof causeRecord.code === "string"
      ? causeRecord.code
      : null);
  const transportCode = transportCodeRaw ? transportCodeRaw.toUpperCase() : null;

  const combinedMessageParts: string[] = [];
  if (err instanceof Error && err.message) combinedMessageParts.push(err.message);
  if (envelope?.message) combinedMessageParts.push(envelope.message);
  if (causeRecord && typeof causeRecord.message === "string") {
    combinedMessageParts.push(causeRecord.message);
  }
  const combinedMessage = combinedMessageParts.join(" ");
  const lowerMsg = combinedMessage.toLowerCase();

  const retryDelayMs = extractRetryDelayMs(err, envelope, combinedMessage);
  const retryAfterSeconds =
    retryDelayMs !== null ? Math.max(1, Math.ceil(retryDelayMs / 1_000)) : null;

  const upperProviderStatus = providerStatus?.toUpperCase() ?? null;
  const errorName = err instanceof Error ? err.name : "";

  const isTimeout =
    timedOut ||
    rawHttpStatus === 504 ||
    upperProviderStatus === "DEADLINE_EXCEEDED" ||
    (transportCode !== null && TIMEOUT_TRANSPORT_CODES.has(transportCode)) ||
    errorName === "AbortError" ||
    errorName === "TimeoutError" ||
    lowerMsg.includes("abort") ||
    lowerMsg.includes("timed out") ||
    lowerMsg.includes("timeout") ||
    lowerMsg.includes("deadline_exceeded") ||
    lowerMsg.includes("deadline expired");

  const isAuthError =
    rawHttpStatus === 401 ||
    rawHttpStatus === 403 ||
    upperProviderStatus === "UNAUTHENTICATED" ||
    upperProviderStatus === "PERMISSION_DENIED" ||
    lowerMsg.includes("api key not valid") ||
    lowerMsg.includes("api_key_invalid") ||
    lowerMsg.includes("permission denied") ||
    lowerMsg.includes("unauthenticated");

  const isModelNotFound =
    rawHttpStatus === 404 ||
    upperProviderStatus === "NOT_FOUND" ||
    lowerMsg.includes("not found");

  const isInvalidArgument =
    rawHttpStatus === 400 || upperProviderStatus === "INVALID_ARGUMENT";

  const isRateLimited =
    rawHttpStatus === 429 ||
    upperProviderStatus === "RESOURCE_EXHAUSTED" ||
    lowerMsg.includes("resource_exhausted") ||
    lowerMsg.includes("quota") ||
    lowerMsg.includes("rate limit");

  const isDailyQuota = isRateLimited && detectDailyQuota(envelope, lowerMsg);

  const isServiceUnavailable =
    rawHttpStatus === 503 ||
    upperProviderStatus === "UNAVAILABLE" ||
    lowerMsg.includes("high demand") ||
    lowerMsg.includes("overloaded") ||
    lowerMsg.includes("currently unavailable");

  const isInternalServerError =
    rawHttpStatus === 500 ||
    rawHttpStatus === 502 ||
    upperProviderStatus === "INTERNAL";

  const isTransportFailure =
    errorName === "TypeError" ||
    (transportCode !== null && RETRYABLE_TRANSPORT_CODES.has(transportCode)) ||
    lowerMsg.includes("fetch failed") ||
    lowerMsg.includes("econnreset") ||
    lowerMsg.includes("econnrefused") ||
    lowerMsg.includes("enotfound") ||
    lowerMsg.includes("eai_again") ||
    lowerMsg.includes("network") ||
    lowerMsg.includes("socket") ||
    lowerMsg.includes("terminated") ||
    lowerMsg.includes("epipe") ||
    lowerMsg.includes("econnaborted");

  return {
    httpStatus: rawHttpStatus,
    providerStatus: upperProviderStatus,
    transportCode,
    retryDelayMs,
    retryAfterSeconds,
    isDailyQuota,
    isTimeout,
    isAuthError,
    isModelNotFound,
    isInvalidArgument,
    isRateLimited,
    isServiceUnavailable,
    isInternalServerError,
    isTransportFailure,
  };
}

function buildDiagnostic(
  errorCategory: AiFailureCategory,
  appErrorCode: AnalysisErrorCode,
  httpStatus: number,
  retryable: boolean,
  extracted: ExtractedProviderError,
  ctx: AttemptContext,
  timedOut: boolean
): SanitizedAiDiagnosticMetadata {
  return {
    errorCategory,
    appErrorCode,
    httpStatus,
    providerHttpStatus: extracted.httpStatus,
    providerStatus: extracted.providerStatus,
    transportCode: extracted.transportCode,
    model: ctx.model,
    attemptCount: ctx.attemptCount,
    elapsedMs: ctx.elapsedMs,
    timedOut,
    retryable,
  };
}

function mapProviderError(
  err: unknown,
  timedOut: boolean,
  ctx: AttemptContext
): GeminiPipelineError {
  if (err instanceof GeminiPipelineError) {
    return err;
  }

  const extracted = extractProviderErrorDetails(err, timedOut);

  if (extracted.isTimeout) {
    const analysisError: AnalysisError = {
      code: "TIMEOUT",
      message:
        "AI analysis timed out before completing within the 25-second limit. Your input has been preserved so you can retry.",
      retryable: true,
    };
    return new GeminiPipelineError(
      504,
      analysisError,
      buildDiagnostic("timeout", "TIMEOUT", 504, true, extracted, ctx, timedOut)
    );
  }

  if (extracted.isDailyQuota) {
    const analysisError: AnalysisError = {
      code: "RATE_LIMITED",
      message:
        "Gemini daily API quota appears to be exhausted. Please wait for quota reset or check Google AI Studio plan limits. Your request was preserved.",
      retryable: false,
      ...(extracted.retryAfterSeconds
        ? { retryAfterSeconds: extracted.retryAfterSeconds }
        : {}),
    };
    return new GeminiPipelineError(
      429,
      analysisError,
      buildDiagnostic(
        "daily_quota_exhausted",
        "RATE_LIMITED",
        429,
        false,
        extracted,
        ctx,
        false
      )
    );
  }

  if (extracted.isRateLimited) {
    const retryAfterSeconds = extracted.retryAfterSeconds ?? 15;
    const analysisError: AnalysisError = {
      code: "RATE_LIMITED",
      message:
        "Gemini API rate limit reached. Your input has been preserved—please wait briefly and try again.",
      retryable: true,
      retryAfterSeconds,
    };
    return new GeminiPipelineError(
      429,
      analysisError,
      buildDiagnostic(
        "provider_rate_limit",
        "RATE_LIMITED",
        429,
        true,
        extracted,
        ctx,
        false
      )
    );
  }

  if (extracted.isAuthError) {
    const analysisError: AnalysisError = {
      code: "AI_ERROR",
      message:
        "Gemini API authentication failed. Verify the server GEMINI_API_KEY configuration.",
      retryable: false,
    };
    return new GeminiPipelineError(
      502,
      analysisError,
      buildDiagnostic(
        "provider_auth",
        "AI_ERROR",
        502,
        false,
        extracted,
        ctx,
        false
      )
    );
  }

  if (extracted.isModelNotFound) {
    const analysisError: AnalysisError = {
      code: "AI_ERROR",
      message:
        "Configured Gemini model is unavailable or unsupported. Check GEMINI_MODEL configuration.",
      retryable: false,
    };
    return new GeminiPipelineError(
      502,
      analysisError,
      buildDiagnostic(
        "provider_model_unavailable",
        "AI_ERROR",
        502,
        false,
        extracted,
        ctx,
        false
      )
    );
  }

  if (extracted.isInvalidArgument) {
    const analysisError: AnalysisError = {
      code: "AI_ERROR",
      message:
        "The AI provider rejected the request payload format. Please adjust input or retry.",
      retryable: false,
    };
    return new GeminiPipelineError(
      502,
      analysisError,
      buildDiagnostic(
        "provider_bad_request",
        "AI_ERROR",
        502,
        false,
        extracted,
        ctx,
        false
      )
    );
  }

  if (extracted.isServiceUnavailable) {
    const analysisError: AnalysisError = {
      code: "AI_ERROR",
      message:
        "Google Gemini is temporarily unavailable or experiencing high demand (HTTP 503). Your request was preserved so you can retry shortly.",
      retryable: true,
      ...(extracted.retryAfterSeconds
        ? { retryAfterSeconds: extracted.retryAfterSeconds }
        : {}),
    };
    return new GeminiPipelineError(
      503,
      analysisError,
      buildDiagnostic(
        "provider_unavailable",
        "AI_ERROR",
        503,
        true,
        extracted,
        ctx,
        false
      )
    );
  }

  if (extracted.isInternalServerError) {
    const upstreamCode = extracted.httpStatus ?? 500;
    const analysisError: AnalysisError = {
      code: "AI_ERROR",
      message: `Google Gemini encountered a temporary upstream server error (HTTP ${upstreamCode}). Your request was preserved so you can retry.`,
      retryable: true,
      ...(extracted.retryAfterSeconds
        ? { retryAfterSeconds: extracted.retryAfterSeconds }
        : {}),
    };
    return new GeminiPipelineError(
      502,
      analysisError,
      buildDiagnostic(
        "provider_internal",
        "AI_ERROR",
        502,
        true,
        extracted,
        ctx,
        false
      )
    );
  }

  if (extracted.isTransportFailure) {
    const analysisError: AnalysisError = {
      code: "AI_ERROR",
      message:
        "Unable to reach Google Gemini servers due to a temporary connection issue. Your request was preserved so you can retry.",
      retryable: true,
    };
    return new GeminiPipelineError(
      502,
      analysisError,
      buildDiagnostic(
        "network_transport",
        "AI_ERROR",
        502,
        true,
        extracted,
        ctx,
        false
      )
    );
  }

  const fallbackMessage = extracted.httpStatus
    ? `The AI analysis provider returned an unexpected error (HTTP ${extracted.httpStatus}). Your request was preserved so you can retry.`
    : "The AI analysis provider encountered an unexpected temporary error. Your request was preserved so you can retry.";

  return new GeminiPipelineError(
    502,
    {
      code: "AI_ERROR",
      message: fallbackMessage,
      retryable: true,
    },
    buildDiagnostic(
      "unexpected_provider_error",
      "AI_ERROR",
      502,
      true,
      extracted,
      ctx,
      false
    )
  );
}

function evaluateRetryPlan(
  err: unknown,
  attempt: number,
  maxRetries: number,
  timedOut: boolean,
  remainingMs: number,
  configTimeoutMs: number,
  baseDelayMs: number,
  maxInRequestRetryWaitMs: number,
  jitterRandomFn: () => number
): { shouldRetry: true; waitMs: number } | { shouldRetry: false } {
  if (attempt >= maxRetries || timedOut) {
    return { shouldRetry: false };
  }

  const extracted = extractProviderErrorDetails(err, timedOut);

  if (
    extracted.isTimeout ||
    extracted.isAuthError ||
    extracted.isModelNotFound ||
    extracted.isInvalidArgument ||
    extracted.isDailyQuota
  ) {
    return { shouldRetry: false };
  }

  const isEligibleTransient =
    extracted.isServiceUnavailable ||
    extracted.isInternalServerError ||
    extracted.httpStatus === 408 ||
    extracted.isTransportFailure ||
    (extracted.isRateLimited && !extracted.isDailyQuota);

  if (!isEligibleTransient) {
    return { shouldRetry: false };
  }

  // Respect provider RetryInfo / Retry-After: never block in-request if requested wait is long.
  if (
    extracted.retryDelayMs !== null &&
    extracted.retryDelayMs > maxInRequestRetryWaitMs
  ) {
    return { shouldRetry: false };
  }

  let waitMs = 0;
  if (baseDelayMs > 0) {
    const exponentialMs = baseDelayMs * Math.pow(2, attempt);
    const clampedRandom = Math.min(1, Math.max(0, jitterRandomFn()));
    const jitterMultiplier = 0.8 + clampedRandom * 0.4; // +/- 20% bounded jitter
    waitMs = Math.round(exponentialMs * jitterMultiplier);
  }

  if (extracted.retryDelayMs !== null && baseDelayMs > 0) {
    waitMs = Math.max(waitMs, extracted.retryDelayMs);
  }

  const reserveBudgetMs =
    configTimeoutMs >= 5_000
      ? MIN_REMAINING_ATTEMPT_BUDGET_MS
      : Math.min(100, Math.floor(configTimeoutMs * 0.25));

  if (remainingMs - waitMs < reserveBudgetMs) {
    return { shouldRetry: false };
  }

  return { shouldRetry: true, waitMs };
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
  response: GenerateContentResponse,
  ctx: AttemptContext
): RawGeminiExtraction {
  const blockReason = response.promptFeedback?.blockReason;
  if (blockReason && (!response.text || !response.text.trim())) {
    throw new GeminiPipelineError(
      502,
      {
        code: "INVALID_AI_RESPONSE",
        message:
          "The AI provider withheld output due to a safety filter. Rephrase the request or review manually.",
        retryable: false,
      },
      {
        errorCategory: "safety_blocked",
        appErrorCode: "INVALID_AI_RESPONSE",
        httpStatus: 502,
        providerHttpStatus: null,
        providerStatus: "SAFETY",
        transportCode: null,
        model: ctx.model,
        attemptCount: ctx.attemptCount,
        elapsedMs: ctx.elapsedMs,
        timedOut: false,
        retryable: false,
      }
    );
  }

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new GeminiPipelineError(
      502,
      {
        code: "INVALID_AI_RESPONSE",
        message:
          "The AI provider returned an empty response. Your request has been preserved so you can retry.",
        retryable: true,
      },
      {
        errorCategory: "invalid_ai_response",
        appErrorCode: "INVALID_AI_RESPONSE",
        httpStatus: 502,
        providerHttpStatus: null,
        providerStatus: "EMPTY_TEXT",
        transportCode: null,
        model: ctx.model,
        attemptCount: ctx.attemptCount,
        elapsedMs: ctx.elapsedMs,
        timedOut: false,
        retryable: true,
      }
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new GeminiPipelineError(
      502,
      {
        code: "INVALID_AI_RESPONSE",
        message:
          "The AI provider returned invalid JSON output that failed validation.",
        retryable: true,
      },
      {
        errorCategory: "invalid_ai_response",
        appErrorCode: "INVALID_AI_RESPONSE",
        httpStatus: 502,
        providerHttpStatus: null,
        providerStatus: "MALFORMED_JSON",
        transportCode: null,
        model: ctx.model,
        attemptCount: ctx.attemptCount,
        elapsedMs: ctx.elapsedMs,
        timedOut: false,
        retryable: true,
      }
    );
  }

  const validated = RawGeminiExtractionSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new GeminiPipelineError(
      502,
      {
        code: "INVALID_AI_RESPONSE",
        message:
          "The AI output did not match BriefReady's required structured JSON schema.",
        retryable: true,
      },
      {
        errorCategory: "invalid_ai_response",
        appErrorCode: "INVALID_AI_RESPONSE",
        httpStatus: 502,
        providerHttpStatus: null,
        providerStatus: "SCHEMA_MISMATCH",
        transportCode: null,
        model: ctx.model,
        attemptCount: ctx.attemptCount,
        elapsedMs: ctx.elapsedMs,
        timedOut: false,
        retryable: true,
      }
    );
  }

  return validated.data;
}

/**
 * Calls Google Gemini on the server using structured JSON extraction with a
 * single overall deadline, bounded jittered retries for eligible transient errors,
 * provider RetryInfo/quota handling, prompt-injection defense, and Zod validation.
 * Never logs raw client text, full AI output, or API credentials.
 */
export async function callGeminiExtraction(
  requestText: string,
  options: CallGeminiOptions = {}
): Promise<RawGeminiExtraction> {
  if (typeof window !== "undefined") {
    throw new Error("Gemini client can only run on the server.");
  }

  const startedAtMs = Date.now();
  const config = options.config ?? getServerAiConfig();
  const apiKey =
    options.apiKey !== undefined ? options.apiKey : getGeminiApiKey();

  if (!apiKey || !apiKey.trim()) {
    throw new GeminiPipelineError(
      503,
      {
        code: "AI_ERROR",
        message:
          "Google Gemini API key is not configured on the server. Add GEMINI_API_KEY to .env.local to enable live analysis.",
        retryable: false,
      },
      {
        errorCategory: "unconfigured",
        appErrorCode: "AI_ERROR",
        httpStatus: 503,
        providerHttpStatus: null,
        providerStatus: "MISSING_API_KEY",
        transportCode: null,
        model: config.model,
        attemptCount: 0,
        elapsedMs: Date.now() - startedAtMs,
        timedOut: false,
        retryable: false,
      }
    );
  }

  // Explicitly disable SDK-level pRetry (`attempts: 1`) so BriefReady's single
  // overall deadline and bounded retry loop cannot overlap or double-retry.
  const generateContentFn: GenerateContentCallable =
    options.generateContentFn ??
    ((params) => {
      const remainingTimeout = Math.max(1, config.timeoutMs - (Date.now() - startedAtMs));
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          timeout: remainingTimeout,
          retryOptions: { attempts: 1 },
        },
      });
      return ai.models.generateContent(params);
    });

  const controller = new AbortController();
  let timedOut = false;
  const deadlineAt = startedAtMs + config.timeoutMs;
  const timeoutTimer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, config.timeoutMs);

  const retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_BASE_MS;
  const maxInRequestRetryWaitMs =
    options.maxInRequestRetryWaitMs ?? DEFAULT_MAX_IN_REQUEST_RETRY_WAIT_MS;
  const jitterRandomFn = options.jitterRandomFn ?? Math.random;
  const prompt = buildExtractionPrompt(requestText);
  const boundedMaxRetries = Math.min(Math.max(0, config.maxRetries), 2);

  try {
    let lastError: unknown;
    let attemptCount = 0;

    for (let attempt = 0; attempt <= boundedMaxRetries; attempt += 1) {
      const remainingMs = deadlineAt - Date.now();
      if (remainingMs <= 0 || timedOut) {
        throw new GeminiPipelineError(
          504,
          {
            code: "TIMEOUT",
            message:
              "AI analysis timed out before completing within the 25-second limit. Your input has been preserved so you can retry.",
            retryable: true,
          },
          {
            errorCategory: "timeout",
            appErrorCode: "TIMEOUT",
            httpStatus: 504,
            providerHttpStatus: null,
            providerStatus: "DEADLINE_EXCEEDED",
            transportCode: null,
            model: config.model,
            attemptCount,
            elapsedMs: Date.now() - startedAtMs,
            timedOut: true,
            retryable: true,
          }
        );
      }

      attemptCount = attempt + 1;

      let cleanupAbortListener: () => void = () => {};
      try {
        const timeoutPromise = new Promise<never>((_, reject) => {
          const onAbort = () =>
            reject(new DOMException("AI request timed out", "AbortError"));
          if (controller.signal.aborted) {
            onAbort();
            return;
          }
          controller.signal.addEventListener("abort", onAbort, { once: true });
          cleanupAbortListener = () =>
            controller.signal.removeEventListener("abort", onAbort);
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

        return parseAndValidateGeminiResponse(response, {
          model: config.model,
          attemptCount,
          elapsedMs: Date.now() - startedAtMs,
        });
      } catch (error) {
        lastError = error;

        if (error instanceof GeminiPipelineError) {
          throw error;
        }

        const remainingAfterAttempt = deadlineAt - Date.now();
        const plan = evaluateRetryPlan(
          error,
          attempt,
          boundedMaxRetries,
          timedOut,
          remainingAfterAttempt,
          config.timeoutMs,
          retryDelayMs,
          maxInRequestRetryWaitMs,
          jitterRandomFn
        );

        if (!plan.shouldRetry) {
          throw mapProviderError(error, timedOut, {
            model: config.model,
            attemptCount,
            elapsedMs: Date.now() - startedAtMs,
          });
        }

        await sleepWithAbort(plan.waitMs, controller.signal);
      } finally {
        cleanupAbortListener();
      }
    }

    throw mapProviderError(lastError, timedOut, {
      model: config.model,
      attemptCount,
      elapsedMs: Date.now() - startedAtMs,
    });
  } catch (error) {
    if (error instanceof GeminiPipelineError) {
      throw error;
    }

    throw mapProviderError(error, timedOut, {
      model: config.model,
      attemptCount: 1,
      elapsedMs: Date.now() - startedAtMs,
    });
  } finally {
    clearTimeout(timeoutTimer);
  }
}
