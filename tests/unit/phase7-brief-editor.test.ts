// @vitest-environment node
import { describe, expect, it } from "vitest";
import { mapGeminiExtractionToAnalysisResult } from "@/lib/ai";
import {
  formatAllOutputsText,
  formatDeliverablesChecklistText,
  formatProjectBriefText,
  generateDeterministicBriefAndDeliverables,
} from "@/lib/generators";
import { HUMAN_REVIEW_NOTICE } from "@/lib/security/config";
import { useBriefStore } from "@/store/brief-store";
import type { RawGeminiExtraction, Requirement } from "@/types/brief";

const CHECKED_AT = "2026-12-20T16:30:00.000Z";

describe("Phase 7 deterministic brief generator, deliverables, conflict isolation & list editing", () => {
  it("keeps conflicting budgets and deadlines unresolved in the brief and excludes conflicting, conditional, and excluded items from deliverables", () => {
    const rawText = [
      "We need customer login and order tracking.",
      "We do not require online payments in the first release.",
      "If the budget permits, we may add an AI chat widget.",
      "Our budget is ₹25,000 for this project. Actually our budget is ₹60,000.",
      "The website must be completed within three days. The final delivery deadline is next month.",
    ].join(" ");

    const extraction: RawGeminiExtraction = {
      projectCategory: "Web application",
      summaryNotice: "Conflicting commercial and deadline brief.",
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
          title: "Initial budget claim",
          description: "Budget is ₹25,000.",
          proposedStatus: "confirmed",
          supportingQuotes: ["Our budget is ₹25,000"],
        },
        {
          category: "budget",
          title: "Revised budget claim",
          description: "Budget is ₹60,000.",
          proposedStatus: "confirmed",
          supportingQuotes: ["our budget is ₹60,000"],
        },
        {
          category: "deadline",
          title: "Early timeline claim",
          description: "Completed within three days.",
          proposedStatus: "confirmed",
          supportingQuotes: ["completed within three days"],
        },
      ],
      conditionalRequirements: [
        {
          title: "AI chat widget",
          description: "Optional AI support chat widget.",
          conditionSummary: "If the budget permits",
          supportingQuotes: ["If the budget permits, we may add an AI chat widget."],
        },
      ],
      explicitExclusions: [
        {
          title: "Online payments",
          description: "Online payments are not needed in the first release.",
          supportingQuotes: ["We do not require online payments in the first release."],
        },
      ],
      ambiguousWording: [],
      missingDecisions: [],
      potentialContradictions: [
        {
          summary: "Conflicting delivery deadlines",
          explanation: "Mentions three days and next month.",
          supportingQuotes: [
            "completed within three days",
            "final delivery deadline is next month",
          ],
        },
      ],
      clarificationQuestions: [],
    };

    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      extraction,
      "gemini-3.5-flash-lite"
    );

    expect(result.brief.humanReviewNotice).toBe(HUMAN_REVIEW_NOTICE);
    expect(result.brief.budget.sourceType).toBe("ai_suggested");
    expect(result.brief.budget.value).toContain("To be confirmed");
    expect(result.brief.timeline.sourceType).toBe("ai_suggested");
    expect(result.brief.timeline.value).toContain("To be confirmed");
    expect(result.brief.technologyAndPlatform.value).toContain("To be confirmed");
    expect(result.brief.hostingAndDeployment.value).toContain("To be confirmed");
    expect(result.brief.revisionExpectations.value).toContain("To be confirmed");
    expect(result.brief.overview.value).not.toContain("₹25,000");
    expect(result.brief.overview.value).not.toContain("₹60,000");
    expect(result.brief.overview.value).not.toContain("three days");

    expect(result.deliverables.map((d) => d.title)).toEqual([
      "Customer login",
      "Order tracking",
    ]);
    expect(
      result.deliverables.some((d) => /chat|payments|three days|budget/i.test(d.title))
    ).toBe(false);
    expect(result.brief.scopeOfWork.explicitExclusions).toHaveLength(1);
    expect(result.brief.scopeOfWork.pendingClientApproval.some((p) => /chat widget/i.test(p.text))).toBe(true);
  });

  it("defensively isolates conflicting confirmed budget nodes directly inside generateDeterministicBriefAndDeliverables", () => {
    const reqs: Requirement[] = [
      {
        id: "req-b1",
        category: "budget",
        title: "Budget option A",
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
        title: "Budget option B",
        description: "Budget is ₹60,000.",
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
    ];

    const { brief, deliverables } = generateDeterministicBriefAndDeliverables(
      "Business website",
      reqs,
      [],
      []
    );
    expect(brief.budget.value).toContain("To be confirmed");
    expect(brief.budget.sourceType).toBe("ai_suggested");
    expect(deliverables).toHaveLength(0);
  });

  it("supports updating brief list items, attaching notes, removing items, exporting text, and resetting to generated baseline", () => {
    useBriefStore.getState().clearWorkspace();

    const rawText =
      "We need customer login and order tracking. Our budget is ₹60,000 and delivery by 20 February 2027.";
    const extraction: RawGeminiExtraction = {
      projectCategory: "Web application",
      summaryNotice: "Customer portal.",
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
          title: "Budget ₹60,000",
          description: "Our budget is ₹60,000.",
          proposedStatus: "confirmed",
          supportingQuotes: ["Our budget is ₹60,000"],
        },
        {
          category: "deadline",
          title: "Delivery 20 February 2027",
          description: "Delivery by 20 February 2027.",
          proposedStatus: "confirmed",
          supportingQuotes: ["delivery by 20 February 2027"],
        },
      ],
      conditionalRequirements: [],
      explicitExclusions: [],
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
    const firstConfId =
      useBriefStore.getState().editedBrief?.confirmedRequirements[0]?.id ?? "";
    expect(firstConfId).not.toBe("");

    // Edit text & add note -> changes Client stated to User edited cleanly
    useBriefStore
      .getState()
      .updateBriefListItem(
        "confirmedRequirements",
        firstConfId,
        "Customer login with email & OTP",
        "Confirm OTP provider before sprint 1"
      );

    const afterEdit = useBriefStore.getState().editedBrief;
    const updatedItem = afterEdit?.confirmedRequirements.find(
      (i) => i.id === firstConfId
    );
    expect(updatedItem?.sourceType).toBe("user_edited");
    expect(updatedItem?.isEdited).toBe(true);
    expect(updatedItem?.note).toBe("Confirm OTP provider before sprint 1");

    const exportedBrief = formatProjectBriefText(afterEdit!);
    expect(exportedBrief).toContain("Customer login with email & OTP [user edited] (Confirm OTP provider before sprint 1)");

    // Remove second confirmed requirement cleanly
    const secondId =
      afterEdit?.confirmedRequirements[1]?.id ?? "";
    useBriefStore
      .getState()
      .removeBriefListItem("confirmedRequirements", secondId);
    expect(
      useBriefStore.getState().editedBrief?.confirmedRequirements
    ).toHaveLength(3);

    // Export checklist & all outputs reflect current user progress cleanly
    useBriefStore.getState().toggleDeliverable(result.deliverables[0]!.id);
    const checklistText = formatDeliverablesChecklistText(
      result.deliverables,
      useBriefStore.getState().checklistProgress
    );
    expect(checklistText).toContain("user-tracked task progress, not client sign-off");
    expect(checklistText).toContain("- [x]");

    const allOutputs = formatAllOutputsText(
      result,
      useBriefStore.getState().editedBrief!,
      useBriefStore.getState().checklistProgress
    );
    expect(allOutputs).toContain("Draft — Requires Human Review");
    expect(allOutputs).toContain("Customer login with email & OTP");

    // Reset restores original verified count & client_stated attribution
    useBriefStore.getState().resetBriefToGenerated();
    const afterReset = useBriefStore.getState();
    expect(afterReset.hasManualEdits).toBe(false);
    expect(afterReset.editedBrief?.confirmedRequirements).toHaveLength(4);
    expect(afterReset.editedBrief?.confirmedRequirements[0]?.sourceType).toBe(
      "client_stated"
    );
    expect(afterReset.editedBrief?.confirmedRequirements[0]?.note).toBeUndefined();
    expect(Object.values(afterReset.checklistProgress).some(Boolean)).toBe(false);
  });
});
