import { randomUUID } from "node:crypto";
import {
  detectAmbiguousExpressions,
  evaluatePotentialContradictions,
} from "@/lib/ambiguity";
import {
  buildPhase4Readiness,
  buildPrioritizedClarificationQuestions,
  deduplicateRequirements,
  detectContextMissingDecisions,
  recognizeProjectContext,
} from "@/lib/classification";
import { HUMAN_REVIEW_NOTICE } from "@/lib/security/config";
import { AnalysisResultSchema } from "@/lib/validation/schemas";
import type {
  AnalysisResult,
  BriefListItem,
  EvidenceQuote,
  MissingRequirement,
  RawGeminiExtraction,
  Requirement,
  UnclearRequirement,
} from "@/types/brief";

const EXPLICIT_EXCLUSION_TEXT_PATTERN =
  /\b(do\s+not\s+(?:need|require|want)|don['’]?t\s+(?:need|require|want)|no\s+need\s+for|not\s+(?:required|needed)|exclud(?:e|ing)|without\s+(?:online\s+)?payments?)\b/i;

const CONDITIONAL_TEXT_PATTERN =
  /\b(if\s+(?:the\s+)?budget\s+permits|if\s+budget\s+allows|if\s+time\s+allows|maybe\s+we\s+can|may\s+add\b|optional(?:ly)?|nice\s+to\s+have|depending\s+on|for\s+a\s+later\s+phase)\b/i;

function findAllLiteralOccurrences(rawText: string, quote: string): EvidenceQuote[] {
  const candidate = quote.length > 0 && rawText.includes(quote) ? quote : quote.trim();
  if (!candidate) return [];

  const matches: EvidenceQuote[] = [];
  let searchFrom = 0;
  let occurrenceIndex = 0;

  while (searchFrom < rawText.length) {
    const startOffset = rawText.indexOf(candidate, searchFrom);
    if (startOffset === -1) break;

    matches.push({
      quote: candidate,
      startOffset,
      endOffset: startOffset + candidate.length,
      matchType: "exact",
      occurrenceIndex,
    });

    occurrenceIndex += 1;
    searchFrom = startOffset + Math.max(candidate.length, 1);
  }

  return matches;
}

function resolveSupportingQuotes(
  rawText: string,
  quotes: readonly string[],
  usedStartsByText: Map<string, number>
): { matched: EvidenceQuote[]; ungroundedCount: number } {
  const matched: EvidenceQuote[] = [];
  const seenSpanKeys = new Set<string>();
  let ungroundedCount = 0;

  for (const rawQuote of quotes) {
    const trimmed = rawQuote.trim();
    if (!trimmed) continue;

    const occurrences = findAllLiteralOccurrences(rawText, rawQuote);
    if (occurrences.length === 0) {
      ungroundedCount += 1;
      continue;
    }

    const cursorKey = occurrences[0]?.quote ?? trimmed;
    const nextIdx = usedStartsByText.get(cursorKey) ?? 0;
    const chosen = occurrences[nextIdx] ?? occurrences[0];

    if (chosen) {
      usedStartsByText.set(cursorKey, (nextIdx + 1) % occurrences.length);
      const spanKey = `${chosen.startOffset}:${chosen.endOffset}`;
      if (!seenSpanKeys.has(spanKey)) {
        seenSpanKeys.add(spanKey);
        matched.push(chosen);
      }
    }
  }

  return { matched, ungroundedCount };
}

function buildPendingClarificationReason(
  baseReason: string | undefined,
  proposedStatus: "confirmed" | "unclear" | "missing",
  isNegated?: boolean,
  isConditional?: boolean
): string {
  const clean = baseReason?.trim();

  if (isNegated) {
    return clean
      ? `${clean} Explicitly stated as excluded/negated — do not include in active deliverables.`
      : "Explicitly stated as excluded/negated — must not enter active deliverables.";
  }

  if (isConditional) {
    return clean
      ? `${clean} Conditional request — requires explicit client confirmation before quoting.`
      : "Conditional request — requires explicit client confirmation before quoting.";
  }

  if (clean) {
    return `${clean} (Unverified AI candidate — awaiting deterministic evidence verification and human review.)`;
  }

  if (proposedStatus === "confirmed") {
    return "AI extracted this item as potentially stated, kept Unclear pending deterministic evidence verification and human review.";
  }

  return "Unverified AI candidate — awaiting deterministic evidence verification and human clarification.";
}

function toBriefItem(
  id: string,
  text: string,
  linkedRequirementIds: string[] = []
): BriefListItem {
  return {
    id,
    text,
    originalGeneratedText: text,
    sourceType: "ai_suggested",
    isEdited: false,
    linkedRequirementIds,
  };
}

/**
 * Deterministically maps Zod-validated Gemini extraction candidates through Phase 4
 * context-aware recognition, missing decision enrichment, comprehensive ambiguity detection,
 * milestone-safe conflict filtering, requirement deduplication, clarification synthesis, and
 * 9-category readiness tracking. Preserves strict non-promotion of unverified candidates
 * until Phases 5–6 deterministic verification runs.
 */
export function mapGeminiExtractionToAnalysisResult(
  rawText: string,
  extraction: RawGeminiExtraction,
  model: string
): AnalysisResult {
  const createdAt = new Date().toISOString();
  const analysisId = `analysis-${randomUUID()}`;
  const context = recognizeProjectContext(rawText, extraction.projectCategory);
  const usedQuotesCursor = new Map<string, number>();
  const preliminaryRequirements: Requirement[] = [];
  const warnings: string[] = [
    `Phase 4 context-aware extraction (${model} · ${context.projectType}): extracted requirements remain unverified candidates (Unclear or Missing) until deterministic evidence verification runs in Phases 5–6. Nothing enters Confirmed scope or Deliverables automatically.`,
  ];

  let reqCounter = 1;
  let ungroundedQuoteTotal = 0;

  for (const candidate of extraction.candidateRequirements) {
    const id = `req-${reqCounter}`;
    reqCounter += 1;

    const { matched, ungroundedCount } = resolveSupportingQuotes(
      rawText,
      candidate.supportingQuotes,
      usedQuotesCursor
    );
    ungroundedQuoteTotal += ungroundedCount;

    const isNonEmptyMatch =
      matched.length > 0 && candidate.proposedStatus !== "missing";

    if (isNonEmptyMatch) {
      const [firstQuote, ...restQuotes] = matched;
      if (firstQuote) {
        const quotedCombined = matched.map((m) => m.quote).join(" ");
        const isNegated =
          Boolean(candidate.isNegated) ||
          EXPLICIT_EXCLUSION_TEXT_PATTERN.test(quotedCombined);
        const isConditional =
          !isNegated &&
          (Boolean(candidate.isConditional) ||
            CONDITIONAL_TEXT_PATTERN.test(quotedCombined));

        const semanticNotes: string[] = [
          "Unverified AI candidate: exact substring matched literally, semantic consistency verification scheduled for Phase 5.",
        ];
        if (isNegated) {
          semanticNotes.push(
            "Explicit exclusion detected: omitted from deliverables."
          );
        }
        if (isConditional) {
          semanticNotes.push("Conditional requirement phrasing detected.");
        }

        const formattedTitle = isNegated
          ? candidate.title.startsWith("Explicit exclusion:")
            ? candidate.title
            : `Explicit exclusion: ${candidate.title}`
          : isConditional && !candidate.title.startsWith("Conditional:")
            ? `Conditional: ${candidate.title}`
            : candidate.title;

        const item: UnclearRequirement = {
          id,
          category: candidate.category,
          title: formattedTitle,
          description: candidate.description,
          status: "unclear",
          sourceType: "ai_suggested",
          humanReviewStatus: "pending_review",
          evidence: [firstQuote, ...restQuotes],
          verification: {
            status: "unapplicable",
            checkedAt: createdAt,
            reason:
              "Awaiting Phase 5 deterministic evidence verification before promotion to confirmed scope.",
            semanticNote: semanticNotes.join(" "),
          },
          clarificationReason: buildPendingClarificationReason(
            candidate.clarificationReason,
            candidate.proposedStatus,
            isNegated,
            isConditional
          ),
        };
        preliminaryRequirements.push(item);
        continue;
      }
    }

    const reasonPrefix =
      candidate.supportingQuotes.length > 0 && matched.length === 0
        ? "AI-proposed quotation could not be matched verbatim in the original text. Kept out of confirmed scope awaiting human review."
        : candidate.clarificationReason?.trim() ||
          "Unspecified or ungrounded candidate item requiring client confirmation.";

    const missingItem: MissingRequirement = {
      id,
      category: candidate.category,
      title: candidate.title,
      description: candidate.description,
      status: "missing",
      sourceType: "ai_suggested",
      humanReviewStatus: "pending_review",
      clarificationReason: reasonPrefix,
    };
    preliminaryRequirements.push(missingItem);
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
    const { matched, ungroundedCount } = resolveSupportingQuotes(
      rawText,
      conditional.supportingQuotes,
      usedQuotesCursor
    );
    ungroundedQuoteTotal += ungroundedCount;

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
          status: "unapplicable",
          checkedAt: createdAt,
          reason:
            "Conditional item kept Unclear awaiting explicit client approval.",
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
        clarificationReason: `${conditional.conditionSummary}. Quoted text did not match verbatim in source request.`,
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
    const { matched, ungroundedCount } = resolveSupportingQuotes(
      rawText,
      exclusion.supportingQuotes,
      usedQuotesCursor
    );
    ungroundedQuoteTotal += ungroundedCount;

    if (matched[0]) {
      const [first, ...rest] = matched;
      preliminaryRequirements.push({
        id,
        category: "functional",
        title: `Explicit exclusion: ${exclusion.title}`,
        description: exclusion.description,
        status: "unclear",
        sourceType: "ai_suggested",
        humanReviewStatus: "pending_review",
        evidence: [first, ...rest],
        verification: {
          status: "unapplicable",
          checkedAt: createdAt,
          reason:
            "Negated / excluded capability kept out of active scope awaiting Phase 5 semantic check and human sign-off.",
          semanticNote:
            "Explicit exclusion: client indicated this feature is NOT required.",
        },
        clarificationReason:
          "Explicitly excluded by client wording — verify exclusion holds across the agreement and never include as an active deliverable.",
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
          "Exclusion noted by AI without verbatim substring match; verify directly against client message.",
      });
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

  if (mergedCount > 0) {
    warnings.push(
      `Duplicate requirement detector consolidated ${mergedCount} overlapping candidate entry(ies) while preserving all supporting evidence quotations.`
    );
  }

  const { flags: ambiguities, ungroundedCount: ungroundedAmbiguities } =
    detectAmbiguousExpressions(rawText, extraction.ambiguousWording);
  ungroundedQuoteTotal += ungroundedAmbiguities;

  const {
    contradictions,
    milestoneNotes,
    ungroundedWarnings,
    ungroundedCount: ungroundedConflicts,
  } = evaluatePotentialContradictions(
    rawText,
    extraction.potentialContradictions,
    resolveSupportingQuotes
  );
  ungroundedQuoteTotal += ungroundedConflicts;

  warnings.push(...milestoneNotes, ...ungroundedWarnings);

  if (ungroundedQuoteTotal > 0) {
    warnings.push(
      `Conservative quotation guard rejected ${ungroundedQuoteTotal} AI quotation(s) that could not be located verbatim in the original client text.`
    );
  }

  const { questions, clientMessage } = buildPrioritizedClarificationQuestions(
    extraction.clarificationQuestions,
    requirements,
    ambiguities,
    contradictions,
    context.projectType
  );

  const readiness = buildPhase4Readiness(
    context,
    requirements,
    ambiguities,
    contradictions
  );

  const unresolvedItems: BriefListItem[] = requirements
    .filter((req) => req.status === "missing")
    .map((req, idx) =>
      toBriefItem(`unresolved-${idx + 1}`, `${req.title}: ${req.clarificationReason}`, [
        req.id,
      ])
    );

  contradictions.forEach((flag, idx) => {
    unresolvedItems.push(
      toBriefItem(
        `conflict-decision-${idx + 1}`,
        `Resolve conflict candidate: ${flag.summary}`
      )
    );
  });

  const pendingItems: BriefListItem[] = requirements
    .filter((req) => req.status === "unclear")
    .map((req, idx) =>
      toBriefItem(
        `pending-${idx + 1}`,
        `${req.title} — ${req.description}`,
        [req.id]
      )
    );

  const itemsToBeConfirmed: BriefListItem[] = [
    ...unresolvedItems,
    ...ambiguities.map((amb, idx) =>
      toBriefItem(`amb-confirm-${idx + 1}`, `Clarify "${amb.term}": ${amb.suggestedQuestion}`)
    ),
  ];

  const overviewDraft = extraction.summaryNotice.trim()
    ? `${extraction.summaryNotice.trim()} (Unverified AI candidate summary — review requirements before confirming scope.)`
    : "To be confirmed. Review AI extraction candidates alongside original client quotes.";

  const unconfirmedSectionNote =
    "To be confirmed. Review AI candidates in Evidence Review before treating any figure or expectation as settled scope.";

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
        value: overviewDraft,
        originalGeneratedValue: overviewDraft,
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: [],
      },
      objectives: [],
      confirmedRequirements: [],
      scopeOfWork: {
        confirmedScope: [],
        unresolvedDecisions: unresolvedItems,
        pendingClientApproval: pendingItems,
        userProposedAdditions: [],
      },
      deliverablesSummary: [],
      timeline: {
        value: unconfirmedSectionNote,
        originalGeneratedValue: unconfirmedSectionNote,
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: [],
      },
      budget: {
        value: unconfirmedSectionNote,
        originalGeneratedValue: unconfirmedSectionNote,
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: [],
      },
      technologyAndPlatform: {
        value: unconfirmedSectionNote,
        originalGeneratedValue: unconfirmedSectionNote,
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: [],
      },
      hostingAndDeployment: {
        value: unconfirmedSectionNote,
        originalGeneratedValue: unconfirmedSectionNote,
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: [],
      },
      responsibilities: {
        client: [],
        developer: [],
      },
      acceptanceCriteria: [],
      revisionExpectations: {
        value: unconfirmedSectionNote,
        originalGeneratedValue: unconfirmedSectionNote,
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: [],
      },
      itemsToBeConfirmed,
      humanReviewNotice: HUMAN_REVIEW_NOTICE,
    },
    deliverables: [],
    questions,
    clientMessage,
    warnings,
  };

  return AnalysisResultSchema.parse(result);
}
