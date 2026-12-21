export { deduplicateRequirements } from "@/lib/classification/dedupe";
export { decomposeCompoundFunctionalCandidates } from "@/lib/classification/feature-splitter";
export {
  detectContextMissingDecisions,
  hasNamedPageInventory,
} from "@/lib/classification/missing-decisions";
export {
  AI_CATEGORY_ALIASES,
  findExplicitProjectTypeHits,
  recognizeProjectContext,
  stripCompanionModulePhrases,
  stripPageNameAndSectionMentions,
  type ExplicitProjectTypeHit,
  type ProjectContextInfo,
  type ProjectContextKind,
} from "@/lib/classification/project-context";
export {
  buildClientClarificationMessage,
  buildPrioritizedClarificationQuestions,
} from "@/lib/classification/questions";
export {
  buildPhase4Readiness,
  buildPhase5Readiness,
  buildPhase6Readiness,
} from "@/lib/classification/readiness";
