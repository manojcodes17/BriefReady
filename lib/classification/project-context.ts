export type ProjectContextKind =
  | "Business website"
  | "E-commerce website"
  | "Portfolio"
  | "Mobile application"
  | "Management system"
  | "Web application"
  | "SaaS product"
  | "Headless API / Backend service"
  | "Unclear project type"
  | "Non-project or unclear message";

export interface ProjectContextInfo {
  readonly projectType: ProjectContextKind;
  readonly signalsMatched: readonly string[];
  readonly hasUiSurface: boolean;
  readonly isNonProject: boolean;
  readonly hasConflictingTypes?: boolean;
}

interface ContextPatternRule {
  readonly kind: Exclude<
    ProjectContextKind,
    "Unclear project type" | "Non-project or unclear message"
  >;
  readonly explicitPatterns: readonly RegExp[];
  readonly featurePatterns: readonly RegExp[];
  readonly hasUiSurface: boolean;
}

const NON_PROJECT_GREETING_PATTERN =
  /^\s*(hi|hello|hey|good\s+(morning|afternoon|evening)|how\s+are\s+you|thanks|thank\s+you|test|testing)[\s!.,?]*$/i;

const SOFTWARE_OR_PROJECT_SIGNAL =
  /\b(website|web\s*site|web\s*app|application|app|portal|dashboard|platform|saas|software|system|ecommerce|e-commerce|store|shop|catalog|catalogue|portfolio|mobile|ios|android|api|backend|database|page|pages|screen|screens|feature|budget|deadline|hosting|domain|cms|crm|erp|login|checkout|payment|build|develop|create|design)\b/i;

const NAV_PAGE_ENUM_TOKEN =
  /\b(?:home|about|services?|contact|pricing|faq|team|blog|gallery|shop|products?|work|projects?|testimonials?)\b/i;

const EXPLICIT_PAGE_SECTION_LIST_PATTERN =
  /\b(?:pages?|sections?|tabs?|screens?|views?|menu\s+items?|nav(?:igation)?)\s*(?::|include|including|are|like|such\s+as|featuring|with|-)\s*[^.!?\n]+/gi;

const CAPITALIZED_PAGE_SERIES_PATTERN =
  /\b[A-Z][a-z]+(?:\s*(?:,|\/)\s*[A-Z][a-z]+)+(?:\s*(?:,|\/)?\s*(?:and|&)\s*[A-Z][a-z]+)?(?:\s+pages?)?\b/g;

const PAGE_NOUN_PORTFOLIO_PATTERN =
  /\b(?:work\s+|design\s+)?portfolio\s+(?:page|pages|section|sections|tab|tabs|view|views|link|links|menu|gallery|grid)\b/gi;

const ADDITIVE_PORTFOLIO_FEATURE_PATTERN =
  /\b(?:with|including|plus|has|have|add|featuring|need)\s+(?:a|an)\s+(?:work\s+|project\s+|design\s+)?portfolio(?!(?:\s+(?:web\s*site|site|to\s+showcase|for\s+(?:my|our)\s+work)))(?=\s*(?:,|\.|and\b|or\b|page|section|tab|$))/gi;

const PARENTHETICAL_PAGE_LIST_PATTERN = /\(([^)]+)\)/g;

const PRIMARY_HOST_TYPE_HINT =
  /\b(?:business\s+(?:web\s*site|site)|company\s+(?:web\s*site|site)|corporate\s+(?:web\s*site|site)|agency\s+(?:web\s*site|site)|commercial\s+(?:web\s*site|site)|e-?commerce(?:\s+(?:web\s*site|site|store|platform))?|online\s+(?:store|shop|marketplace)|saas(?:\s+(?:product|platform|app(?:lication)?))?|mobile\s+app(?:lication)?|(?:ios|android)(?:\s*(?:\/|and|or)\s*(?:ios|android))?\s+app(?:lication)?|(?:personal|photography|photographer|designer|developer|architect|artist|creative|freelance)\s+portfolio(?:\s+(?:web\s*site|site))?|web\s+app(?:lication)?)\b/i;

/**
 * Companion feature/module phrasing introduced inside or after a primary archetype
 * (e.g. "business website with an appointment booking system", "e-commerce website
 * with inventory management", "mobile app with an administration dashboard").
 */
