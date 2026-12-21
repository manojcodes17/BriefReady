// @vitest-environment node
import { describe, expect, it } from "vitest";
import { getContradictionDomain, hasDistinctConflictingBudgetAmounts } from "@/lib/ambiguity";
import { mapGeminiExtractionToAnalysisResult } from "@/lib/ai";
import { recognizeProjectContext } from "@/lib/classification";
import { SEMANTIC_BENCHMARK_SCENARIOS } from "@/tests/fixtures/semantic-benchmark";
import type { RawGeminiExtraction } from "@/types/brief";

const MODEL = "gemini-3.5-flash-lite";

function makeBaseExtraction(
  overrides: Partial<RawGeminiExtraction> = {}
): RawGeminiExtraction {
  return {
    projectCategory: "Unclear",
    summaryNotice: "Extracted requirements.",
    candidateRequirements: [],
    conditionalRequirements: [],
    explicitExclusions: [],
    ambiguousWording: [],
    missingDecisions: [],
    potentialContradictions: [],
    clarificationQuestions: [],
    ...overrides,
  };
}

describe("Phase 12.2 semantic intelligence benchmark suite (all 16 scenarios)", () => {
  for (const scenario of SEMANTIC_BENCHMARK_SCENARIOS) {
    it(`Scenario ${scenario.number}: ${scenario.title}`, () => {
      const result = mapGeminiExtractionToAnalysisResult(
        scenario.requestText,
        scenario.extraction,
        MODEL
      );

      expect(result.projectType).toBe(scenario.expected.expectedPrimaryProjectType);
      expect(result.brief.projectType).toBe(scenario.expected.expectedPrimaryProjectType);

      if (scenario.expected.expectZeroContradictions) {
        expect(result.contradictions).toHaveLength(0);
      }

      const detectedDomains = result.contradictions.map((c) => getContradictionDomain(c));
      if (scenario.expected.expectProjectTypeConflict) {
        expect(detectedDomains).toContain("project_type");
      } else {
        expect(detectedDomains).not.toContain("project_type");
      }

      for (const expectedDomain of scenario.expected.expectedContradictionDomains) {
        expect(detectedDomains).toContain(expectedDomain);
      }

      const confirmedCorpus = result.requirements
        .filter((r) => r.status === "confirmed")
        .map((r) => `${r.title} ${r.description} ${r.evidence.map((e) => e.quote).join(" ")}`)
        .join(" \n ")
        .toLowerCase();

      for (const kw of scenario.expected.expectedConfirmedKeywords) {
        expect(confirmedCorpus).toContain(kw.toLowerCase());
      }

      const unclearCorpus = result.requirements
        .filter((r) => r.status === "unclear")
        .map((r) => `${r.title} ${r.description} ${r.clarificationReason} ${r.evidence.map((e) => e.quote).join(" ")}`)
        .join(" \n ")
        .toLowerCase();

      for (const kw of scenario.expected.expectedUnclearKeywords) {
        expect(unclearCorpus).toContain(kw.toLowerCase());
      }

      const exclusionCorpus = result.brief.scopeOfWork.explicitExclusions
        .map((e) => `${e.text} ${e.note ?? ""}`)
        .join(" \n ")
        .toLowerCase();

      for (const kw of scenario.expected.expectedExclusionKeywords) {
        expect(exclusionCorpus).toContain(kw.toLowerCase());
      }

      const pendingCorpus = result.brief.scopeOfWork.pendingClientApproval
        .map((p) => `${p.text} ${p.note ?? ""}`)
        .join(" \n ")
        .toLowerCase();

      for (const kw of scenario.expected.expectedConditionalKeywords) {
        expect(pendingCorpus).toContain(kw.toLowerCase());
      }

      const readinessByCategory = new Map(
        result.readiness.categories.map((c) => [c.category, c])
      );
      for (const settledId of scenario.expected.expectedSettledReadinessCategories) {
        const state = readinessByCategory.get(settledId);
        expect({ category: settledId, status: state?.status, reason: state?.reason }).toEqual({
          category: settledId,
          status: "settled",
          reason: expect.any(String),
        });
      }
      for (const unresolvedId of scenario.expected.expectedUnresolvedReadinessCategories) {
        const state = readinessByCategory.get(unresolvedId);
        expect({ category: unresolvedId, status: state?.status, reason: state?.reason }).toEqual({
          category: unresolvedId,
          status: "unresolved",
          reason: expect.any(String),
        });
      }

      if (typeof scenario.expected.minDeliverableCount === "number") {
        expect(result.deliverables.length).toBeGreaterThanOrEqual(
          scenario.expected.minDeliverableCount
        );
      }
      if (typeof scenario.expected.maxDeliverableCount === "number") {
        expect(result.deliverables.length).toBeLessThanOrEqual(
          scenario.expected.maxDeliverableCount
        );
      }

      const deliverablesText = result.deliverables
        .map((d) => `${d.title} ${d.description} ${d.supportingQuote}`)
        .join(" \n ")
        .toLowerCase();

      for (const forbidden of scenario.expected.forbiddenDeliverableKeywords) {
        expect(deliverablesText).not.toContain(forbidden.toLowerCase());
      }

      const questionsText = result.questions
        .map((q) => `${q.question} ${q.rationale}`)
        .join(" \n ")
        .toLowerCase();

      if (scenario.expected.requiredQuestionKeywords && scenario.expected.requiredQuestionKeywords.length > 0) {
        const matchedAnyRequired = scenario.expected.requiredQuestionKeywords.some((kw) =>
          questionsText.includes(kw.toLowerCase())
        );
        expect(matchedAnyRequired).toBe(true);
      }

      for (const forbiddenQ of scenario.expected.forbiddenQuestionKeywords ?? []) {
        expect(questionsText).not.toContain(forbiddenQ.toLowerCase());
      }

      // Every confirmed and unclear requirement must carry verified offset-grounded source quotes
      for (const req of result.requirements) {
        if (req.status === "missing") continue;
        expect(req.evidence.length).toBeGreaterThan(0);
        for (const ev of req.evidence) {
          expect(ev.startOffset).toBeGreaterThanOrEqual(0);
          expect(ev.endOffset).toBeGreaterThan(ev.startOffset);
          expect(ev.endOffset).toBeLessThanOrEqual(scenario.requestText.length);
        }
      }
    });
  }
});

