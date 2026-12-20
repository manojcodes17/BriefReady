import { NextResponse } from "next/server";
import { analyzeClientRequest, GeminiPipelineError } from "@/lib/ai";
import { getServerAiConfig } from "@/lib/security/config";
import { validateAnalyzeRequestPayload } from "@/lib/validation/input";
import type { AnalysisError } from "@/types/brief";

function errorResponse(status: number, error: AnalysisError) {
  return NextResponse.json({ error }, { status });
}

/**
 * POST /api/analyze
 * Validates untrusted client requests with Zod, executes server-side Gemini structured
 * extraction, enforces timeout/error safety, and returns unverified Phase 3 candidates
 * that pass runtime AnalysisResultSchema invariants without entering confirmed deliverables.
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
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof GeminiPipelineError) {
      return errorResponse(error.httpStatus, error.analysisError);
    }

    return errorResponse(500, {
      code: "INTERNAL_ERROR",
      message:
        "Unexpected server error while analyzing your request. Your input has been preserved so you can retry.",
      retryable: true,
    });
  }
}
