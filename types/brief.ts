import type { HUMAN_REVIEW_NOTICE } from "@/lib/security/config";

export type RequirementStatus = "confirmed" | "unclear" | "missing";

export type RequirementCategory =
  | "objective"
  | "project_type"
  | "pages_screens"
  | "functional"
  | "non_functional"
  | "deliverable"
  | "deadline"
  | "budget"
  | "technical"
  | "hosting_deployment"
  | "content_ownership"
  | "client_responsibility"
  | "developer_responsibility"
  | "design"
  | "revisions"
  | "acceptance_criteria";

export type SourceType =
  | "client_stated"
  | "user_edited"
  | "user_added"
  | "ai_suggested";

export type HumanReviewStatus =
  | "pending_review"
  | "approved"
  | "edited"
  | "flagged";

export type QuestionPriority = "high" | "medium" | "low";

export type ImpactArea =
  | "scope"
  | "cost"
  | "timeline"
  | "security"
  | "feasibility"
  | "client_responsibility";

export type ReadinessCategoryId =
  | "pages_screens"
  | "functional_features"
  | "content_ownership"
  | "deadline"
  | "budget"
  | "tech_platform_hosting"
  | "definition_of_done"
  | "revisions"
  | "design_style";

export type ReadinessCategoryStatus =
  | "settled"
  | "unresolved"
  | "not_applicable";

export type ProcessingMode = "gemini" | "unimplemented" | "fallback";

export interface ProjectRequest {
  rawText: string;
  submittedAt: string;
  characterCount: number;
}

export interface EvidenceQuote {
  quote: string;
  startOffset: number;
  endOffset: number;
  matchType: "exact" | "normalized_whitespace";
  occurrenceIndex: number;
}

export interface EvidenceVerification {
  status: "verified" | "rejected" | "unapplicable";
  checkedAt: string;
  reason?: string;
  semanticNote?: string;
}

interface RequirementBase {
  id: string;
  category: RequirementCategory;
  title: string;
  description: string;
  sourceType: SourceType;
  humanReviewStatus: HumanReviewStatus;
  clarificationReason?: string;
  ambiguityFlagId?: string;
}

export interface ConfirmedRequirement extends RequirementBase {
  status: "confirmed";
  evidence: [EvidenceQuote, ...EvidenceQuote[]];
  verification: EvidenceVerification & { status: "verified" };
}

export interface UnclearRequirement extends RequirementBase {
  status: "unclear";
  evidence: [EvidenceQuote, ...EvidenceQuote[]];
  verification: EvidenceVerification;
  clarificationReason: string;
}

export interface MissingRequirement extends RequirementBase {
  status: "missing";
  clarificationReason: string;
  evidence?: never;
  verification?: never;
}

export type Requirement =
  | ConfirmedRequirement
  | UnclearRequirement
  | MissingRequirement;

/**
 * Unvalidated AI extraction candidate output.
 * Kept strictly separated from verified application Requirement records.
 */
export interface RawAiCandidateRequirement {
  category: RequirementCategory;
  title: string;
  description: string;
  proposedStatus: RequirementStatus;
  supportingQuotes: string[];
  clarificationReason?: string;
  isNegated?: boolean;
  isConditional?: boolean;
}

export interface RawAiConditionalRequirement {
  title: string;
  description: string;
  conditionSummary: string;
  supportingQuotes: string[];
}

export interface RawAiExplicitExclusion {
  title: string;
  description: string;
  supportingQuotes: string[];
}

export interface RawAiAmbiguousExpression {
  term: string;
  quote: string;
  explanation: string;
  suggestedQuestion: string;
}

export interface RawAiMissingDecision {
  category: RequirementCategory;
  title: string;
  description: string;
  rationale: string;
}

export interface RawAiPotentialContradiction {
  summary: string;
  explanation: string;
  supportingQuotes: string[];
}

export interface RawAiClarificationQuestionCandidate {
  priority: QuestionPriority;
  impactArea: ImpactArea;
  category: RequirementCategory;
  question: string;
  rationale: string;
}

/**
 * Top-level structured JSON extraction returned by Gemini before deterministic verification.
 * Always parsed via RawGeminiExtractionSchema and never passed unverified into confirmed scope.
 */
