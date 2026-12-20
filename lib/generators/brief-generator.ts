import { extractReleaseScopeLimitation } from "@/lib/evidence";
import { HUMAN_REVIEW_NOTICE } from "@/lib/security/config";
import type {
  AmbiguityFlag,
  BriefListItem,
  BriefSectionContent,
  ConfirmedRequirement,
  ContradictionFlag,
  Deliverable,
  ProjectBrief,
  Requirement,
  RequirementCategory,
  SourceType,
} from "@/types/brief";

const DELIVERABLE_ELIGIBLE_CATEGORIES = new Set<RequirementCategory>([
  "pages_screens",
  "functional",
  "non_functional",
  "deliverable",
  "technical",
  "design",
  "developer_responsibility",
]);

const SCOPE_ELIGIBLE_CATEGORIES = new Set<RequirementCategory>([
  "project_type",
  "objective",
  "pages_screens",
  "functional",
  "non_functional",
  "deliverable",
  "technical",
  "design",
]);

const SUBJECTIVE_TOKEN_PATTERNS: readonly RegExp[] = [
  /\b(?:modern|clean|minimal(?:ist)?|simple|professional|sleek|user[- ]friendly|easy[- ]to[- ]use|intuitive|blazing[- ]fast|high[- ]performance|fast|quick|highly[- ]secure|secure|scalable|enterprise[- ]scale|affordable|budget[- ]friendly|cost[- ]effective|low[- ]cost|high[- ]quality|world[- ]class|top[- ]notch|asap|urgently?)\b/gi,
];

function stripSubjectiveAttributes(
  text: string,
  ambiguities: readonly AmbiguityFlag[]
): string {
  let sanitized = text;
  for (const amb of ambiguities) {
    const escaped = amb.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    sanitized = sanitized.replace(new RegExp(`\\b${escaped}\\b`, "gi"), "");
  }
  for (const re of SUBJECTIVE_TOKEN_PATTERNS) {
    sanitized = sanitized.replace(re, "");
  }
  return sanitized
    .replace(/\(\s*\)/g, "")
    .replace(/,\s*,+/g, ",")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(
      /\b(a|an|the)\s+(?=(?:website|site|web\s+app|portal|design|interface)\b)/gi,
      "$1 "
    )
    .replace(/\s{2,}/g, " ")
    .trim();
}

function formatEvidenceQuoteList(
  evidence: readonly { quote: string }[]
): string {
  return evidence.map((ev) => `"${ev.quote}"`).join(", ");
}

function toBriefItem(
  id: string,
  text: string,
  linkedRequirementIds: string[] = [],
  sourceType: SourceType = "ai_suggested"
): BriefListItem {
  return {
    id,
    text,
    originalGeneratedText: text,
    sourceType,
    isEdited: false,
    linkedRequirementIds,
  };
}

function extractDistinctCurrencyNumbers(text: string): string[] {
  const matches = text.match(
    /(?:₹|\$|€|£|\binr\b|\busd\b|\beur\b)\s*[\d,]+|\b[\d,]+\s*(?:inr|usd|eur|rupees?|dollars?)\b/gi
  );
  if (!matches) return [];
  return Array.from(
    new Set(matches.map((m) => m.replace(/[^\d]/g, "")).filter(Boolean))
  );
}

function hasCategoryConflict(
  categories: readonly RequirementCategory[],
  confirmed: readonly ConfirmedRequirement[],
  contradictions: readonly ContradictionFlag[]
): boolean {
  if (
    categories.includes("budget") &&
    confirmed.length > 1
  ) {
    const distinctAmounts = extractDistinctCurrencyNumbers(
      confirmed.map((c) => `${c.description} ${c.evidence[0].quote}`).join(" ")
    );
    if (distinctAmounts.length > 1) {
      return true;
    }
  }

  return contradictions.some((conflict) => {
    const conflictText = `${conflict.summary} ${conflict.explanation}`;
    if (
      categories.includes("deadline") &&
      /\b(?:deadline|timeline|date|day|week|month|delivery|schedule)\b/i.test(
        conflictText
      )
    ) {
      return true;
    }
    if (
      categories.includes("budget") &&
      /\b(?:budget|cost|fee|price|spend|₹|\$|inr|usd|eur)\b/i.test(conflictText)
    ) {
      return true;
    }
    return conflict.statements.some((st) =>
      confirmed.some((req) =>
        req.evidence.some(
          (ev) =>
            ev.startOffset < st.evidence.endOffset &&
            ev.endOffset > st.evidence.startOffset
        )
      )
    );
  });
}

