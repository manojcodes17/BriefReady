export {
  evaluatePotentialContradictions,
  looksLikeDistinctProjectMilestones,
  normalizeDeadlineComparableKey,
  type QuoteResolverFn,
} from "@/lib/ambiguity/contradictions";
export {
  getContradictionDomain,
  hasDistinctConflictingBudgetAmounts,
  type ConflictDomain,
} from "@/lib/ambiguity/domain";
export { detectAmbiguousExpressions } from "@/lib/ambiguity/vague-terms";
