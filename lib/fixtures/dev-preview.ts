import { computeReadinessScore } from "@/lib/readiness/categories";
import { HUMAN_REVIEW_NOTICE } from "@/lib/security/config";
import { AnalysisResultSchema } from "@/lib/validation/schemas";
import type { AnalysisResult, EvidenceQuote } from "@/types/brief";

export interface SampleRequestPreset {
  id: string;
  label: string;
  requestText: string;
}

export const SAMPLE_REQUEST_PRESETS: readonly SampleRequestPreset[] = [
  {
    id: "business",
    label: "Business website",
    requestText:
      "We need a modern five-page business website with a contact form and service showcase. Our budget is ₹25,000 and delivery is required by 15 January 2027. If the budget permits, we may add a customer login, but we do not require online payments.",
  },
  {
    id: "vague",
    label: "Vague request",
    requestText:
      "We need a modern website ASAP. It should be clean, fast, user-friendly, and similar to top agency sites.",
  },
  {
    id: "contradiction",
    label: "Contradictory timeline",
    requestText:
      "The website must be completed within three days. Our budget is ₹40,000 and the final delivery deadline is next month.",
  },
  {
    id: "ecommerce",
    label: "E-commerce scope",
    requestText:
      "We need an e-commerce website with product listings, category search, and order inquiry support.",
  },
  {
    id: "portfolio",
    label: "Portfolio website",
    requestText:
      "Build a minimal photography portfolio website to showcase my work across case studies and an inquiry form.",
  },
  {
    id: "mobile",
    label: "Mobile application",
    requestText:
      "We want a user-friendly mobile app for fitness tracking with push reminders and workout logs.",
  },
  {
    id: "management",
    label: "Management system",
    requestText:
      "Create an internal clinic management system for patient appointments, billing invoices, and staff attendance.",
  },
  {
    id: "saas",
    label: "SaaS product",
    requestText:
      "Launch a scalable multi-tenant SaaS product for team retrospectives with monthly subscriptions and workspace analytics.",
  },
] as const;

const PREVIEW_RAW_TEXT = [
  "Hi team, we need a modern five-page website with a contact form and a searchable product catalog.",
  "Our marketing lead also asked that the product catalog support CSV import for 120 items.",
  "We do not require online payments in this release.",
  "The initial site must be completed within three days, though our final delivery deadline is 25 January 2027.",
  "Our budget is ₹35,000 total. If the budget permits, we may add a customer login later.",
].join("\n");

function quoteFromText(
  source: string,
  quote: string,
  occurrenceIndex = 0
): EvidenceQuote {
  let searchFrom = 0;
  let foundIndex = -1;

  for (let i = 0; i <= occurrenceIndex; i += 1) {
    foundIndex = source.indexOf(quote, searchFrom);
    if (foundIndex === -1) {
      throw new Error(
        `Fixture quote not found at occurrence ${occurrenceIndex}: ${quote}`
      );
    }
    searchFrom = foundIndex + quote.length;
  }

  return {
    quote,
    startOffset: foundIndex,
    endOffset: foundIndex + quote.length,
    matchType: "exact",
    occurrenceIndex,
  };
}

/**
 * Generates a schema-validated development UI preview fixture.
 * Strictly for Phase 2 interface inspection — never returned by /api/analyze
 * and always labelled in the UI as sample fixture data rather than AI output.
 */
