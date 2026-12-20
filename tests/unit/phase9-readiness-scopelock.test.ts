import { beforeEach, describe, expect, it } from "vitest";
import { mapGeminiExtractionToAnalysisResult } from "@/lib/ai";
import {
  buildPhase6Readiness,
  recognizeProjectContext,
} from "@/lib/classification";
import { formatDeliverablesChecklistText } from "@/lib/generators/text-export";
import { useBriefStore } from "@/store/brief-store";
import type { RawGeminiExtraction, Requirement } from "@/types/brief";

const CHECKED_AT = "2026-12-20T17:15:00.000Z";

describe("Phase 9 readiness indicator, scope-lock isolation & natural commercial questions", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    useBriefStore.getState().clearWorkspace();
  });

  it("keeps missing, ambiguous, conditional, and conflicting categories unresolved in readiness even without explicit AI contradictions", () => {
    const reqs: Requirement[] = [
      {
        id: "req-b1",
        category: "budget",
        title: "Budget 25k",
        description: "Budget is ₹25,000.",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [
          {
            quote: "₹25,000",
            startOffset: 0,
            endOffset: 7,
            matchType: "exact",
            occurrenceIndex: 0,
          },
        ],
        verification: { status: "verified", checkedAt: CHECKED_AT },
      },
      {
        id: "req-b2",
        category: "budget",
        title: "Budget 60k",
        description: "Max budget is ₹60,000.",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [
          {
            quote: "₹60,000",
            startOffset: 20,
            endOffset: 27,
            matchType: "exact",
            occurrenceIndex: 0,
          },
        ],
        verification: { status: "verified", checkedAt: CHECKED_AT },
      },
      {
        id: "req-d1",
        category: "deadline",
        title: "Deadline A",
        description: "Completed within three days.",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [
          {
            quote: "within three days",
            startOffset: 40,
            endOffset: 57,
            matchType: "exact",
            occurrenceIndex: 0,
          },
        ],
        verification: { status: "verified", checkedAt: CHECKED_AT },
      },
      {
        id: "req-d2",
        category: "deadline",
        title: "Deadline B",
        description: "Final delivery next month.",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [
          {
            quote: "next month",
            startOffset: 70,
            endOffset: 80,
            matchType: "exact",
            occurrenceIndex: 0,
          },
        ],
        verification: { status: "verified", checkedAt: CHECKED_AT },
      },
      {
        id: "req-cond",
        category: "functional",
        title: "Conditional: Live chat",
        description: "Add live chat if budget permits.",
        status: "unclear",
        sourceType: "ai_suggested",
        humanReviewStatus: "pending_review",
        evidence: [
          {
            quote: "add live chat if budget permits",
            startOffset: 90,
            endOffset: 121,
            matchType: "exact",
            occurrenceIndex: 0,
          },
        ],
        verification: { status: "verified", checkedAt: CHECKED_AT },
        clarificationReason: "Conditional request.",
      },
      {
        id: "req-miss-host",
        category: "hosting_deployment",
        title: "Clarify: Hosting & domain?",
        description: "Open clarification question — Hosting omitted.",
        status: "missing",
        sourceType: "ai_suggested",
        humanReviewStatus: "pending_review",
        clarificationReason: "Who owns hosting?",
      },
    ];

    const context = recognizeProjectContext("Build a web app portal");
    const readiness = buildPhase6Readiness(
      context,
      reqs,
      [
        {
          id: "amb-1",
          term: "modern",
          evidence: {
            quote: "modern",
            startOffset: 125,
            endOffset: 131,
            matchType: "exact",
            occurrenceIndex: 0,
          },
          explanation: "Subjective wording.",
          suggestedQuestion: "Share visual references?",
        },
      ],
      [],
      "Build a modern web app"
    );

    expect(readiness.settledCount).toBe(0);
    expect(readiness.applicableTotal).toBe(9);
    expect(
      readiness.categories.find((c) => c.category === "budget")?.status
    ).toBe("unresolved");
    expect(
      readiness.categories.find((c) => c.category === "deadline")?.status
    ).toBe("unresolved");
    expect(
      readiness.categories.find((c) => c.category === "functional_features")?.status
    ).toBe("unresolved");
    expect(
      readiness.categories.find((c) => c.category === "tech_platform_hosting")?.status
    ).toBe("unresolved");
    expect(
      readiness.categories.find((c) => c.category === "design_style")?.status
    ).toBe("unresolved");

    // Non-UI backend adjusts denominator from 9 to 7 accurately
    const headlessContext = recognizeProjectContext(
      "Build a headless backend API only service with no UI."
    );
    const headlessReadiness = buildPhase6Readiness(headlessContext, [], [], []);
    expect(headlessReadiness.applicableTotal).toBe(7);
    expect(headlessReadiness.summaryLabel).toBe("0 of 7 decisions settled");
  });

  it("moves user-edited confirmed requirements out of Confirmed scope into Pending client approval, preserves attribution on revert/reset, and keeps checklist completion separate from client approval", () => {
    const rawText =
      "We need customer login and order tracking. We do not require online payments in the first release. Our budget is ₹50,000 and launch is 15 February 2027.";

    const extraction: RawGeminiExtraction = {
      projectCategory: "Web application",
      summaryNotice: "Login + order tracking portal.",
      candidateRequirements: [
        {
          category: "functional",
          title: "Customer login and order tracking",
          description: "Provide customer login and order tracking.",
          proposedStatus: "confirmed",
          supportingQuotes: ["customer login and order tracking"],
        },
        {
          category: "budget",
          title: "Budget ₹50,000",
          description: "Budget is ₹50,000.",
          proposedStatus: "confirmed",
          supportingQuotes: ["Our budget is ₹50,000"],
        },
        {
          category: "deadline",
          title: "Launch 15 February 2027",
          description: "Launch on 15 February 2027.",
          proposedStatus: "confirmed",
          supportingQuotes: ["launch is 15 February 2027"],
        },
      ],
      conditionalRequirements: [],
      explicitExclusions: [
        {
          title: "Online payments",
          description: "Excluded in the first release.",
          supportingQuotes: [
            "We do not require online payments in the first release.",
          ],
        },
      ],
      ambiguousWording: [],
      missingDecisions: [],
      potentialContradictions: [],
      clarificationQuestions: [],
    };

    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      extraction,
      "gemini-3.5-flash-lite"
    );

    useBriefStore.getState().setAnalysisSuccess(result);
    const baseline = useBriefStore.getState();
    expect(baseline.editedBrief?.scopeOfWork.confirmedScope).toHaveLength(2);
    expect(baseline.editedBrief?.scopeOfWork.explicitExclusions).toHaveLength(1);
    expect(baseline.editedBrief?.scopeOfWork.pendingClientApproval).toHaveLength(0);

    // Editing a confirmed requirement MUST remove it from verified confirmedScope
    // and move it to pendingClientApproval as `user_edited`.
    const loginItem = baseline.editedBrief!.confirmedRequirements[0]!;
    useBriefStore
      .getState()
      .updateBriefListItem(
        "confirmedRequirements",
        loginItem.id,
        "Customer login with SSO and biometrics",
        "Check security budget"
      );

    let state = useBriefStore.getState();
    expect(state.editedBrief?.scopeOfWork.confirmedScope).toHaveLength(1);
    expect(
      state.editedBrief?.scopeOfWork.confirmedScope.some((i) =>
        /SSO/i.test(i.text)
      )
    ).toBe(false);
    expect(state.editedBrief?.scopeOfWork.pendingClientApproval).toHaveLength(1);
    expect(
      state.editedBrief?.scopeOfWork.pendingClientApproval[0]?.sourceType
    ).toBe("user_edited");
    expect(
      state.editedBrief?.scopeOfWork.pendingClientApproval[0]?.text
    ).toContain("Customer login with SSO and biometrics");

    // Toggling all deliverables never promotes unconfirmed edits or alters client sign-off wording
    for (const del of result.deliverables) {
      useBriefStore.getState().toggleDeliverable(del.id);
    }
    const checklistExport = formatDeliverablesChecklistText(
      result.deliverables,
      useBriefStore.getState().checklistProgress
    );
    expect(checklistExport).toContain(
      "user-tracked task progress, not client sign-off"
    );

    // Reverting back to exact originalGeneratedText restores confirmedScope (`client_stated`)
    useBriefStore
      .getState()
      .updateBriefListItem(
        "confirmedRequirements",
        loginItem.id,
        loginItem.originalGeneratedText,
        ""
      );
    state = useBriefStore.getState();
    expect(state.editedBrief?.scopeOfWork.confirmedScope).toHaveLength(2);
    expect(
      state.editedBrief?.scopeOfWork.confirmedScope[0]?.sourceType
    ).toBe("client_stated");
    expect(state.editedBrief?.scopeOfWork.pendingClientApproval).toHaveLength(0);

    // Duplicate user-proposed additions are ignored and verified scope remains separate
    useBriefStore.getState().addUserProposedAddition("Staging preview", "Optional");
    useBriefStore.getState().addUserProposedAddition("staging preview", "Duplicate");
    state = useBriefStore.getState();
    expect(state.editedBrief?.scopeOfWork.userProposedAdditions).toHaveLength(1);
    expect(
      state.editedBrief?.scopeOfWork.userProposedAdditions[0]?.sourceType
    ).toBe("user_added");

    // Removing confirmed requirement removes it from confirmedScope; Reset draft restores everything
    useBriefStore
      .getState()
      .removeBriefListItem("confirmedRequirements", loginItem.id);
    expect(
      useBriefStore.getState().editedBrief?.scopeOfWork.confirmedScope
    ).toHaveLength(1);

    useBriefStore.getState().resetBriefToGenerated();
    state = useBriefStore.getState();
    expect(state.editedBrief?.scopeOfWork.confirmedScope).toHaveLength(2);
    expect(state.editedBrief?.scopeOfWork.userProposedAdditions).toHaveLength(0);
    expect(Object.values(state.checklistProgress).some(Boolean)).toBe(false);
  });

  it("phrases budget and deadline clarification questions naturally while preserving verified evidence quotes", () => {
    const conflictText =
      "We need user registration. Our budget is ₹25,000 for this site. Wait, our max budget is ₹60,000. The site must be completed within three days. Final delivery deadline is next month.";
    const conflictResult = mapGeminiExtractionToAnalysisResult(
      conflictText,
      {
        projectCategory: "Web application",
        summaryNotice: "Registration portal with conflicting numbers.",
        candidateRequirements: [],
        conditionalRequirements: [],
        explicitExclusions: [],
        ambiguousWording: [],
        missingDecisions: [],
        potentialContradictions: [],
        clarificationQuestions: [],
      },
      "gemini-3.5-flash-lite"
    );

    const budgetQ = conflictResult.questions.find(
      (q) => q.category === "budget"
    );
    const deadlineQ = conflictResult.questions.find(
      (q) => q.category === "deadline"
    );

    expect(budgetQ?.question).toContain("budget figures");
    expect(budgetQ?.question).toContain("₹25,000");
    expect(budgetQ?.question).toContain("₹60,000");
    expect(budgetQ?.question).not.toContain("Potential conflict:");

    expect(deadlineQ?.question).toContain("target date");
    expect(deadlineQ?.question).toContain("within three days");
    expect(deadlineQ?.question).toContain("next month");
    expect(deadlineQ?.question).not.toContain("Potential conflict:");

    const missingText = "Build a portfolio website with gallery.";
    const missingResult = mapGeminiExtractionToAnalysisResult(
      missingText,
      {
        projectCategory: "Portfolio",
        summaryNotice: "Portfolio missing budget and deadline.",
        candidateRequirements: [],
        conditionalRequirements: [],
        explicitExclusions: [],
        ambiguousWording: [],
        missingDecisions: [],
        potentialContradictions: [],
        clarificationQuestions: [],
      },
      "gemini-3.5-flash-lite"
    );

    expect(
      missingResult.questions.find((q) => q.category === "budget")?.question
    ).toBe("What budget range do you have allocated for this project?");
    expect(
      missingResult.questions.find((q) => q.category === "deadline")?.question
    ).toBe("What target launch or delivery date are you aiming for?");
  });
});
