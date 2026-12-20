export type ProjectContextKind =
  | "Business website"
  | "E-commerce website"
  | "Portfolio"
  | "Mobile application"
  | "Management system"
  | "Web application"
  | "SaaS product"
  | "Headless API / Backend service"
  | "Non-project or unclear message";

export interface ProjectContextInfo {
  readonly projectType: ProjectContextKind;
  readonly signalsMatched: readonly string[];
  readonly hasUiSurface: boolean;
  readonly isNonProject: boolean;
}

interface ContextPatternRule {
  readonly kind: ProjectContextKind;
  readonly patterns: readonly RegExp[];
  readonly hasUiSurface: boolean;
}

const NON_PROJECT_GREETING_PATTERN =
  /^\s*(hi|hello|hey|good\s+(morning|afternoon|evening)|how\s+are\s+you|thanks|thank\s+you|test|testing)[\s!.,?]*$/i;

const SOFTWARE_OR_PROJECT_SIGNAL =
  /\b(website|web\s*site|web\s*app|application|app|portal|dashboard|platform|saas|software|system|ecommerce|e-commerce|store|shop|catalog|catalogue|portfolio|mobile|ios|android|api|backend|database|page|pages|screen|screens|feature|budget|deadline|hosting|domain|cms|crm|erp|login|checkout|payment|build|develop|create|design)\b/i;

const CONTEXT_RULES: readonly ContextPatternRule[] = [
  {
    kind: "E-commerce website",
    patterns: [
      /\be-?commerce\b/i,
      /\bonline\s+(?:store|shop|marketplace)\b/i,
      /\bshopping\s+cart\b/i,
      /\bproduct\s+(?:catalog|catalogue|listings)\b/i,
      /\bcheckout\b/i,
      /\bsku\b/i,
      /\border\s+inquiry\b/i,
    ],
    hasUiSurface: true,
  },
  {
    kind: "Mobile application",
    patterns: [
      /\bmobile\s+app(?:lication)?\b/i,
      /\b(?:ios|android)\s+app\b/i,
      /\breact\s+native\b/i,
      /\bflutter\b/i,
      /\b(?:app\s+store|play\s+store)\b/i,
    ],
    hasUiSurface: true,
  },
  {
    kind: "SaaS product",
    patterns: [
      /\bsaas\b/i,
      /\bmulti-?tenant\b/i,
      /\bsubscription\s+(?:plan|tier|billing|platform|product)\b/i,
      /\bsaas\s+product\b/i,
    ],
    hasUiSurface: true,
  },
  {
    kind: "Management system",
    patterns: [
      /\bmanagement\s+system\b/i,
      /\b(?:inventory|school|clinic|hospital|library|employee|hr|booking|hotel|warehouse)\s+(?:management|system)\b/i,
      /\b(?:crm|erp|hrms)\b/i,
    ],
    hasUiSurface: true,
  },
  {
    kind: "Portfolio",
    patterns: [
      /\bportfolio\b/i,
      /\bshowcase\s+(?:my|our)\s+work\b/i,
      /\bphotography\s+(?:site|website)\b/i,
      /\bpersonal\s+(?:site|website|brand)\b/i,
    ],
    hasUiSurface: true,
  },
  {
    kind: "Headless API / Backend service",
    patterns: [
      /\bheadless\s+(?:api|backend|service)\b/i,
      /\bbackend\s+api\s+only\b/i,
      /\bno\s+ui\b/i,
    ],
    hasUiSurface: false,
  },
  {
    kind: "Web application",
    patterns: [
      /\bweb\s+app(?:lication)?\b/i,
      /\bclient\s+portal\b/i,
      /\bcustomer\s+portal\b/i,
      /\badmin\s+dashboard\b/i,
      /\b(?:portal|dashboard|platform)\b/i,
    ],
    hasUiSurface: true,
  },
  {
    kind: "Business website",
    patterns: [
      /\bbusiness\s+website\b/i,
      /\bcompany\s+website\b/i,
      /\bcorporate\s+(?:site|website)\b/i,
      /\bagency\s+(?:site|website)\b/i,
      /\b(?:\d+|five|three|four|six|ten)-?\s*page\s+website\b/i,
      /\bwebsite\b/i,
    ],
    hasUiSurface: true,
  },
];

