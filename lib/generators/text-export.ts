import type {
  AnalysisResult,
  BriefListItem,
  Deliverable,
  ProjectBrief,
} from "@/types/brief";

function formatListItems(items: readonly BriefListItem[], fallback: string): string {
  if (items.length === 0) return `- ${fallback}`;
  return items
    .map((item) => {
      const note = item.note ? ` (${item.note})` : "";
      return `- ${item.text} [${item.sourceType.replace("_", " ")}]${note}`;
    })
    .join("\n");
}

export function formatProjectBriefText(brief: ProjectBrief): string {
  return [
    `# Project Brief (${brief.projectType})`,
    `${brief.humanReviewNotice}`,
    "",
    "## Project Overview",
    brief.overview.value,
    "",
    "## Project Objectives",
    formatListItems(brief.objectives, "To be confirmed."),
    "",
    "## Confirmed Requirements",
    formatListItems(brief.confirmedRequirements, "To be confirmed."),
    "",
    "## Scope of Work — Confirmed Scope",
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
    brief.timeline.value,
    "",
    "## Budget",
    brief.budget.value,
    "",
    "## Technology & Platform",
    brief.technologyAndPlatform.value,
    "",
    "## Hosting & Deployment",
    brief.hostingAndDeployment.value,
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
    brief.revisionExpectations.value,
    "",
    "## Items to be Confirmed",
    formatListItems(brief.itemsToBeConfirmed, "None."),
  ].join("\n");
}

export function formatDeliverablesChecklistText(
  deliverables: readonly Deliverable[],
  progress: Record<string, boolean>
): string {
  if (deliverables.length === 0) {
    return "No confirmed deliverables generated yet.";
  }
  const lines = deliverables.map((item) => {
    const checked = progress[item.id] ?? item.completed;
    return `- [${checked ? "x" : " "}] ${item.title} — ${item.description} (Evidence: "${item.supportingQuote}")`;
  });
  return [
    "# Confirmed Deliverables Checklist",
    "Note: Checked items record user-tracked task progress, not client sign-off.",
    ...lines,
  ].join("\n");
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
  return [
    formatProjectBriefText(editedBrief),
    "",
    "---",
    "",
    formatDeliverablesChecklistText(analysis.deliverables, checklistProgress),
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