export interface RawGeminiExtraction {
  projectCategory: string;
  summaryNotice: string;
  candidateRequirements: RawAiCandidateRequirement[];
  conditionalRequirements: RawAiConditionalRequirement[];
  explicitExclusions: RawAiExplicitExclusion[];
  ambiguousWording: RawAiAmbiguousExpression[];
  missingDecisions: RawAiMissingDecision[];
  potentialContradictions: RawAiPotentialContradiction[];
  clarificationQuestions: RawAiClarificationQuestionCandidate[];
}

export interface AmbiguityFlag {
  id: string;
  term: string;
  evidence: EvidenceQuote;
  explanation: string;
  suggestedQuestion: string;
}

export interface ContradictionStatement {
  requirementId?: string;
  evidence: EvidenceQuote;
}

export interface ContradictionFlag {
  id: string;
  summary: string;
  explanation: string;
  statements: [ContradictionStatement, ContradictionStatement, ...ContradictionStatement[]];
}

export interface ReadinessCategoryState {
  category: ReadinessCategoryId;
  label: string;
  status: ReadinessCategoryStatus;
  reason: string;
}

export interface ReadinessScore {
  settledCount: number;
  applicableTotal: number;
  totalCategories: 9;
  summaryLabel: string;
  categories: ReadinessCategoryState[];
}

export interface ClarificationQuestion {
  id: string;
  priority: QuestionPriority;
  impactArea: ImpactArea;
  question: string;
  rationale: string;
  relatedRequirementIds: string[];
  category: RequirementCategory;
}

export interface Deliverable {
  id: string;
  title: string;
  description: string;
  supportingRequirementId: string;
  supportingQuote: string;
  sourceType: Extract<SourceType, "client_stated" | "user_edited" | "user_added">;
  completed: boolean;
}

export interface BriefSectionContent {
  value: string;
  originalGeneratedValue: string;
  sourceType: SourceType;
  isEdited: boolean;
  linkedRequirementIds: string[];
}

export interface BriefListItem {
  id: string;
  text: string;
  originalGeneratedText: string;
  sourceType: SourceType;
  isEdited: boolean;
  linkedRequirementIds: string[];
  note?: string;
}

export interface ProjectBrief {
  projectType: string;
  overview: BriefSectionContent;
  objectives: BriefListItem[];
  confirmedRequirements: BriefListItem[];
  scopeOfWork: {
    confirmedScope: BriefListItem[];
    explicitExclusions: BriefListItem[];
    unresolvedDecisions: BriefListItem[];
    pendingClientApproval: BriefListItem[];
    userProposedAdditions: BriefListItem[];
  };
  deliverablesSummary: BriefListItem[];
  timeline: BriefSectionContent;
  budget: BriefSectionContent;
  technologyAndPlatform: BriefSectionContent;
  hostingAndDeployment: BriefSectionContent;
  responsibilities: {
    client: BriefListItem[];
    developer: BriefListItem[];
  };
  acceptanceCriteria: BriefListItem[];
  revisionExpectations: BriefSectionContent;
  itemsToBeConfirmed: BriefListItem[];
  humanReviewNotice: typeof HUMAN_REVIEW_NOTICE;
}

export interface AnalysisResult {
  analysisId: string;
  createdAt: string;
  processingMode: ProcessingMode;
  projectType: string;
  request: ProjectRequest;
  requirements: Requirement[];
  ambiguities: AmbiguityFlag[];
  contradictions: ContradictionFlag[];
  readiness: ReadinessScore;
  brief: ProjectBrief;
  deliverables: Deliverable[];
  questions: ClarificationQuestion[];
  clientMessage: string;
  warnings: string[];
}

export type AnalysisErrorCode =
  | "EMPTY_INPUT"
  | "INVALID_INPUT"
  | "INPUT_TOO_LONG"
  | "NOT_IMPLEMENTED"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "AI_ERROR"
  | "INVALID_AI_RESPONSE"
  | "INTERNAL_ERROR";

export interface AnalysisError {
  code: AnalysisErrorCode;
  message: string;
  retryable: boolean;
  retryAfterSeconds?: number;
  details?: Record<string, string[]>;
}

export interface AnalyzeRequestBody {
  requestText: string;
}