const COMPANION_MODULE_CLAUSE_PATTERN =
  /\b(?:with|including|featuring|plus|alongside|supporting|has|have|needs?|requires?|offers?|that\s+includes?|and\s+(?:an?\s+)?(?:integrated|built-?in))\s+(?:an?\s+)?(?:integrated\s+|built-?in\s+|custom\s+|online\s+|simple\s+)?(?:(?:appointment|table|room|slot|event|service)\s+booking\s+system|booking\s+system|inventory\s+management(?:\s+system|\s+module)?|order\s+management(?:\s+system|\s+module)?|content\s+management\s+system|admin(?:istration)?\s+(?:dashboard|portal|panel)|crm\s+integration|erp\s+integration)/gi;

const STANDALONE_MANAGEMENT_HEAD_PATTERN =
  /\b(?:standalone|dedicated|custom|enterprise|internal)\s+(?:[a-z]+\s+){0,2}(?:management\s+system|erp|crm|hrms)\b/i;

const CONTEXT_RULES: readonly ContextPatternRule[] = [
  {
    kind: "E-commerce website",
    explicitPatterns: [
      /\be-?commerce(?:\s+(?:web\s*site|site|store|platform|app(?:lication)?))?\b/i,
      /\bonline\s+(?:store|shop|marketplace)\b/i,
    ],
    featurePatterns: [
      /\bshopping\s+cart\b/i,
      /\bproduct\s+(?:catalog|catalogue|listings)\b/i,
      /\bcheckout\b/i,
      /\bsku\b/i,
      /\bshopping\s+bag\b/i,
      /\badd\s+to\s+cart\b/i,
    ],
    hasUiSurface: true,
  },
  {
    kind: "Mobile application",
    explicitPatterns: [
      /\bmobile\s+app(?:lication)?\b/i,
      /\b(?:ios|android)(?:\s*(?:\/|and|or)\s*(?:ios|android))?\s+app(?:lication)?\b/i,
    ],
    featurePatterns: [
      /\breact\s+native\b/i,
      /\bflutter\b/i,
      /\b(?:app\s+store|play\s+store)\b/i,
    ],
    hasUiSurface: true,
  },
  {
    kind: "SaaS product",
    explicitPatterns: [
      /\bsaas(?:\s+(?:product|platform|app(?:lication)?))?\b/i,
      /\bmulti-?tenant\s+(?:app(?:lication)?|platform|product|saas|system)\b/i,
    ],
    featurePatterns: [
      /\bmulti-?tenant\b/i,
      /\bsubscription\s+(?:plan|plans|tier|tiers|billing|platform|product)\b/i,
    ],
    hasUiSurface: true,
  },
  {
    kind: "Business website",
    explicitPatterns: [
      /\bbusiness\s+(?:web\s*site|site)\b/i,
      /\bcompany\s+(?:web\s*site|site)\b/i,
      /\bcorporate\s+(?:web\s*site|site)\b/i,
      /\bagency\s+(?:web\s*site|site)\b/i,
      /\bcommercial\s+(?:web\s*site|site)\b/i,
      /\b(?:clinic|bakery|restaurant|dental|salon|accounting|consultancy|consulting|law\s+firm|real\s+estate|medical|fitness|small\s+business)\s+(?:web\s*site|site)\b/i,
    ],
    featurePatterns: [],
    hasUiSurface: true,
  },
  {
    kind: "Management system",
    explicitPatterns: [
      /\b(?:[a-z]+\s+)?management\s+system\b/i,
      /\b(?:inventory|school|clinic|hospital|library|employee|hr|booking|hotel|warehouse)\s+(?:management|system)\b/i,
      /\b(?:crm|erp|hrms)(?:\s+(?:system|platform|software|tool))?\b/i,
    ],
    featurePatterns: [],
    hasUiSurface: true,
  },
  {
    kind: "Portfolio",
    explicitPatterns: [
      /\b(?:personal|photography|photographer|designer|developer|architect|artist|creative|freelance|minimal|minimalist|modern|clean|simple)?\s*portfolio\s+(?:web\s*site|site)\b/i,
      /\b(?:personal|photography|photographer|designer|developer|architect|artist|creative|freelance)\s+portfolio\b/i,
      /\bpersonal\s+(?:web\s*site|site|brand)\b/i,
      /\b(?:my|our)\s+portfolio\b/i,
      /\bportfolio\s+to\s+showcase\b/i,
    ],
    featurePatterns: [
      /\bportfolio\b/i,
      /\bshowcase\s+(?:my|our)\s+(?:work|projects|photography|designs)\b/i,
      /\bphotography\s+(?:web\s*site|site)\b/i,
    ],
    hasUiSurface: true,
  },
  {
    kind: "Headless API / Backend service",
    explicitPatterns: [
      /\bheadless\s+(?:api|backend|service)\b/i,
      /\bbackend\s+(?:api|service)\s+only\b/i,
      /\bno\s+ui\b/i,
    ],
    featurePatterns: [],
    hasUiSurface: false,
  },
  {
    kind: "Web application",
    explicitPatterns: [
      /\bweb\s+app(?:lication)?\b/i,
      /\b(?:client|customer)\s+portal\b/i,
      /\b(?:admin|administration)\s+dashboard\b/i,
    ],
    featurePatterns: [/\b(?:portal|dashboard|platform)\b/i],
    hasUiSurface: true,
  },
];

