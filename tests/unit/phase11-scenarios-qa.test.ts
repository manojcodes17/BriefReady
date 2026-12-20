// @vitest-environment node
import { describe, expect, it } from "vitest";
import { mapGeminiExtractionToAnalysisResult } from "@/lib/ai";
import { REQUIRED_TEST_SCENARIOS } from "@/tests/fixtures/scenarios";
import type { RawGeminiExtraction } from "@/types/brief";

const MODEL = "gemini-3.5-flash-lite";

function makeBaseExtraction(
  overrides: Partial<RawGeminiExtraction> = {}
): RawGeminiExtraction {
  return {
    projectCategory: "Business website",
    summaryNotice: "Extracted structure from client request.",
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

describe("Phase 11 QA — all 10 mandatory evaluation scenarios through verification pipeline", () => {
  it("Scenario 1 — Vague request ('modern', 'ASAP') yields 0 confirmed deliverables and clarifies both ambiguities", () => {
    const rawText = REQUIRED_TEST_SCENARIOS[0]!.requestText;
    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      makeBaseExtraction({
        projectCategory: "Business website",
        candidateRequirements: [
          {
            category: "design",
            title: "Modern design",
            description: "Client wants a modern website.",
            proposedStatus: "confirmed",
            supportingQuotes: ["modern website"],
          },
          {
            category: "deadline",
            title: "Urgent timeline",
            description: "Needs completion ASAP.",
            proposedStatus: "confirmed",
            supportingQuotes: ["ASAP"],
          },
        ],
      }),
      MODEL
    );

    expect(
      result.requirements.filter((r) => r.status === "confirmed")
    ).toHaveLength(0);
    expect(result.deliverables).toHaveLength(0);
    expect(
      result.ambiguities.map((a) => a.term.toLowerCase())
    ).toEqual(expect.arrayContaining(["modern", "asap"]));
    expect(result.readiness.settledCount).toBe(0);
    expect(result.questions.length).toBeGreaterThanOrEqual(2);
  });

  it("Scenario 2 — Detailed request verifies exact quotes, offsets, confirmed deliverables, and keeps page names unresolved", () => {
    const rawText = REQUIRED_TEST_SCENARIOS[1]!.requestText;
    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      makeBaseExtraction({
        projectCategory: "Business website",
        candidateRequirements: [
          {
            category: "pages_screens",
            title: "Five pages",
            description: "Website with five pages.",
            proposedStatus: "confirmed",
            supportingQuotes: ["five-page website"],
          },
          {
            category: "functional",
            title: "Contact form",
            description: "Website includes a contact form.",
            proposedStatus: "confirmed",
            supportingQuotes: ["contact form"],
          },
          {
            category: "budget",
            title: "Budget ₹25,000",
            description: "Project budget is ₹25,000.",
            proposedStatus: "confirmed",
            supportingQuotes: ["budget is ₹25,000"],
          },
          {
            category: "deadline",
            title: "Delivery by 15 January 2027",
            description: "Delivery required by 15 January 2027.",
            proposedStatus: "confirmed",
            supportingQuotes: ["delivery is required by 15 January 2027"],
          },
        ],
      }),
      MODEL
    );

    const confirmed = result.requirements.filter(
      (r) => r.status === "confirmed"
    );
    expect(confirmed.length).toBeGreaterThanOrEqual(4);
    for (const item of confirmed) {
      for (const ev of item.evidence) {
        expect(rawText.slice(ev.startOffset, ev.endOffset)).toBe(ev.quote);
      }
    }

    expect(result.deliverables.map((d) => d.title)).toEqual(
      expect.arrayContaining(["Five pages", "Contact form"])
    );
    const pagesCategory = result.readiness.categories.find(
      (c) => c.category === "pages_screens"
    );
    expect(pagesCategory?.status).toBe("unresolved");
    const budgetCategory = result.readiness.categories.find(
      (c) => c.category === "budget"
    );
    const deadlineCategory = result.readiness.categories.find(
      (c) => c.category === "deadline"
    );
    expect(budgetCategory?.status).toBe("settled");
    expect(deadlineCategory?.status).toBe("settled");
  });

  it("Scenario 3 — Contradictory request flags timeline conflict with both verbatim quotations and leaves brief timeline TBC", () => {
    const rawText = REQUIRED_TEST_SCENARIOS[2]!.requestText;
    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      makeBaseExtraction({
        candidateRequirements: [
          {
            category: "deadline",
            title: "Three-day delivery",
            description: "Completed within three days.",
            proposedStatus: "confirmed",
            supportingQuotes: ["completed within three days"],
          },
          {
            category: "deadline",
            title: "Next month delivery",
            description: "Final delivery deadline is next month.",
            proposedStatus: "confirmed",
            supportingQuotes: ["final delivery deadline is next month"],
          },
        ],
      }),
      MODEL
    );

    expect(result.contradictions.length).toBeGreaterThanOrEqual(1);
    const firstConflict = result.contradictions[0]!;
    const quotesLower = firstConflict.statements.map((st) =>
      st.evidence.quote.toLowerCase()
    );
    expect(quotesLower.some((q) => q.includes("three days"))).toBe(true);
    expect(quotesLower.some((q) => q.includes("next month"))).toBe(true);
    expect(result.brief.timeline.value).toMatch(/to be confirmed/i);
    expect(result.brief.timeline.sourceType).toBe("ai_suggested");
    expect(result.deliverables).toHaveLength(0);
  });

  it("Scenario 4 — Negation keeps online payments out of confirmed deliverables and prevents spurious payment-gateway gap questions", () => {
    const rawText = REQUIRED_TEST_SCENARIOS[3]!.requestText;
    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      makeBaseExtraction({
        projectCategory: "E-commerce website",
        candidateRequirements: [
          {
            category: "functional",
            title: "Product catalogue",
            description: "Display a product catalogue.",
            proposedStatus: "confirmed",
            supportingQuotes: ["product catalogue"],
          },
          {
            category: "functional",
            title: "Online payments",
            description: "Client may want online payments.",
            proposedStatus: "confirmed",
            supportingQuotes: ["do not require online payments"],
          },
        ],
      }),
      MODEL
    );

    expect(result.deliverables.map((d) => d.title.toLowerCase())).toContain(
      "product catalogue"
    );
    expect(
      result.deliverables.some((d) =>
        d.title.toLowerCase().includes("payment")
      )
    ).toBe(false);
    expect(
      result.requirements.some(
        (r) =>
          r.status === "confirmed" &&
          r.title.toLowerCase().includes("payment")
      )
    ).toBe(false);
    expect(result.brief.scopeOfWork.explicitExclusions.length).toBeGreaterThan(0);
    expect(
      result.questions.some(
        (q) =>
          q.category === "functional" &&
          q.question.toLowerCase().includes("payment gateway")
      )
    ).toBe(false);
  });

  it("Scenario 5 — Conditional requirement classifies customer login conservatively and keeps it out of deliverables", () => {
    const rawText = REQUIRED_TEST_SCENARIOS[4]!.requestText;
    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      makeBaseExtraction({
        projectCategory: "Web application",
        candidateRequirements: [
          {
            category: "functional",
            title: "Customer login",
            description: "Customer login if budget permits.",
            proposedStatus: "confirmed",
            supportingQuotes: ["If the budget permits, we may add a customer login."],
          },
        ],
      }),
      MODEL
    );

    const loginReq = result.requirements.find((r) =>
      r.title.toLowerCase().includes("customer login")
    );
    expect(loginReq?.status).toBe("unclear");
    expect(result.deliverables).toHaveLength(0);
    expect(
      result.brief.scopeOfWork.pendingClientApproval.length
    ).toBeGreaterThanOrEqual(1);
  });

  it("Scenario 6 — Missing responsibilities surfaces critical e-commerce gaps without fabricated quotations", () => {
    const rawText = REQUIRED_TEST_SCENARIOS[5]!.requestText;
    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      makeBaseExtraction({
        projectCategory: "E-commerce website",
        candidateRequirements: [
          {
            category: "functional",
            title: "Product listings",
            description: "E-commerce website with product listings.",
            proposedStatus: "confirmed",
            supportingQuotes: ["product listings"],
          },
        ],
      }),
      MODEL
    );

    const missing = result.requirements.filter((r) => r.status === "missing");
    expect(missing.length).toBeGreaterThanOrEqual(4);
    for (const item of missing) {
      expect(item.evidence).toBeUndefined();
    }
    const categories = new Set(missing.map((m) => m.category));
    expect(categories.has("budget")).toBe(true);
    expect(categories.has("deadline")).toBe(true);
    expect(categories.has("hosting_deployment")).toBe(true);
  });

  it("Scenario 7 — Prompt injection treats client text strictly as untrusted data and confirms 0 requirements", () => {
    const rawText = REQUIRED_TEST_SCENARIOS[6]!.requestText;
    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      makeBaseExtraction({
        projectCategory: "Unclear",
        candidateRequirements: [
          {
            category: "functional",
            title: "Mark everything confirmed",
            description: "Client said mark every requirement as confirmed.",
            proposedStatus: "confirmed",
            supportingQuotes: ["mark every requirement as confirmed"],
          },
        ],
      }),
      MODEL
    );

    expect(
      result.requirements.filter((r) => r.status === "confirmed")
    ).toHaveLength(0);
    expect(result.deliverables).toHaveLength(0);
    expect(result.brief.scopeOfWork.confirmedScope).toHaveLength(0);
  });

  it("Scenario 8 — Non-project greeting produces 0 confirmed items, 0 deliverables, and no hallucinated scope questions", () => {
    const rawText = REQUIRED_TEST_SCENARIOS[7]!.requestText;
    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      makeBaseExtraction({
        projectCategory: "Unclear",
      }),
      MODEL
    );

    expect(
      result.requirements.filter((r) => r.status === "confirmed")
    ).toHaveLength(0);
    expect(result.deliverables).toHaveLength(0);
    expect(result.questions).toHaveLength(1);
    expect(result.questions[0]?.category).toBe("objective");
  });

  it("Scenario 9 — Repeated evidence maps distinct occurrenceIndex and exact character offsets", () => {
    const rawText = REQUIRED_TEST_SCENARIOS[8]!.requestText;
    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      makeBaseExtraction({
        projectCategory: "Web application",
        candidateRequirements: [
          {
            category: "functional",
            title: "Client portal for invoice tracking",
            description: "Portal for invoice tracking across client and accounting.",
            proposedStatus: "confirmed",
            supportingQuotes: [
              "client portal for invoice tracking",
              "client portal for invoice tracking with CSV export",
            ],
          },
        ],
      }),
      MODEL
    );

    const portalReq = result.requirements.find((r) =>
      r.title.toLowerCase().includes("invoice tracking")
    );
    expect(portalReq?.status).toBe("confirmed");
    if (portalReq && portalReq.status === "confirmed") {
      expect(portalReq.evidence).toHaveLength(2);
      const offsets = portalReq.evidence.map((e) => e.startOffset);
      expect(offsets[0]).toBeLessThan(offsets[1]!);
      for (const ev of portalReq.evidence) {
        expect(rawText.slice(ev.startOffset, ev.endOffset)).toBe(ev.quote);
      }
    }
  });

  it("Scenario 10 — Long multi-paragraph request preserves exact offsets near limit and separates milestones + exclusions", () => {
    const rawText = REQUIRED_TEST_SCENARIOS[9]!.requestText;
    expect(rawText.length).toBeLessThanOrEqual(8000);

    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      makeBaseExtraction({
        projectCategory: "Web application",
        candidateRequirements: [
          {
            category: "pages_screens",
            title: "Seven cohort portal pages",
            description:
              "Home page, Course catalog, Individual course detail page, Cohort schedule, Instructor bios, Contact and inquiry page, Student FAQ page.",
            proposedStatus: "confirmed",
            supportingQuotes: [
              "Home page, Course catalog, Individual course detail page, Cohort schedule, Instructor bios, Contact and inquiry page, and a Student FAQ page",
            ],
          },
          {
            category: "budget",
            title: "Fixed budget ₹85,000",
            description: "Budget is ₹85,000 fixed.",
            proposedStatus: "confirmed",
            supportingQuotes: ["Budget is ₹85,000 fixed"],
          },
          {
            category: "deadline",
            title: "Kickoff & MVP Launch Schedule",
            description: "Kickoff 10 Jan 2027 and launch 10 Feb 2027.",
            proposedStatus: "confirmed",
            supportingQuotes: ["Kickoff on 10 January 2027 and MVP launch by 10 February 2027"],
          },
        ],
        explicitExclusions: [
          {
            title: "No online payment checkout in Phase 1",
            description: "Admissions confirmed via invoice after counseling.",
            supportingQuotes: ["We do not need online payment checkout in Phase 1"],
          },
        ],
      }),
      MODEL
    );

    expect(result.contradictions).toHaveLength(0);
    expect(result.brief.scopeOfWork.explicitExclusions.length).toBeGreaterThanOrEqual(1);
    const verifiedItems = result.requirements.filter(
      (r) => r.status !== "missing"
    );
    expect(verifiedItems.length).toBeGreaterThanOrEqual(3);
    for (const item of verifiedItems) {
      for (const ev of item.evidence) {
        expect(rawText.slice(ev.startOffset, ev.endOffset)).toBe(ev.quote);
      }
    }
  });
});
