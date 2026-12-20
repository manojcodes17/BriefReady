import { beforeEach, describe, expect, it } from "vitest";
import { computeReadinessScore } from "@/lib/readiness/categories";
import { HUMAN_REVIEW_NOTICE } from "@/lib/security/config";
import { useBriefStore } from "@/store/brief-store";
import type { AnalysisResult } from "@/types/brief";

function buildTestAnalysisResult(): AnalysisResult {
  return {
    analysisId: "analysis-test-1",
    createdAt: "2026-12-20T10:00:00.000Z",
    processingMode: "fallback",
    projectType: "Business website",
    request: {
      rawText:
        "We need a five-page website with a contact form. Budget is ₹25,000.",
      submittedAt: "2026-12-20T10:00:00.000Z",
      characterCount: 68,
    },
    requirements: [
      {
        id: "req-1",
        category: "pages_screens",
        title: "Five-page marketing website",
        description: "Build a five-page website.",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [
          {
            quote: "five-page website",
            startOffset: 10,
            endOffset: 27,
            matchType: "exact",
            occurrenceIndex: 0,
          },
        ],
        verification: {
          status: "verified",
          checkedAt: "2026-12-20T10:00:00.000Z",
        },
      },
      {
        id: "req-2",
        category: "hosting_deployment",
        title: "Hosting ownership",
        description: "Hosting account owner is not stated.",
        status: "missing",
        sourceType: "ai_suggested",
        humanReviewStatus: "pending_review",
        clarificationReason: "Clarify who owns and pays for hosting.",
      },
    ],
    ambiguities: [],
    contradictions: [],
    readiness: computeReadinessScore([]),
    brief: {
      projectType: "Business website",
      overview: {
        value: "Five-page website with contact form.",
        originalGeneratedValue: "Five-page website with contact form.",
        sourceType: "client_stated",
        isEdited: false,
        linkedRequirementIds: ["req-1"],
      },
      objectives: [],
      confirmedRequirements: [],
      scopeOfWork: {
        confirmedScope: [],
        explicitExclusions: [],
        unresolvedDecisions: [],
        pendingClientApproval: [],
        userProposedAdditions: [],
      },
      deliverablesSummary: [],
      timeline: {
        value: "To be confirmed.",
        originalGeneratedValue: "To be confirmed.",
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: [],
      },
      budget: {
        value: "₹25,000",
        originalGeneratedValue: "₹25,000",
        sourceType: "client_stated",
        isEdited: false,
        linkedRequirementIds: [],
      },
      technologyAndPlatform: {
        value: "To be confirmed.",
        originalGeneratedValue: "To be confirmed.",
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: [],
      },
      hostingAndDeployment: {
        value: "To be confirmed.",
        originalGeneratedValue: "To be confirmed.",
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: ["req-2"],
      },
      responsibilities: { client: [], developer: [] },
      acceptanceCriteria: [],
      revisionExpectations: {
        value: "To be confirmed.",
        originalGeneratedValue: "To be confirmed.",
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: [],
      },
      itemsToBeConfirmed: [],
      humanReviewNotice: HUMAN_REVIEW_NOTICE,
    },
    deliverables: [
      {
        id: "del-1",
        title: "Five-page website layout",
        description: "Deliver five agreed pages.",
        supportingRequirementId: "req-1",
        supportingQuote: "five-page website",
        sourceType: "client_stated",
        completed: false,
      },
    ],
    questions: [],
    clientMessage: "",
    warnings: [],
  };
}