export const AI_CATEGORY_ALIASES: Record<string, ProjectContextKind> = {
  "business website": "Business website",
  "corporate website": "Business website",
  "company website": "Business website",
  "marketing website": "Business website",
  "e-commerce website": "E-commerce website",
  "ecommerce website": "E-commerce website",
  "online store": "E-commerce website",
  portfolio: "Portfolio",
  "portfolio website": "Portfolio",
  "personal portfolio": "Portfolio",
  "mobile application": "Mobile application",
  "mobile app": "Mobile application",
  "management system": "Management system",
  "web application": "Web application",
  "web app": "Web application",
  "saas product": "SaaS product",
  saas: "SaaS product",
  "headless api / backend service": "Headless API / Backend service",
  "backend service": "Headless API / Backend service",
  "unclear project type": "Unclear project type",
  "non-project or unclear message": "Non-project or unclear message",
  "non-project / unclear request": "Non-project or unclear message",
};

const NEGATED_UI_HINT =
  /\b(no\s+ui|backend\s+api\s+only|headless\s+api|api\s+service\s+only)\b/i;
const UI_SCREEN_SIGNAL =
  /\b(page|pages|website|web\s*site|ui|screen|screens|portal|dashboard|store|portfolio|design)\b/i;

const CONFLICT_BRIDGE_PATTERN =
  /\b(?:instead(?:\s+of)?|actually|rather\s+than|not\s+a|not\s+an|wait|switch(?:ing)?\s+to|change\s+to)\b/i;

const EXCLUSIVE_CHOICE_PATTERN =
  /\b(?:either\b[\s\S]{1,80}\bor\b|not\s+sure\s+whether|unsure\s+(?:if|whether)|versus|vs\.?|(?:website|web\s*site|store|shop|portfolio|app(?:lication)?|system|saas|service)\s+or\s+(?:a\s+|an\s+)?(?:[a-z-]+\s+)?(?:website|web\s*site|store|shop|portfolio|app(?:lication)?|system|saas|service))\b/i;

const COMPATIBLE_IMPLEMENTATION_BRIDGE =
  /\b(?:delivered\s+as|built\s+as|hosted\s+as|as\s+a\s+web\s+app(?:lication)?|with\s+an?\s+(?:admin(?:istration)?|companion|web)\s+(?:dashboard|portal|panel|interface))\b/i;

const PRIMARY_WEBSITE_OR_APP_ARCHETYPES = new Set<ProjectContextKind>([
  "Business website",
  "E-commerce website",
  "Portfolio",
  "SaaS product",
  "Management system",
  "Headless API / Backend service",
  "Mobile application",
  "Web application",
]);

/**
 * Masks page/section names such as `(Home, About, Services, Portfolio, Contact)` or
 * `"Portfolio page"` when classifying top-level project type so individual pages never
 * override an explicitly declared Business website, E-commerce store, or unspecified site.
 */
export function stripPageNameAndSectionMentions(rawText: string): string {
  let masked = rawText;

  masked = masked.replace(PARENTHETICAL_PAGE_LIST_PATTERN, (full, inner: string) => {
    if ((inner.includes(",") || inner.includes("/")) && NAV_PAGE_ENUM_TOKEN.test(inner)) {
      return full.replace(/\bportfolio\b/gi, "page_item");
    }
    return full;
  });

  masked = masked.replace(EXPLICIT_PAGE_SECTION_LIST_PATTERN, (segment) =>
    segment.replace(/\bportfolio\b/gi, "page_item")
  );

  masked = masked.replace(CAPITALIZED_PAGE_SERIES_PATTERN, (segment) =>
    NAV_PAGE_ENUM_TOKEN.test(segment)
      ? segment.replace(/\bportfolio\b/gi, "page_item")
      : segment
  );

  masked = masked.replace(PAGE_NOUN_PORTFOLIO_PATTERN, "page_item section");
  masked = masked.replace(ADDITIVE_PORTFOLIO_FEATURE_PATTERN, "with a page_item");

  return masked;
}