const AI_CATEGORY_ALIASES: Record<string, ProjectContextKind> = {
  "business website": "Business website",
  "corporate website": "Business website",
  "marketing website": "Business website",
  "e-commerce website": "E-commerce website",
  "ecommerce website": "E-commerce website",
  "online store": "E-commerce website",
  "portfolio": "Portfolio",
  "portfolio website": "Portfolio",
  "mobile application": "Mobile application",
  "mobile app": "Mobile application",
  "management system": "Management system",
  "web application": "Web application",
  "web app": "Web application",
  "saas product": "SaaS product",
  "saas": "SaaS product",
  "headless api / backend service": "Headless API / Backend service",
  "backend service": "Headless API / Backend service",
  "non-project or unclear message": "Non-project or unclear message",
  "non-project / unclear request": "Non-project or unclear message",
};

const NEGATED_UI_HINT = /\b(no\s+ui|backend\s+api\s+only|headless\s+api|api\s+service\s+only)\b/i;
const UI_SCREEN_SIGNAL = /\b(page|pages|website|ui|screen|screens|portal|dashboard|store|portfolio|design)\b/i;

/**
 * Classifies client request text deterministically into one of BriefReady's supported
 * project contexts while cross-checking optional Gemini category proposals conservatively.
 */
export function recognizeProjectContext(
  rawText: string,
  aiSuggestedCategory?: string
): ProjectContextInfo {
  const trimmed = rawText.trim();
  const hasProjectSignal = SOFTWARE_OR_PROJECT_SIGNAL.test(trimmed);

  if (
    !hasProjectSignal &&
    (NON_PROJECT_GREETING_PATTERN.test(trimmed) || trimmed.length < 25)
  ) {
    return {
      projectType: "Non-project or unclear message",
      signalsMatched: ["no software project terminology"],
      hasUiSurface: false,
      isNonProject: true,
    };
  }

  for (const rule of CONTEXT_RULES) {
    const matched: string[] = [];
    for (const pattern of rule.patterns) {
      const m = trimmed.match(pattern);
      if (m?.[0]) {
        matched.push(m[0]);
      }
    }

    if (matched.length > 0) {
      if (
        rule.kind === "Business website" &&
        matched.length === 1 &&
        matched[0]?.toLowerCase() === "website"
      ) {
        // Let a more specific AI category like "Portfolio" or "E-commerce website" stand
        // when the raw text only used the generic word "website".
        const aiNorm = aiSuggestedCategory?.trim().toLowerCase() ?? "";
        const canonicalFromAi = AI_CATEGORY_ALIASES[aiNorm];
        if (canonicalFromAi && canonicalFromAi !== "Non-project or unclear message") {
          return {
            projectType: canonicalFromAi,
            signalsMatched: matched,
            hasUiSurface: canonicalFromAi !== "Headless API / Backend service",
            isNonProject: false,
          };
        }
      }

      if (rule.kind === "Headless API / Backend service") {
        const headlessOnly =
          NEGATED_UI_HINT.test(trimmed) || !UI_SCREEN_SIGNAL.test(trimmed);
        return {
          projectType: rule.kind,
          signalsMatched: matched,
          hasUiSurface: !headlessOnly,
          isNonProject: false,
        };
      }

      return {
        projectType: rule.kind,
        signalsMatched: matched,
        hasUiSurface: rule.hasUiSurface,
        isNonProject: false,
      };
    }
  }

  const aiKey = aiSuggestedCategory?.trim().toLowerCase() ?? "";
  const canonical = AI_CATEGORY_ALIASES[aiKey];
  if (canonical) {
    return {
      projectType: canonical,
      signalsMatched: [],
      hasUiSurface:
        canonical !== "Headless API / Backend service" &&
        canonical !== "Non-project or unclear message",
      isNonProject: canonical === "Non-project or unclear message",
    };
  }

  return {
    projectType: hasProjectSignal
      ? "Web application"
      : "Non-project or unclear message",
    signalsMatched: [],
    hasUiSurface: hasProjectSignal,
    isNonProject: !hasProjectSignal,
  };
}
