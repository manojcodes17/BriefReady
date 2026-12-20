import { Type, type Schema } from "@google/genai";

const REQUIREMENT_CATEGORY_ENUM = [
  "objective",
  "project_type",
  "pages_screens",
  "functional",
  "non_functional",
  "deliverable",
  "deadline",
  "budget",
  "technical",
  "hosting_deployment",
  "content_ownership",
  "client_responsibility",
  "developer_responsibility",
  "design",
  "revisions",
  "acceptance_criteria",
];

const REQUIREMENT_STATUS_ENUM = ["confirmed", "unclear", "missing"];
const QUESTION_PRIORITY_ENUM = ["high", "medium", "low"];
const IMPACT_AREA_ENUM = [
  "scope",
  "cost",
  "timeline",
  "security",
  "feasibility",
  "client_responsibility",
];

/**
 * Gemini structured-output OpenAPI/GenAI Schema matching RawGeminiExtractionSchema.
 * Guides Gemini to return valid JSON conforming to BriefReady's untrusted candidate contract.
 */
export const GEMINI_EXTRACTION_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  description:
    "Untrusted structured extraction of a client software project request.",
  required: [
    "projectCategory",
    "summaryNotice",
    "candidateRequirements",
    "conditionalRequirements",
    "explicitExclusions",
    "ambiguousWording",
    "missingDecisions",
    "potentialContradictions",
    "clarificationQuestions",
  ],
  propertyOrdering: [
    "projectCategory",
    "summaryNotice",
    "candidateRequirements",
    "conditionalRequirements",
    "explicitExclusions",
    "ambiguousWording",
    "missingDecisions",
    "potentialContradictions",
    "clarificationQuestions",
  ],
  properties: {
    projectCategory: {
      type: Type.STRING,
      description:
        "Canonical project category inferred strictly from client wording: Business website, E-commerce website, Portfolio, Mobile application, Management system, Web application, SaaS product, Headless API / Backend service, or Non-project or unclear message.",
    },
    summaryNotice: {
      type: Type.STRING,
      description:
        "Concise neutral summary of what the client text actually states without adding unstated features, budgets, or deadlines.",
    },
    candidateRequirements: {
      type: Type.ARRAY,
      description:
        "Candidate requirements directly stated or partially described by the client.",
      items: {
        type: Type.OBJECT,
        required: [
          "category",
          "title",
          "description",
          "proposedStatus",
          "supportingQuotes",
          "clarificationReason",
          "isNegated",
          "isConditional",
        ],
        properties: {
          category: {
            type: Type.STRING,
            format: "enum",
            enum: REQUIREMENT_CATEGORY_ENUM,
          },
          title: {
            type: Type.STRING,
            description: "Short scannable title summarizing the stated item.",
          },
          description: {
            type: Type.STRING,
            description:
              "Faithful description grounded strictly in client words without extrapolating unstated features.",
          },
          proposedStatus: {
            type: Type.STRING,
            format: "enum",
            enum: REQUIREMENT_STATUS_ENUM,
            description:
              "Candidate classification proposal before deterministic verification.",
          },
          supportingQuotes: {
            type: Type.ARRAY,
            description:
              "Verbatim exact substrings copied character-for-character from the client text. Empty array if missing.",
            items: { type: Type.STRING },
          },
          clarificationReason: {
            type: Type.STRING,
            description:
              "Why clarification or verification is needed (empty string if none yet).",
          },
          isNegated: {
            type: Type.BOOLEAN,
            description:
              "True when the statement explicitly says something is NOT wanted or excluded.",
          },
          isConditional: {
            type: Type.BOOLEAN,
            description:
              "True when phrased conditionally (e.g., if budget permits, maybe, later phase).",
          },
        },
      },
    },
    conditionalRequirements: {
      type: Type.ARRAY,
      description:
        "Requirements contingent on budget, timeline, or future approval (never treat as guaranteed scope).",
      items: {
        type: Type.OBJECT,
        required: [
          "title",
          "description",
          "conditionSummary",
          "supportingQuotes",
        ],
        properties: {
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          conditionSummary: { type: Type.STRING },
          supportingQuotes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
      },
    },
    explicitExclusions: {
      type: Type.ARRAY,
      description:
        "Capabilities or features the client explicitly rejected or excluded (e.g., does not require online payments).",
      items: {
        type: Type.OBJECT,
        required: ["title", "description", "supportingQuotes"],
        properties: {
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          supportingQuotes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
      },
    },
    ambiguousWording: {
      type: Type.ARRAY,
      description:
        "Subjective, vague, or open-ended expressions (such as modern, simple, fast, ASAP, clean, professional, affordable, user-friendly, scalable) requiring measurable clarification.",
      items: {
        type: Type.OBJECT,
        required: ["term", "quote", "explanation", "suggestedQuestion"],
        properties: {
          term: { type: Type.STRING },
          quote: {
            type: Type.STRING,
            description: "Exact verbatim substring from client text containing the term.",
          },
          explanation: { type: Type.STRING },
          suggestedQuestion: { type: Type.STRING },
        },
      },
    },
    missingDecisions: {
      type: Type.ARRAY,
      description:
        "Important project decisions omitted from the request (such as budget, deadline, hosting, domain ownership, content responsibility, acceptance criteria, revisions).",
      items: {
        type: Type.OBJECT,
        required: ["category", "title", "description", "rationale"],
        properties: {
          category: {
            type: Type.STRING,
            format: "enum",
            enum: REQUIREMENT_CATEGORY_ENUM,
          },
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          rationale: { type: Type.STRING },
        },
      },
    },
    potentialContradictions: {
      type: Type.ARRAY,
      description:
        "Genuine conflicting claims targeting the same deliverable or final deadline. Never flag distinct phased milestones or unrelated features as contradictions.",
      items: {
        type: Type.OBJECT,
        required: ["summary", "explanation", "supportingQuotes"],
        properties: {
          summary: { type: Type.STRING },
          explanation: { type: Type.STRING },
          supportingQuotes: {
            type: Type.ARRAY,
            description:
              "Two or more verbatim conflicting quotes copied character-for-character from the client text.",
            items: { type: Type.STRING },
          },
        },
      },
    },
    clarificationQuestions: {
      type: Type.ARRAY,
      description:
        "Up to 7 prioritized, actionable clarification questions ordered by impact on blocking work, cost, or timeline.",
      items: {
        type: Type.OBJECT,
        required: [
          "priority",
          "impactArea",
          "category",
          "question",
          "rationale",
        ],
        properties: {
          priority: {
            type: Type.STRING,
            format: "enum",
            enum: QUESTION_PRIORITY_ENUM,
          },
          impactArea: {
            type: Type.STRING,
            format: "enum",
            enum: IMPACT_AREA_ENUM,
          },
          category: {
            type: Type.STRING,
            format: "enum",
            enum: REQUIREMENT_CATEGORY_ENUM,
          },
          question: { type: Type.STRING },
          rationale: { type: Type.STRING },
        },
      },
    },
  },
};