/**
 * Masks integrated companion modules (e.g., "with an appointment booking system",
 * "with inventory management", "with an administration dashboard") ONLY when another
 * explicit primary website/app subject exists in the same request and is not framing
 * a competing alternative ("either ... or", "instead of").
 */
export function stripCompanionModulePhrases(cleanedText: string): string {
  if (!PRIMARY_HOST_TYPE_HINT.test(cleanedText)) {
    return cleanedText;
  }

  return cleanedText.replace(COMPANION_MODULE_CLAUSE_PATTERN, (segment) => {
    if (
      STANDALONE_MANAGEMENT_HEAD_PATTERN.test(segment) ||
      CONFLICT_BRIDGE_PATTERN.test(segment)
    ) {
      return segment;
    }
    return " with companion_module";
  });
}

export interface ExplicitProjectTypeHit {
  readonly kind: ProjectContextKind;
  readonly quote: string;
}

export function findExplicitProjectTypeHits(
  rawText: string
): ExplicitProjectTypeHit[] {
  const withoutPages = stripPageNameAndSectionMentions(rawText);
  const cleaned = stripCompanionModulePhrases(withoutPages);
  const hits: ExplicitProjectTypeHit[] = [];

  for (const rule of CONTEXT_RULES) {
    for (const pattern of rule.explicitPatterns) {
      const m = pattern.exec(cleaned);
      if (m?.[0]) {
        hits.push({ kind: rule.kind, quote: m[0] });
        break;
      }
    }
  }

  return hits;
}

function selectCompatiblePrimaryKind(
  kinds: Set<ProjectContextKind>,
  cleanedText: string
): ProjectContextKind | null {
  if (kinds.size !== 2) return null;
  if (CONFLICT_BRIDGE_PATTERN.test(cleanedText) || EXCLUSIVE_CHOICE_PATTERN.test(cleanedText)) {
    return null;
  }

  // Compatible implementation / companion surface pairs:
  // 1. SaaS product delivered as a web application -> SaaS product
  if (kinds.has("SaaS product") && kinds.has("Web application")) {
    return "SaaS product";
  }

  // 2. Mobile application with companion web portal / administration dashboard -> Mobile application
  if (kinds.has("Mobile application") && kinds.has("Web application")) {
    return "Mobile application";
  }

  // 3. Explicit implementation bridge phrases linking SaaS/Business/E-commerce with web dashboard
  if (COMPATIBLE_IMPLEMENTATION_BRIDGE.test(cleanedText) && kinds.has("Web application")) {
    for (const preferred of ["SaaS product", "Mobile application", "E-commerce website", "Business website"] as const) {
      if (kinds.has(preferred)) return preferred;
    }
  }

  return null;
}

function isConflictingExplicitSet(
  hits: readonly ExplicitProjectTypeHit[],
  cleanedText: string
): boolean {
  if (hits.length < 2) return false;
  if (CONFLICT_BRIDGE_PATTERN.test(cleanedText) || EXCLUSIVE_CHOICE_PATTERN.test(cleanedText)) {
    return true;
  }

  const kinds = new Set(hits.map((h) => h.kind));
  if (kinds.has("Headless API / Backend service")) return true;

  if (selectCompatiblePrimaryKind(kinds, cleanedText) !== null) {
    return false;
  }

  const mutuallyDistinctCount = Array.from(kinds).filter((k) =>
    PRIMARY_WEBSITE_OR_APP_ARCHETYPES.has(k)
  ).length;
  return mutuallyDistinctCount >= 2;
}

