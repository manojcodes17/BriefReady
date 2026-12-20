// @vitest-environment node
import { describe, expect, it } from "vitest";
import { mapGeminiExtractionToAnalysisResult } from "@/lib/ai";
import {
  detectAmbiguousExpressions,
  evaluatePotentialContradictions,
} from "@/lib/ambiguity";
import {
  buildPhase6Readiness,
  decomposeCompoundFunctionalCandidates,
  hasNamedPageInventory,
  recognizeProjectContext,
} from "@/lib/classification";
import { findQuotationOccurrences } from "@/lib/evidence";
import type { RawGeminiExtraction, Requirement } from "@/types/brief";

describe("Phase 6 classification, ambiguity, contradiction detection & deliverable decomposition", () => {
  it("keeps Pages or screens unresolved when only page count is specified alongside functional feature nouns", () => {
    const rawText =
      "We need a 3-page website with a contact form, product catalog, and pricing calculator. Budget is ₹45,000 and final delivery by 15 March 2027.";

    expect(hasNamedPageInventory(rawText)).toBe(false);

    const extraction: RawGeminiExtraction = {
      projectCategory: "Business website",
      summaryNotice: "Three-page website with functional widgets.",
      candidateRequirements: [
        {
          category: "pages_screens",
          title: "Three pages",
          description: "Website with 3 pages.",
          proposedStatus: "confirmed",
          supportingQuotes: ["3-page website"],
        },
        {
          category: "functional",
          title: "Contact form",
          description: "Include a contact form.",
          proposedStatus: "confirmed",
          supportingQuotes: ["contact form"],
        },
        {
          category: "budget",
          title: "Budget of ₹45,000",
          description: "Budget is ₹45,000.",
          proposedStatus: "confirmed",
          supportingQuotes: ["Budget is ₹45,000"],
        },
        {
          category: "deadline",
          title: "Delivery by 15 March 2027",
          description: "Final delivery by 15 March 2027.",
          proposedStatus: "confirmed",
          supportingQuotes: ["final delivery by 15 March 2027"],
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

    expect(
      result.readiness.categories.find((c) => c.category === "pages_screens")
        ?.status
    ).toBe("unresolved");
    expect(
      result.requirements.some(
        (r) => r.category === "pages_screens" && r.status === "missing"
      )
    ).toBe(true);

    // Direct readiness safeguard check even if missing items were not injected
    const ctx = recognizeProjectContext(rawText);
    const confirmedPagesOnly: Requirement[] = [
      {
        id: "req-p",
        category: "pages_screens",
        title: "Three pages",
        description: "Build 3 pages.",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [
          {
            quote: "3-page website",
            startOffset: 10,
            endOffset: 24,
            matchType: "exact",
            occurrenceIndex: 0,
          },
        ],
        verification: {
          status: "verified",
          checkedAt: "2026-12-20T16:00:00.000Z",
        },
      },
    ];
    const directReadiness = buildPhase6Readiness(
      ctx,
      confirmedPagesOnly,
      [],
      [],
      rawText
    );
    expect(
      directReadiness.categories.find((c) => c.category === "pages_screens")
        ?.status
    ).toBe("unresolved");

    // Naming concrete pages settles pages_screens cleanly
    const withNamedPages =
      "We need a 3-page website (Home, Services, and Contact pages) with a contact form.";
    expect(hasNamedPageInventory(withNamedPages)).toBe(true);
  });

  it("splits independently implementable capabilities such as customer login and order tracking into separate deliverables while keeping coupled pairs intact", () => {
    const rawText =
      "We need a web application with customer login and order tracking, plus search and filtering across catalog items. Budget is ₹55,000 and delivery by 10 February 2027.";

    const decomposed = decomposeCompoundFunctionalCandidates(rawText, [
      {
        category: "functional",
        title: "Customer login and order tracking",
        description: "Support customer login and order tracking.",
        proposedStatus: "confirmed",
        supportingQuotes: ["customer login and order tracking"],
      },
      {
        category: "functional",
        title: "Search and filtering",
        description: "Support search and filtering across catalog items.",
        proposedStatus: "confirmed",
        supportingQuotes: ["search and filtering"],
      },
    ]);

    expect(decomposed.map((d) => d.title)).toEqual([
      "Customer login",
      "Order tracking",
      "Search and filtering",
    ]);

    const extraction: RawGeminiExtraction = {
      projectCategory: "Web application",
      summaryNotice: "Web app with login, order tracking, search and filtering.",
      candidateRequirements: [
        {
          category: "functional",
          title: "Customer login and order tracking",
          description: "Provide customer login and order tracking.",
          proposedStatus: "confirmed",
          supportingQuotes: ["customer login and order tracking"],
        },
        {
          category: "functional",
          title: "Search and filtering",
          description: "Search and filtering across catalog items.",
          proposedStatus: "confirmed",
          supportingQuotes: ["search and filtering"],
        },
        {
          category: "budget",
          title: "Fixed budget ₹55,000",
          description: "Budget is ₹55,000.",
          proposedStatus: "confirmed",
          supportingQuotes: ["Budget is ₹55,000"],
        },
        {
          category: "deadline",
          title: "Delivery 10 Feb 2027",
          description: "Delivery by 10 February 2027.",
          proposedStatus: "confirmed",
          supportingQuotes: ["delivery by 10 February 2027"],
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

    expect(result.deliverables.map((d) => d.title)).toEqual([
      "Customer login",
      "Order tracking",
      "Search and filtering",
    ]);
    expect(new Set(result.deliverables.map((d) => d.supportingRequirementId)).size).toBe(3);
  });

  it("detects deadline, budget, and same-feature polarity contradictions deterministically while sparing milestones and unrelated exclusions", () => {
    // 1. Deadline conflict missed by AI still triggers deterministically
    const deadlineRaw =
      "The website must be completed within three days. The final delivery deadline is next month.";
    const deadlineCheck = evaluatePotentialContradictions(
      deadlineRaw,
      [],
      (text, quotes) => ({
        matched: quotes.flatMap((q) => findQuotationOccurrences(text, q).slice(0, 1)),
        ungroundedCount: 0,
      })
    );
    expect(deadlineCheck.contradictions).toHaveLength(1);
    expect(deadlineCheck.contradictions[0]?.summary).toContain("timelines");

    // 2. Budget conflict triggers deterministically without poisoning unrelated deadline readiness
    const budgetConflictRaw =
      "We need customer login. Our budget is ₹25,000 for this site, and final delivery deadline is 20 February 2027. Note max budget is ₹60,000.";
    const budgetResult = mapGeminiExtractionToAnalysisResult(
      budgetConflictRaw,
      {
        projectCategory: "Web application",
        summaryNotice: "App with conflicting budgets.",
        candidateRequirements: [
          {
            category: "functional",
            title: "Customer login",
            description: "Customer login.",
            proposedStatus: "confirmed",
            supportingQuotes: ["customer login"],
          },
          {
            category: "budget",
            title: "Budget",
            description: "Budget ₹25,000.",
            proposedStatus: "confirmed",
            supportingQuotes: ["budget is ₹25,000"],
          },
          {
            category: "deadline",
            title: "Delivery",
            description: "Delivery 20 February 2027.",
            proposedStatus: "confirmed",
            supportingQuotes: ["final delivery deadline is 20 February 2027"],
          },
        ],
        conditionalRequirements: [],
        explicitExclusions: [],
        ambiguousWording: [],
        missingDecisions: [],
        potentialContradictions: [],
        clarificationQuestions: [],
      },
      "gemini-3.5-flash-lite"
    );
    expect(budgetResult.contradictions).toHaveLength(1);
    expect(budgetResult.contradictions[0]?.summary).toMatch(/budget/i);
    expect(
      budgetResult.readiness.categories.find((c) => c.category === "budget")?.status
    ).toBe("unresolved");
    expect(
      budgetResult.readiness.categories.find((c) => c.category === "deadline")
        ?.status
    ).toBe("settled");

    // 3. Direct polarity contradiction on the same feature ("customer login")
    const polarityRaw =
      "We need customer login for buyers. Actually we do not require customer login.";
    const polarityCheck = evaluatePotentialContradictions(
      polarityRaw,
      [],
      () => ({ matched: [], ungroundedCount: 0 })
    );
    expect(polarityCheck.contradictions).toHaveLength(1);
    expect(polarityCheck.contradictions[0]?.summary).toContain("customer login");

    // 4. Unrelated features ("product catalogue, but we do not require online payments") must NOT trigger false conflict
    const cleanNegationRaw =
      "We need a product catalogue, but we do not require online payments.";
    const cleanCheck = evaluatePotentialContradictions(
      cleanNegationRaw,
      [],
      () => ({ matched: [], ungroundedCount: 0 })
    );
    expect(cleanCheck.contradictions).toHaveLength(0);
  });

  it("flags 'similar to another website' and competitor/reference comparisons deterministically", () => {
    const raw =
      "Build a portal similar to another website such as Stripe or competitor sites, and make it easy to use.";
    const { flags } = detectAmbiguousExpressions(raw, []);
    const terms = flags.map((f) => f.term.toLowerCase());
    expect(terms.some((t) => t.includes("similar to another website"))).toBe(true);
    expect(terms.some((t) => t.includes("easy to use"))).toBe(true);
  });
});