function buildConfirmedSection(
  categories: readonly RequirementCategory[],
  requirements: readonly Requirement[],
  contradictions: readonly ContradictionFlag[],
  ambiguities: readonly AmbiguityFlag[],
  defaultFallbackText: string,
  conflictFallbackText: string
): BriefSectionContent {
  const confirmed = requirements.filter(
    (req): req is ConfirmedRequirement =>
      req.status === "confirmed" &&
      req.verification.status === "verified" &&
      categories.includes(req.category)
  );

  const hasOpenGaps = requirements.some(
    (req) =>
      categories.includes(req.category) &&
      req.status !== "confirmed" &&
      !(
        req.status === "unclear" &&
        req.title.startsWith("Explicit exclusion:") &&
        req.verification.status === "verified"
      )
  );

  const hasConflictInCategory = hasCategoryConflict(
    categories,
    confirmed,
    contradictions
  );

  const hasOverlappingAmbiguity = confirmed.some((req) =>
    ambiguities.some((amb) =>
      req.evidence.some(
        (ev) =>
          ev.startOffset < amb.evidence.endOffset &&
          ev.endOffset > amb.evidence.startOffset
      )
    )
  );

  if (hasConflictInCategory) {
    return {
      value: conflictFallbackText,
      originalGeneratedValue: conflictFallbackText,
      sourceType: "ai_suggested",
      isEdited: false,
      linkedRequirementIds: requirements
        .filter((req) => categories.includes(req.category))
        .map((r) => r.id),
    };
  }

  if (
    confirmed.length > 0 &&
    !hasOpenGaps &&
    !hasOverlappingAmbiguity
  ) {
    const value = confirmed
      .map((req) => {
        const quoteText = formatEvidenceQuoteList(req.evidence);
        const label = req.evidence.length > 1 ? "Source quotes" : "Source quote";
        return `${req.description} (${label}: ${quoteText})`;
      })
      .join(" ");
    return {
      value,
      originalGeneratedValue: value,
      sourceType: "client_stated",
      isEdited: false,
      linkedRequirementIds: confirmed.map((r) => r.id),
    };
  }

  return {
    value: defaultFallbackText,
    originalGeneratedValue: defaultFallbackText,
    sourceType: "ai_suggested",
    isEdited: false,
    linkedRequirementIds: requirements
      .filter((req) => categories.includes(req.category))
      .map((r) => r.id),
  };
}