/**
 * Classifies client request text deterministically into one of BriefReady's supported
 * project contexts while prioritizing explicit project-type declarations over page lists
 * and integrated modules, respecting compatible delivery descriptions (e.g., SaaS + web app),
 * and declining to invent a type when evidence is insufficient or genuinely conflicting.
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

  const withoutPages = stripPageNameAndSectionMentions(trimmed);
  const cleaned = stripCompanionModulePhrases(withoutPages);
  const explicitHits = findExplicitProjectTypeHits(trimmed);

  if (explicitHits.length === 1 && explicitHits[0]) {
    const winner = explicitHits[0];
    if (winner.kind === "Headless API / Backend service") {
      const headlessOnly =
        NEGATED_UI_HINT.test(trimmed) || !UI_SCREEN_SIGNAL.test(trimmed);
      return {
        projectType: winner.kind,
        signalsMatched: [winner.quote],
        hasUiSurface: !headlessOnly,
        isNonProject: false,
      };
    }

    const ruleMeta = CONTEXT_RULES.find((r) => r.kind === winner.kind);
    return {
      projectType: winner.kind,
      signalsMatched: [winner.quote],
      hasUiSurface: ruleMeta?.hasUiSurface ?? true,
      isNonProject: false,
    };
  }

  if (explicitHits.length >= 2) {
    if (isConflictingExplicitSet(explicitHits, cleaned)) {
      return {
        projectType: "Unclear project type",
        signalsMatched: explicitHits.map((h) => h.quote),
        hasUiSurface: UI_SCREEN_SIGNAL.test(trimmed),
        isNonProject: false,
        hasConflictingTypes: true,
      };
    }

    const compatibleWinner =
      selectCompatiblePrimaryKind(
        new Set(explicitHits.map((h) => h.kind)),
        cleaned
      ) ?? explicitHits[0]!.kind;

    return {
      projectType: compatibleWinner,
      signalsMatched: explicitHits.map((h) => h.quote),
      hasUiSurface: true,
      isNonProject: false,
    };
  }

  // Tier 2: Unambiguous supporting feature signals (tested on cleanedText, never page-list "Portfolio")
  for (const rule of CONTEXT_RULES) {
    const matchedFeatures: string[] = [];
    for (const pattern of rule.featurePatterns) {
      const m = cleaned.match(pattern);
      if (m?.[0]) {
        matchedFeatures.push(m[0]);
      }
    }
    if (matchedFeatures.length > 0) {
      return {
        projectType: rule.kind,
        signalsMatched: matchedFeatures,
        hasUiSurface: rule.hasUiSurface,
        isNonProject: false,
      };
    }
  }

  // Tier 3: Never blindly inherit AI "Portfolio" if rawText had no non-page portfolio evidence,
  // and never invent a specific Business/Web app classification when only generic website/feature hints exist.
  const aiKey = aiSuggestedCategory?.trim().toLowerCase() ?? "";
  const canonicalAi = AI_CATEGORY_ALIASES[aiKey];
  const hasExplicitGenericSite = /\b(?:\d+|five|three|four|six|ten)?-?\s*page\s+website\b|\bwebsite\b/i.test(
    cleaned
  );

  if (
    canonicalAi &&
    canonicalAi !== "Non-project or unclear message" &&
    canonicalAi !== "Unclear project type"
  ) {
    if (canonicalAi === "Portfolio" && !/\bportfolio\b|\bshowcase\b|\bpersonal\b/i.test(cleaned)) {
      return {
        projectType: "Unclear project type",
        signalsMatched: [],
        hasUiSurface: UI_SCREEN_SIGNAL.test(trimmed),
        isNonProject: false,
      };
    }

    if (
      canonicalAi === "Business website" &&
      !EXPLICIT_BUSINESS_CONTEXT_HINT.test(cleaned) &&
      !hasExplicitGenericSite
    ) {
      return {
        projectType: "Unclear project type",
        signalsMatched: [],
        hasUiSurface: UI_SCREEN_SIGNAL.test(trimmed),
        isNonProject: false,
      };
    }

    const aiMeta = CONTEXT_RULES.find((r) => r.kind === canonicalAi);
    return {
      projectType: canonicalAi,
      signalsMatched: [],
      hasUiSurface: aiMeta?.hasUiSurface ?? UI_SCREEN_SIGNAL.test(trimmed),
      isNonProject: false,
    };
  }

  return {
    projectType: hasProjectSignal
      ? "Unclear project type"
      : "Non-project or unclear message",
    signalsMatched: [],
    hasUiSurface: hasProjectSignal && !NEGATED_UI_HINT.test(trimmed),
    isNonProject: !hasProjectSignal,
  };
}

const EXPLICIT_BUSINESS_CONTEXT_HINT =
  /\b(?:business|company|corporate|agency|commercial|enterprise|firm|studio|clinic|restaurant|bakery|accounting|consultancy|consulting|dental|salon|practice)\b/i;
