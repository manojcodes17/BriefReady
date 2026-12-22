import type {
  AnalysisResult,
  BriefListItem,
  BriefSectionContent,
  Deliverable,
  ProjectBrief,
} from "@/types/brief";
import type { TraceabilityMatrixResult } from "@/types/traceability";

function formatSourceTag(sourceType: BriefListItem["sourceType"], isEdited: boolean): string {
  if (isEdited || sourceType === "user_edited") {
    return "user edited — awaiting client approval";
  }
  return sourceType.replace("_", " ");
}

function formatSectionAttribution(section: BriefSectionContent): string {
  if (section.isEdited || section.sourceType === "user_edited") {
    return `${section.value} [user edited — awaiting client approval]`;
  }
  return section.value;
}

function formatListItems(items: readonly BriefListItem[], fallback: string): string {
  if (items.length === 0) return `- ${fallback}`;
  return items
    .map((item) => {
      const note = item.note ? ` (${item.note})` : "";
      if (item.isEdited || item.sourceType === "user_edited") {
        return `- ${item.text} [user edited]${note} — Awaiting client approval (not client-confirmed)`;
      }
      return `- ${item.text} [${formatSourceTag(item.sourceType, item.isEdited)}]${note}`;
    })
    .join("\n");
}

export function formatProjectBriefText(brief: ProjectBrief): string {
  const verifiedConfirmed = brief.confirmedRequirements.filter(
    (item) => !item.isEdited && item.sourceType === "client_stated"
  );
  const editedConfirmed = brief.confirmedRequirements.filter(
    (item) => item.isEdited || item.sourceType === "user_edited"
  );

  const confirmedFallback =
    brief.confirmedRequirements.length > 0 && verifiedConfirmed.length === 0
      ? "None remaining unedited (modified versions are listed under User-Edited Requirements Awaiting Client Approval)."
      : "To be confirmed.";

  const editedRequirementsSection =
    editedConfirmed.length > 0
      ? [
          "",
          "## User-Edited Requirements (Awaiting Client Approval — Not Client-Confirmed)",
          ...editedConfirmed.map((item) => {
            const note = item.note ? ` (${item.note})` : "";
            return `- ${item.text} [user edited]${note} — Awaiting client approval (Original verified wording: ${item.originalGeneratedText})`;
          }),
        ]
      : [];

  return [
    `# Project Brief (${brief.projectType})`,
    `${brief.humanReviewNotice}`,
    "",
    "## Project Overview",
    formatSectionAttribution(brief.overview),
    "",
    "## Project Objectives",
    formatListItems(brief.objectives, "To be confirmed."),
    "",
    "## Confirmed Requirements",
    formatListItems(verifiedConfirmed, confirmedFallback),
    ...editedRequirementsSection,
    "",
    "## Scope of Work — Confirmed Scope (Client-Verified Only)",
    formatListItems(brief.scopeOfWork.confirmedScope, "To be confirmed."),
    "",
    "## Scope of Work — Explicit Exclusions / Out of Scope",
    formatListItems(brief.scopeOfWork.explicitExclusions ?? [], "None."),
    "",
    "## Scope of Work — Unresolved Decisions",
    formatListItems(brief.scopeOfWork.unresolvedDecisions, "None."),
    "",
    "## Scope of Work — Pending Client Approval",
    formatListItems(brief.scopeOfWork.pendingClientApproval, "None."),
    "",
    "## Scope of Work — User-Proposed Additions (Not Yet Client-Confirmed)",
    formatListItems(brief.scopeOfWork.userProposedAdditions, "None."),
    "",
    "## Deliverables",
    formatListItems(brief.deliverablesSummary, "To be confirmed."),
    "",
    "## Timeline",
    formatSectionAttribution(brief.timeline),
    "",
    "## Budget",
    formatSectionAttribution(brief.budget),
    "",
    "## Technology & Platform",
    formatSectionAttribution(brief.technologyAndPlatform),
    "",
    "## Hosting & Deployment",
    formatSectionAttribution(brief.hostingAndDeployment),
    "",
    "## Client Responsibilities",
    formatListItems(brief.responsibilities.client, "To be confirmed."),
    "",
    "## Developer Responsibilities",
    formatListItems(brief.responsibilities.developer, "To be confirmed."),
    "",
    "## Acceptance Criteria",
    formatListItems(brief.acceptanceCriteria, "To be confirmed."),
    "",
    "## Revision Expectations",
    formatSectionAttribution(brief.revisionExpectations),
    "",
    "## Items to be Confirmed",
    formatListItems(brief.itemsToBeConfirmed, "None."),
  ].join("\n");
}

