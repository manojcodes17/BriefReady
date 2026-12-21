import { randomUUID } from "node:crypto";
import {
  detectAmbiguousExpressions,
  evaluatePotentialContradictions,
  getContradictionDomain,
} from "@/lib/ambiguity";
import {
  AI_CATEGORY_ALIASES,
  buildPhase6Readiness,
  buildPrioritizedClarificationQuestions,
  decomposeCompoundFunctionalCandidates,
  deduplicateRequirements,
  detectContextMissingDecisions,
  recognizeProjectContext,
} from "@/lib/classification";
import type { ProjectContextKind } from "@/lib/classification";
import {
  buildWhitespaceIndex,
  extractLocalClause,
  extractReleaseScopeLimitation,
  findExplicitPageCountMatches,
  resolveEvidenceQuotes,
  verifyCandidateRequirement,
} from "@/lib/evidence";
import { generateDeterministicBriefAndDeliverables } from "@/lib/generators";
import { AnalysisResultSchema } from "@/lib/validation/schemas";
import type {
  AnalysisResult,
  ConfirmedRequirement,
  RawGeminiExtraction,
  Requirement,
} from "@/types/brief";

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
      const overlapsConflict = contradictions.some((c) => {
        const domain = getContradictionDomain(c);
        if (domain === "deadline" || domain === "budget") {
          return false;
        }
        return c.statements.some(
          (st) =>
            st.evidence.startOffset < pm.evidence.endOffset &&
            st.evidence.endOffset > pm.evidence.startOffset
        );
      });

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

  // Ensure top-level projectType agrees with verified confirmed `project_type` evidence
  // unless conflicting project types were flagged, and preserve explicit non-page evidence.
  const hasTypeConflict =
    context.hasConflictingTypes ||
    contradictions.some((c) => /competing\s+project\s+types/i.test(c.summary));
  let resolvedProjectType: ProjectContextKind = hasTypeConflict
    ? "Unclear project type"
    : context.projectType;

  if (!hasTypeConflict) {
    const confirmedTypeReqs = requirements.filter(
      (req): req is ConfirmedRequirement =>
        req.status === "confirmed" &&
        req.verification.status === "verified" &&
        req.category === "project_type"
    );
    if (confirmedTypeReqs.length === 1 && confirmedTypeReqs[0]) {
      const reqTypeKey = confirmedTypeReqs[0].title.trim().toLowerCase();
      const canonicalFromReq = AI_CATEGORY_ALIASES[reqTypeKey];
      if (
        canonicalFromReq &&
        canonicalFromReq !== "Non-project or unclear message" &&
        canonicalFromReq !== "Unclear project type"
      ) {
        const quoteText = confirmedTypeReqs[0].evidence[0].quote;
        const quoteBasedContext = recognizeProjectContext(quoteText);
        if (
          quoteBasedContext.projectType !== "Non-project or unclear message" &&
          quoteBasedContext.projectType !== "Unclear project type"
        ) {
          resolvedProjectType = quoteBasedContext.projectType;
        }
      }
    }
  }

  const effectiveContext = {
    ...context,
    projectType: resolvedProjectType,
  };

  const confirmedReqs = requirements.filter(
    (req): req is ConfirmedRequirement =>
      req.status === "confirmed" && req.verification.status === "verified"
  );
  const unclearReqs = requirements.filter((req) => req.status === "unclear");
  const missingReqs = requirements.filter((req) => req.status === "missing");

  const warnings: string[] = [
    `Verification summary (${model} · ${effectiveContext.projectType}): ${confirmedReqs.length} confirmed from verified client quotes, ${unclearReqs.length} requiring clarification or excluded, ${missingReqs.length} open decision prompt(s). Review supporting quotes before finalizing scope.`,
  ];

  if (mergedCount > 0) {
    warnings.push(
      `Duplicate requirement detector consolidated ${mergedCount} overlapping candidate entry(ies) while preserving all supporting evidence quotations.`
    );
  }

  if (downgradedCandidateCount > 0) {
    warnings.push(
      `Scope verification guard held back or adjusted ${downgradedCandidateCount} AI-proposed suggestion(s) lacking clear supporting client wording.`
    );
  }

  warnings.push(...milestoneNotes, ...ungroundedWarnings);

  if (ungroundedQuoteTotal > 0) {
    warnings.push(
      `Quotation check excluded ${ungroundedQuoteTotal} unverified quotation(s) that could not be matched directly in the original client request.`
    );
  }

  const { questions, clientMessage } = buildPrioritizedClarificationQuestions(
    extraction.clarificationQuestions,
    requirements,
    ambiguities,
    contradictions,
    effectiveContext.projectType
  );

  const readiness = buildPhase6Readiness(
    effectiveContext,
    requirements,
    ambiguities,
    contradictions,
    rawText
  );

  const { brief, deliverables } = generateDeterministicBriefAndDeliverables(
    effectiveContext.projectType,
    requirements,
    ambiguities,
    contradictions
  );

  const result: AnalysisResult = {
    analysisId,
    createdAt,
    processingMode: "gemini",
    projectType: effectiveContext.projectType,
    request: {
      rawText,
      submittedAt: createdAt,
      characterCount: rawText.length,
    },
    requirements,
    ambiguities,
    contradictions,
    readiness,
    brief,
    deliverables,
    questions,
    clientMessage,
    warnings,
  };

  return AnalysisResultSchema.parse(result);
}