function buildVerifiedProjectOverview(
  projectType: string,
  confirmedReqs: readonly ConfirmedRequirement[],
  explicitExclusionReqs: readonly Requirement[],
  pendingUnclearReqs: readonly Requirement[],
  missingReqs: readonly Requirement[],
  ambiguities: readonly AmbiguityFlag[],
  contradictions: readonly ContradictionFlag[],
  budgetSettled: boolean,
  timelineSettled: boolean
): { value: string; sourceType: SourceType } {
  if (confirmedReqs.length === 0) {
    return {
      value:
        "To be confirmed. No client requirements have passed deterministic verification yet; clarify subjective expectations, conflicts, and open questions before committing scope.",
      sourceType: "ai_suggested",
    };
  }

  const scopeItems = confirmedReqs.filter((r) =>
    [
      "pages_screens",
      "functional",
      "non_functional",
      "technical",
      "deliverable",
      "design",
    ].includes(r.category)
  );
  const budgetItems = budgetSettled
    ? confirmedReqs.filter((r) => r.category === "budget")
    : [];
  const deadlineItems = timelineSettled
    ? confirmedReqs.filter((r) => r.category === "deadline")
    : [];

  const clauses: string[] = [];

  if (scopeItems.length > 0) {
    const summaryParts = scopeItems.map((req) => {
      const cleanedDesc = stripSubjectiveAttributes(req.description, ambiguities)
        .replace(/[.]+$/, "")
        .trim();
      if (cleanedDesc.length >= 6) {
        return cleanedDesc;
      }
      const cleanedTitle = stripSubjectiveAttributes(req.title, ambiguities).trim();
      return cleanedTitle || req.evidence[0].quote;
    });
    clauses.push(`Verified ${projectType.toLowerCase()} scope: ${summaryParts.join("; ")}.`);
  } else {
    const primaryType = confirmedReqs[0];
    const cleanedTitle = primaryType
      ? stripSubjectiveAttributes(primaryType.title, ambiguities)
      : projectType;
    clauses.push(`Verified ${projectType.toLowerCase()} focus: ${cleanedTitle}.`);
  }

  if (budgetItems.length > 0) {
    const budgetQuotes = budgetItems
      .map((b) => formatEvidenceQuoteList(b.evidence))
      .join(", ");
    clauses.push(`Verified budget: ${budgetQuotes}.`);
  }

  if (deadlineItems.length > 0) {
    const deadlineText = deadlineItems
      .map((d) => formatEvidenceQuoteList(d.evidence))
      .join(", ");
    clauses.push(`Verified schedule commitments: ${deadlineText}.`);
  }

  if (explicitExclusionReqs.length > 0) {
    const exclParts = explicitExclusionReqs.map((req) => {
      const cleanName = req.title.replace(/^Explicit exclusion:\s*/i, "");
      const quote = req.status !== "missing" ? req.evidence[0]?.quote ?? "" : "";
      const releaseLimit = extractReleaseScopeLimitation(
        `${req.clarificationReason} ${quote}`
      );
      return releaseLimit
        ? `${cleanName} (excluded ${releaseLimit})`
        : cleanName;
    });
    clauses.push(`Explicit exclusions: ${exclParts.join("; ")}.`);
  }

  const hasOpenClarifications =
    ambiguities.length > 0 ||
    contradictions.length > 0 ||
    pendingUnclearReqs.length > 0 ||
    missingReqs.length > 0;

  if (hasOpenClarifications) {
    clauses.push(
      "Subjective wording, conditional enhancements, and unanswered decisions require client clarification under Items to be Confirmed before locking final scope."
    );
  }

  return {
    value: clauses.join(" "),
    sourceType: "client_stated",
  };
}

/**
 * Deterministically builds `ProjectBrief` and `Deliverable[]` strictly from verified
 * `ConfirmedRequirement` records while isolating conflicting budgets/deadlines,
 * conditional requests, missing items, ambiguities, and release-limited exclusions.
 */