describe("useBriefStore", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    useBriefStore.getState().clearWorkspace();
  });

  it("initializes cleanly and keeps client data out of localStorage/sessionStorage", () => {
    const state = useBriefStore.getState();
    expect(state.rawRequest).toBe("");
    expect(state.analysisStatus).toBe("idle");
    expect(state.analysisResult).toBeNull();

    state.setRawRequest("Confidential client project details.");
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it("marks manually edited brief text as user_edited and supports reset", () => {
    const result = buildTestAnalysisResult();
    useBriefStore.getState().setAnalysisSuccess(result);

    useBriefStore
      .getState()
      .updateBriefSection("overview", "Five-page website plus blog section.");

    const afterEdit = useBriefStore.getState();
    expect(afterEdit.hasManualEdits).toBe(true);
    expect(afterEdit.editedBrief?.overview.isEdited).toBe(true);
    expect(afterEdit.editedBrief?.overview.sourceType).toBe("user_edited");

    useBriefStore.getState().resetBriefToGenerated();
    const afterReset = useBriefStore.getState();
    expect(afterReset.hasManualEdits).toBe(false);
    expect(afterReset.editedBrief?.overview.value).toBe(
      "Five-page website with contact form."
    );
    expect(afterReset.editedBrief?.overview.sourceType).toBe("client_stated");
  });

  it("keeps user-proposed scope additions separate from confirmed scope", () => {
    const result = buildTestAnalysisResult();
    useBriefStore.getState().setAnalysisSuccess(result);
    useBriefStore
      .getState()
      .addUserProposedAddition("Optional analytics setup", "Pending approval");

    const edited = useBriefStore.getState().editedBrief;
    expect(edited?.scopeOfWork.confirmedScope).toHaveLength(0);
    expect(edited?.scopeOfWork.userProposedAdditions).toHaveLength(1);
    expect(edited?.scopeOfWork.userProposedAdditions[0]?.sourceType).toBe(
      "user_added"
    );
  });

  it("clears selectedEvidence when selecting a missing requirement", () => {
    const result = buildTestAnalysisResult();
    useBriefStore.getState().setAnalysisSuccess(result);

    expect(useBriefStore.getState().selectedEvidence?.quote).toBe(
      "five-page website"
    );

    useBriefStore.getState().selectRequirement("req-2");
    expect(useBriefStore.getState().selectedRequirementId).toBe("req-2");
    expect(useBriefStore.getState().selectedEvidence).toBeNull();
  });

  it("toggles deliverable completion state without mutating original analysis", () => {
    const result = buildTestAnalysisResult();
    useBriefStore.getState().setAnalysisSuccess(result);

    useBriefStore.getState().toggleDeliverable("del-1");
    expect(useBriefStore.getState().checklistProgress["del-1"]).toBe(true);
    expect(result.deliverables[0]?.completed).toBe(false);
  });

  it("tracks preview fixture mode explicitly and supports removing proposed additions", () => {
    const result = buildTestAnalysisResult();
    useBriefStore.getState().loadPreviewFixture(result);
    expect(useBriefStore.getState().isPreviewFixture).toBe(true);

    useBriefStore.getState().addUserProposedAddition("Analytics setup", "Optional");
    const addedId =
      useBriefStore.getState().editedBrief?.scopeOfWork.userProposedAdditions[0]
        ?.id ?? "";
    expect(addedId).not.toBe("");

    useBriefStore.getState().removeUserProposedAddition(addedId);
    expect(
      useBriefStore.getState().editedBrief?.scopeOfWork.userProposedAdditions
    ).toHaveLength(0);

    useBriefStore.getState().setCategoryFilter("budget");
    expect(useBriefStore.getState().categoryFilter).toBe("budget");

    useBriefStore.getState().startAnalysis();
    expect(useBriefStore.getState().isPreviewFixture).toBe(false);
    expect(useBriefStore.getState().analysisResult).toBeNull();
  });

  it("preserves ai_suggested sourceType when reverting a manually edited unverified section", () => {
    const result = buildTestAnalysisResult();
    useBriefStore.getState().setAnalysisSuccess(result);

    useBriefStore.getState().updateBriefSection("timeline", "Custom date override");
    expect(useBriefStore.getState().editedBrief?.timeline.sourceType).toBe(
      "user_edited"
    );

    useBriefStore.getState().updateBriefSection("timeline", "To be confirmed.");
    expect(useBriefStore.getState().editedBrief?.timeline.sourceType).toBe(
      "ai_suggested"
    );
    expect(useBriefStore.getState().editedBrief?.timeline.isEdited).toBe(false);
  });
});
