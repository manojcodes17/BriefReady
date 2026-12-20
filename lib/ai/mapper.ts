import { randomUUID } from "node:crypto";
import { computeReadinessScore, READINESS_CATEGORIES } from "@/lib/readiness/categories";
import { HUMAN_REVIEW_NOTICE } from "@/lib/security/config";
import { AnalysisResultSchema } from "@/lib/validation/schemas";
import type {
  AmbiguityFlag,
  AnalysisResult,
  BriefListItem,
  ClarificationQuestion,
  ContradictionFlag,
  ContradictionStatement,
  EvidenceQuote,
  MissingRequirement,
  QuestionPriority,
  RawGeminiExtraction,
  ReadinessCategoryState,
  Requirement,
  RequirementCategory,
  UnclearRequirement,
} from "@/types/brief";

const PRIORITY_RANK: Record<QuestionPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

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

function buildClientMessage(
  projectType: string,
  questions: readonly ClarificationQuestion[]
): string {
  if (questions.length === 0) {
    return "Thank you for sharing your project details. We are reviewing the extracted requirements and will follow up once verification is complete.";
  }

  const lines = questions.map((q, index) => `${index + 1}. ${q.question}`);
  return [
    `Hi team, thank you for sharing the details for your ${projectType.toLowerCase()}.`,
    "",
    "Before finalizing scope, timeline, and deliverables, could you clarify a few items:",
    "",
    ...lines,
    "",
    "Once confirmed, we will finalize the brief and lock confirmed deliverables.",
  ].join("\n");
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
 * Deterministically maps Zod-validated Gemini extraction candidates into a safe Phase 3
 * AnalysisResult. Strictly refuses to promote raw AI candidates into `confirmed` status
 * or `deliverables` until deterministic evidence verification (Phases 5-6) is active.
 */
export function mapGeminiExtractionToAnalysisResult(
  rawText: string,
  extraction: RawGeminiExtraction,
  model: string
): AnalysisResult {
  const createdAt = new Date().toISOString();
  const analysisId = `analysis-${randomUUID()}`;
  const usedQuotesCursor = new Map<string, number>();
  const requirements: Requirement[] = [];
  const warnings: string[] = [
    `Phase 3 AI extraction mode (${model}): extracted requirements remain unverified candidates (Unclear or Missing) until deterministic evidence verification runs in Phases 5–6. Nothing enters Confirmed scope or Deliverables automatically.`,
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
        const semanticNotes: string[] = [
          "Unverified AI candidate: exact substring matched literally, semantic consistency verification scheduled for Phase 5.",
        ];
        if (candidate.isNegated) {
          semanticNotes.push(
            "Explicit negation detected: excluded from deliverables."
          );
        }
        if (candidate.isConditional) {
          semanticNotes.push("Conditional phrasing detected.");
        }

        const item: UnclearRequirement = {
          id,
          category: candidate.category,
          title: candidate.isNegated
            ? candidate.title.startsWith("Explicit exclusion")
              ? candidate.title
              : `Explicit exclusion: ${candidate.title}`
            : candidate.title,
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
            candidate.isNegated,
            candidate.isConditional
          ),
        };
        requirements.push(item);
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
    requirements.push(missingItem);
  }

  for (const conditional of extraction.conditionalRequirements) {
    const normalizedTitle = conditional.title.trim().toLowerCase();
    const alreadyExists = requirements.some(
      (req) => req.title.trim().toLowerCase() === normalizedTitle
    );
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
      requirements.push({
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
      requirements.push({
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
    const alreadyExists = requirements.some((req) => {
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
      requirements.push({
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
      requirements.push({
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

  for (const missing of extraction.missingDecisions) {
    const id = `req-${reqCounter}`;
    reqCounter += 1;
    requirements.push({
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

  const ambiguities: AmbiguityFlag[] = [];
  const usedAmbiguitySpans = new Set<string>();

  extraction.ambiguousWording.forEach((amb, idx) => {
    const quoteOccurrences = findAllLiteralOccurrences(rawText, amb.quote);
    const termOccurrences =
      quoteOccurrences.length > 0
        ? quoteOccurrences
        : findAllLiteralOccurrences(rawText, amb.term);

    const chosen = termOccurrences.find(
      (occ) => !usedAmbiguitySpans.has(`${occ.startOffset}:${occ.endOffset}`)
    );

    if (!chosen) {
      ungroundedQuoteTotal += 1;
      return;
    }

    usedAmbiguitySpans.add(`${chosen.startOffset}:${chosen.endOffset}`);
    ambiguities.push({
      id: `amb-${idx + 1}`,
      term: amb.term,
      evidence: chosen,
      explanation: amb.explanation,
      suggestedQuestion: amb.suggestedQuestion,
    });
  });

  const contradictions: ContradictionFlag[] = [];
  extraction.potentialContradictions.forEach((conflict, idx) => {
    const { matched, ungroundedCount } = resolveSupportingQuotes(
      rawText,
      conflict.supportingQuotes,
      new Map<string, number>()
    );
    ungroundedQuoteTotal += ungroundedCount;

    if (matched.length >= 2 && matched[0] && matched[1]) {
      const statements: [
        ContradictionStatement,
        ContradictionStatement,
        ...ContradictionStatement[],
      ] = [
        { evidence: matched[0] },
        { evidence: matched[1] },
        ...matched.slice(2).map((evidence) => ({ evidence })),
      ];

      contradictions.push({
        id: `conflict-${idx + 1}`,
        summary: conflict.summary,
        explanation: conflict.explanation,
        statements,
      });
    } else {
      warnings.push(
        `Potential conflict ("${conflict.summary}") lacked two verbatim quotes and was omitted from verified conflict cards pending human inspection.`
      );
    }
  });

  if (ungroundedQuoteTotal > 0) {
    warnings.push(
      `Conservative quotation guard rejected ${ungroundedQuoteTotal} AI quotation(s) that could not be located verbatim in the original client text.`
    );
  }

  const questionSeen = new Set<string>();
  const questions: ClarificationQuestion[] = [...extraction.clarificationQuestions]
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])
    .filter((q) => {
      const norm = q.question.trim().toLowerCase();
      if (!norm || questionSeen.has(norm)) return false;
      questionSeen.add(norm);
      return true;
    })
    .slice(0, 7)
    .map((q, idx) => ({
      id: `q-${idx + 1}`,
      priority: q.priority,
      impactArea: q.impactArea,
      category: q.category,
      question: q.question.trim(),
      rationale: q.rationale.trim(),
      relatedRequirementIds: [],
    }));

  const categorySignals = new Map<RequirementCategory, number>();
  for (const req of requirements) {
    categorySignals.set(req.category, (categorySignals.get(req.category) ?? 0) + 1);
  }

  const readinessStates: ReadinessCategoryState[] = READINESS_CATEGORIES.map((def) => {
    let signalHint = "No verified or settled commitment yet.";
    if (def.id === "budget" && categorySignals.has("budget")) {
      signalHint = "Budget cue extracted as candidate — awaiting evidence verification and confirmation.";
    } else if (def.id === "deadline" && categorySignals.has("deadline")) {
      signalHint = "Timeline cue extracted as candidate — awaiting conflict check and confirmation.";
    } else if (def.id === "pages_screens" && categorySignals.has("pages_screens")) {
      signalHint = "Page/screen cue extracted — awaiting verification and sign-off.";
    } else if (def.id === "functional_features" && categorySignals.has("functional")) {
      signalHint = "Feature candidates extracted — awaiting verification and scope confirmation.";
    }

    return {
      category: def.id,
      label: def.label,
      status: "unresolved",
      reason: signalHint,
    };
  });

  const readiness = computeReadinessScore(readinessStates);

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
        `Resolve potential conflict: ${flag.summary}`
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
    projectType: extraction.projectCategory.trim() || "Unclear project scope",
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
      projectType: extraction.projectCategory.trim() || "Unclear project scope",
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
    clientMessage: buildClientMessage(
      extraction.projectCategory.trim() || "project",
      questions
    ),
    warnings,
  };

  return AnalysisResultSchema.parse(result);
}
