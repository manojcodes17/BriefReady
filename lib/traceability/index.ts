export {
  buildAcceptanceCriteriaRecords,
  isVerifiedMeasurableAcceptanceRequirement,
  matchAcceptanceCriteriaToItem,
  type BuildAcceptanceCriteriaOptions,
} from "@/lib/traceability/acceptance";
export { computeTraceabilityCoverage } from "@/lib/traceability/coverage";
export {
  buildTraceabilityMatrix,
  type BuildTraceabilityOptions,
} from "@/lib/traceability/engine";
export {
  buildBriefExportDocument,
  type BuildExportDocumentOptions,
} from "@/lib/traceability/export-document";
export {
  allocateNextRequirementCode,
  allocateRequirementCodes,
  formatRequirementCode,
  type RequirementCodeAllocation,
} from "@/lib/traceability/identifiers";
export {
  findLinkedContradictionsForRequirement,
  isValidatedQuestionLink,
  mapValidatedQuestionsToRequirements,
  resolveRequirementBriefState,
  validateDeliverableRelationships,
} from "@/lib/traceability/relationships";