export function formatDeliverablesChecklistText(
  deliverables: readonly Deliverable[],
  progress: Record<string, boolean>,
  hasEditedConfirmedRequirements = false
): string {
  if (deliverables.length === 0) {
    return "No confirmed deliverables generated yet.";
  }
  const lines = deliverables.map((item) => {
    const checked = progress[item.id] ?? item.completed;
    return `- [${checked ? "x" : " "}] ${item.title} — ${item.description} (Evidence: "${item.supportingQuote}")`;
  });
  const headerNotes = [
    "# Confirmed Deliverables Checklist",
    "Note: Checked items record user-tracked task progress, not client sign-off.",
  ];
  if (hasEditedConfirmedRequirements) {
    headerNotes.push(
      "Note: Deliverables retain original verified client-stated commitments while user-edited requirement versions remain under Pending Client Approval until confirmed by the client."
    );
  }
  return [...headerNotes, ...lines].join("\n");
}

export function formatClarificationQuestionsText(
  analysis: AnalysisResult
): string {
  if (analysis.questions.length === 0) {
    return "No open clarification questions.";
  }
  const priorityLabel = {
    high: "High — Blocks Work",
    medium: "Medium — Affects Price",
    low: "Low — Can Wait",
  } as const;

  const lines = analysis.questions.map(
    (q, idx) =>
      `${idx + 1}. [${priorityLabel[q.priority]}] ${q.question}\n   Why it matters: ${q.rationale}`
  );
  return ["# Client Clarification Questions", ...lines].join("\n");
}

export function formatAllOutputsText(
  analysis: AnalysisResult,
  editedBrief: ProjectBrief,
  checklistProgress: Record<string, boolean>,
  clientMessageOverride?: string
): string {
  const clientMessage = clientMessageOverride ?? analysis.clientMessage;
  const hasEditedConfirmedRequirements = editedBrief.confirmedRequirements.some(
    (item) => item.isEdited || item.sourceType === "user_edited"
  );
  return [
    formatProjectBriefText(editedBrief),
    "",
    "---",
    "",
    formatDeliverablesChecklistText(
      analysis.deliverables,
      checklistProgress,
      hasEditedConfirmedRequirements
    ),
    "",
    "---",
    "",
    formatClarificationQuestionsText(analysis),
    "",
    "---",
    "",
    "# Client Clarification Message",
    clientMessage,
  ].join("\n");
}

export function formatTraceabilitySummaryText(
  traceability: TraceabilityMatrixResult
): string {
  const { coverage, rows, acceptanceCriteria, changeHistory } = traceability;
  const header = [
    "# Requirement Traceability Summary",
    "Note: Traceability coverage reflects evidence and scope linkage — separate from deliverable progress or client acceptance.",
    "",
    "## Coverage Metrics",
    `- ${coverage.confirmedWithEvidence.label}`,
    `- ${coverage.deliverablesLinkedToVerified.label}`,
    `- ${coverage.deliverablesWithAcceptanceCriteria.label}`,
    `- ${coverage.unresolvedWithQuestions.label}`,
    `- ${coverage.deliverablesWithoutVerifiedSource.label}`,
    `- ${coverage.deliverableCompletionProgress.label}`,
  ];

  const rowLines = rows.map((row) => {
    const quoteSnippet = row.evidence[0]?.quote
      ? `"${row.evidence[0].quote}"`
      : "No client quote";
    const delText =
      row.linkedDeliverables.length > 0
        ? row.linkedDeliverables.map((d) => d.title).join("; ")
        : "None";
    const qText =
      row.linkedQuestions.length > 0
        ? `${row.linkedQuestions.length} question(s)`
        : "None";
    const pendingTag = row.pendingApproval ? " [Pending client approval]" : "";
    return `- ${row.requirementCode} [${row.status} · ${row.scopeStatus}] ${row.title}${pendingTag} | Evidence: ${quoteSnippet} | Deliverables: ${delText} | Questions: ${qText}`;
  });

  const accLines =
    acceptanceCriteria.length > 0
      ? [
          "",
          "## Acceptance Criteria Origins",
          ...acceptanceCriteria.map(
            (a) => `- [${a.origin} · ${a.status}] ${a.text}`
          ),
        ]
      : [];

  const chgLines =
    changeHistory.length > 0
      ? [
          "",
          "## Session Change History",
          ...changeHistory.map(
            (c) =>
              `- ${c.requirementCode} (${c.modificationType}): "${c.originalValue}" -> "${c.modifiedValue}" [${c.pendingApproval ? "Pending client approval" : "Restored to client wording"}]`
          ),
        ]
      : [];

  return [...header, "", "## Traceability Rows", ...rowLines, ...accLines, ...chgLines].join(
    "\n"
  );
}
