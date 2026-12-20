import { describe, expect, it } from "vitest";
import {
  detectAmbiguousExpressions,
  evaluatePotentialContradictions,
} from "@/lib/ambiguity";
import { mapGeminiExtractionToAnalysisResult } from "@/lib/ai";
import {
  buildPhase4Readiness,
  buildPrioritizedClarificationQuestions,
  deduplicateRequirements,
  detectContextMissingDecisions,
  recognizeProjectContext,
} from "@/lib/classification";
import type { RawGeminiExtraction, Requirement } from "@/types/brief";

function findQuotesSimple(rawText: string, quotes: readonly string[]) {
  const matched = [];
  for (const q of quotes) {
    const startOffset = rawText.indexOf(q);
    if (startOffset >= 0) {
      matched.push({
        quote: q,
        startOffset,
        endOffset: startOffset + q.length,
        matchType: "exact" as const,
        occurrenceIndex: 0,
      });
    }
  }
  return { matched, ungroundedCount: quotes.length - matched.length };
}

describe("Phase 4 context-aware classification, ambiguity, conflicts & deduplication", () => {
  it("recognizes all 7 primary project contexts plus headless backend and non-project inputs", () => {
    expect(
      recognizeProjectContext("We need a five-page business website with contact form.")
        .projectType
    ).toBe("Business website");
    expect(
      recognizeProjectContext("Build an e-commerce store with shopping cart and SKU catalog.")
        .projectType
    ).toBe("E-commerce website");
    expect(
      recognizeProjectContext("Need a photography portfolio to showcase my work.")
        .projectType
    ).toBe("Portfolio");
    expect(
      recognizeProjectContext("Create an iOS and Android mobile app for delivery tracking.")
        .projectType
    ).toBe("Mobile application");
    expect(
      recognizeProjectContext("We need an inventory management system and CRM.")
        .projectType
    ).toBe("Management system");
    expect(
      recognizeProjectContext("Build a customer portal web app with project dashboards.")
        .projectType
    ).toBe("Web application");
    expect(
      recognizeProjectContext("Launching a multi-tenant SaaS product with subscription plans.")
        .projectType
    ).toBe("SaaS product");

    const backendCtx = recognizeProjectContext(
      "Build a headless API backend service only with no UI screens."
    );
    expect(backendCtx.projectType).toBe("Headless API / Backend service");
    expect(backendCtx.hasUiSurface).toBe(false);

    const nonProject = recognizeProjectContext("Hello, how are you?");
    expect(nonProject.projectType).toBe("Non-project or unclear message");
    expect(nonProject.isNonProject).toBe(true);
  });

  it("generates context-specific missing decisions without overriding explicit exclusions", () => {
    const ecomWithoutPayments = "We need an e-commerce website with product listings.";
    const ecomCtx = recognizeProjectContext(ecomWithoutPayments);
    const ecomMissing = detectContextMissingDecisions(
      ecomCtx,
      ecomWithoutPayments,
      [],
      []
    );
    expect(ecomMissing.some((m) => /online payment/i.test(m.title))).toBe(true);
    expect(ecomMissing.some((m) => m.category === "budget")).toBe(true);

    const ecomWithExclusion =
      "We need an e-commerce website with product listings, and we do not require online payments.";
    const ecomExcludedMissing = detectContextMissingDecisions(
      recognizeProjectContext(ecomWithExclusion),
      ecomWithExclusion,
      [],
      []
    );
    expect(ecomExcludedMissing.some((m) => /online payment/i.test(m.title))).toBe(false);

    const mobileText = "Build a fitness tracking mobile app.";
    const mobileMissing = detectContextMissingDecisions(
      recognizeProjectContext(mobileText),
      mobileText,
      [],
      []
    );
    expect(mobileMissing.some((m) => /Target mobile platforms/i.test(m.title))).toBe(true);
    expect(mobileMissing.some((m) => /App Store/i.test(m.title))).toBe(true);
  });

  it("detects subjective vague expressions deterministically and avoids overlap with AI spans", () => {
    const raw =
      "We need a modern, clean, user-friendly website that is fast, secure, scalable, and affordable ASAP.";
    const { flags } = detectAmbiguousExpressions(raw, [
      {
        term: "modern",
        quote: "modern",
        explanation: "Needs brand references.",
        suggestedQuestion: "Which two sites match your desired style?",
      },
    ]);

    const terms = flags.map((f) => f.term.toLowerCase());
    expect(terms.filter((t) => t === "modern")).toHaveLength(1);
    expect(terms).toContain("clean");
    expect(terms).toContain("user-friendly");
    expect(terms).toContain("fast");
    expect(terms).toContain("secure");
    expect(terms).toContain("scalable");
    expect(terms).toContain("affordable");
    expect(terms).toContain("asap");
    for (const flag of flags) {
      expect(raw.slice(flag.evidence.startOffset, flag.evidence.endOffset)).toBe(
        flag.evidence.quote
      );
    }
  });

  it("distinguishes phased project milestones from genuine potential timeline conflicts", () => {
    const phasedText =
      "Deliver the Phase 1 MVP within two weeks, and roll out the Phase 2 analytics launch next month.";
    const phasedCheck = evaluatePotentialContradictions(
      phasedText,
      [
        {
          summary: "Timeline difference",
          explanation: "Mentions two weeks and next month.",
          supportingQuotes: [
            "Phase 1 MVP within two weeks",
            "Phase 2 analytics launch next month",
          ],
        },
      ],
      findQuotesSimple
    );

    expect(phasedCheck.contradictions).toHaveLength(0);
    expect(phasedCheck.milestoneNotes).toHaveLength(1);

    const competingText =
      "The website must be completed within three days. The final delivery deadline is next month.";
    const conflictCheck = evaluatePotentialContradictions(
      competingText,
      [
        {
          summary: "Conflicting delivery deadlines",
          explanation: "Three-day target conflicts with next-month completion.",
          supportingQuotes: [
            "completed within three days",
            "final delivery deadline is next month",
          ],
        },
      ],
      findQuotesSimple
    );

    expect(conflictCheck.contradictions).toHaveLength(1);
    expect(conflictCheck.contradictions[0]?.summary).toContain("Potential conflict");
  });

  it("consolidates duplicate requirement cards while keeping exclusions distinct", () => {
    const checkedAt = "2026-12-20T12:00:00.000Z";
    const items: Requirement[] = [
      {
        id: "req-1",
        category: "functional",
        title: "Searchable product catalog",
        description: "Catalog with filtering.",
        status: "unclear",
        sourceType: "ai_suggested",
        humanReviewStatus: "pending_review",
        evidence: [
          {
            quote: "product catalog",
            startOffset: 10,
            endOffset: 25,
            matchType: "exact",
            occurrenceIndex: 0,
          },
        ],
        verification: { status: "unapplicable", checkedAt },
        clarificationReason: "Unverified candidate.",
      },
      {
        id: "req-2",
        category: "functional",
        title: "Searchable product catalog",
        description: "Product catalog supporting CSV export.",
        status: "unclear",
        sourceType: "ai_suggested",
        humanReviewStatus: "pending_review",
        evidence: [
          {
            quote: "product catalog",
            startOffset: 80,
            endOffset: 95,
            matchType: "exact",
            occurrenceIndex: 1,
          },
        ],
        verification: { status: "unapplicable", checkedAt },
        clarificationReason: "Unverified candidate.",
      },
      {
        id: "req-3",
        category: "functional",
        title: "Explicit exclusion: Online payments",
        description: "Payments excluded.",
        status: "unclear",
        sourceType: "ai_suggested",
        humanReviewStatus: "pending_review",
        evidence: [
          {
            quote: "do not require online payments",
            startOffset: 120,
            endOffset: 150,
            matchType: "exact",
            occurrenceIndex: 0,
          },
        ],
        verification: { status: "unapplicable", checkedAt },
        clarificationReason: "Explicit exclusion.",
      },
    ];

    const { deduplicated, mergedCount } = deduplicateRequirements(items);
    expect(mergedCount).toBe(1);
    expect(deduplicated).toHaveLength(2);
    expect(deduplicated[0]?.status).toBe("unclear");
    if (deduplicated[0]?.status === "unclear") {
      expect(deduplicated[0].evidence).toHaveLength(2);
    }
  });

  it("defensively detects conditionals and exclusions and updates readiness cleanly", () => {
    const rawText =
      "We need a headless backend API only with no UI. We do not require online payments. If the budget permits, we may add webhook retries.";
    const extraction: RawGeminiExtraction = {
      projectCategory: "API",
      summaryNotice: "Headless API service without UI.",
      candidateRequirements: [
        {
          category: "functional",
          title: "Online payments",
          description: "Mentions online payments.",
          proposedStatus: "confirmed",
          supportingQuotes: ["We do not require online payments."],
        },
        {
          category: "functional",
          title: "Webhook retries",
          description: "Mentions webhook retries.",
          proposedStatus: "confirmed",
          supportingQuotes: ["If the budget permits, we may add webhook retries."],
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

    expect(result.projectType).toBe("Headless API / Backend service");
    expect(result.requirements.every((r) => r.status !== "confirmed")).toBe(true);
    expect(result.deliverables).toHaveLength(0);
    expect(result.requirements.some((r) => r.title.startsWith("Explicit exclusion:"))).toBe(
      true
    );
    expect(result.requirements.some((r) => r.title.startsWith("Conditional:"))).toBe(
      true
    );
    expect(result.readiness.settledCount).toBe(0);
    expect(result.readiness.applicableTotal).toBe(7);
    expect(result.readiness.summaryLabel).toBe("0 of 7 decisions settled");
  });

  it("keeps standard UI projects at 9 applicable readiness categories and generates linked questions", () => {
    const ctx = recognizeProjectContext("We need a SaaS product dashboard.");
    const readiness = buildPhase4Readiness(ctx, [], [], []);
    expect(readiness.applicableTotal).toBe(9);
    expect(readiness.summaryLabel).toBe("0 of 9 decisions settled");
  });

  it("prevents cross-category duplicate missing decisions and redundant topic questions", () => {
    const ecomText = "We need an e-commerce store with product listings.";
    const ctx = recognizeProjectContext(ecomText);
    const missing = detectContextMissingDecisions(
      ctx,
      ecomText,
      [
        {
          category: "technical",
          title: "Payment Gateway Integration",
          description: "No payment provider selected.",
          rationale: "Needed for online payments.",
        },
      ],
      []
    );
    expect(missing.filter((m) => /payment/i.test(m.title))).toHaveLength(1);

    const { questions } = buildPrioritizedClarificationQuestions(
      [
        {
          priority: "high",
          impactArea: "cost",
          category: "budget",
          question: "What is the designated budget for this SaaS launch?",
          rationale: "Scopes features cleanly.",
        },
      ],
      [
        {
          id: "req-missing-budget",
          category: "budget",
          title: "Project Budget",
          description: "No budget stated.",
          status: "missing",
          sourceType: "ai_suggested",
          humanReviewStatus: "pending_review",
          clarificationReason: "Clarify commercial budget.",
        },
      ],
      [],
      [],
      "SaaS product"
    );

    expect(questions.filter((q) => /budget/i.test(q.question))).toHaveLength(1);
    expect(questions[0]?.relatedRequirementIds).toContain("req-missing-budget");
  });
});