export function createDevPreviewFixture(): AnalysisResult {
  const checkedAt = "2026-12-20T09:00:00.000Z";

  const pagesQuote = quoteFromText(
    PREVIEW_RAW_TEXT,
    "five-page website with a contact form"
  );
  const catalogQuote1 = quoteFromText(
    PREVIEW_RAW_TEXT,
    "product catalog",
    0
  );
  const catalogQuote2 = quoteFromText(
    PREVIEW_RAW_TEXT,
    "product catalog",
    1
  );
  const csvQuote = quoteFromText(
    PREVIEW_RAW_TEXT,
    "support CSV import for 120 items"
  );
  const budgetQuote = quoteFromText(
    PREVIEW_RAW_TEXT,
    "Our budget is ₹35,000 total"
  );
  const negationQuote = quoteFromText(
    PREVIEW_RAW_TEXT,
    "We do not require online payments in this release."
  );
  const modernQuote = quoteFromText(PREVIEW_RAW_TEXT, "modern");
  const conditionalLoginQuote = quoteFromText(
    PREVIEW_RAW_TEXT,
    "If the budget permits, we may add a customer login later."
  );
  const conflictQuote1 = quoteFromText(
    PREVIEW_RAW_TEXT,
    "completed within three days"
  );
  const conflictQuote2 = quoteFromText(
    PREVIEW_RAW_TEXT,
    "final delivery deadline is 25 January 2027"
  );

  const readiness = computeReadinessScore([
    {
      category: "pages_screens",
      label: "Pages or screens",
      status: "settled",
      reason: "Five-page website scope is explicitly stated.",
    },
    {
      category: "functional_features",
      label: "Functional features",
      status: "unresolved",
      reason:
        "Contact form and product catalog are stated, while customer login remains conditional.",
    },
    {
      category: "content_ownership",
      label: "Content ownership",
      status: "unresolved",
      reason:
        "Client has not confirmed who provides page copy, product photos, or the CSV file.",
    },
    {
      category: "deadline",
      label: "Deadline",
      status: "unresolved",
      reason:
        "Two conflicting timelines exist ('within three days' vs '25 January 2027').",
    },
    {
      category: "budget",
      label: "Budget",
      status: "settled",
      reason: "Total budget of ₹35,000 is explicitly stated.",
    },
    {
      category: "tech_platform_hosting",
      label: "Technology, platform and hosting",
      status: "unresolved",
      reason:
        "Hosting account, domain ownership, and platform constraints are omitted.",
    },
    {
      category: "definition_of_done",
      label: "Definition of done and acceptance criteria",
      status: "unresolved",
      reason: "Acceptance and launch sign-off criteria are not specified.",
    },
    {
      category: "revisions",
      label: "Revisions",
      status: "unresolved",
      reason: "Number of included revision rounds is not specified.",
    },
    {
      category: "design_style",
      label: "Design style",
      status: "unresolved",
      reason: "'modern' is subjective and needs concrete visual direction.",
    },
  ]);

  const fixture: AnalysisResult = {
    analysisId: "dev-preview-fixture-001",
    createdAt: checkedAt,
    processingMode: "fallback",
    projectType: "Business website with product catalog",
    request: {
      rawText: PREVIEW_RAW_TEXT,
      submittedAt: checkedAt,
      characterCount: PREVIEW_RAW_TEXT.length,
    },
    requirements: [
      {
        id: "req-pages",
        category: "pages_screens",
        title: "Five-page website with contact form",
        description:
          "Deliver a five-page website including a functional contact inquiry form.",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [pagesQuote],
        verification: {
          status: "verified",
          checkedAt,
        },
      },
      {
        id: "req-catalog",
        category: "functional",
        title: "Searchable product catalog with CSV import",
        description:
          "Provide a searchable product catalog supporting CSV import for 120 items (online payments explicitly excluded).",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [catalogQuote1, catalogQuote2, csvQuote, negationQuote],
        verification: {
          status: "verified",
          checkedAt,
          semanticNote:
            "Negation preserved: online payments are explicitly excluded in this release.",
        },
      },
      {
        id: "req-budget",
        category: "budget",
        title: "Fixed total budget of ₹35,000",
        description: "Client stated a total budget ceiling of ₹35,000.",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [budgetQuote],
        verification: {
          status: "verified",
          checkedAt,
        },
      },
      {
        id: "req-timeline",
        category: "deadline",
        title: "Conflicting delivery timeline expectations",
        description:
          "Initial completion is stated as 'within three days' alongside a final delivery deadline of 25 January 2027.",
        status: "unclear",
        sourceType: "client_stated",
        humanReviewStatus: "flagged",
        clarificationReason:
          "Clarify whether three days refers to an initial draft/wireframe or conflicts with the 25 January 2027 launch date.",
        evidence: [conflictQuote1, conflictQuote2],
        verification: {
          status: "verified",
          checkedAt,
          semanticNote: "Contradictory timeline statements flagged for review.",
        },
      },
      {
        id: "req-design",
        category: "design",
        title: "Subjective design expectation ('modern')",
        description:
          "Client requested a 'modern' aesthetic without concrete visual references, colors, or brand guidelines.",
        status: "unclear",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        clarificationReason:
          "'Modern' is subjective and can mean minimal editorial, high-contrast dark UI, or corporate marketing layouts.",
        ambiguityFlagId: "amb-modern",
        evidence: [modernQuote],
        verification: {
          status: "verified",
          checkedAt,
        },
      },
      {
        id: "req-login",
        category: "functional",
        title: "Conditional customer login capability",
        description:
          "Customer login is contingent on budget availability and not yet approved for Phase 1 scope.",
        status: "unclear",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        clarificationReason:
          "Conditional phrasing ('If the budget permits, we may add') cannot be treated as confirmed scope.",
        evidence: [conditionalLoginQuote],
        verification: {
          status: "verified",
          checkedAt,
          semanticNote: "Conditional requirement preserved as Unclear.",
        },
      },
      {
        id: "req-hosting",
        category: "hosting_deployment",
        title: "Hosting, domain, and administrative access",
        description:
          "Hosting provider, domain registrar ownership, billing responsibility, and admin access are omitted.",
        status: "missing",
        sourceType: "ai_suggested",
        humanReviewStatus: "pending_review",
        clarificationReason:
          "Missing deployment ownership blocks environment setup and launch handover.",
      },
      {
        id: "req-content",
        category: "content_ownership",
        title: "Page copy and CSV product data responsibility",
        description:
          "Client has not confirmed whether all five page copy drafts and the 120-item CSV are ready before kickoff.",
        status: "missing",
        sourceType: "ai_suggested",
        humanReviewStatus: "pending_review",
        clarificationReason:
          "Unclear content readiness frequently delays delivery milestones.",
      },
      {
        id: "req-acceptance",
        category: "acceptance_criteria",
        title: "Definition of done and revision limits",
        description:
          "Acceptance criteria and maximum included revision cycles are not defined.",
        status: "missing",
        sourceType: "ai_suggested",
        humanReviewStatus: "pending_review",
        clarificationReason:
          "Need clear sign-off criteria and revision bounds to avoid open-ended rework.",
      },
    ],
    ambiguities: [
      {
        id: "amb-modern",
        term: "modern",
        evidence: modernQuote,
        explanation:
          "'Modern' is subjective and offers no concrete guidance on layout density, dark vs. light palette, or typography.",
        suggestedQuestion:
          "Could you share 2 or 3 reference websites whose visual style aligns with what you mean by 'modern'?",
      },
    ],
    contradictions: [
      {
        id: "contra-timeline",
        summary: "Conflicting delivery timeline expectations",
        explanation:
          "The request specifies completion 'within three days' in the same paragraph as 'final delivery deadline is 25 January 2027'.",
        statements: [
          {
            requirementId: "req-timeline",
            evidence: conflictQuote1,
          },
          {
            requirementId: "req-timeline",
            evidence: conflictQuote2,
          },
        ],
      },
    ],
    readiness,
    brief: {
      projectType: "Business website with product catalog",
      overview: {
        value:
          "Build a five-page business website featuring a contact form and a searchable 120-item product catalog with CSV import support. Online payment processing is explicitly excluded for this release.",
        originalGeneratedValue:
          "Build a five-page business website featuring a contact form and a searchable 120-item product catalog with CSV import support. Online payment processing is explicitly excluded for this release.",
        sourceType: "client_stated",
        isEdited: false,
        linkedRequirementIds: ["req-pages", "req-catalog"],
      },
      objectives: [
        {
          id: "obj-1",
          text: "Launch a five-page website with contact lead capture.",
          originalGeneratedText:
            "Launch a five-page website with contact lead capture.",
          sourceType: "client_stated",
          isEdited: false,
          linkedRequirementIds: ["req-pages"],
        },
        {
          id: "obj-2",
          text: "Showcase up to 120 catalog items via CSV import without online checkout.",
          originalGeneratedText:
            "Showcase up to 120 catalog items via CSV import without online checkout.",
          sourceType: "client_stated",
          isEdited: false,
          linkedRequirementIds: ["req-catalog"],
        },
      ],
      confirmedRequirements: [
        {
          id: "cb-1",
          text: "Five-page website structure including a contact form.",
          originalGeneratedText:
            "Five-page website structure including a contact form.",
          sourceType: "client_stated",
          isEdited: false,
          linkedRequirementIds: ["req-pages"],
        },
        {
          id: "cb-2",
          text: "Searchable product catalog supporting CSV import for 120 items.",
          originalGeneratedText:
            "Searchable product catalog supporting CSV import for 120 items.",
          sourceType: "client_stated",
          isEdited: false,
          linkedRequirementIds: ["req-catalog"],
        },
      ],
      scopeOfWork: {
        confirmedScope: [
          {
            id: "scope-1",
            text: "Five core pages + contact form.",
            originalGeneratedText: "Five core pages + contact form.",
            sourceType: "client_stated",
            isEdited: false,
            linkedRequirementIds: ["req-pages"],
          },
          {
            id: "scope-2",
            text: "Searchable product catalog with 120-item CSV import.",
            originalGeneratedText:
              "Searchable product catalog with 120-item CSV import.",
            sourceType: "client_stated",
            isEdited: false,
            linkedRequirementIds: ["req-catalog"],
          },
        ],
        explicitExclusions: [
          {
            id: "excl-1",
            text: 'Explicit exclusion: online payments — Excluded for this release (revisit in future releases). (Source quote: "We do not require online payments in this release.")',
            originalGeneratedText:
              'Explicit exclusion: online payments — Excluded for this release (revisit in future releases). (Source quote: "We do not require online payments in this release.")',
            sourceType: "client_stated",
            isEdited: false,
            linkedRequirementIds: ["req-catalog"],
          },
        ],
        unresolvedDecisions: [
          {
            id: "unres-1",
            text: "Resolve timeline discrepancy ('within three days' vs '25 January 2027').",
            originalGeneratedText:
              "Resolve timeline discrepancy ('within three days' vs '25 January 2027').",
            sourceType: "client_stated",
            isEdited: false,
            linkedRequirementIds: ["req-timeline"],
          },
          {
            id: "unres-2",
            text: "Confirm hosting, domain ownership, and content delivery schedule.",
            originalGeneratedText:
              "Confirm hosting, domain ownership, and content delivery schedule.",
            sourceType: "ai_suggested",
            isEdited: false,
            linkedRequirementIds: ["req-hosting", "req-content"],
          },
        ],
        pendingClientApproval: [
          {
            id: "pend-1",
            text: "Optional customer login if budget permits (currently excluded from confirmed scope).",
            originalGeneratedText:
              "Optional customer login if budget permits (currently excluded from confirmed scope).",
            sourceType: "client_stated",
            isEdited: false,
            linkedRequirementIds: ["req-login"],
          },
          {
            id: "pend-2",
            text: "Visual direction references defining 'modern' aesthetic.",
            originalGeneratedText:
              "Visual direction references defining 'modern' aesthetic.",
            sourceType: "client_stated",
            isEdited: false,
            linkedRequirementIds: ["req-design"],
          },
        ],
        userProposedAdditions: [],
      },
      deliverablesSummary: [
        {
          id: "dsum-1",
          text: "Five-page responsive website build with tested contact form.",
          originalGeneratedText:
            "Five-page responsive website build with tested contact form.",
          sourceType: "client_stated",
          isEdited: false,
          linkedRequirementIds: ["req-pages"],
        },
        {
          id: "dsum-2",
          text: "Searchable catalog view with CSV import workflow for 120 items.",
          originalGeneratedText:
            "Searchable catalog view with CSV import workflow for 120 items.",
          sourceType: "client_stated",
          isEdited: false,
          linkedRequirementIds: ["req-catalog"],
        },
      ],
      timeline: {
        value:
          "To be confirmed. Conflicting statements exist: 'within three days' vs '25 January 2027'.",
        originalGeneratedValue:
          "To be confirmed. Conflicting statements exist: 'within three days' vs '25 January 2027'.",
        sourceType: "client_stated",
        isEdited: false,
        linkedRequirementIds: ["req-timeline"],
      },
      budget: {
        value: "₹35,000 total (client stated).",
        originalGeneratedValue: "₹35,000 total (client stated).",
        sourceType: "client_stated",
        isEdited: false,
        linkedRequirementIds: ["req-budget"],
      },
      technologyAndPlatform: {
        value: "To be confirmed.",
        originalGeneratedValue: "To be confirmed.",
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: ["req-hosting"],
      },
      hostingAndDeployment: {
        value: "To be confirmed.",
        originalGeneratedValue: "To be confirmed.",
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: ["req-hosting"],
      },
      responsibilities: {
        client: [
          {
            id: "resp-c-1",
            text: "To be confirmed: Confirm provision of copy, images, and 120-item product CSV.",
            originalGeneratedText:
              "To be confirmed: Confirm provision of copy, images, and 120-item product CSV.",
            sourceType: "ai_suggested",
            isEdited: false,
            linkedRequirementIds: ["req-content"],
          },
        ],
        developer: [
          {
            id: "resp-d-1",
            text: "Implement five-page website, contact form, and searchable CSV-backed catalog.",
            originalGeneratedText:
              "Implement five-page website, contact form, and searchable CSV-backed catalog.",
            sourceType: "client_stated",
            isEdited: false,
            linkedRequirementIds: ["req-pages", "req-catalog"],
          },
        ],
      },
      acceptanceCriteria: [
        {
          id: "acc-1",
          text: "To be confirmed.",
          originalGeneratedText: "To be confirmed.",
          sourceType: "ai_suggested",
          isEdited: false,
          linkedRequirementIds: ["req-acceptance"],
        },
      ],
      revisionExpectations: {
        value: "To be confirmed.",
        originalGeneratedValue: "To be confirmed.",
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: ["req-acceptance"],
      },
      itemsToBeConfirmed: [
        {
          id: "tbc-1",
          text: "Clarify timeline milestone ('within three days' vs '25 January 2027').",
          originalGeneratedText:
            "Clarify timeline milestone ('within three days' vs '25 January 2027').",
          sourceType: "client_stated",
          isEdited: false,
          linkedRequirementIds: ["req-timeline"],
        },
        {
          id: "tbc-2",
          text: "Confirm whether customer login is excluded or scoped as a separate add-on.",
          originalGeneratedText:
            "Confirm whether customer login is excluded or scoped as a separate add-on.",
          sourceType: "client_stated",
          isEdited: false,
          linkedRequirementIds: ["req-login"],
        },
        {
          id: "tbc-3",
          text: "Confirm hosting account, domain ownership, and administrative access.",
          originalGeneratedText:
            "Confirm hosting account, domain ownership, and administrative access.",
          sourceType: "ai_suggested",
          isEdited: false,
          linkedRequirementIds: ["req-hosting"],
        },
      ],
      humanReviewNotice: HUMAN_REVIEW_NOTICE,
    },
    deliverables: [
      {
        id: "del-pages",
        title: "Five-page website build",
        description:
          "Design and build the five agreed pages based on confirmed client copy.",
        supportingRequirementId: "req-pages",
        supportingQuote: pagesQuote.quote,
        sourceType: "client_stated",
        completed: false,
      },
      {
        id: "del-contact",
        title: "Contact inquiry form",
        description:
          "Implement validated contact form submission handling for client inquiries.",
        supportingRequirementId: "req-pages",
        supportingQuote: pagesQuote.quote,
        sourceType: "client_stated",
        completed: false,
      },
      {
        id: "del-catalog",
        title: "Searchable product catalog with CSV import",
        description:
          "Build searchable product catalog supporting CSV import for up to 120 items without payment checkout.",
        supportingRequirementId: "req-catalog",
        supportingQuote: csvQuote.quote,
        sourceType: "client_stated",
        completed: false,
      },
    ],
    questions: [
      {
        id: "q-timeline",
        priority: "high",
        impactArea: "timeline",
        question:
          "Could you clarify the difference between 'completed within three days' and 'final delivery deadline is 25 January 2027'?",
        rationale:
          "Knowing whether day 3 is an initial wireframe review or full launch directly determines feasibility and schedule.",
        relatedRequirementIds: ["req-timeline"],
        category: "deadline",
      },
      {
        id: "q-hosting",
        priority: "high",
        impactArea: "client_responsibility",
        question:
          "Who owns the domain registrar and hosting account, who covers hosting costs, and who will provide deployment access?",
        rationale:
          "Unresolved account ownership and billing block deployment and handover.",
        relatedRequirementIds: ["req-hosting"],
        category: "hosting_deployment",
      },
      {
        id: "q-login",
        priority: "medium",
        impactArea: "cost",
        question:
          "Within the ₹35,000 budget, should customer login be excluded from Phase 1 or quoted as an optional milestone?",
        rationale:
          "Authentication, password resets, and session security significantly impact development scope and cost.",
        relatedRequirementIds: ["req-login", "req-budget"],
        category: "functional",
      },
      {
        id: "q-content",
        priority: "medium",
        impactArea: "timeline",
        question:
          "When will the copy for all five pages and the 120-item product CSV file be ready for import?",
        rationale:
          "Development and testing timelines depend on receiving final catalog schema and page content.",
        relatedRequirementIds: ["req-content"],
        category: "content_ownership",
      },
      {
        id: "q-design",
        priority: "medium",
        impactArea: "scope",
        question:
          "Could you share 2 or 3 reference websites or brand guidelines illustrating what you mean by 'modern'?",
        rationale:
          "Concrete visual references prevent redesign cycles after layout implementation.",
        relatedRequirementIds: ["req-design"],
        category: "design",
      },
      {
        id: "q-revisions",
        priority: "low",
        impactArea: "scope",
        question:
          "How many revision rounds should be included, and what acceptance checks confirm final sign-off?",
        rationale:
          "Setting clear sign-off criteria and revision bounds prevents open-ended changes after delivery.",
        relatedRequirementIds: ["req-acceptance"],
        category: "acceptance_criteria",
      },
    ],
    clientMessage: [
      "Hi,",
      "",
      "Thank you for sharing the project details. To make sure our scope, timeline, and ₹35,000 budget align before starting development, could you please clarify a few quick points?",
      "",
      "1. Timeline: Does 'within three days' refer to an initial design draft/prototype ahead of the 25 January 2027 final delivery deadline?",
      "2. Hosting & Domain: Will your team provide and own the domain and hosting accounts, and who will manage ongoing hosting costs?",
      "3. Customer Login: Since online payments are not needed for this release, should customer login remain out of Phase 1 scope or be scoped as a separate add-on?",
      "4. Content & CSV: Will page copy and the 120-item product CSV be ready before kickoff?",
      "5. Visual Direction & Sign-off: Could you share 2–3 examples of 'modern' sites you like, and confirm expected revision rounds?",
      "",
      "Once these are confirmed, we can lock the final brief and begin.",
    ].join("\n"),
    warnings: [
      "Development UI Fixture Active — Sample data loaded strictly for UI preview (not live AI output).",
    ],
  };

  return AnalysisResultSchema.parse(fixture);
}
