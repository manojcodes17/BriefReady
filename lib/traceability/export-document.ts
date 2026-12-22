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

  const conditionalReqIds = new Set(
    analysis.requirements
      .filter(
        (req) =>
          req.title.startsWith("Conditional:") ||
          (req.status !== "missing" &&
            Boolean(req.verification?.semanticNote?.toLowerCase().includes("conditional")))
      )
      .map((req) => req.id)
  );

  const conditionalRequirements = editedBrief.scopeOfWork.pendingClientApproval.filter(
    (item) =>
      !item.id.startsWith("edited-scope-") &&
      (item.text.startsWith("Conditional:") ||
        item.linkedRequirementIds.some((id) => conditionalReqIds.has(id)))
  );

  const hasPendingClientApproval =
    editedBrief.scopeOfWork.pendingClientApproval.length > 0 ||
    editedBrief.scopeOfWork.userProposedAdditions.length > 0 ||
    traceability.rows.some((row) => row.pendingApproval);

  const measurableAcceptanceCriteria = traceability.acceptanceCriteria.filter(
    (acc) => acc.status === "confirmed" && acc.origin === "client_stated"
  );
  const missingAcceptanceCriteria = traceability.acceptanceCriteria.filter(
    (acc) => acc.status === "missing" || acc.origin === "missing"
  );
  const pendingConfirmationCriteria = traceability.acceptanceCriteria.filter(
    (acc) => acc.status === "pending_confirmation"
  );

  return {
    schemaVersion: "briefready-export/v1",
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    analysisId: analysis.analysisId,
    projectType: editedBrief.projectType,
    humanReviewNotice: editedBrief.humanReviewNotice,
    rawRequest: analysis.request.rawText,
    overview: editedBrief.overview,
    confirmedRequirements: editedBrief.confirmedRequirements,
    confirmedScope: editedBrief.scopeOfWork.confirmedScope,
    deliverables: analysis.deliverables,
    acceptanceCriteria: traceability.acceptanceCriteria,
    measurableAcceptanceCriteria,
    missingAcceptanceCriteria,
    pendingConfirmationCriteria,
    explicitExclusions: editedBrief.scopeOfWork.explicitExclusions ?? [],
    conditionalRequirements,
    unresolvedDecisions: editedBrief.scopeOfWork.unresolvedDecisions,
    pendingClientApproval: editedBrief.scopeOfWork.pendingClientApproval,
    userProposedAdditions: editedBrief.scopeOfWork.userProposedAdditions,
    userModifications: traceability.changeHistory,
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
