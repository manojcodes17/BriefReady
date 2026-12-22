import { getContradictionDomain } from "@/lib/ambiguity/domain";
import type {
  BriefListItem,
  ClarificationQuestion,
  ContradictionFlag,
  Deliverable,
  EvidenceQuote,
  ProjectBrief,
  Requirement,
} from "@/types/brief";
import type {
  LinkedContradictionRef,
  LinkedDeliverableRef,
  LinkedQuestionRef,
  RequirementScopeState,
  TraceabilityOrphanDeliverable,
} from "@/types/traceability";

const LINK_STOP_WORDS = new Set([
  "what",
  "which",
  "when",
  "where",
  "who",
  "will",
  "would",
  "should",
  "could",
  "can",
  "are",
  "is",
  "the",
  "for",
  "and",
  "with",
  "that",
  "this",
  "from",
  "into",
  "your",
  "our",
  "clarify",
  "confirm",
  "needed",
  "required",
  "require",
  "project",
  "website",
  "application",
  "system",
  "include",
  "included",
]);

function normalizeLinkTokens(text: string): Set<string> {
  const tokens = new Set<string>();
  const raw = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  for (const tok of raw) {
    if (tok.length < 3 || LINK_STOP_WORDS.has(tok)) continue;
    tokens.add(tok.endsWith("s") && tok.length > 4 ? tok.slice(0, -1) : tok);
  }
  return tokens;
}

function spansOverlap(a: EvidenceQuote, b: EvidenceQuote): boolean {
  return a.startOffset < b.endOffset && a.endOffset > b.startOffset;
}

/**
 * Validates whether a clarification question is genuinely related to a requirement
 * rather than being spuriously coupled solely through a broad `functional` category.
 */
export function isValidatedQuestionLink(
  question: ClarificationQuestion,
  req: Requirement
): boolean {
  if (!question.relatedRequirementIds.includes(req.id)) {
    return false;
  }

  const qTokens = normalizeLinkTokens(`${question.question} ${question.rationale}`);
  const rTokens = normalizeLinkTokens(`${req.title} ${req.description}`);
  let overlap = 0;
  for (const tok of qTokens) {
    if (rTokens.has(tok)) overlap += 1;
  }

  if (req.status === "missing") {
    return question.category === req.category || overlap >= 1;
  }

  if (req.status === "unclear") {
    return (
      question.category === req.category ||
      overlap >= 1 ||
      (req.title.startsWith("Explicit exclusion:") &&
        /payment|exclud/i.test(question.question) &&
        /payment/i.test(req.title))
    );
  }

  // Confirmed requirement: link only when question refines its specific missing details (e.g., page names) or strongly shares concepts
  if (question.category === "pages_screens" && req.category === "pages_screens") {
    return true;
  }

  return overlap >= 2;
}

export function findLinkedContradictionsForRequirement(
  req: Requirement,
  contradictions: readonly ContradictionFlag[]
): LinkedContradictionRef[] {
  const refs: LinkedContradictionRef[] = [];

  for (const conflict of contradictions) {
    const domain = getContradictionDomain(conflict);
    const directStatementMatch = conflict.statements.some(
      (st) => st.requirementId === req.id
    );

    const categoryMatchesDomain =
      (domain === "deadline" && req.category === "deadline") ||
      (domain === "budget" && req.category === "budget") ||
      (domain === "project_type" &&
        (req.category === "project_type" || req.category === "objective")) ||
      (domain === "feature" &&
        req.category !== "deadline" &&
        req.category !== "budget");

    const quoteOverlapsStatement =
      req.status !== "missing" &&
      req.evidence.some((ev) =>
        conflict.statements.some((st) => spansOverlap(ev, st.evidence))
      );

    if (directStatementMatch || (categoryMatchesDomain && quoteOverlapsStatement)) {
      refs.push({
        id: conflict.id,
        summary: conflict.summary,
        quotes: conflict.statements.map((st) => st.evidence),
      });
    }
  }

  return refs;
}

