import {
  MAX_CLIENT_REQUEST_CHARS,
  MIN_CLIENT_REQUEST_CHARS,
} from "@/lib/security/config";
import { AnalyzeRequestBodySchema } from "@/lib/validation/schemas";
import type { AnalysisError, AnalyzeRequestBody } from "@/types/brief";

export type RequestValidationOutcome =
  | { ok: true; data: AnalyzeRequestBody }
  | { ok: false; status: number; error: AnalysisError };

/**
 * Validates raw analyze request payloads deterministically on both client and server.
 * Note: preserves the raw request text verbatim (without modifying internal characters)
 * when valid so character offsets match the original client message.
 */
export function validateAnalyzeRequestPayload(
  payload: unknown,
  maxChars: number = MAX_CLIENT_REQUEST_CHARS
): RequestValidationOutcome {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return {
      ok: false,
      status: 400,
      error: {
        code: "INVALID_INPUT",
        message: "Request body must be a JSON object with a requestText field.",
        retryable: false,
      },
    };
  }

  const candidate = payload as Record<string, unknown>;
  const rawText = candidate.requestText;

  if (typeof rawText !== "string") {
    return {
      ok: false,
      status: 400,
      error: {
        code: "INVALID_INPUT",
        message: "requestText must be a string.",
        retryable: false,
      },
    };
  }

  if (rawText.trim().length === 0) {
    return {
      ok: false,
      status: 400,
      error: {
        code: "EMPTY_INPUT",
        message: "Please paste a client project request before starting analysis.",
        retryable: false,
      },
    };
  }

  if (rawText.length > maxChars) {
    return {
      ok: false,
      status: 413,
      error: {
        code: "INPUT_TOO_LONG",
        message: `Client request is ${rawText.length.toLocaleString("en-US")} characters, exceeding the ${maxChars.toLocaleString("en-US")} character limit.`,
        retryable: false,
      },
    };
  }

  if (rawText.trim().length < MIN_CLIENT_REQUEST_CHARS) {
    return {
      ok: false,
      status: 400,
      error: {
        code: "INVALID_INPUT",
        message: `Please provide at least ${MIN_CLIENT_REQUEST_CHARS} characters of project context so BriefReady can evaluate requirements safely.`,
        retryable: false,
      },
    };
  }

  const parsed = AnalyzeRequestBodySchema.safeParse(payload);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      ok: false,
      status: 400,
      error: {
        code: "INVALID_INPUT",
        message: firstIssue?.message ?? "Invalid request payload.",
        retryable: false,
      },
    };
  }

  return {
    ok: true,
    data: parsed.data,
  };
}