export function generateDeterministicBriefAndDeliverables(
  projectType: string,
  requirements: readonly Requirement[],
  ambiguities: readonly AmbiguityFlag[],
  contradictions: readonly ContradictionFlag[]
): { brief: ProjectBrief; deliverables: Deliverable[] } {
  const confirmedReqs = requirements.filter(
    (req): req is ConfirmedRequirement =>
      req.status === "confirmed" && req.verification.status === "verified"
  );
  const unclearReqs = requirements.filter((req) => req.status === "unclear");
  const missingReqs = requirements.filter((req) => req.status === "missing");

  const unconfirmedSectionNote =
    "To be confirmed. Review Evidence & Questions before treating any figure or expectation as settled scope.";

  const timeline = buildConfirmedSection(
    ["deadline"],
    requirements,
    contradictions,
    ambiguities,
    unconfirmedSectionNote,
    "To be confirmed. Potential timeline conflict detected — confirm final milestone and launch dates before locking schedule."
  );

  const budget = buildConfirmedSection(
    ["budget"],
    requirements,
    contradictions,
    ambiguities,
    unconfirmedSectionNote,
    "To be confirmed. Potential budget conflict detected — clarify agreed budget ceiling before locking commercial terms."
  );

  const timelineSettled = timeline.sourceType === "client_stated";
  const budgetSettled = budget.sourceType === "client_stated";

  const verifiedBriefConfirmedReqs = confirmedReqs.filter((req) => {
    if (req.category === "budget" && !budgetSettled) return false;
    if (req.category === "deadline" && !timelineSettled) return false;
    return true;
  });

  const deliverables: Deliverable[] = verifiedBriefConfirmedReqs
    .filter((req) => DELIVERABLE_ELIGIBLE_CATEGORIES.has(req.category))
    .map((req, idx) => ({
      id: `del-${idx + 1}`,
      title: req.title,
      description: req.description,
      supportingRequirementId: req.id,
      supportingQuote: req.evidence[0].quote,
      sourceType: "client_stated" as const,
      completed: false,
    }));

  const confirmedRequirementItems: BriefListItem[] = verifiedBriefConfirmedReqs.map(
    (req, idx) =>
      toBriefItem(
        `conf-req-${idx + 1}`,
        `${req.title}: ${req.description} (Source quote: "${req.evidence[0].quote}")`,
        [req.id],
        "client_stated"
      )
  );

  const confirmedScopeItems: BriefListItem[] = verifiedBriefConfirmedReqs
    .filter((req) => SCOPE_ELIGIBLE_CATEGORIES.has(req.category))
    .map((req, idx) =>
      toBriefItem(
        `scope-${idx + 1}`,
        `${req.title} — ${req.description}`,
        [req.id],
        "client_stated"
      )
    );

  const deliverablesSummaryItems: BriefListItem[] = deliverables.map(
    (del, idx) =>
      toBriefItem(
        `del-summary-${idx + 1}`,
        `${del.title} — ${del.description}`,
        [del.supportingRequirementId],
        "client_stated"
      )
  );

  const objectiveItems: BriefListItem[] = verifiedBriefConfirmedReqs
    .filter(
      (req) => req.category === "objective" || req.category === "project_type"
    )
    .map((req, idx) =>
      toBriefItem(
        `obj-${idx + 1}`,
        `${req.title}: ${req.description}`,
        [req.id],
        "client_stated"
      )
    );

  const clientRespItems: BriefListItem[] = verifiedBriefConfirmedReqs
    .filter(
      (req) =>
        req.category === "client_responsibility" ||
        req.category === "content_ownership"
    )
    .map((req, idx) =>
      toBriefItem(
        `client-resp-${idx + 1}`,
        `${req.title}: ${req.description}`,
        [req.id],
        "client_stated"
      )
    );

  const devRespItems: BriefListItem[] = verifiedBriefConfirmedReqs
    .filter((req) => req.category === "developer_responsibility")
    .map((req, idx) =>
      toBriefItem(
        `dev-resp-${idx + 1}`,
        `${req.title}: ${req.description}`,
        [req.id],
        "client_stated"
      )
    );

  const acceptanceItems: BriefListItem[] = verifiedBriefConfirmedReqs
    .filter((req) => req.category === "acceptance_criteria")
    .map((req, idx) =>
      toBriefItem(
        `acc-${idx + 1}`,
        `${req.title}: ${req.description}`,
        [req.id],
        "client_stated"
      )
    );

  const unresolvedItems: BriefListItem[] = missingReqs.map((req, idx) => {
    const separator = req.title.trim().endsWith("?") ? " — " : ": ";
    return toBriefItem(
      `unresolved-${idx + 1}`,
      `${req.title}${separator}${req.clarificationReason}`,
      [req.id],
      "ai_suggested"
    );
  });

  contradictions.forEach((flag, idx) => {
    unresolvedItems.push(
      toBriefItem(
        `conflict-decision-${idx + 1}`,
        `Resolve conflict candidate: ${flag.summary}`,
        [],
        "ai_suggested"
      )
    );
  });

  const explicitExclusionReqs = unclearReqs.filter((req) =>
    req.title.startsWith("Explicit exclusion:")
  );
  const pendingUnclearReqs = unclearReqs.filter(
    (req) => !req.title.startsWith("Explicit exclusion:")
  );

  const explicitExclusionItems: BriefListItem[] = explicitExclusionReqs.map(
    (req, idx) => {
      const quote = req.evidence[0].quote;
      const releaseLimit = extractReleaseScopeLimitation(
        `${req.clarificationReason} ${req.description} ${quote}`
      );
      const releaseLabel = releaseLimit
        ? `Excluded ${releaseLimit} (revisit in future releases)`
        : "Explicitly excluded";
      const quoteSuffix = quote ? ` (Source quote: "${quote}")` : "";

      return toBriefItem(
        `excl-${idx + 1}`,
        `${req.title} — ${releaseLabel}. ${req.description}${quoteSuffix}`,
        [req.id],
        req.verification.status === "verified"
          ? "client_stated"
          : "ai_suggested"
      );
    }
  );

  const pendingItems: BriefListItem[] = pendingUnclearReqs.map((req, idx) =>
    toBriefItem(
      `pending-${idx + 1}`,
      `${req.title} — ${req.description}`,
      [req.id],
      "ai_suggested"
    )
  );

  const itemsToBeConfirmed: BriefListItem[] = [
    ...unresolvedItems,
    ...ambiguities.map((amb, idx) =>
      toBriefItem(
        `amb-confirm-${idx + 1}`,
        `Clarify "${amb.term}": ${amb.suggestedQuestion}`,
        [],
        "ai_suggested"
      )
    ),
  ];

  const overviewDraft = buildVerifiedProjectOverview(
    projectType,
    verifiedBriefConfirmedReqs,
    explicitExclusionReqs,
    pendingUnclearReqs,
    missingReqs,
    ambiguities,
    contradictions,
    budgetSettled,
    timelineSettled
  );

  const brief: ProjectBrief = {
    projectType,
    overview: {
      value: overviewDraft.value,
      originalGeneratedValue: overviewDraft.value,
      sourceType: overviewDraft.sourceType,
      isEdited: false,
      linkedRequirementIds: verifiedBriefConfirmedReqs.map((r) => r.id),
    },
    objectives: objectiveItems,
    confirmedRequirements: confirmedRequirementItems,
    scopeOfWork: {
      confirmedScope: confirmedScopeItems,
      explicitExclusions: explicitExclusionItems,
      unresolvedDecisions: unresolvedItems,
      pendingClientApproval: pendingItems,
      userProposedAdditions: [],
    },
    deliverablesSummary: deliverablesSummaryItems,
    timeline,
    budget,
    technologyAndPlatform: buildConfirmedSection(
      ["technical"],
      requirements,
      contradictions,
      ambiguities,
      unconfirmedSectionNote,
      unconfirmedSectionNote
    ),
    hostingAndDeployment: buildConfirmedSection(
      ["hosting_deployment"],
      requirements,
      contradictions,
      ambiguities,
      unconfirmedSectionNote,
      unconfirmedSectionNote
    ),
    responsibilities: {
      client: clientRespItems,
      developer: devRespItems,
    },
    acceptanceCriteria: acceptanceItems,
    revisionExpectations: buildConfirmedSection(
      ["revisions"],
      requirements,
      contradictions,
      ambiguities,
      unconfirmedSectionNote,
      unconfirmedSectionNote
    ),
    itemsToBeConfirmed,
    humanReviewNotice: HUMAN_REVIEW_NOTICE,
  };

  return { brief, deliverables };
}
