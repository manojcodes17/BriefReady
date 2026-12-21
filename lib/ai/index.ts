import { callGeminiExtraction, type CallGeminiOptions } from "@/lib/ai/client";
import { mapGeminiExtractionToAnalysisResult } from "@/lib/ai/mapper";
import { getServerAiConfig } from "@/lib/security/config";
import type { AnalysisResult } from "@/types/brief";

export {
  callGeminiExtraction,
  extractProviderErrorDetails,
  GeminiPipelineError,
  type AiFailureCategory,
  type CallGeminiOptions,
  type ExtractedProviderError,
  type GenerateContentCallable,
  type SanitizedAiDiagnosticMetadata,
} from "@/lib/ai/client";
export { mapGeminiExtractionToAnalysisResult } from "@/lib/ai/mapper";
export { buildExtractionPrompt, EXTRACTION_SYSTEM_INSTRUCTION } from "@/lib/ai/prompt";
export { GEMINI_EXTRACTION_RESPONSE_SCHEMA } from "@/lib/ai/schema";

/**
 * Orchestrates server-side Gemini extraction and maps untrusted AI candidates
 * cleanly into a Zod-validated Phase 3 AnalysisResult.
 */
export async function analyzeClientRequest(
  requestText: string,
  options: CallGeminiOptions = {}
): Promise<AnalysisResult> {
  const config = options.config ?? getServerAiConfig();
  const rawExtraction = await callGeminiExtraction(requestText, {
    ...options,
    config,
  });

  return mapGeminiExtractionToAnalysisResult(
    requestText,
    rawExtraction,
    config.model
  );
}
