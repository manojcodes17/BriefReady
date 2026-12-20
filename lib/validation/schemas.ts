import { z } from "zod";
import {
  HUMAN_REVIEW_NOTICE,
  MAX_CLIENT_REQUEST_CHARS,
  MIN_CLIENT_REQUEST_CHARS,
} from "@/lib/security/config";

export const RequirementStatusSchema = z.enum([
  "confirmed",
  "unclear",
  "missing",
]);

export const RequirementCategorySchema = z.enum([
  "objective",
  "project_type",
  "pages_screens",
  "functional",
  "non_functional",
  "deliverable",
  "deadline",
  "budget",
  "technical",
  "hosting_deployment",
  "content_ownership",
  "client_responsibility",
  "developer_responsibility",
  "design",
  "revisions",
  "acceptance_criteria",
]);

export const SourceTypeSchema = z.enum([
  "client_stated",
  "user_edited",
  "user_added",
  "ai_suggested",
]);

export const HumanReviewStatusSchema = z.enum([
  "pending_review",
  "approved",
  "edited",
  "flagged",
]);

export const QuestionPrioritySchema = z.enum(["high", "medium", "low"]);

export const ImpactAreaSchema = z.enum([
  "scope",
  "cost",
  "timeline",
  "security",
  "feasibility",
  "client_responsibility",
]);

export const ReadinessCategoryIdSchema = z.enum([
  "pages_screens",
  "functional_features",
  "content_ownership",
  "deadline",
  "budget",
  "tech_platform_hosting",
  "definition_of_done",
  "revisions",
  "design_style",
]);

export const ReadinessCategoryStatusSchema = z.enum([
  "settled",
  "unresolved",
  "not_applicable",
]);

export const ProcessingModeSchema = z.enum([
  "gemini",
  "unimplemented",
  "fallback",
]);

export const ProjectRequestSchema = z.strictObject({
  rawText: z.string().min(1),
  submittedAt: z.string().min(1),
  characterCount: z.number().int().nonnegative(),
});

export const EvidenceQuoteSchema = z
  .strictObject({
    quote: z.string().min(1),
    startOffset: z.number().int().nonnegative(),
    endOffset: z.number().int().positive(),
    matchType: z.enum(["exact", "normalized_whitespace"]),
    occurrenceIndex: z.number().int().nonnegative(),
  })
  .refine((data) => data.endOffset > data.startOffset, {
    message: "endOffset must be strictly greater than startOffset",
    path: ["endOffset"],
  });

export const EvidenceVerificationSchema = z.strictObject({
  status: z.enum(["verified", "rejected", "unapplicable"]),
  checkedAt: z.string().min(1),
  reason: z.string().min(1).optional(),
  semanticNote: z.string().min(1).optional(),
});

const RequirementBaseShape = {
  id: z.string().min(1),
  category: RequirementCategorySchema,
  title: z.string().min(1),
  description: z.string().min(1),
  sourceType: SourceTypeSchema,
  humanReviewStatus: HumanReviewStatusSchema,
  clarificationReason: z.string().min(1).optional(),
  ambiguityFlagId: z.string().min(1).optional(),
};

export const ConfirmedRequirementSchema = z.strictObject({
  ...RequirementBaseShape,
  status: z.literal("confirmed"),
  evidence: z.tuple([EvidenceQuoteSchema]).rest(EvidenceQuoteSchema),
  verification: z.strictObject({
    status: z.literal("verified"),
    checkedAt: z.string().min(1),
    reason: z.string().min(1).optional(),
    semanticNote: z.string().min(1).optional(),
  }),
});

export const UnclearRequirementSchema = z.strictObject({
  ...RequirementBaseShape,
  status: z.literal("unclear"),
  evidence: z.tuple([EvidenceQuoteSchema]).rest(EvidenceQuoteSchema),
  verification: EvidenceVerificationSchema,
  clarificationReason: z.string().min(1),
});

export const MissingRequirementSchema = z.strictObject({
  ...RequirementBaseShape,
  status: z.literal("missing"),
  clarificationReason: z.string().min(1),
});

