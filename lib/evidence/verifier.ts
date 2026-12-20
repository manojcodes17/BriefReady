import {
  buildWhitespaceIndex,
  resolveEvidenceQuotes,
  type WhitespaceIndex,
} from "@/lib/evidence/quotations";
import {
  sanitizeVerifiedPageCountDescription,
  verifyCandidateSemantics,
} from "@/lib/evidence/semantics";
import type {
  AmbiguityFlag,
  ConfirmedRequirement,
  ContradictionFlag,
  MissingRequirement,
  RawAiCandidateRequirement,
  Requirement,
  UnclearRequirement,
} from "@/types/brief";

export interface VerifiedRequirementResult {
  readonly requirement: Requirement;
  readonly rejectedQuotes: readonly string[];
  readonly downgradedFromAiProposal: boolean;
}

/**
 * Verifies an AI candidate requirement deterministically against `rawText`,
 * producing a discriminated-union Requirement (`ConfirmedRequirement` only when
 * quotation matching AND conservative semantic checks succeed).
 */
export function verifyCandidateRequirement(
  id: string,
  rawText: string,
  candidate: RawAiCandidateRequirement,
  ambiguities: readonly AmbiguityFlag[],
  contradictions: readonly ContradictionFlag[],
  usedQuotesCursor: Map<string, number>,
  checkedAt: string,
  wsIndex?: WhitespaceIndex
): VerifiedRequirementResult {
  const index = wsIndex ?? buildWhitespaceIndex(rawText);
  const { matched, rejectedQuotes } = resolveEvidenceQuotes(
    rawText,
    candidate.supportingQuotes,
    usedQuotesCursor,
    index
  );

  const firstQuote = matched[0];
  if (!firstQuote) {
    const clarificationReason =
      candidate.supportingQuotes.length > 0
        ? "Proposed quotation failed exact and whitespace-normalized verification against original client text. Excluded from confirmed scope."
        : candidate.clarificationReason?.trim() ||
          "Unspecified or missing decision requiring direct client confirmation.";

    const missingItem: MissingRequirement = {
      id,
      category: candidate.category,
      title: candidate.title,
      description: candidate.description,
      status: "missing",
      sourceType: "ai_suggested",
      humanReviewStatus: "pending_review",
      clarificationReason,
    };

    return {
      requirement: missingItem,
      rejectedQuotes,
      downgradedFromAiProposal: candidate.proposedStatus === "confirmed",
    };
  }

  const semantic = verifyCandidateSemantics(
    rawText,
    candidate,
    matched,
    ambiguities,
    contradictions
  );

  const evidenceTuple: [typeof firstQuote, ...typeof matched] = [
    firstQuote,
    ...matched.slice(1),
  ];

  if (
    semantic.verifiedStatus === "confirmed" &&
    semantic.verificationStatus === "verified" &&
    !semantic.isExplicitExclusion &&
    !semantic.isConditional
  ) {
    const verifiedDescription =
      candidate.category === "pages_screens"
        ? sanitizeVerifiedPageCountDescription(
            rawText,
            candidate.description,
            firstQuote.quote
          )
        : candidate.description;

    const confirmedItem: ConfirmedRequirement = {
      id,
      category: candidate.category,
      title: candidate.title,
      description: verifiedDescription,
      status: "confirmed",
      sourceType: "client_stated",
      humanReviewStatus: "pending_review",
      evidence: evidenceTuple,
      verification: {
        status: "verified",
        checkedAt,
        reason: semantic.reason,
        semanticNote: semantic.semanticNote,
      },
    };

    return {
      requirement: confirmedItem,
      rejectedQuotes,
      downgradedFromAiProposal: false,
    };
  }

  const formattedTitle = semantic.isExplicitExclusion
    ? candidate.title.startsWith("Explicit exclusion:")
      ? candidate.title
      : `Explicit exclusion: ${candidate.title}`
    : semantic.isConditional
      ? candidate.title.startsWith("Conditional:")
        ? candidate.title
        : `Conditional: ${candidate.title}`
      : candidate.title;

  const itemSourceType =
    semantic.isExplicitExclusion && semantic.verificationStatus === "verified"
      ? ("client_stated" as const)
      : ("ai_suggested" as const);

  const unclearItem: UnclearRequirement = {
    id,
    category: candidate.category,
    title: formattedTitle,
    description: candidate.description,
    status: "unclear",
    sourceType: itemSourceType,
    humanReviewStatus: "pending_review",
    evidence: evidenceTuple,
    verification: {
      status: semantic.verificationStatus,
      checkedAt,
      reason: semantic.reason,
      semanticNote: semantic.semanticNote,
    },
    clarificationReason: candidate.clarificationReason?.trim()
      ? `${candidate.clarificationReason.trim()} — ${semantic.reason}`
      : semantic.reason,
  };

  return {
    requirement: unclearItem,
    rejectedQuotes,
    downgradedFromAiProposal: candidate.proposedStatus === "confirmed",
  };
}
