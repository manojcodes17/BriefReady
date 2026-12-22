import type { Deliverable, Requirement } from "@/types/brief";
import type {
  TraceabilityCoverageMetrics,
  TraceabilityOrphanDeliverable,
  TraceabilityRow,
} from "@/types/traceability";

/**
 * Computes transparent numerator/denominator traceability metrics without AI confidence
 * scores, strictly keeping deliverable completion progress separate from client sign-off.
 */
export function computeTraceabilityCoverage(
  requirements: readonly Requirement[],
  rows: readonly TraceabilityRow[],
  deliverables: readonly Deliverable[],
  checklistProgress: Readonly<Record<string, boolean>>,
  orphanDeliverables: readonly TraceabilityOrphanDeliverable[]
): TraceabilityCoverageMetrics {
  const confirmedReqs = requirements.filter((r) => r.status === "confirmed");
  const confirmedWithVerifiedEvidence = confirmedReqs.filter(
    (r) => r.verification.status === "verified" && r.evidence.length > 0
  ).length;

  const activeVerifiedReqIds = new Set(
    rows
      .filter(
        (row) =>
          row.status === "confirmed" &&
          !row.isRemovedFromBrief &&
          row.evidence.length > 0
      )
      .map((row) => row.requirementId)
  );

  const orphanIds = new Set(orphanDeliverables.map((o) => o.id));
  const verifiedLinkedDeliverables = deliverables.filter(
    (del) =>
      !orphanIds.has(del.id) &&
      activeVerifiedReqIds.has(del.supportingRequirementId) &&
      del.supportingQuote.trim().length > 0
  ).length;

  const unverifiedDeliverables = deliverables.length - verifiedLinkedDeliverables;

  const deliverablesWithConfirmedAcceptance = deliverables.filter((del) => {
    if (orphanIds.has(del.id)) return false;
    const ownerRow = rows.find((r) => r.requirementId === del.supportingRequirementId);
    if (!ownerRow || ownerRow.isRemovedFromBrief) return false;
    return ownerRow.acceptanceCriteria.some(
      (acc) => acc.origin === "client_stated" && acc.status === "confirmed"
    );
  }).length;

  const unresolvedRows = rows.filter(
    (row) => row.status === "unclear" || row.status === "missing"
  );
  const unresolvedLinkedToQuestions = unresolvedRows.filter(
    (row) => row.linkedQuestions.length > 0
  ).length;

  const completedDeliverables = deliverables.filter(
    (del) => checklistProgress[del.id] ?? del.completed
  ).length;

  return {
    confirmedWithEvidence: {
      count: confirmedWithVerifiedEvidence,
      total: confirmedReqs.length,
      label: `${confirmedWithVerifiedEvidence} of ${confirmedReqs.length} confirmed requirements backed by source quotes`,
    },
    deliverablesLinkedToVerified: {
      count: verifiedLinkedDeliverables,
      total: deliverables.length,
      label: `${verifiedLinkedDeliverables} of ${deliverables.length} deliverables linked to active verified requirements`,
    },
    deliverablesWithAcceptanceCriteria: {
      count: deliverablesWithConfirmedAcceptance,
      total: deliverables.length,
      label: `${deliverablesWithConfirmedAcceptance} of ${deliverables.length} deliverables covered by client-stated acceptance or measurable criteria`,
    },
    unresolvedWithQuestions: {
      count: unresolvedLinkedToQuestions,
      total: unresolvedRows.length,
      label: `${unresolvedLinkedToQuestions} of ${unresolvedRows.length} unclear or missing items linked to clarification questions`,
    },
    deliverablesWithoutVerifiedSource: {
      count: unverifiedDeliverables,
      total: deliverables.length,
      label: `${unverifiedDeliverables} of ${deliverables.length} deliverables without an active verified source requirement`,
    },
    deliverableCompletionProgress: {
      count: completedDeliverables,
      total: deliverables.length,
      label: `${completedDeliverables} of ${deliverables.length} checklist items checked (user progress only — not client acceptance)`,
    },
  };
}
