import type {
  BriefListItem,
  BriefSectionContent,
  ClarificationQuestion,
  ContradictionFlag,
  Deliverable,
  EvidenceQuote,
  ProjectBrief,
  QuestionPriority,
  ReadinessScore,
  RequirementCategory,
  RequirementStatus,
  SourceType,
} from "@/types/brief";

export type AcceptanceCriterionOrigin =
  | "client_stated"
  | "missing"
  | "ai_suggested"
  | "user_proposed";

export type AcceptanceCriterionStatus =
  | "confirmed"
  | "pending_confirmation"
  | "missing";

export type AcceptanceCriterionKind =
  | "explicit_acceptance"
  | "measurable_nfr"
  | "sign_off_gap"
  | "suggested";

export interface AcceptanceCriterionRecord {
  readonly id: string;
  readonly text: string;
  readonly origin: AcceptanceCriterionOrigin;
  readonly status: AcceptanceCriterionStatus;
  readonly kind?: AcceptanceCriterionKind;
  readonly linkedRequirementIds: readonly string[];
  readonly linkedRequirementCodes: readonly string[];
  readonly supportingQuotes: readonly EvidenceQuote[];
  readonly note?: string;
}

export type RequirementScopeState =
  | "confirmed_scope"
  | "explicit_exclusion"
  | "pending_client_approval"
  | "unresolved_decision"
  | "user_proposed_addition"
  | "removed_from_draft";

export type RequirementChangeModificationType =
  | "edited"
  | "removed"
  | "added"
  | "restored";

export interface RequirementChangeEntry {
  readonly id: string;
  readonly requirementId: string;
  readonly requirementCode: string;
  readonly section: string;
  readonly originalValue: string;
  readonly modifiedValue: string;
  readonly modificationType: RequirementChangeModificationType;
  readonly pendingApproval: boolean;
  readonly preservedEvidenceQuotes: readonly string[];
  readonly changedAt: string;
}

export interface LinkedDeliverableRef {
  readonly id: string;
  readonly title: string;
  readonly completed: boolean;
  readonly hasVerifiedSource: boolean;
  readonly isOrphaned: boolean;
  readonly supportingQuote: string;
}

export interface LinkedQuestionRef {
  readonly id: string;
  readonly priority: QuestionPriority;
  readonly question: string;
}

export interface LinkedContradictionRef {
  readonly id: string;
  readonly summary: string;
  readonly quotes: readonly EvidenceQuote[];
}

export interface TraceabilityRow {
  readonly requirementId: string;
  readonly requirementCode: string;
  readonly title: string;
  readonly description: string;
  readonly displayDescription: string;
  readonly category: RequirementCategory | "user_addition";
  readonly status: RequirementStatus | "user_proposed";
  readonly sourceType: SourceType;
  readonly scopeStatus: RequirementScopeState;
  readonly pendingApproval: boolean;
  readonly isEdited: boolean;
  readonly isRemovedFromBrief: boolean;
  readonly evidence: readonly EvidenceQuote[];
  readonly linkedDeliverables: readonly LinkedDeliverableRef[];
  readonly acceptanceCriteria: readonly AcceptanceCriterionRecord[];
  readonly linkedQuestions: readonly LinkedQuestionRef[];
  readonly linkedContradictions: readonly LinkedContradictionRef[];
  readonly modificationHistory: readonly RequirementChangeEntry[];
  readonly hasUnsupportedLinks: boolean;
  readonly unsupportedReason?: string;
}

export interface TraceabilityOrphanDeliverable {
  readonly id: string;
  readonly title: string;
  readonly supportingRequirementId: string;
  readonly supportingQuote: string;
  readonly reason: string;
}

export interface TraceabilityRatioMetric {
  readonly count: number;
  readonly total: number;
  readonly label: string;
}

export interface TraceabilityCoverageMetrics {
  readonly confirmedWithEvidence: TraceabilityRatioMetric;
  readonly deliverablesLinkedToVerified: TraceabilityRatioMetric;
  readonly deliverablesWithAcceptanceCriteria: TraceabilityRatioMetric;
  readonly unresolvedWithQuestions: TraceabilityRatioMetric;
  readonly deliverablesWithoutVerifiedSource: TraceabilityRatioMetric;
  readonly deliverableCompletionProgress: TraceabilityRatioMetric;
}

export interface TraceabilityMatrixResult {
  readonly rows: readonly TraceabilityRow[];
  readonly acceptanceCriteria: readonly AcceptanceCriterionRecord[];
  readonly orphanDeliverables: readonly TraceabilityOrphanDeliverable[];
  readonly orphanQuestionLinksCount: number;
  readonly coverage: TraceabilityCoverageMetrics;
  readonly changeHistory: readonly RequirementChangeEntry[];
}

/**
 * Reusable typed snapshot designed to support Phase 13.1 PDF generation
 * without duplicating BriefReady's domain data structures.
 */
export interface BriefExportDocument {
  readonly schemaVersion: "briefready-export/v1";
  readonly generatedAt: string;
  readonly analysisId: string;
  readonly projectType: string;
  readonly humanReviewNotice: ProjectBrief["humanReviewNotice"];
  readonly rawRequest: string;
  readonly overview: BriefSectionContent;
  readonly confirmedRequirements: readonly BriefListItem[];
  readonly confirmedScope: readonly BriefListItem[];
  readonly deliverables: readonly Deliverable[];
  readonly acceptanceCriteria: readonly AcceptanceCriterionRecord[];
  readonly measurableAcceptanceCriteria: readonly AcceptanceCriterionRecord[];
  readonly missingAcceptanceCriteria: readonly AcceptanceCriterionRecord[];
  readonly pendingConfirmationCriteria: readonly AcceptanceCriterionRecord[];
  readonly explicitExclusions: readonly BriefListItem[];
  readonly conditionalRequirements: readonly BriefListItem[];
  readonly unresolvedDecisions: readonly BriefListItem[];
  readonly pendingClientApproval: readonly BriefListItem[];
  readonly userProposedAdditions: readonly BriefListItem[];
  readonly userModifications: readonly RequirementChangeEntry[];
  readonly contradictions: readonly ContradictionFlag[];
  readonly questions: readonly ClarificationQuestion[];
  readonly readiness: ReadinessScore;
  readonly traceability: TraceabilityMatrixResult;
  readonly metadata: {
    readonly totalRequirementsTracked: number;
    readonly hasPendingClientApproval: boolean;
    readonly hasManualEdits: boolean;
    readonly deliverableCompletionCount: number;
  };
}
