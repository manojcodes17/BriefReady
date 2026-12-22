import { buildTraceabilityMatrix } from "@/lib/traceability/engine";
import type { AnalysisResult, ProjectBrief } from "@/types/brief";
import type {
  BriefExportDocument,
  RequirementChangeEntry,
  TraceabilityMatrixResult,
} from "@/types/traceability";

export interface BuildExportDocumentOptions {
  readonly editedBrief?: ProjectBrief | null;
  readonly checklistProgress?: Readonly<Record<string, boolean>>;
  readonly requirementCodeMap?: Readonly<Record<string, string>>;
  readonly nextRequirementNumber?: number;
  readonly changeHistory?: readonly RequirementChangeEntry[];
  readonly hasManualEdits?: boolean;
  readonly traceability?: TraceabilityMatrixResult;
  readonly generatedAt?: string;
}

/**
 * Produces a unified, reusable Phase 13.1 PDF-ready typed snapshot directly from
 * BriefReady's verified brief, scope-lock, and traceability models with zero duplicated schemas.
 */
export function buildBriefExportDocument(
  analysis: AnalysisResult,
  options: BuildExportDocumentOptions = {}
): BriefExportDocument {
  const editedBrief = options.editedBrief ?? analysis.brief;
  const checklistProgress = options.checklistProgress ?? {};

  const traceability =
    options.traceability ??
    buildTraceabilityMatrix(analysis, {
      editedBrief,
      checklistProgress,
      requirementCodeMap: options.requirementCodeMap,
      nextRequirementNumber: options.nextRequirementNumber,
      changeHistory: options.changeHistory,
    });

  const conditionalRequirements = editedBrief.scopeOfWork.pendingClientApproval.filter(
    (item) =>
      item.text.startsWith("Conditional:") ||
      item.sourceType === "ai_suggested" ||
      item.sourceType === "client_stated"
  );

  const hasPendingClientApproval =
    editedBrief.scopeOfWork.pendingClientApproval.length > 0 ||
    editedBrief.scopeOfWork.userProposedAdditions.length > 0 ||
    traceability.rows.some((row) => row.pendingApproval);

  return {
    schemaVersion: "briefready-export/v1",
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    analysisId: analysis.analysisId,
    projectType: editedBrief.projectType,
    humanReviewNotice: editedBrief.humanReviewNotice,
    rawRequest: analysis.request.rawText,
    overview: editedBrief.overview,
    confirmedScope: editedBrief.scopeOfWork.confirmedScope,
    deliverables: analysis.deliverables,
    acceptanceCriteria: traceability.acceptanceCriteria,
    explicitExclusions: editedBrief.scopeOfWork.explicitExclusions ?? [],
    conditionalRequirements,
    unresolvedDecisions: editedBrief.scopeOfWork.unresolvedDecisions,
    pendingClientApproval: editedBrief.scopeOfWork.pendingClientApproval,
    userProposedAdditions: editedBrief.scopeOfWork.userProposedAdditions,
    contradictions: analysis.contradictions,
    questions: analysis.questions,
    readiness: analysis.readiness,
    traceability,
    metadata: {
      totalRequirementsTracked: traceability.rows.length,
      hasPendingClientApproval,
      hasManualEdits: Boolean(options.hasManualEdits),
      deliverableCompletionCount:
        traceability.coverage.deliverableCompletionProgress.count,
    },
  };
}
