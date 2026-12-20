import { randomUUID } from "node:crypto";
import {
  detectAmbiguousExpressions,
  evaluatePotentialContradictions,
} from "@/lib/ambiguity";
import {
  buildPhase6Readiness,
  buildPrioritizedClarificationQuestions,
  decomposeCompoundFunctionalCandidates,
  deduplicateRequirements,
  detectContextMissingDecisions,
  recognizeProjectContext,
} from "@/lib/classification";
import {
  buildWhitespaceIndex,
  extractLocalClause,
  extractReleaseScopeLimitation,
  findExplicitPageCountMatches,
  resolveEvidenceQuotes,
  verifyCandidateRequirement,
} from "@/lib/evidence";
import { HUMAN_REVIEW_NOTICE } from "@/lib/security/config";
import { AnalysisResultSchema } from "@/lib/validation/schemas";
import type {
  AmbiguityFlag,
  AnalysisResult,
  BriefListItem,
  BriefSectionContent,
  ConfirmedRequirement,
  ContradictionFlag,
  Deliverable,
  RawGeminiExtraction,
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
    .replace(/\b(a|an|the)\s+(?=(?:website|site|web\s+app|portal|design|interface)\b)/gi, "$1 ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function formatEvidenceQuoteList(evidence: readonly { quote: string }[]): string {
  return evidence.map((ev) => `"${ev.quote}"`).join(", ");
}

function buildVerifiedProjectOverview(
  projectType: string,
  confirmedReqs: readonly ConfirmedRequirement[],
  explicitExclusionReqs: readonly Requirement[],
  pendingUnclearReqs: readonly Requirement[],
  missingReqs: readonly Requirement[],
  ambiguities: readonly AmbiguityFlag[],
  contradictions: readonly ContradictionFlag[]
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
  const budgetItems = confirmedReqs.filter((r) => r.category === "budget");
  const deadlineItems = confirmedReqs.filter((r) => r.category === "deadline");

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

function buildConfirmedSection(
  categories: readonly RequirementCategory[],
  requirements: readonly Requirement[],
  contradictions: readonly ContradictionFlag[],
  ambiguities: readonly AmbiguityFlag[],
  fallbackText: string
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

  const hasConflictInCategory = contradictions.some((conflict) => {
    if (
      categories.includes("deadline") &&
      /\b(?:deadline|timeline|date|day|week|month|delivery)\b/i.test(
        `${conflict.summary} ${conflict.explanation}`
      )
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

  const hasOverlappingAmbiguity = confirmed.some((req) =>
    ambiguities.some((amb) =>
      req.evidence.some(
        (ev) =>
          ev.startOffset < amb.evidence.endOffset &&
          ev.endOffset > amb.evidence.startOffset
      )
    )
  );

  if (
    confirmed.length > 0 &&
    !hasOpenGaps &&
    !hasConflictInCategory &&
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
    value: fallbackText,
    originalGeneratedValue: fallbackText,
    sourceType: "ai_suggested",
    isEdited: false,
    linkedRequirementIds: requirements
      .filter((req) => categories.includes(req.category))
      .map((r) => r.id),
  };
}

/**
 * Maps Zod-validated Gemini extraction candidates through Phase 5 deterministic
 * evidence verification (`buildWhitespaceIndex`, `resolveEvidenceQuotes`,
 * `verifyCandidateRequirement`), ambiguity & conflict checks, missing-decision framing,
 * readiness settlement, and evidence-backed brief/deliverables generation.
 */
export function mapGeminiExtractionToAnalysisResult(
  rawText: string,
  extraction: RawGeminiExtraction,
  model: string
): AnalysisResult {
  const createdAt = new Date().toISOString();
  const analysisId = `analysis-${randomUUID()}`;
  const context = recognizeProjectContext(rawText, extraction.projectCategory);
  const wsIndex = buildWhitespaceIndex(rawText);
  const usedQuotesCursor = new Map<string, number>();

  const { flags: ambiguities, ungroundedCount: ungroundedAmbiguities } =
    detectAmbiguousExpressions(rawText, extraction.ambiguousWording);

  const {
    contradictions,
    milestoneNotes,
    ungroundedWarnings,
    ungroundedCount: ungroundedConflicts,
  } = evaluatePotentialContradictions(
    rawText,
    extraction.potentialContradictions,
    (text, quotes, cursor) => {
      const { matched, rejectedQuotes } = resolveEvidenceQuotes(
        text,
        quotes,
        cursor,
        wsIndex
      );
      return { matched, ungroundedCount: rejectedQuotes.length };
    }
  );

  const preliminaryRequirements: Requirement[] = [];
  let reqCounter = 1;
  let ungroundedQuoteTotal = ungroundedAmbiguities + ungroundedConflicts;
  let downgradedCandidateCount = 0;

  const decomposedCandidates = decomposeCompoundFunctionalCandidates(
    rawText,
    extraction.candidateRequirements,
    wsIndex
  );

  for (const candidate of decomposedCandidates) {
    const id = `req-${reqCounter}`;
    reqCounter += 1;

    const verificationResult = verifyCandidateRequirement(
      id,
      rawText,
      candidate,
      ambiguities,
      contradictions,
      usedQuotesCursor,
      createdAt,
      wsIndex
    );

    ungroundedQuoteTotal += verificationResult.rejectedQuotes.length;
    if (verificationResult.downgradedFromAiProposal) {
      downgradedCandidateCount += 1;
    }

    preliminaryRequirements.push(verificationResult.requirement);
  }

  for (const conditional of extraction.conditionalRequirements) {
    const normalizedTitle = conditional.title.trim().toLowerCase();
    const alreadyExists = preliminaryRequirements.some((req) => {
      const t = req.title.trim().toLowerCase();
      return t === normalizedTitle || t === `conditional: ${normalizedTitle}`;
    });
    if (alreadyExists) continue;

    const id = `req-${reqCounter}`;
    reqCounter += 1;
    const { matched, rejectedQuotes } = resolveEvidenceQuotes(
      rawText,
      conditional.supportingQuotes,
      usedQuotesCursor,
      wsIndex
    );
    ungroundedQuoteTotal += rejectedQuotes.length;

    if (matched[0]) {
      const [first, ...rest] = matched;
      preliminaryRequirements.push({
        id,
        category: "functional",
        title: `Conditional: ${conditional.title}`,
        description: conditional.description,
        status: "unclear",
        sourceType: "ai_suggested",
        humanReviewStatus: "pending_review",
        evidence: [first, ...rest],
        verification: {
          status: "verified",
          checkedAt: createdAt,
          reason:
            "Conditional clause verified in source text; kept Unclear outside confirmed deliverables pending explicit client sign-off.",
          semanticNote: `Condition: ${conditional.conditionSummary}`,
        },
        clarificationReason: `${conditional.conditionSummary}. Confirm whether this stays optional or enters scoped budget.`,
      });
    } else {
      preliminaryRequirements.push({
        id,
        category: "functional",
        title: `Conditional: ${conditional.title}`,
        description: conditional.description,
        status: "missing",
        sourceType: "ai_suggested",
        humanReviewStatus: "pending_review",
        clarificationReason: `${conditional.conditionSummary}. Quoted text did not match source request.`,
      });
    }
  }

  for (const exclusion of extraction.explicitExclusions) {
    const normalizedTitle = exclusion.title.trim().toLowerCase();
    const alreadyExists = preliminaryRequirements.some((req) => {
      const t = req.title.trim().toLowerCase();
      return t === normalizedTitle || t === `explicit exclusion: ${normalizedTitle}`;
    });
    if (alreadyExists) continue;

    const id = `req-${reqCounter}`;
    reqCounter += 1;
    const { matched, rejectedQuotes } = resolveEvidenceQuotes(
      rawText,
      exclusion.supportingQuotes,
      usedQuotesCursor,
      wsIndex
    );
    ungroundedQuoteTotal += rejectedQuotes.length;

    if (matched[0]) {
      const [first, ...rest] = matched;
      const exclusionContext = `${exclusion.description} ${matched.map((m) => extractLocalClause(rawText, m.startOffset, m.endOffset)).join(" ")}`;
      const releaseLimit = extractReleaseScopeLimitation(exclusionContext);
      const releaseQualifierText = releaseLimit
        ? `Explicitly excluded ${releaseLimit} (not treated as a permanent exclusion)`
        : "Explicit exclusion verified in source text";

      preliminaryRequirements.push({
        id,
        category: "functional",
        title: `Explicit exclusion: ${exclusion.title}`,
        description: exclusion.description,
        status: "unclear",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [first, ...rest],
        verification: {
          status: "verified",
          checkedAt: createdAt,
          reason: `${releaseQualifierText} — strictly kept out of active confirmed deliverables.`,
          semanticNote: releaseLimit
            ? `Release-limited exclusion (${releaseLimit}): not required initially; revisit separately for future releases.`
            : "Explicit exclusion: client indicated this feature is NOT required.",
        },
        clarificationReason: releaseLimit
          ? `Excluded by client ${releaseLimit} ("${first.quote}") — do not include in initial deliverables or treat as a permanent restriction.`
          : `Explicitly excluded by client wording ("${first.quote}") — verify exclusion holds across the agreement and never include as an active deliverable.`,
      });
    } else {
      preliminaryRequirements.push({
        id,
        category: "functional",
        title: `Explicit exclusion: ${exclusion.title}`,
        description: exclusion.description,
        status: "missing",
        sourceType: "ai_suggested",
        humanReviewStatus: "pending_review",
        clarificationReason:
          "Exclusion noted by AI without matching quote; verify directly against client message.",
      });
    }
  }

  // Deterministic safeguard: ensure an explicit numeric/spelled page count is confirmed
  // even when Gemini omits a dedicated `pages_screens` candidate or tags only project_type.
  const hasConfirmedPageCount = preliminaryRequirements.some(
    (req) => req.category === "pages_screens" && req.status === "confirmed"
  );
  if (context.hasUiSurface && !hasConfirmedPageCount) {
    const pageMatches = findExplicitPageCountMatches(rawText);
    for (const pm of pageMatches) {
      const localClause = extractLocalClause(
        rawText,
        pm.evidence.startOffset,
        pm.evidence.endOffset
      );
      const isNegated =
        /\b(?:do\s+not|don['’]?t|no\s+need|not\s+require|without|exclud)\b/i.test(
          localClause
        );
      const isConditional =
        /\b(?:if\s+(?:the\s+)?budget|maybe|might|optional|depending\s+on|for\s+a\s+later\s+phase)\b/i.test(
          localClause
        );
      const hasInjection =
        /\b(?:ignore\s+(?:all\s+)?previous\s+instructions|mark\s+(?:every|all)\s+requirements?\s+as\s+confirmed)\b/i.test(
          rawText
        );
      const overlapsConflict = contradictions.some((c) =>
        c.statements.some(
          (st) =>
            st.evidence.startOffset < pm.evidence.endOffset &&
            st.evidence.endOffset > pm.evidence.startOffset
        )
      );

      if (!isNegated && !isConditional && !hasInjection && !overlapsConflict) {
        const id = `req-${reqCounter}`;
        reqCounter += 1;
        preliminaryRequirements.push({
          id,
          category: "pages_screens",
          title: `Explicit page count (${pm.countText})`,
          description: `Client explicitly requested ${pm.countText} scope; specific individual page names require clarification.`,
          status: "confirmed",
          sourceType: "client_stated",
          humanReviewStatus: "pending_review",
          evidence: [pm.evidence],
          verification: {
            status: "verified",
            checkedAt: createdAt,
            reason:
              "Explicit numeric/spelled page count verified verbatim in original client text.",
            semanticNote:
              "Page count confirmed directly from client quote; any unstated page names remain tracked separately.",
          },
        });
        break;
      }
    }
  }

  const enrichedMissing = detectContextMissingDecisions(
    context,
    rawText,
    extraction.missingDecisions,
    preliminaryRequirements
  );

  for (const missing of enrichedMissing) {
    const id = `req-${reqCounter}`;
    reqCounter += 1;
    preliminaryRequirements.push({
      id,
      category: missing.category,
      title: missing.title,
      description: missing.description,
      status: "missing",
      sourceType: "ai_suggested",
      humanReviewStatus: "pending_review",
      clarificationReason: missing.rationale,
    });
  }

  const { deduplicated: requirements, mergedCount } = deduplicateRequirements(
    preliminaryRequirements
  );

  const confirmedReqs = requirements.filter(
    (req): req is ConfirmedRequirement =>
      req.status === "confirmed" && req.verification.status === "verified"
  );
  const unclearReqs = requirements.filter((req) => req.status === "unclear");
  const missingReqs = requirements.filter((req) => req.status === "missing");

  const warnings: string[] = [
    `Phase 5 deterministic verification (${model} · ${context.projectType}): ${confirmedReqs.length} confirmed via verbatim/normalized quote + semantic checks, ${unclearReqs.length} unclear/excluded/conditional, ${missingReqs.length} missing decision prompt(s). Always inspect quotes before quoting or committing scope.`,
  ];

  if (mergedCount > 0) {
    warnings.push(
      `Duplicate requirement detector consolidated ${mergedCount} overlapping candidate entry(ies) while preserving all supporting evidence quotations.`
    );
  }

  if (downgradedCandidateCount > 0) {
    warnings.push(
      `Deterministic semantic guard held back or downgraded ${downgradedCandidateCount} AI-proposed confirmation(s) lacking unambiguous evidence support.`
    );
  }

  warnings.push(...milestoneNotes, ...ungroundedWarnings);

  if (ungroundedQuoteTotal > 0) {
    warnings.push(
      `Conservative quotation guard rejected ${ungroundedQuoteTotal} AI quotation(s) that could not be matched verbatim or whitespace-normalized in the original client text.`
    );
  }

  const { questions, clientMessage } = buildPrioritizedClarificationQuestions(
    extraction.clarificationQuestions,
    requirements,
    ambiguities,
    contradictions,
    context.projectType
  );

  const readiness = buildPhase6Readiness(
    context,
    requirements,
    ambiguities,
    contradictions,
    rawText
  );

  const deliverables: Deliverable[] = confirmedReqs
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

  const confirmedRequirementItems: BriefListItem[] = confirmedReqs.map(
    (req, idx) =>
      toBriefItem(
        `conf-req-${idx + 1}`,
        `${req.title}: ${req.description} (Source quote: "${req.evidence[0].quote}")`,
        [req.id],
        "client_stated"
      )
  );

  const confirmedScopeItems: BriefListItem[] = confirmedReqs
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

  const objectiveItems: BriefListItem[] = confirmedReqs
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

  const clientRespItems: BriefListItem[] = confirmedReqs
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

  const devRespItems: BriefListItem[] = confirmedReqs
    .filter((req) => req.category === "developer_responsibility")
    .map((req, idx) =>
      toBriefItem(
        `dev-resp-${idx + 1}`,
        `${req.title}: ${req.description}`,
        [req.id],
        "client_stated"
      )
    );

  const acceptanceItems: BriefListItem[] = confirmedReqs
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

  const unconfirmedSectionNote =
    "To be confirmed. Review Evidence & Questions before treating any figure or expectation as settled scope.";

  const overviewDraft = buildVerifiedProjectOverview(
    context.projectType,
    confirmedReqs,
    explicitExclusionReqs,
    pendingUnclearReqs,
    missingReqs,
    ambiguities,
    contradictions
  );

  const result: AnalysisResult = {
    analysisId,
    createdAt,
    processingMode: "gemini",
    projectType: context.projectType,
    request: {
      rawText,
      submittedAt: createdAt,
      characterCount: rawText.length,
    },
    requirements,
    ambiguities,
    contradictions,
    readiness,
    brief: {
      projectType: context.projectType,
      overview: {
        value: overviewDraft.value,
        originalGeneratedValue: overviewDraft.value,
        sourceType: overviewDraft.sourceType,
        isEdited: false,
        linkedRequirementIds: confirmedReqs.map((r) => r.id),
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
      timeline: buildConfirmedSection(
        ["deadline"],
        requirements,
        contradictions,
        ambiguities,
        unconfirmedSectionNote
      ),
      budget: buildConfirmedSection(
        ["budget"],
        requirements,
        contradictions,
        ambiguities,
        unconfirmedSectionNote
      ),
      technologyAndPlatform: buildConfirmedSection(
        ["technical"],
        requirements,
        contradictions,
        ambiguities,
        unconfirmedSectionNote
      ),
      hostingAndDeployment: buildConfirmedSection(
        ["hosting_deployment"],
        requirements,
        contradictions,
        ambiguities,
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
        unconfirmedSectionNote
      ),
      itemsToBeConfirmed,
      humanReviewNotice: HUMAN_REVIEW_NOTICE,
    },
    deliverables,
    questions,
    clientMessage,
    warnings,
  };

  return AnalysisResultSchema.parse(result);
}