export function resolveRequirementBriefState(
  req: Requirement,
  originalBrief: ProjectBrief,
  editedBrief: ProjectBrief
): {
  scopeStatus: RequirementScopeState;
  pendingApproval: boolean;
  isEdited: boolean;
  isRemovedFromBrief: boolean;
  editedItemText: string | null;
} {
  const matchesId = (item: BriefListItem) => item.linkedRequirementIds.includes(req.id);

  const originalConfirmedItem = originalBrief.confirmedRequirements.find(matchesId);
  const currentConfirmedItem = editedBrief.confirmedRequirements.find(matchesId);
  const inConfirmedScope = editedBrief.scopeOfWork.confirmedScope.some(matchesId);
  const inExclusions = (editedBrief.scopeOfWork.explicitExclusions ?? []).some(matchesId);
  const inPendingApproval = editedBrief.scopeOfWork.pendingClientApproval.some(matchesId);
  const inUnresolved = editedBrief.scopeOfWork.unresolvedDecisions.some(matchesId);
  const inAcceptance = editedBrief.acceptanceCriteria.find(matchesId);

  const isEditedConfirmed = Boolean(
    currentConfirmedItem &&
      (currentConfirmedItem.isEdited || currentConfirmedItem.sourceType === "user_edited")
  );
  const isEditedAcceptance = Boolean(
    inAcceptance &&
      (inAcceptance.isEdited || inAcceptance.sourceType === "user_edited")
  );
  const isEdited = isEditedConfirmed || isEditedAcceptance;

  const isRemovedFromBrief = Boolean(
    originalConfirmedItem && !currentConfirmedItem && req.status === "confirmed"
  );

  if (isRemovedFromBrief) {
    return {
      scopeStatus: "removed_from_draft",
      pendingApproval: true,
      isEdited: false,
      isRemovedFromBrief: true,
      editedItemText: null,
    };
  }

  if (isEditedConfirmed || inPendingApproval || isEditedAcceptance) {
    return {
      scopeStatus: "pending_client_approval",
      pendingApproval: true,
      isEdited,
      isRemovedFromBrief: false,
      editedItemText:
        currentConfirmedItem?.text ?? inAcceptance?.text ?? null,
    };
  }

  if (inExclusions || req.title.startsWith("Explicit exclusion:")) {
    return {
      scopeStatus: "explicit_exclusion",
      pendingApproval: false,
      isEdited: false,
      isRemovedFromBrief: false,
      editedItemText: null,
    };
  }

  if (inConfirmedScope || (req.status === "confirmed" && req.verification.status === "verified")) {
    return {
      scopeStatus: "confirmed_scope",
      pendingApproval: false,
      isEdited: false,
      isRemovedFromBrief: false,
      editedItemText: currentConfirmedItem?.text ?? inAcceptance?.text ?? null,
    };
  }

  if (inUnresolved || req.status === "missing") {
    return {
      scopeStatus: "unresolved_decision",
      pendingApproval: false,
      isEdited: false,
      isRemovedFromBrief: false,
      editedItemText: null,
    };
  }

  return {
    scopeStatus: "pending_client_approval",
    pendingApproval: true,
    isEdited: false,
    isRemovedFromBrief: false,
    editedItemText: null,
  };
}

export function validateDeliverableRelationships(
  deliverables: readonly Deliverable[],
  requirements: readonly Requirement[],
  removedReqIds: ReadonlySet<string>,
  checklistProgress: Readonly<Record<string, boolean>>,
  codeMap: Readonly<Record<string, string>>
): {
  deliverablesByReqId: Map<string, LinkedDeliverableRef[]>;
  orphanDeliverables: TraceabilityOrphanDeliverable[];
} {
  const reqById = new Map(requirements.map((r) => [r.id, r]));
  const deliverablesByReqId = new Map<string, LinkedDeliverableRef[]>();
  const orphanDeliverables: TraceabilityOrphanDeliverable[] = [];

  for (const del of deliverables) {
    const req = reqById.get(del.supportingRequirementId);
    const reqCode = codeMap[del.supportingRequirementId] ?? del.supportingRequirementId;
    const completed = checklistProgress[del.id] ?? del.completed;

    let orphanReason: string | null = null;
    if (!req) {
      orphanReason = `Supporting requirement "${del.supportingRequirementId}" does not exist in extracted requirements.`;
    } else if (removedReqIds.has(req.id)) {
      orphanReason = `Supporting verified requirement (${reqCode}) was removed from the draft brief.`;
    } else if (req.status !== "confirmed" || req.verification.status !== "verified") {
      orphanReason = `Supporting requirement (${reqCode}) is classified as "${req.status}" rather than verified confirmed.`;
    } else if (del.supportingQuote.trim().length === 0 || req.evidence.length === 0) {
      orphanReason = `Deliverable lacks an exact verified client quotation linking back to ${reqCode}.`;
    }

    const isOrphaned = orphanReason !== null;
    if (isOrphaned && orphanReason) {
      orphanDeliverables.push({
        id: del.id,
        title: del.title,
        supportingRequirementId: del.supportingRequirementId,
        supportingQuote: del.supportingQuote,
        reason: orphanReason,
      });
    }

    if (req) {
      const existing = deliverablesByReqId.get(req.id) ?? [];
      existing.push({
        id: del.id,
        title: del.title,
        completed,
        hasVerifiedSource: !isOrphaned,
        isOrphaned,
        supportingQuote: del.supportingQuote,
      });
      deliverablesByReqId.set(req.id, existing);
    }
  }

  return { deliverablesByReqId, orphanDeliverables };
}

export function mapValidatedQuestionsToRequirements(
  questions: readonly ClarificationQuestion[],
  requirements: readonly Requirement[]
): {
  questionsByReqId: Map<string, LinkedQuestionRef[]>;
  orphanQuestionLinksCount: number;
} {
  const reqById = new Map(requirements.map((r) => [r.id, r]));
  const questionsByReqId = new Map<string, LinkedQuestionRef[]>();
  let orphanQuestionLinksCount = 0;

  for (const question of questions) {
    for (const reqId of question.relatedRequirementIds) {
      const req = reqById.get(reqId);
      if (!req) {
        orphanQuestionLinksCount += 1;
        continue;
      }

      if (!isValidatedQuestionLink(question, req)) {
        continue;
      }

      const existing = questionsByReqId.get(req.id) ?? [];
      if (!existing.some((q) => q.id === question.id)) {
        existing.push({
          id: question.id,
          priority: question.priority,
          question: question.question,
        });
        questionsByReqId.set(req.id, existing);
      }
    }
  }

  return { questionsByReqId, orphanQuestionLinksCount };
}
