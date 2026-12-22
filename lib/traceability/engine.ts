import {
  buildAcceptanceCriteriaRecords,
  matchAcceptanceCriteriaToItem,
} from "@/lib/traceability/acceptance";
import { computeTraceabilityCoverage } from "@/lib/traceability/coverage";
import {
  allocateRequirementCodes,
} from "@/lib/traceability/identifiers";
import {
  findLinkedContradictionsForRequirement,
  mapValidatedQuestionsToRequirements,
  resolveRequirementBriefState,
  validateDeliverableRelationships,
} from "@/lib/traceability/relationships";
import type { AnalysisResult, ProjectBrief } from "@/types/brief";
import type {
  RequirementChangeEntry,
  TraceabilityMatrixResult,
  TraceabilityRow,
} from "@/types/traceability";

export interface BuildTraceabilityOptions {
  readonly editedBrief?: ProjectBrief | null;
  readonly checklistProgress?: Readonly<Record<string, boolean>>;
  readonly requirementCodeMap?: Readonly<Record<string, string>>;
  readonly nextRequirementNumber?: number;
  readonly changeHistory?: readonly RequirementChangeEntry[];
}

/**
 * Deterministically builds the validated Phase 13 traceability matrix without
 * invoking any AI call or fabricating unsupported evidence/relationships.
 */
export function buildTraceabilityMatrix(
  analysis: AnalysisResult,
  options: BuildTraceabilityOptions = {}
): TraceabilityMatrixResult {
  const editedBrief = options.editedBrief ?? analysis.brief;
  const checklistProgress = options.checklistProgress ?? {};
  const changeHistory = options.changeHistory ?? [];

  const { codeMap } = allocateRequirementCodes(
    analysis.requirements,
    editedBrief,
    options.requirementCodeMap ?? {},
    options.nextRequirementNumber ?? 1
  );

  const briefStateByReqId = new Map<
    string,
    ReturnType<typeof resolveRequirementBriefState>
  >();
  const removedReqIds = new Set<string>();
  const editedReqIds = new Map<string, string>();

  for (const req of analysis.requirements) {
    const resolved = resolveRequirementBriefState(
      req,
      analysis.brief,
      editedBrief
    );
    briefStateByReqId.set(req.id, resolved);
    if (resolved.isRemovedFromBrief) {
      removedReqIds.add(req.id);
    } else if (resolved.isEdited && resolved.editedItemText) {
      editedReqIds.set(req.id, resolved.editedItemText);
    }
  }

  const acceptanceCriteria = buildAcceptanceCriteriaRecords(
    analysis.request.rawText,
    analysis.requirements,
    editedBrief,
    codeMap,
    {
      originalBrief: analysis.brief,
      removedReqIds,
      editedReqIds,
    }
  );

  const { deliverablesByReqId, orphanDeliverables } =
    validateDeliverableRelationships(
      analysis.deliverables,
      analysis.requirements,
      removedReqIds,
      checklistProgress,
      codeMap
    );

  const { questionsByReqId, orphanQuestionLinksCount } =
    mapValidatedQuestionsToRequirements(
      analysis.questions,
      analysis.requirements
    );

  const rows: TraceabilityRow[] = [];

  for (const req of analysis.requirements) {
    const requirementCode = codeMap[req.id] ?? req.id;
    const briefState = briefStateByReqId.get(req.id) ?? {
      scopeStatus: "unresolved_decision" as const,
      pendingApproval: req.status === "unclear",
      isEdited: false,
      isRemovedFromBrief: false,
      editedItemText: null,
    };

    const evidence = req.status === "missing" ? [] : [...req.evidence];
    const linkedDeliverables = deliverablesByReqId.get(req.id) ?? [];
    const linkedQuestions = questionsByReqId.get(req.id) ?? [];
    const linkedContradictions = findLinkedContradictionsForRequirement(
      req,
      analysis.contradictions
    );

    const matchedAcceptance = briefState.isRemovedFromBrief
      ? []
      : req.category === "acceptance_criteria"
      ? acceptanceCriteria.filter((acc) => acc.linkedRequirementIds.includes(req.id))
      : matchAcceptanceCriteriaToItem(
          req.title,
          req.description,
          acceptanceCriteria,
          req.id
        );

    const modHistory = changeHistory.filter(
      (entry) => entry.requirementId === req.id
    );

    const missingConfirmedEvidence = req.status === "confirmed" && evidence.length === 0;
    const hasOrphanedDeliverable = linkedDeliverables.some((d) => d.isOrphaned);
    const hasUnsupportedLinks = missingConfirmedEvidence || hasOrphanedDeliverable;

    let unsupportedReason: string | undefined;
    if (missingConfirmedEvidence) {
      unsupportedReason = "Confirmed requirement is missing verified supporting evidence.";
    } else if (hasOrphanedDeliverable) {
      unsupportedReason = briefState.isRemovedFromBrief
        ? "Requirement was removed from draft brief while downstream deliverable remains."
        : "Linked deliverable points to an unconfirmed or unverified source.";
    }

    rows.push({
      requirementId: req.id,
      requirementCode,
      title: req.title,
      description: req.description,
      displayDescription: briefState.editedItemText ?? req.description,
      category: req.category,
      status: req.status,
      sourceType: briefState.isEdited ? "user_edited" : req.sourceType,
      scopeStatus: briefState.scopeStatus,
      pendingApproval: briefState.pendingApproval,
      isEdited: briefState.isEdited,
      isRemovedFromBrief: briefState.isRemovedFromBrief,
      evidence,
      linkedDeliverables,
      acceptanceCriteria: matchedAcceptance,
      linkedQuestions,
      linkedContradictions,
      modificationHistory: modHistory,
      hasUnsupportedLinks,
      ...(unsupportedReason ? { unsupportedReason } : {}),
    });
  }

  // Append active user-proposed additions so newly proposed items receive stable REQ-### trace rows
  for (const addition of editedBrief.scopeOfWork.userProposedAdditions) {
    const requirementCode = codeMap[addition.id] ?? addition.id;
    const modHistory = changeHistory.filter(
      (entry) => entry.requirementId === addition.id
    );
    const matchedAcceptance = acceptanceCriteria.filter((acc) =>
      acc.linkedRequirementIds.includes(addition.id)
    );

    rows.push({
      requirementId: addition.id,
      requirementCode,
      title: "User-proposed scope addition",
      description: addition.text,
      displayDescription: addition.note
        ? `${addition.text} — ${addition.note}`
        : addition.text,
      category: "user_addition",
      status: "user_proposed",
      sourceType: "user_added",
      scopeStatus: "user_proposed_addition",
      pendingApproval: true,
      isEdited: false,
      isRemovedFromBrief: false,
      evidence: [],
      linkedDeliverables: [],
      acceptanceCriteria: matchedAcceptance,
      linkedQuestions: [],
      linkedContradictions: [],
      modificationHistory: modHistory,
      hasUnsupportedLinks: false,
    });
  }

  const coverage = computeTraceabilityCoverage(
    analysis.requirements,
    rows,
    analysis.deliverables,
    checklistProgress,
    orphanDeliverables,
    acceptanceCriteria
  );

  return {
    rows,
    acceptanceCriteria,
    orphanDeliverables,
    orphanQuestionLinksCount,
    coverage,
    changeHistory,
  };
}