export const RequirementSchema = z.discriminatedUnion("status", [
  ConfirmedRequirementSchema,
  UnclearRequirementSchema,
  MissingRequirementSchema,
]);

export const RawAiCandidateRequirementSchema = z.strictObject({
  category: RequirementCategorySchema,
  title: z.string().min(1),
  description: z.string().min(1),
  proposedStatus: RequirementStatusSchema,
  supportingQuotes: z.array(z.string()),
  clarificationReason: z.string().optional(),
  isNegated: z.boolean().optional(),
  isConditional: z.boolean().optional(),
});

export const RawAiConditionalRequirementSchema = z.strictObject({
  title: z.string().min(1),
  description: z.string().min(1),
  conditionSummary: z.string().min(1),
  supportingQuotes: z.array(z.string()),
});

export const RawAiExplicitExclusionSchema = z.strictObject({
  title: z.string().min(1),
  description: z.string().min(1),
  supportingQuotes: z.array(z.string()),
});

export const RawAiAmbiguousExpressionSchema = z.strictObject({
  term: z.string().min(1),
  quote: z.string().min(1),
  explanation: z.string().min(1),
  suggestedQuestion: z.string().min(1),
});

export const RawAiMissingDecisionSchema = z.strictObject({
  category: RequirementCategorySchema,
  title: z.string().min(1),
  description: z.string().min(1),
  rationale: z.string().min(1),
});

export const RawAiPotentialContradictionSchema = z.strictObject({
  summary: z.string().min(1),
  explanation: z.string().min(1),
  supportingQuotes: z.array(z.string()),
});

export const RawAiClarificationQuestionCandidateSchema = z.strictObject({
  priority: QuestionPrioritySchema,
  impactArea: ImpactAreaSchema,
  category: RequirementCategorySchema,
  question: z.string().min(1),
  rationale: z.string().min(1),
});

export const RawGeminiExtractionSchema = z.strictObject({
  projectCategory: z.string().min(1),
  summaryNotice: z.string().min(1),
  candidateRequirements: z.array(RawAiCandidateRequirementSchema),
  conditionalRequirements: z.array(RawAiConditionalRequirementSchema),
  explicitExclusions: z.array(RawAiExplicitExclusionSchema),
  ambiguousWording: z.array(RawAiAmbiguousExpressionSchema),
  missingDecisions: z.array(RawAiMissingDecisionSchema),
  potentialContradictions: z.array(RawAiPotentialContradictionSchema),
  clarificationQuestions: z.array(RawAiClarificationQuestionCandidateSchema),
});

export const AmbiguityFlagSchema = z.strictObject({
  id: z.string().min(1),
  term: z.string().min(1),
  evidence: EvidenceQuoteSchema,
  explanation: z.string().min(1),
  suggestedQuestion: z.string().min(1),
});

export const ContradictionStatementSchema = z.strictObject({
  requirementId: z.string().min(1).optional(),
  evidence: EvidenceQuoteSchema,
});

export const ContradictionFlagSchema = z.strictObject({
  id: z.string().min(1),
  summary: z.string().min(1),
  explanation: z.string().min(1),
  statements: z
    .tuple([ContradictionStatementSchema, ContradictionStatementSchema])
    .rest(ContradictionStatementSchema),
});

export const ReadinessCategoryStateSchema = z.strictObject({
  category: ReadinessCategoryIdSchema,
  label: z.string().min(1),
  status: ReadinessCategoryStatusSchema,
  reason: z.string().min(1),
});

export const ReadinessScoreSchema = z.strictObject({
  settledCount: z.number().int().min(0).max(9),
  applicableTotal: z.number().int().min(0).max(9),
  totalCategories: z.literal(9),
  summaryLabel: z.string().min(1),
  categories: z.array(ReadinessCategoryStateSchema).length(9),
});

export const ClarificationQuestionSchema = z.strictObject({
  id: z.string().min(1),
  priority: QuestionPrioritySchema,
  impactArea: ImpactAreaSchema,
  question: z.string().min(1),
  rationale: z.string().min(1),
  relatedRequirementIds: z.array(z.string().min(1)),
  category: RequirementCategorySchema,
});

