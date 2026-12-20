import { NextResponse } from "next/server";
import { analyzeClientRequest, GeminiPipelineError } from "@/lib/ai";
import {
  getServerAiConfig,
  getServerRateLimitConfig,
} from "@/lib/security/config";
import {
  checkAnalyzeRateLimit,
  extractRateLimitClientKey,
} from "@/lib/security/rate-limit";
import { validateAnalyzeRequestPayload } from "@/lib/validation/input";
import type { AnalysisError } from "@/types/brief";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

function errorResponse(
  status: number,
  error: AnalysisError,
  extraHeaders?: Record<string, string>
) {
  return NextResponse.json(
    { error },
    {
      status,
      headers: {
        ...NO_STORE_HEADERS,
        ...extraHeaders,
      },
    }
  );
}

/**
 * POST /api/analyze
 * Enforces bounded per-instance burst rate limits, raw payload size limits, Zod schema
 * validation on untrusted client text, server-side Gemini extraction, and evidence-backed
 * verification without logging confidential client text or secrets.
 */
export async function POST(request: Request) {
  const config = getServerAiConfig();
  const rateLimitConfig = getServerRateLimitConfig();
  const clientKey = extractRateLimitClientKey(request);
  const rateDecision = checkAnalyzeRateLimit(
    clientKey,
    rateLimitConfig.maxRequests,
    rateLimitConfig.windowMs
  );

  const rateHeaders: Record<string, string> = {
    "X-RateLimit-Limit": String(rateDecision.limit),
    "X-RateLimit-Remaining": String(rateDecision.remaining),
  };

  if (!rateDecision.allowed) {
    return errorResponse(
      429,
      {
        code: "RATE_LIMITED",
        message:
          "Too many analysis requests sent briefly in sequence. Your input has been preserved—please wait a moment and try again.",
        retryable: true,
        retryAfterSeconds: rateDecision.retryAfterSeconds,
      },
      {
        ...rateHeaders,
        "Retry-After": String(rateDecision.retryAfterSeconds),
      }
    );
  }

  const maxRawBodyBytes = Math.max(config.maxInputChars * 4 + 4096, 65_536);
  const declaredContentLength = Number(request.headers.get("content-length"));
  if (
    Number.isFinite(declaredContentLength) &&
    declaredContentLength > maxRawBodyBytes
  ) {
    return errorResponse(
      413,
      {
        code: "INPUT_TOO_LONG",
        message: `Submitted request payload exceeds the allowed size (${config.maxInputChars.toLocaleString("en-US")} characters max).`,
        retryable: false,
      },
      rateHeaders
    );
  }

  let body: unknown;
  try {
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > maxRawBodyBytes) {
      return errorResponse(
        413,
        {
          code: "INPUT_TOO_LONG",
          message: `Submitted request payload exceeds the allowed size (${config.maxInputChars.toLocaleString("en-US")} characters max).`,
          retryable: false,
        },
        rateHeaders
      );
    }
    body = JSON.parse(rawBody);
  } catch {
    return errorResponse(
      400,
      {
        code: "INVALID_INPUT",
        message: "Request body must be valid JSON.",
        retryable: false,
      },
      rateHeaders
    );
  }

  const validation = validateAnalyzeRequestPayload(body, config.maxInputChars);

  if (!validation.ok) {
    return errorResponse(validation.status, validation.error, rateHeaders);
  }

  try {
    const result = await analyzeClientRequest(validation.data.requestText, {
      config,
    });

    return NextResponse.json(
      {
        result,
        meta: {
          processingMode: result.processingMode,
          validatedCharacterCount: validation.data.requestText.length,
          configuredModel: config.model,
          aiConfigured: true,
        },
      },
      {
        status: 200,
        headers: {
          ...NO_STORE_HEADERS,
          ...rateHeaders,
        },
      }
    );
  } catch (error) {
    if (error instanceof GeminiPipelineError) {
      return errorResponse(error.httpStatus, error.analysisError, rateHeaders);
    }

    return errorResponse(
      500,
      {
        code: "INTERNAL_ERROR",
        message:
          "Unexpected server error while analyzing your request. Your input has been preserved so you can retry.",
        retryable: true,
      },
      rateHeaders
    );
  }
}
