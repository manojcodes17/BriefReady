/**
 * Security and runtime configuration constants for BriefReady.
 * Secrets (such as GEMINI_API_KEY) must ONLY be read on the server.
 */

export const MAX_CLIENT_REQUEST_CHARS = 8000;
export const MIN_CLIENT_REQUEST_CHARS = 10;
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_AI_TIMEOUT_MS = 25_000;
export const DEFAULT_AI_MAX_RETRIES = 2;
export const DEFAULT_RATE_LIMIT_MAX_REQUESTS = 30;
export const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;

export const PRIVACY_DISCLOSURE =
  "Submitted client requests stay in temporary browser memory with no database storage, and are processed server-side via Google Gemini (a third-party AI provider). Avoid pasting unnecessary personal secrets or credentials.";

export const HUMAN_REVIEW_NOTICE = "Draft — Requires Human Review" as const;

export interface ServerAiConfig {
  readonly hasApiKey: boolean;
  readonly model: string;
  readonly maxInputChars: number;
  readonly timeoutMs: number;
  readonly maxRetries: number;
}

export interface ServerRateLimitConfig {
  readonly maxRequests: number;
  readonly windowMs: number;
}

/**
 * Reads the Google Gemini API key strictly on the server.
 * Separate from ServerAiConfig so secrets never appear in meta/config payloads.
 */
export function getGeminiApiKey(): string | null {
  if (typeof window !== "undefined") {
    throw new Error("Gemini API credentials cannot be accessed from client code.");
  }

  const raw = process.env.GEMINI_API_KEY?.trim();
  if (!raw || raw === "your_gemini_api_key_here") {
    return null;
  }

  return raw;
}

function parseOptionalIntEnv(raw: string | undefined): number | null {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? Math.floor(parsed) : null;
}

/**
 * Reads server-only AI configuration without exposing credentials.
 * Throws if called in a browser environment.
 */
export function getServerAiConfig(): ServerAiConfig {
  if (typeof window !== "undefined") {
    throw new Error("Server AI configuration cannot be accessed from client code.");
  }

  const rawMaxChars = parseOptionalIntEnv(process.env.BRIEFREADY_MAX_INPUT_CHARS);
  const maxInputChars =
    rawMaxChars !== null && rawMaxChars > 0
      ? Math.min(rawMaxChars, 20_000)
      : MAX_CLIENT_REQUEST_CHARS;

  const rawTimeout = parseOptionalIntEnv(process.env.BRIEFREADY_AI_TIMEOUT_MS);
  const timeoutMs =
    rawTimeout !== null && rawTimeout >= 5_000
      ? Math.min(rawTimeout, DEFAULT_AI_TIMEOUT_MS)
      : DEFAULT_AI_TIMEOUT_MS;

  const rawRetries = parseOptionalIntEnv(process.env.BRIEFREADY_AI_MAX_RETRIES);
  const maxRetries =
    rawRetries !== null && rawRetries >= 0
      ? Math.min(rawRetries, 2)
      : DEFAULT_AI_MAX_RETRIES;

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const hasApiKey = Boolean(getGeminiApiKey());

  return {
    hasApiKey,
    model,
    maxInputChars,
    timeoutMs,
    maxRetries,
  };
}

/**
 * Reads bounded server-side rate-limit settings for POST /api/analyze.
 */
export function getServerRateLimitConfig(): ServerRateLimitConfig {
  if (typeof window !== "undefined") {
    throw new Error("Server rate-limit configuration cannot be accessed from client code.");
  }

  const rawRateMax = parseOptionalIntEnv(process.env.BRIEFREADY_RATE_LIMIT_MAX_REQUESTS);
  const maxRequests =
    rawRateMax !== null && rawRateMax >= 1
      ? Math.min(rawRateMax, 300)
      : DEFAULT_RATE_LIMIT_MAX_REQUESTS;

  const rawRateWindow = parseOptionalIntEnv(process.env.BRIEFREADY_RATE_LIMIT_WINDOW_MS);
  const windowMs =
    rawRateWindow !== null && rawRateWindow >= 1_000
      ? Math.min(rawRateWindow, 3_600_000)
      : DEFAULT_RATE_LIMIT_WINDOW_MS;

  return {
    maxRequests,
    windowMs,
  };
}