export const DeliverableSchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  supportingRequirementId: z.string().min(1),
  supportingQuote: z.string().min(1),
  sourceType: z.enum(["client_stated", "user_edited", "user_added"]),
  completed: z.boolean(),
});

export const BriefSectionContentSchema = z.strictObject({
  value: z.string().min(1),
  originalGeneratedValue: z.string().min(1),
  sourceType: SourceTypeSchema,
  isEdited: z.boolean(),
  linkedRequirementIds: z.array(z.string().min(1)),
});

export const BriefListItemSchema = z.strictObject({
  id: z.string().min(1),
  text: z.string().min(1),
  originalGeneratedText: z.string().min(1),
  sourceType: SourceTypeSchema,
  isEdited: z.boolean(),
  linkedRequirementIds: z.array(z.string().min(1)),
  note: z.string().optional(),
});

export const ProjectBriefSchema = z.strictObject({
  projectType: z.string().min(1),
  overview: BriefSectionContentSchema,
  objectives: z.array(BriefListItemSchema),
  confirmedRequirements: z.array(BriefListItemSchema),
  scopeOfWork: z.strictObject({
    confirmedScope: z.array(BriefListItemSchema),
    explicitExclusions: z.array(BriefListItemSchema).default([]),
    unresolvedDecisions: z.array(BriefListItemSchema),
    pendingClientApproval: z.array(BriefListItemSchema),
    userProposedAdditions: z.array(BriefListItemSchema),
  }),
  deliverablesSummary: z.array(BriefListItemSchema),
  timeline: BriefSectionContentSchema,
  budget: BriefSectionContentSchema,
  technologyAndPlatform: BriefSectionContentSchema,
  hostingAndDeployment: BriefSectionContentSchema,
  responsibilities: z.strictObject({
    client: z.array(BriefListItemSchema),
    developer: z.array(BriefListItemSchema),
  }),
  acceptanceCriteria: z.array(BriefListItemSchema),
  revisionExpectations: BriefSectionContentSchema,
  itemsToBeConfirmed: z.array(BriefListItemSchema),
  humanReviewNotice: z.literal(HUMAN_REVIEW_NOTICE),
});

export const AnalysisResultSchema = z.strictObject({
  analysisId: z.string().min(1),
  createdAt: z.string().min(1),
  processingMode: ProcessingModeSchema,
  projectType: z.string().min(1),
  request: ProjectRequestSchema,
  requirements: z.array(RequirementSchema),
  ambiguities: z.array(AmbiguityFlagSchema),
  contradictions: z.array(ContradictionFlagSchema),
  readiness: ReadinessScoreSchema,
  brief: ProjectBriefSchema,
  deliverables: z.array(DeliverableSchema),
  questions: z.array(ClarificationQuestionSchema),
  clientMessage: z.string(),
  warnings: z.array(z.string()),
});

export const AnalysisErrorCodeSchema = z.enum([
  "EMPTY_INPUT",
  "INVALID_INPUT",
  "INPUT_TOO_LONG",
  "NOT_IMPLEMENTED",
  "RATE_LIMITED",
  "TIMEOUT",
  "AI_ERROR",
  "INVALID_AI_RESPONSE",
  "INTERNAL_ERROR",
]);

export const AnalysisErrorSchema = z.strictObject({
  code: AnalysisErrorCodeSchema,
  message: z.string().min(1),
  retryable: z.boolean(),
  retryAfterSeconds: z.number().int().positive().optional(),
  details: z.record(z.string(), z.array(z.string())).optional(),
});

export const AnalyzeRequestBodySchema = z.strictObject({
  requestText: z
    .string({
      error: "Please provide client request text to analyze.",
    })
    .refine((value) => value.trim().length > 0, {
      message: "Client request text cannot be empty or whitespace only.",
    })
    .refine((value) => value.trim().length >= MIN_CLIENT_REQUEST_CHARS, {
      message: `Client request must contain at least ${MIN_CLIENT_REQUEST_CHARS} non-whitespace characters.`,
    })
    .refine((value) => value.length <= MAX_CLIENT_REQUEST_CHARS, {
      message: `Client request exceeds the ${MAX_CLIENT_REQUEST_CHARS.toLocaleString("en-US")} character maximum limit.`,
    }),
});
