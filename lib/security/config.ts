/**
 * Security and runtime configuration constants for BriefReady.
 * Secrets (such as GEMINI_API_KEY) must ONLY be read on the server.
 */

export const MAX_CLIENT_REQUEST_CHARS = 8000;
export const MIN_CLIENT_REQUEST_CHARS = 10;
export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
export const DEFAULT_AI_TIMEOUT_MS = 25_000;

export const PRIVACY_DISCLOSURE =
  "Submitted client requests are kept in temporary browser memory and are not stored in a database. When live AI analysis is enabled, submitted text is processed server-side via Google Gemini.";

export const HUMAN_REVIEW_NOTICE = "Draft — Requires Human Review" as const;

export interface ServerAiConfig {
  readonly hasApiKey: boolean;
  readonly model: string;
  readonly maxInputChars: number;
  readonly timeoutMs: number;
}

/**
 * Reads server-only AI configuration without exposing credentials.
 * Throws if called in a browser environment.
 */
export function getServerAiConfig(): ServerAiConfig {
  if (typeof window !== "undefined") {
    throw new Error("Server AI configuration cannot be accessed from client code.");
  }

  const rawMaxChars = Number(process.env.BRIEFREADY_MAX_INPUT_CHARS);
  const maxInputChars =
    Number.isFinite(rawMaxChars) && rawMaxChars > 0
      ? Math.min(Math.floor(rawMaxChars), 20_000)
      : MAX_CLIENT_REQUEST_CHARS;

  const rawTimeout = Number(process.env.BRIEFREADY_AI_TIMEOUT_MS);
  const timeoutMs =
    Number.isFinite(rawTimeout) && rawTimeout >= 5_000
      ? Math.min(Math.floor(rawTimeout), 60_000)
      : DEFAULT_AI_TIMEOUT_MS;

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const hasApiKey = Boolean(process.env.GEMINI_API_KEY?.trim());

  return {
    hasApiKey,
    model,
    maxInputChars,
    timeoutMs,
  };
}
