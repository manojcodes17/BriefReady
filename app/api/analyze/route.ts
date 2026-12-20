import { NextResponse } from "next/server";
import { getServerAiConfig } from "@/lib/security/config";
import { validateAnalyzeRequestPayload } from "@/lib/validation/input";
import type { AnalysisError } from "@/types/brief";

function errorResponse(status: number, error: AnalysisError) {
  return NextResponse.json({ error }, { status });
}

/**
 * POST /api/analyze
 * Phase 1: Validates incoming payloads deterministically with Zod and returns
 * an explicitly labelled HTTP 501 response instead of fake analysis data.
 * Real Gemini extraction and deterministic verification are scheduled for Phases 3-6.
 */
export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return errorResponse(400, {
      code: "INVALID_INPUT",
      message: "Request body must be valid JSON.",
      retryable: false,
    });
  }

  const config = getServerAiConfig();
  const validation = validateAnalyzeRequestPayload(body, config.maxInputChars);

  if (!validation.ok) {
    return errorResponse(validation.status, validation.error);
  }

  return NextResponse.json(
    {
      error: {
        code: "NOT_IMPLEMENTED",
        message:
          "Live AI analysis is not implemented in Phase 1. Your request passed structural validation; Gemini integration and evidence verification begin in Phase 3.",
        retryable: false,
      } satisfies AnalysisError,
      meta: {
        processingMode: "unimplemented" as const,
        validatedCharacterCount: validation.data.requestText.length,
        configuredModel: config.model,
        aiConfigured: config.hasApiKey,
      },
    },
    { status: 501 }
  );
}