describe("Phase 12.2 targeted edge-case classification & conflict isolation checks", () => {
  it("classifies mobile app with an administration dashboard as Mobile application without conflict", () => {
    const rawText =
      "We need an Android and iOS mobile app with an administration dashboard for content moderation.";
    const ctx = recognizeProjectContext(rawText);
    expect(ctx.projectType).toBe("Mobile application");
    expect(ctx.hasConflictingTypes ?? false).toBe(false);

    const mapped = mapGeminiExtractionToAnalysisResult(
      rawText,
      makeBaseExtraction({
        projectCategory: "Mobile application",
        candidateRequirements: [
          {
            category: "project_type",
            title: "Mobile application",
            description: "Build an Android and iOS mobile app.",
            proposedStatus: "confirmed",
            supportingQuotes: ["Android and iOS mobile app"],
          },
          {
            category: "functional",
            title: "Administration dashboard",
            description: "Provide an administration dashboard for moderation.",
            proposedStatus: "confirmed",
            supportingQuotes: ["administration dashboard for content moderation"],
          },
        ],
      }),
      MODEL
    );

    expect(mapped.projectType).toBe("Mobile application");
    expect(mapped.contradictions).toHaveLength(0);
    expect(mapped.requirements.some((r) => r.status === "confirmed" && /dashboard/i.test(r.title))).toBe(true);
  });

  it("isolates single-sentence deadline conflicts from unrelated confirmed features, page count, and fixed budget", () => {
    const rawText =
      "We need a five-page business website with appointment booking, fixed budget ₹75,000, delivery within 7 days, though final delivery is due 15 March 2027.";
    const mapped = mapGeminiExtractionToAnalysisResult(
      rawText,
      makeBaseExtraction({
        projectCategory: "Business website",
        candidateRequirements: [
          {
            category: "project_type",
            title: "Business website",
            description: "Five-page business website.",
            proposedStatus: "confirmed",
            supportingQuotes: ["five-page business website"],
          },
          {
            category: "functional",
            title: "Appointment booking",
            description: "Appointment booking workflow.",
            proposedStatus: "confirmed",
            supportingQuotes: ["appointment booking"],
          },
          {
            category: "budget",
            title: "Fixed ₹75,000 budget",
            description: "Fixed budget ₹75,000.",
            proposedStatus: "confirmed",
            supportingQuotes: ["fixed budget ₹75,000"],
          },
          {
            category: "deadline",
            title: "Delivery within 7 days",
            description: "Delivery within 7 days.",
            proposedStatus: "confirmed",
            supportingQuotes: ["delivery within 7 days"],
          },
          {
            category: "deadline",
            title: "Final delivery due 15 March 2027",
            description: "Final delivery due 15 March 2027.",
            proposedStatus: "confirmed",
            supportingQuotes: ["final delivery is due 15 March 2027"],
          },
        ],
      }),
      MODEL
    );

    expect(mapped.contradictions.some((c) => getContradictionDomain(c) === "deadline")).toBe(true);
    expect(mapped.brief.budget.sourceType).toBe("client_stated");
    expect(mapped.brief.budget.value).toContain("75,000");
    expect(mapped.brief.timeline.sourceType).toBe("ai_suggested");
    expect(
      mapped.requirements.some(
        (r) => r.status === "confirmed" && r.category === "pages_screens"
      )
    ).toBe(true);
    expect(
      mapped.requirements.some(
        (r) => r.status === "confirmed" && /appointment booking/i.test(r.title)
      )
    ).toBe(true);
  });

  it("distinguishes estimated budgets and optional additional phase-2 spend from valid fixed/range commitments", () => {
    expect(
      hasDistinctConflictingBudgetAmounts("Budget range is ₹50,000 to ₹75,000.")
    ).toBe(false);
    expect(
      hasDistinctConflictingBudgetAmounts(
        "Fixed budget is ₹50,000, with optional additional spend of ₹15,000 for phase 2."
      )
    ).toBe(false);
    expect(
      hasDistinctConflictingBudgetAmounts(
        "Fixed budget is ₹40,000. Actually our maximum budget is ₹65,000."
      )
    ).toBe(true);

    const estimatedText =
      "Build a business website with estimated budget around ₹50,000 and optional additional budget of ₹15,000 if budget permits.";
    const mapped = mapGeminiExtractionToAnalysisResult(
      estimatedText,
      makeBaseExtraction({
        projectCategory: "Business website",
        candidateRequirements: [
          {
            category: "project_type",
            title: "Business website",
            description: "Build a business website.",
            proposedStatus: "confirmed",
            supportingQuotes: ["business website"],
          },
          {
            category: "budget",
            title: "Estimated ₹50,000 budget",
            description: "Estimated budget around ₹50,000.",
            proposedStatus: "confirmed",
            supportingQuotes: ["estimated budget around ₹50,000"],
          },
          {
            category: "budget",
            title: "Optional ₹15,000 phase-2 spend",
            description: "Optional additional budget of ₹15,000.",
            proposedStatus: "confirmed",
            supportingQuotes: [
              "optional additional budget of ₹15,000 if budget permits",
            ],
          },
        ],
      }),
      MODEL
    );

    expect(mapped.contradictions).toHaveLength(0);
    const budgetReqs = mapped.requirements.filter((r) => r.category === "budget");
    expect(budgetReqs.every((r) => r.status === "unclear")).toBe(true);
    expect(
      mapped.readiness.categories.find((c) => c.category === "budget")?.status
    ).toBe("unresolved");
  });

  it("correctly classifies plural AI conflict summaries such as 'deadlines', 'budgets', and 'dates' and isolates their domain", () => {
    const mockEvA = {
      quote: "15 January 2027",
      startOffset: 0,
      endOffset: 15,
      matchType: "exact" as const,
      occurrenceIndex: 0,
    };
    const mockEvB = {
      quote: "15 March 2027",
      startOffset: 20,
      endOffset: 33,
      matchType: "exact" as const,
      occurrenceIndex: 0,
    };

    expect(
      getContradictionDomain({
        id: "c-1",
        summary: "Potential conflict: Conflicting final delivery deadlines provided",
        explanation: "Two different due dates appear.",
        statements: [{ evidence: mockEvA }, { evidence: mockEvB }],
      })
    ).toBe("deadline");

    expect(
      getContradictionDomain({
        id: "c-2",
        summary: "Potential conflict: Competing project budgets stated",
        explanation: "Fixed price figures conflict.",
        statements: [
          { evidence: { ...mockEvA, quote: "₹40,000" } },
          { evidence: { ...mockEvB, quote: "₹65,000" } },
        ],
      })
    ).toBe("budget");

    expect(
      getContradictionDomain({
        id: "c-3",
        summary: "Potential conflict: Ambiguous target dates",
        explanation: "Two launch targets exist.",
        statements: [{ evidence: mockEvA }, { evidence: mockEvB }],
      })
    ).toBe("deadline");
  });
});
