export {
  buildWhitespaceIndex,
  findQuotationOccurrences,
  resolveEvidenceQuotes,
  type WhitespaceIndex,
} from "@/lib/evidence/quotations";
export {
  extractLocalClause,
  verifyCandidateSemantics,
  type SemanticVerificationOutcome,
} from "@/lib/evidence/semantics";
export {
  verifyCandidateRequirement,
  type VerifiedRequirementResult,
} from "@/lib/evidence/verifier";
