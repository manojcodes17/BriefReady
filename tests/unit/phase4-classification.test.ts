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

  it("detects 'modern and user-friendly' and 'fast and secure' independently even when AI cites compound quotes", () => {
    const raw =
      "We need a modern and user-friendly website that is fast and secure.";

    const { flags } = detectAmbiguousExpressions(raw, [
      {
        term: "modern",
        quote: "modern and user-friendly website",
        explanation: "Design expectations need visual examples.",
        suggestedQuestion: "Which sample sites match your taste?",
      },
      {
        term: "fast",
        quote: "that is fast and secure",
        explanation: "Performance target is unquantified.",
        suggestedQuestion: "What target load time applies?",
      },
      {
        term: "modern and user-friendly",
        quote: "modern and user-friendly",
        explanation: "Combined vague terms.",
        suggestedQuestion: "Clarify design and usability.",
      },
    ]);

    const terms = flags.map((f) => f.term.toLowerCase());
    expect(terms).toEqual(["modern", "user-friendly", "fast", "secure"]);
    expect(new Set(flags.map((f) => f.id)).size).toBe(4);
    for (const flag of flags) {
      expect(flag.explanation.length).toBeGreaterThan(10);
      expect(flag.suggestedQuestion.length).toBeGreaterThan(10);
      expect(raw.slice(flag.evidence.startOffset, flag.evidence.endOffset)).toBe(
        flag.evidence.quote
      );
    }
  });

  it("detects hyphenated, multiple single-sentence, and repeated ambiguous expressions independently", () => {
    const raw =
      "Build a modern, user-friendly, easy-to-use, high-quality, blazing-fast, budget-friendly, high-performance portal, plus a modern admin panel that is fast and secure ASAP.";
    const { flags } = detectAmbiguousExpressions(raw, []);
    const terms = flags.map((f) => f.term.toLowerCase());

    expect(terms).toContain("user-friendly");
    expect(terms).toContain("easy-to-use");
    expect(terms).toContain("high-quality");
    expect(terms).toContain("blazing-fast");
    expect(terms).toContain("budget-friendly");
    expect(terms).toContain("high-performance");
    expect(terms).toContain("secure");
    expect(terms).toContain("asap");
    expect(terms.filter((t) => t === "modern")).toHaveLength(2);
    expect(terms.filter((t) => t === "fast")).toHaveLength(1);

    const modernFlags = flags.filter((f) => f.term.toLowerCase() === "modern");
    expect(modernFlags[0]?.evidence.occurrenceIndex).toBe(0);
    expect(modernFlags[1]?.evidence.occurrenceIndex).toBe(1);
    expect(modernFlags[1]!.evidence.startOffset).toBeGreaterThan(
      modernFlags[0]!.evidence.endOffset
    );
  });

  it("keeps broader requirement highlights from suppressing ambiguities and leaves distinct functional requirements intact", () => {
    const checkedAt = "2026-12-20T12:00:00.000Z";
    const rawText =
      "We need user registration and an admin analytics dashboard in a modern and user-friendly website that is fast and secure. If the budget permits, add SSO.";

    const extraction: RawGeminiExtraction = {
      projectCategory: "Web application",
      summaryNotice: "Web portal with registration and admin analytics.",
      candidateRequirements: [
        {
          category: "functional",
          title: "User registration",
          description: "Users can create accounts.",
          proposedStatus: "confirmed",
          supportingQuotes: [
            "We need user registration and an admin analytics dashboard",
          ],
        },
        {
          category: "functional",
          title: "Admin analytics dashboard",
          description: "Admins view usage reports in a dashboard.",
          proposedStatus: "confirmed",
          supportingQuotes: [
            "We need user registration and an admin analytics dashboard",
          ],
        },
        {
          category: "non_functional",
          title: "Quality and UX expectations",
          description: "Should feel modern, user-friendly, fast, and secure.",
          proposedStatus: "unclear",
          supportingQuotes: [
            "modern and user-friendly website that is fast and secure",
          ],
        },
      ],
      conditionalRequirements: [
        {
          title: "Single sign-on (SSO)",
          description: "Optional SSO integration.",
          conditionSummary: "If the budget permits",
          supportingQuotes: ["If the budget permits, add SSO."],
        },
      ],
      explicitExclusions: [],
      ambiguousWording: [
        {
          term: "modern",
          quote: "modern and user-friendly website that is fast and secure",
          explanation: "Subjective styling.",
          suggestedQuestion: "Which visual examples match?",
        },
      ],
      missingDecisions: [],
      potentialContradictions: [],
      clarificationQuestions: [],
    };

    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      extraction,
      "gemini-3.5-flash-lite"
    );

    const functionalTitles = result.requirements
      .filter((r) => r.category === "functional")
      .map((r) => r.title);
    expect(functionalTitles).toContain("User registration");
    expect(functionalTitles).toContain("Admin analytics dashboard");
    expect(
      result.ambiguities.map((a) => a.term.toLowerCase())
    ).toEqual(["modern", "user-friendly", "fast", "secure"]);
    expect(result.brief.scopeOfWork.confirmedScope.map((i) => i.text)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("User registration"),
        expect.stringContaining("Admin analytics dashboard"),
      ])
    );
    expect(result.deliverables.map((d) => d.title)).toEqual([
      "User registration",
      "Admin analytics dashboard",
    ]);
    expect(
      result.requirements.some((r) => r.title === "Conditional: Single sign-on (SSO)")
    ).toBe(true);
    expect(checkedAt.length).toBeGreaterThan(0);
  });

  it("ensures explicitly excluded payments suppress spurious missing payment gateway items and prototype milestones avoid false conflicts", () => {
    const rawText =
      "Build an e-commerce product catalog, and we do not require online payments. Deliver the prototype in three days, with final delivery in 4 weeks.";

    const extraction: RawGeminiExtraction = {
      projectCategory: "E-commerce website",
      summaryNotice: "Catalog site excluding online payments with prototype + final milestones.",
      candidateRequirements: [
        {
          category: "functional",
          title: "Product catalog",
          description: "Display product catalog.",
          proposedStatus: "confirmed",
          supportingQuotes: ["product catalog"],
        },
      ],
      conditionalRequirements: [],
      explicitExclusions: [
        {
          title: "Online payments",
          description: "Client excluded online payments.",
          supportingQuotes: ["we do not require online payments"],
        },
      ],
      ambiguousWording: [],
      missingDecisions: [
        {
          category: "technical",
          title: "Payment Gateway Setup",
          description: "Select payment gateway provider.",
          rationale: "For online payments.",
        },
      ],
      potentialContradictions: [
        {
          summary: "Timeline difference",
          explanation: "Mentions three days and four weeks.",
          supportingQuotes: [
            "prototype in three days",
            "final delivery in 4 weeks",
          ],
        },
      ],
      clarificationQuestions: [
        {
          priority: "high",
          impactArea: "scope",
          category: "technical",
          question: "Which payment gateway should we integrate?",
          rationale: "For checkout.",
        },
      ],
    };

    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      extraction,
      "gemini-3.5-flash-lite"
    );

    expect(
      result.requirements.some(
        (r) =>
          r.status === "missing" && /payment\s+gateway/i.test(r.title)
      )
    ).toBe(false);
    expect(
      result.questions.some((q) => /which\s+payment\s+gateway/i.test(q.question))
    ).toBe(false);
    expect(result.contradictions).toHaveLength(0);
    expect(
      result.warnings.some((w) => w.includes("Staggered milestone statements"))
    ).toBe(true);
  });
});
