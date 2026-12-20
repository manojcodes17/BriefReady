export {
  buildWhitespaceIndex,
  findExplicitPageCountMatches,
  findQuotationOccurrences,
  resolveEvidenceQuotes,
  type WhitespaceIndex,
} from "@/lib/evidence/quotations";
export {
  CONCRETE_PAGE_COUNT_PATTERN,
  extractLocalClause,
  extractReleaseScopeLimitation,
  RELEASE_SCOPE_LIMIT_PATTERN,
  sanitizeVerifiedPageCountDescription,
  verifyCandidateSemantics,
  type SemanticVerificationOutcome,
} from "@/lib/evidence/semantics";
export {
  verifyCandidateRequirement,
  type VerifiedRequirementResult,
} from "@/lib/evidence/verifier";
