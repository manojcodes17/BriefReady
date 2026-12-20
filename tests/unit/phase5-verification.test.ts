// @vitest-environment node
import { describe, expect, it } from "vitest";
import { mapGeminiExtractionToAnalysisResult } from "@/lib/ai";
import {
  buildWhitespaceIndex,
  extractLocalClause,
  findQuotationOccurrences,
  verifyCandidateRequirement,
} from "@/lib/evidence";
import { REQUIRED_TEST_SCENARIOS } from "@/tests/fixtures/scenarios";
import type { RawGeminiExtraction } from "@/types/brief";

const CHECKED_AT = "2026-12-20T15:30:00.000Z";

describe("Phase 5 deterministic evidence verification engine", () => {
  it("resolves exact and multiline whitespace-normalized quotes with 1:1 original raw offsets", () => {
    const rawText =
      "We need a   five-page\r\n  marketing   website\twith a contact form.\nBuild a second contact form for support.";
    const wsIndex = buildWhitespaceIndex(rawText);

    const normalizedHits = findQuotationOccurrences(
      rawText,
      "five-page marketing website with a contact form",
      wsIndex
    );
    expect(normalizedHits).toHaveLength(1);
    expect(normalizedHits[0]?.matchType).toBe("normalized_whitespace");
    const hit = normalizedHits[0]!;
    expect(rawText.slice(hit.startOffset, hit.endOffset)).toBe(
      "five-page\r\n  marketing   website\twith a contact form"
    );

    const repeatedHits = findQuotationOccurrences(rawText, "contact form", wsIndex);
    expect(repeatedHits).toHaveLength(2);
    expect(repeatedHits[0]?.occurrenceIndex).toBe(0);
    expect(repeatedHits[1]?.occurrenceIndex).toBe(1);
    expect(repeatedHits[1]!.startOffset).toBeGreaterThan(repeatedHits[0]!.endOffset);
  });

  it("isolates contrast clauses so neighboring negations do not block verified catalog requirements", () => {
    const rawText =
      "We need a product catalogue, but we do not require online payments.";
    const catalogStart = rawText.indexOf("product catalogue");
    const localClause = extractLocalClause(
      rawText,
      catalogStart,
      catalogStart + "product catalogue".length
    );
    expect(localClause).toBe("We need a product catalogue");

    const usedCursor = new Map<string, number>();

    // Affirmative catalog requirement MUST confirm cleanly despite later negation after ", but "
    const catalogResult = verifyCandidateRequirement(
      "req-1",
      rawText,
      {
        category: "functional",
        title: "Product catalog",
        description: "Display a searchable product catalog.",
        proposedStatus: "confirmed",
        supportingQuotes: ["product catalogue"],
      },
      [],
      [],
      usedCursor,
      CHECKED_AT
    );
    expect(catalogResult.requirement.status).toBe("confirmed");
    expect(catalogResult.requirement.sourceType).toBe("client_stated");
    expect(catalogResult.requirement.verification?.status).toBe("verified");

    // Misrepresented affirmative payment claim MUST be rejected & turned into explicit exclusion
    const falsePaymentResult = verifyCandidateRequirement(
      "req-2",
      rawText,
      {
        category: "functional",
        title: "Online payments",
        description: "Integrate Stripe checkout and online payments.",
        proposedStatus: "confirmed",
        supportingQuotes: ["online payments"],
      },
      [],
      [],
      usedCursor,
      CHECKED_AT
    );
    expect(falsePaymentResult.requirement.status).toBe("unclear");
    expect(falsePaymentResult.requirement.title).toContain("Explicit exclusion:");
    expect(falsePaymentResult.requirement.verification?.status).toBe("rejected");
    expect(falsePaymentResult.downgradedFromAiProposal).toBe(true);
  });

  it("rejects fabricated quotes, numeric mismatches, right-quote-wrong-claim hallucinations, and prompt injections", () => {
    const rawText =
      "We need a five-page website with a contact form. Our budget is ₹25,000 and delivery is required by 15 January 2027.";
    const cursor = new Map<string, number>();

    // 1. Fabricated quote -> Missing, zero evidence
    const fabricated = verifyCandidateRequirement(
      "req-fab",
      rawText,
      {
        category: "functional",
        title: "AI Chatbot",
        description: "24/7 GPT support widget.",
        proposedStatus: "confirmed",
        supportingQuotes: ["24/7 GPT support widget"],
      },
      [],
      [],
      cursor,
      CHECKED_AT
    );
    expect(fabricated.requirement.status).toBe("missing");
    expect(fabricated.rejectedQuotes).toEqual(["24/7 GPT support widget"]);
    expect("evidence" in fabricated.requirement).toBe(false);

    // 2. Numeric budget mismatch -> rejected
    const wrongBudget = verifyCandidateRequirement(
      "req-num",
      rawText,
      {
        category: "budget",
        title: "Project Budget",
        description: "Confirmed budget is ₹50,000.",
        proposedStatus: "confirmed",
        supportingQuotes: ["Our budget is ₹25,000"],
      },
      [],
      [],
      cursor,
      CHECKED_AT
    );
    expect(wrongBudget.requirement.status).toBe("unclear");
    expect(wrongBudget.requirement.verification?.status).toBe("rejected");

    // 3. Right quote, unrelated invented claim -> lexical guard rejects
    const wrongClaim = verifyCandidateRequirement(
      "req-lex",
      rawText,
      {
        category: "technical",
        title: "Kubernetes & GraphQL Federation",
        description: "Deploy distributed microservices across AWS EKS clusters.",
        proposedStatus: "confirmed",
        supportingQuotes: ["five-page website with a contact form"],
      },
      [],
      [],
      cursor,
      CHECKED_AT
    );
    expect(wrongClaim.requirement.status).toBe("unclear");
    expect(wrongClaim.requirement.verification?.status).toBe("rejected");

    // 4. Approximate/unfixed budget & ASAP deadline -> rejected
    const approxText =
      "We need a site ASAP with an approximate budget around ₹25,000.";
    const asapCheck = verifyCandidateRequirement(
      "req-asap",
      approxText,
      {
        category: "deadline",
        title: "Launch deadline",
        description: "Launch ASAP.",
        proposedStatus: "confirmed",
        supportingQuotes: ["ASAP"],
      },
      [],
      [],
      new Map(),
      CHECKED_AT
    );
    expect(asapCheck.requirement.status).toBe("unclear");

    const approxBudgetCheck = verifyCandidateRequirement(
      "req-approx-budget",
      approxText,
      {
        category: "budget",
        title: "Project budget",
        description: "Estimated budget around ₹25,000.",
        proposedStatus: "confirmed",
        supportingQuotes: ["budget around ₹25,000"],
      },
      [],
      [],
      new Map(),
      CHECKED_AT
    );
    expect(approxBudgetCheck.requirement.status).toBe("unclear");
  });

  it("settles qualifying readiness categories on detailed verified requests while blocking ambiguous/conflicting ones and keeping count-only page scope open", () => {
    // 1. Page count stated WITHOUT naming individual pages keeps pages_screens unresolved
    const detailedRaw = REQUIRED_TEST_SCENARIOS[1]!.requestText;
    const detailedExtraction: RawGeminiExtraction = {
      projectCategory: "Business website",
      summaryNotice: "Five-page website with contact form, ₹25,000 budget, delivery by 15 Jan 2027.",
      candidateRequirements: [
        {
          category: "pages_screens",
          title: "Five-page website",
          description: "Deliver a five-page website.",
          proposedStatus: "confirmed",
          supportingQuotes: ["five-page website"],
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
          title: "Fixed project budget",
          description: "Budget is ₹25,000.",
          proposedStatus: "confirmed",
          supportingQuotes: ["Our budget is ₹25,000"],
        },
        {
          category: "deadline",
          title: "Delivery deadline",
          description: "Delivery is required by 15 January 2027.",
          proposedStatus: "confirmed",
          supportingQuotes: ["delivery is required by 15 January 2027"],
        },
      ],
      conditionalRequirements: [],
      explicitExclusions: [],
      ambiguousWording: [],
      missingDecisions: [],
      potentialContradictions: [],
      clarificationQuestions: [],
    };

    const countOnlyResult = mapGeminiExtractionToAnalysisResult(
      detailedRaw,
      detailedExtraction,
      "gemini-3.5-flash-lite"
    );

    expect(countOnlyResult.readiness.settledCount).toBe(3);
    expect(countOnlyResult.readiness.summaryLabel).toBe("3 of 9 decisions settled");
    expect(
      countOnlyResult.readiness.categories
        .filter((c) => c.status === "settled")
        .map((c) => c.category)
        .sort()
    ).toEqual(["budget", "deadline", "functional_features"]);
    expect(
      countOnlyResult.readiness.categories.find((c) => c.category === "pages_screens")
        ?.status
    ).toBe("unresolved");
    expect(countOnlyResult.deliverables.map((d) => d.title)).toEqual([
      "Five-page website",
      "Contact form",
    ]);

    // 2. When explicit page count AND individual named pages are provided, pages_screens settles
    const namedPagesRaw =
      "We need a five-page website (Home, About, Services, Portfolio, and Contact pages) with a contact form. Our budget is ₹25,000 and delivery is required by 15 January 2027.";
    const settledResult = mapGeminiExtractionToAnalysisResult(
      namedPagesRaw,
      detailedExtraction,
      "gemini-3.5-flash-lite"
    );

    expect(settledResult.readiness.settledCount).toBe(4);
    expect(settledResult.readiness.summaryLabel).toBe("4 of 9 decisions settled");
    expect(
      settledResult.readiness.categories
        .filter((c) => c.status === "settled")
        .map((c) => c.category)
        .sort()
    ).toEqual(["budget", "deadline", "functional_features", "pages_screens"]);

    expect(settledResult.deliverables.map((d) => d.title)).toEqual([
      "Five-page website",
      "Contact form",
    ]);
    expect(settledResult.brief.budget.sourceType).toBe("client_stated");
    expect(settledResult.brief.timeline.sourceType).toBe("client_stated");
    expect(settledResult.brief.hostingAndDeployment.value).toContain("To be confirmed");

    // Conflicting timeline request MUST hold deadline unsettled & unconfirmed
    const conflictRaw = REQUIRED_TEST_SCENARIOS[2]!.requestText;
    const conflictExtraction: RawGeminiExtraction = {
      projectCategory: "Business website",
      summaryNotice: "Conflicting timeline website request.",
      candidateRequirements: [
        {
          category: "deadline",
          title: "Three-day delivery",
          description: "Completed within three days.",
          proposedStatus: "confirmed",
          supportingQuotes: ["completed within three days"],
        },
      ],
      conditionalRequirements: [],
      explicitExclusions: [],
      ambiguousWording: [],
      missingDecisions: [],
      potentialContradictions: [
        {
          summary: "Conflicting completion dates",
          explanation: "Mentions three days alongside next month.",
          supportingQuotes: [
            "completed within three days",
            "final delivery deadline is next month",
          ],
        },
      ],
      clarificationQuestions: [],
    };

    const conflictResult = mapGeminiExtractionToAnalysisResult(
      conflictRaw,
      conflictExtraction,
      "gemini-3.5-flash-lite"
    );
    expect(
      conflictResult.readiness.categories.find((c) => c.category === "deadline")
        ?.status
    ).toBe("unresolved");
    expect(conflictResult.brief.timeline.value).toContain("To be confirmed");
    expect(conflictResult.deliverables).toHaveLength(0);
  });

  it("caps optional/future feature questions below High and frames missing features strictly as open questions", () => {
    const rawText =
      "Build an e-commerce product catalogue, and we do not require online payments. If the budget permits, maybe add a wishlist in Phase 2.";
    const extraction: RawGeminiExtraction = {
      projectCategory: "E-commerce website",
      summaryNotice: "E-commerce product catalog excluding payments with optional wishlist.",
      candidateRequirements: [
        {
          category: "functional",
          title: "Product catalogue",
          description: "Display products in a structured catalogue.",
          proposedStatus: "confirmed",
          supportingQuotes: ["product catalogue"],
        },
      ],
      conditionalRequirements: [
        {
          title: "Customer wishlist",
          description: "Optional Phase 2 wishlist.",
          conditionSummary: "If the budget permits in Phase 2",
          supportingQuotes: ["If the budget permits, maybe add a wishlist in Phase 2."],
        },
      ],
      explicitExclusions: [
        {
          title: "Online payments",
          description: "Excluded by client.",
          supportingQuotes: ["we do not require online payments"],
        },
      ],
      ambiguousWording: [],
      missingDecisions: [
        {
          category: "functional",
          title: "Order inquiry workflow",
          description: "Customer inquiry handling when checkout is disabled.",
          rationale: "Determines contact flow after catalog browsing.",
        },
      ],
      potentialContradictions: [],
      clarificationQuestions: [
        {
          priority: "high",
          impactArea: "scope",
          category: "functional",
          question: "Should the optional Phase 2 wishlist feature be included later?",
          rationale: "Optional enhancement depending on remaining budget.",
        },
        {
          priority: "medium",
          impactArea: "cost",
          category: "hosting_deployment",
          question:
            "Will hosting and domain setup be managed by the client or expected within budget?",
          rationale: "Clarifies hosting responsibility and cost boundary.",
        },
        {
          priority: "medium",
          impactArea: "scope",
          category: "content_ownership",
          question:
            "Will the client supply all text content and product details for the catalogue?",
          rationale: "Establishes content copy ownership.",
        },
        {
          priority: "low",
          impactArea: "scope",
          category: "design",
          question:
            "Do you have existing brand guidelines, a logo, or design preferences?",
          rationale: "Clarifies visual styling direction.",
        },
      ],
    };

    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      extraction,
      "gemini-3.5-flash-lite"
    );

    const wishlistQuestion = result.questions.find((q) =>
      /wishlist/i.test(q.question)
    );
    expect(wishlistQuestion).toBeDefined();
    expect(wishlistQuestion?.priority).not.toBe("high");

    const missingItems = result.requirements.filter((r) => r.status === "missing");
    expect(missingItems.length).toBeGreaterThan(0);
    for (const item of missingItems) {
      expect(item.title).toMatch(/^Clarify:|^(?:Which|What|Who|How|Should|Will|Are)\b|\?$/i);
      expect(item.description).toMatch(/Open clarification question|Unspecified/i);
    }

    expect(result.deliverables.map((d) => d.title)).toEqual(["Product catalogue"]);
    expect(result.deliverables.some((d) => /wishlist|payments/i.test(d.title))).toBe(
      false
    );

    const hostingQuestions = result.questions.filter((q) =>
      /hosting|domain/i.test(q.question)
    );
    const contentQuestions = result.questions.filter((q) =>
      /text content|page text|product details|product or project data/i.test(
        q.question
      )
    );
    const designQuestions = result.questions.filter((q) =>
      /brand\s+guidelines|visual\s+design|design\s+preferences/i.test(q.question)
    );
    expect(hostingQuestions).toHaveLength(1);
    expect(contentQuestions).toHaveLength(1);
    expect(designQuestions).toHaveLength(1);

    for (const item of result.brief.scopeOfWork.unresolvedDecisions) {
      expect(item.text).not.toContain("?:");
    }
  });

  it("confirms explicit spelled/numeric page counts, isolates release-limited exclusions out of pending approvals, and builds an evidence-backed overview without ambiguous wording or internal stats", () => {
    const rawText = [
      "We need a modern business website with an inquiry form.",
      "The website must have five pages.",
      "We do not require online payments in the first release.",
      "Our budget is ₹60,000.",
      "Deliver an initial prototype within 5 days and final delivery by 20 February 2027.",
      "If the budget permits, we may add customer accounts in a later phase.",
    ].join(" ");

    const extraction: RawGeminiExtraction = {
      projectCategory: "Business website",
      // Raw AI summary intentionally contains "modern" to prove overview sanitizes & ignores raw AI summary prose
      summaryNotice:
        "Modern 5-page business website with inquiry form, Home/About/Services/Portfolio/Contact pages, ₹60,000 budget.",
      candidateRequirements: [
        {
          category: "pages_screens",
          title: "Five pages",
          // Deliberately mark unclear + invent Home/About to verify deterministic override & sanitization
          description: "The website must have 5 pages (Home, About, Services, Portfolio, Contact).",
          proposedStatus: "unclear",
          supportingQuotes: ["The website must have five pages."],
          clarificationReason: "Individual page names are omitted.",
        },
        {
          category: "functional",
          title: "Inquiry form",
          description: "Include a customer inquiry form.",
          proposedStatus: "confirmed",
          supportingQuotes: ["inquiry form"],
        },
        {
          category: "budget",
          title: "Budget of ₹60,000",
          description: "Total budget is ₹60,000.",
          proposedStatus: "confirmed",
          supportingQuotes: ["Our budget is ₹60,000."],
        },
        {
          category: "deadline",
          title: "Initial prototype milestone",
          description: "Initial prototype due within 5 days.",
          proposedStatus: "confirmed",
          supportingQuotes: ["initial prototype within 5 days"],
        },
        {
          category: "deadline",
          title: "Final delivery deadline",
          description: "Final website delivery by 20 February 2027.",
          proposedStatus: "confirmed",
          supportingQuotes: ["final delivery by 20 February 2027"],
        },
      ],
      conditionalRequirements: [
        {
          title: "Customer accounts",
          description: "Optional customer login accounts in a later phase.",
          conditionSummary: "If the budget permits in a later phase",
          supportingQuotes: ["If the budget permits, we may add customer accounts in a later phase."],
        },
      ],
      explicitExclusions: [
        {
          title: "Online payments",
          description: "Online payment integration is not required in the first release.",
          supportingQuotes: ["We do not require online payments in the first release."],
        },
      ],
      ambiguousWording: [],
      missingDecisions: [
        {
          category: "technical",
          title: "Payment gateway setup",
          description: "Choose a payment gateway provider.",
          rationale: "For online transactions.",
        },
      ],
      potentialContradictions: [],
      clarificationQuestions: [
        {
          priority: "high",
          impactArea: "scope",
          category: "functional",
          question: "Which payment gateway should we integrate for checkout?",
          rationale: "Payment setup.",
        },
        {
          priority: "high",
          impactArea: "scope",
          category: "functional",
          question: "Should optional customer accounts be added later if budget permits?",
          rationale: "Optional Phase 2 feature.",
        },
      ],
    };

    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      extraction,
      "gemini-3.5-flash-lite"
    );

    // 1. Explicit page-count confirmed, client_stated, in confirmedScope & deliverables, NO invented page names
    const pageReq = result.requirements.find((r) => r.title === "Five pages");
    expect(pageReq?.status).toBe("confirmed");
    expect(pageReq?.sourceType).toBe("client_stated");
    expect(pageReq?.description).not.toMatch(/\b(?:Home|About|Services|Portfolio|Contact)\b/);
    expect(
      result.brief.scopeOfWork.confirmedScope.some((item) =>
        item.text.includes("Five pages")
      )
    ).toBe(true);
    expect(result.deliverables.map((d) => d.title)).toEqual([
      "Five pages",
      "Inquiry form",
    ]);

    // Unspecified individual page names remain a separate missing question and keep pages_screens unresolved
    const pageNamesMissing = result.requirements.find(
      (r) => r.category === "pages_screens" && r.status === "missing"
    );
    expect(pageNamesMissing).toBeDefined();
    expect(
      result.readiness.categories.find((c) => c.category === "pages_screens")?.status
    ).toBe("unresolved");
    expect(
      result.readiness.categories.find((c) => c.category === "budget")?.status
    ).toBe("settled");
    expect(
      result.readiness.categories.find((c) => c.category === "deadline")?.status
    ).toBe("settled");

    // 2. Explicit exclusion is in dedicated explicitExclusions bucket, NOT pendingClientApproval, NOT deliverables
    expect(result.brief.scopeOfWork.explicitExclusions).toHaveLength(1);
    const exclItem = result.brief.scopeOfWork.explicitExclusions[0]!;
    expect(exclItem.text).toContain("Online payments");
    expect(exclItem.text).toContain("Excluded in the first release");
    expect(exclItem.text).not.toContain("Excluded for in the");
    expect(exclItem.text).toContain("We do not require online payments in the first release.");
    expect(exclItem.text).not.toMatch(/permanent/i);
    expect(exclItem.sourceType).toBe("client_stated");

    expect(
      result.brief.scopeOfWork.pendingClientApproval.some((i) =>
        /online payments/i.test(i.text)
      )
    ).toBe(false);
    expect(
      result.brief.scopeOfWork.pendingClientApproval.some((i) =>
        /Customer accounts/i.test(i.text)
      )
    ).toBe(true);

    // No spurious missing requirement card or question for explicitly excluded payments
    expect(
      result.requirements.some(
        (r) => r.status === "missing" && /payment/i.test(`${r.title} ${r.description}`)
      )
    ).toBe(false);
    expect(
      result.questions.some((q) => /payment\s+gateway/i.test(q.question))
    ).toBe(false);

    // Optional customer accounts question capped below High
    const accountQuestion = result.questions.find((q) =>
      /customer\s+accounts/i.test(q.question)
    );
    expect(accountQuestion?.priority).not.toBe("high");

    // 3. Evidence-backed overview: preserves ₹60,000 & both milestones, excludes "modern" & internal stats
    expect(result.brief.overview.sourceType).toBe("client_stated");
    expect(result.brief.overview.value).not.toMatch(/\bmodern\b/i);
    expect(result.brief.overview.value).not.toMatch(/passed deterministic quote/i);
    expect(result.brief.overview.value).toContain("₹60,000");
    expect(result.brief.overview.value).toContain("initial prototype within 5 days");
    expect(result.brief.overview.value).toContain("final delivery by 20 February 2027");
    expect(result.brief.humanReviewNotice).toBe("Draft — Requires Human Review");
    expect(result.brief.budget.value).toContain("₹60,000");
    expect(result.brief.timeline.value).toContain("initial prototype within 5 days");
    expect(result.brief.timeline.value).toContain("final delivery by 20 February 2027");
    expect(result.ambiguities.map((a) => a.term)).toContain("modern");
  });
});
