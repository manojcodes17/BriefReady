import type {
  ProjectContextInfo,
  ProjectContextKind,
} from "@/lib/classification/project-context";
import type {
  RawAiMissingDecision,
  Requirement,
  RequirementCategory,
} from "@/types/brief";

interface MissingDecisionTemplate {
  readonly category: RequirementCategory;
  readonly title: string;
  readonly description: string;
  readonly rationale: string;
  readonly topicKey: string;
  readonly satisfiedPattern?: RegExp;
}

const CORE_WEB_MISSING_TEMPLATES: readonly MissingDecisionTemplate[] = [
  {
    category: "budget",
    title: "Project budget ceiling",
    description: "No explicit project budget or fee range is stated.",
    rationale: "Needed to align scope prioritization and pricing estimates.",
    topicKey: "budget",
    satisfiedPattern:
      /\b(budget|₹|\$|usd|inr|eur|gbp|cost|price|pricing|fee|retainer)\b/i,
  },
  {
    category: "deadline",
    title: "Target delivery deadline",
    description: "No clear calendar milestone or target delivery date is specified.",
    rationale: "Clarifies timeline feasibility and resource scheduling.",
    topicKey: "deadline",
    satisfiedPattern:
      /\b(deadline|delivery|launch\s+date|due\s+by|january|february|march|april|may|june|july|august|september|october|november|december|\d+\s+(?:days?|weeks?|months?)|20\d{2})\b/i,
  },
  {
    category: "hosting_deployment",
    title: "Hosting, domain, and administrative ownership",
    description:
      "Domain registrar, hosting account ownership, deployment access, and billing responsibility are omitted.",
    rationale:
      "Clarifies who owns infrastructure accounts, pays hosting fees, and receives admin credentials.",
    topicKey: "hosting",
    satisfiedPattern:
      /\b(vercel|netlify|aws|azure|gcp|cloudflare|digitalocean|heroku|hosting|domain|cpanel|app\s+store|play\s+store)\b/i,
  },
  {
    category: "content_ownership",
    title: "Content and media ownership",
    description:
      "Not specified who will supply page text, photography, brand assets, or data files.",
    rationale: "Prevents delivery blockers awaiting copy, assets, or CSV data.",
    topicKey: "content",
    satisfiedPattern:
      /\b(?:(?:we|client)\s+will\s+(?:provide|supply|deliver|furnish|share)|ready\s+before\s+kickoff|content\s+is\s+ready|copywriting|copy\s+and\s+(?:images|photographs|photos|media|assets))\b/i,
  },
  {
    category: "acceptance_criteria",
    title: "Acceptance criteria and definition of done",
    description:
      "No explicit testing benchmarks, browser targets, or sign-off criteria are stated.",
    rationale: "Defines objective handover and project completion sign-off.",
    topicKey: "acceptance",
    satisfiedPattern:
      /\b(acceptance\s+criteria|definition\s+of\s+done|sign-?off|accessibility\s+check|wcag)\b/i,
  },
  {
    category: "revisions",
    title: "Revision allowance and change policy",
    description:
      "Number of included design or build revision rounds is unspecified.",
    rationale: "Prevents open-ended revision cycles outside scoped hours.",
    topicKey: "revisions",
    satisfiedPattern: /\b(\d+|two|three|one)?\s*revisions?\b/i,
  },
];

const CONTEXT_SPECIFIC_TEMPLATES: Partial<
  Record<ProjectContextKind, readonly MissingDecisionTemplate[]>
> = {
  "Business website": [
    {
      category: "pages_screens",
      title: "Page inventory and sitemap",
      description: "Exact list of required pages and page sections is incomplete.",
      rationale: "Confirms exact layout and build count before design starts.",
      topicKey: "pages_screens",
    },
    {
      category: "design",
      title: "Design style and brand guidelines",
      description: "Visual direction, color palette, or brand kit is not defined.",
      rationale: "Replaces subjective appearance expectations with visual references.",
      topicKey: "design",
      satisfiedPattern:
        /\b(brand\s+guide|style\s+guide|figma|dark\s+layout|design\s+system|wireframes?)\b/i,
    },
  ],
  "E-commerce website": [
    {
      category: "functional",
      title: "Online payment integration vs. order inquiry",
      description:
        "Not specified whether online payments (UPI, card, Stripe/Razorpay) or cash-on-delivery are required.",
      rationale:
        "Payment gateways significantly impact architecture, compliance, and pricing.",
      topicKey: "payments",
      satisfiedPattern:
        /\b(payment|payments|stripe|razorpay|paypal|upi|cash\s+on\s+delivery|cod|order\s+inquiry)\b/i,
    },
    {
      category: "functional",
      title: "Shipping, tax calculation, and inventory management",
      description:
        "Shipping zones, tax/GST calculation, and admin product update workflows are unspecified.",
      rationale: "Determines e-commerce backend complexity and admin tooling.",
      topicKey: "shipping_inventory",
      satisfiedPattern:
        /\b(shipping|gst|tax|inventory\s+sync|warehouse|stock\s+alert)\b/i,
    },
  ],
  Portfolio: [
    {
      category: "technical",
      title: "Content update workflow (CMS vs. static edits)",
      description:
        "Not stated whether case studies or portfolio items need a self-service CMS or developer-managed code.",
      rationale: "Determines whether CMS integration and editor training are scoped.",
      topicKey: "cms",
      satisfiedPattern: /\b(cms|sanity|contentful|strapi|markdown|wordpress|self-?edit)\b/i,
    },
    {
      category: "design",
      title: "Visual references and media format requirements",
      description:
        "Concrete layout references and media formats (high-res video, galleries) are omitted.",
      rationale: "Clarifies visual craft, animation boundaries, and asset hosting.",
      topicKey: "design",
      satisfiedPattern: /\b(brand\s+guide|figma|dark\s+theme|wireframes?)\b/i,
    },
  ],
  "Mobile application": [
    {
      category: "technical",
      title: "Target mobile platforms (iOS, Android, or cross-platform)",
      description:
        "Required operating systems and cross-platform vs. native stack preference are unconfirmed.",
      rationale: "Directly governs build time, device testing, and release scope.",
      topicKey: "mobile_platform",
      satisfiedPattern: /\b(ios\s+and\s+android|flutter|react\s+native|swift|kotlin)\b/i,
    },
    {
      category: "hosting_deployment",
      title: "App Store / Google Play account and release ownership",
      description:
        "Ownership of Apple Developer / Google Play Console accounts and store review responsibility is missing.",
      rationale: "Store verification delays launch if developer accounts are unready.",
      topicKey: "app_store",
      satisfiedPattern:
        /\b(app\s+store\s+account|play\s+store\s+account|apple\s+developer|play\s+console)\b/i,
    },
  ],
  "Management system": [
    {
      category: "functional",
      title: "User roles and access control permissions",
      description:
        "Required user roles (admin, staff, viewer) and permission boundaries are unspecified.",
      rationale: "Access control defines core security, workflows, and data isolation.",
      topicKey: "roles",
      satisfiedPattern: /\b(rbac|role-?based|permissions?|admin\s+role|staff\s+role)\b/i,
    },
    {
      category: "technical",
      title: "Data import/migration and reporting formats",
      description:
        "Whether legacy spreadsheets or database records must be migrated or exported (CSV/PDF) is unclear.",
      rationale: "Migration and custom reporting often affect timeline and effort.",
      topicKey: "data_migration",
      satisfiedPattern: /\b(csv|migration|excel|import\s+data|legacy\s+data)\b/i,
    },
  ],
  "Web application": [
    {
      category: "functional",
      title: "User authentication and account workflows",
      description:
        "Whether user sign-up, login, SSO, or role-based accounts are needed is not specified.",
      rationale: "Authentication shapes backend architecture and security requirements.",
      topicKey: "auth",
      satisfiedPattern:
        /\b(login|auth|authentication|sso|oauth|sign-?up|no\s+login)\b/i,
    },
    {
      category: "technical",
      title: "Preferred tech stack and external API integrations",
      description:
        "Target tech stack, database ownership, and third-party APIs are not defined.",
      rationale: "Clarifies technical constraints and API credential dependencies.",
      topicKey: "tech_stack",
      satisfiedPattern: /\b(next\.?js|react|node|postgres|supabase|mongodb|api)\b/i,
    },
  ],
  "Headless API / Backend service": [
    {
      category: "technical",
      title: "API endpoint schema and authentication strategy",
      description:
        "Endpoint specification, request/response contract, and client authentication method (JWT, OAuth, API keys) are unspecified.",
      rationale: "Defines API surface, security boundary, and integration testing requirements.",
      topicKey: "api_contract",
      satisfiedPattern: /\b(openapi|swagger|graphql|jwt|oauth|api\s*key|bearer)\b/i,
    },
  ],
  "SaaS product": [
    {
      category: "functional",
      title: "Multi-tenant model and subscription billing",
      description:
        "Subscription plans, billing provider (e.g., Stripe), and tenant workspace isolation are unspecified.",
      rationale: "Multi-tenancy and billing are core architectural decisions in SaaS MVPs.",
      topicKey: "saas_billing",
      satisfiedPattern:
        /\b(multi-?tenant|stripe|billing|subscription\s+tier|pricing\s+plan)\b/i,
    },
    {
      category: "non_functional",
      title: "Security, authentication, and data isolation requirements",
      description:
        "Tenant privacy boundaries, SSO/auth method, and backup expectations are not defined.",
      rationale: "Affects database schema, auth flow, and compliance readiness.",
      topicKey: "security",
      satisfiedPattern: /\b(sso|oauth|gdpr|soc2|tenant\s+isolation|encryption)\b/i,
    },
  ],
  "Unclear project type": [
    {
      category: "project_type",
      title: "Project type and primary platform category",
      description:
        "Request does not explicitly establish whether this is a business website, e-commerce store, personal portfolio, web app, or mobile application.",
      rationale:
        "Confirming the primary project type prevents wrong assumptions around architecture, hosting, and deliverables.",
      topicKey: "project_type",
    },
  ],
};

function hasExistingTopicOrCategory(
  items: readonly RawAiMissingDecision[],
  requirements: readonly Requirement[],
  template: MissingDecisionTemplate
): boolean {
  const titleWords = template.title.toLowerCase();

  for (const item of items) {
    const itemText = `${item.title} ${item.description}`.toLowerCase();

    if (
      (template.topicKey === "payments" && itemText.includes("payment")) ||
      (template.topicKey === "app_store" &&
        (itemText.includes("app store") || itemText.includes("play store"))) ||
      (template.topicKey === "shipping_inventory" &&
        (itemText.includes("shipping") || itemText.includes("inventory"))) ||
      (template.topicKey === "mobile_platform" &&
        (itemText.includes("platform") || itemText.includes("ios") || itemText.includes("android"))) ||
      (template.topicKey === "roles" && itemText.includes("role")) ||
      (template.topicKey === "auth" &&
        (itemText.includes("auth") || itemText.includes("login"))) ||
      (template.topicKey === "design" &&
        (itemText.includes("design") || itemText.includes("visual"))) ||
      (template.topicKey === "cms" &&
        (itemText.includes("cms") || itemText.includes("content update"))) ||
      (template.topicKey === "revisions" && itemText.includes("revision")) ||
      (template.topicKey === "acceptance" &&
        (itemText.includes("acceptance") || itemText.includes("sign-off"))) ||
      (template.topicKey === "hosting" &&
        (itemText.includes("hosting") || itemText.includes("domain") || itemText.includes("infrastructure"))) ||
      (template.topicKey === "content" &&
        (itemText.includes("content") || itemText.includes("copy") || itemText.includes("media"))) ||
      (template.topicKey === "project_type" &&
        (item.category === "project_type" || itemText.includes("project type"))) ||
      (template.topicKey === "budget" &&
        (item.category === "budget" || itemText.includes("budget"))) ||
      (template.topicKey === "deadline" &&
        (item.category === "deadline" ||
          itemText.includes("deadline") ||
          itemText.includes("timeline"))) ||
      titleWords === item.title.toLowerCase()
    ) {
      return true;
    }

    if (
      item.category === template.category &&
      (template.topicKey === "budget" ||
        template.topicKey === "deadline" ||
        template.topicKey === "hosting" ||
        template.topicKey === "content" ||
        template.topicKey === "acceptance" ||
        template.topicKey === "revisions")
    ) {
      return true;
    }
  }

  for (const req of requirements) {
    if (req.status === "missing") continue;
    const reqText = `${req.title} ${req.description}`.toLowerCase();

    if (template.topicKey === "project_type" && req.category === "project_type") {
      return true;
    }
    if (template.topicKey === "budget" && req.category === "budget") return true;
    if (template.topicKey === "deadline" && req.category === "deadline") return true;
    if (
      template.topicKey === "payments" &&
      (reqText.includes("payment") || reqText.includes("stripe") || reqText.includes("razorpay"))
    ) {
      return true;
    }
    if (
      template.topicKey === "auth" &&
      (reqText.includes("login") || reqText.includes("auth"))
    ) {
      return true;
    }
    if (req.status === "confirmed") {
      if (
        (template.topicKey === "hosting" && req.category === "hosting_deployment") ||
        (template.topicKey === "content" && req.category === "content_ownership") ||
        (template.topicKey === "acceptance" && req.category === "acceptance_criteria") ||
        (template.topicKey === "revisions" && req.category === "revisions") ||
        (template.topicKey === "design" && req.category === "design")
      ) {
        return true;
      }
    }
  }

  return false;
}

const PAYMENT_EXCLUSION_TEXT_PATTERN =
  /\b(?:do\s+not|don['’]?t|no\s+need\s+for|no\s+online|without|exclud(?:e|ing)|not)\s+(?:require\s+|need\s+|want\s+|include\s+|integrate\s+)?(?:online\s+)?payments?\b/i;

const PAGE_COUNT_IN_TEXT_PATTERN =
  /\b(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[-\s]+(?:core\s+|main\s+|primary\s+|marketing\s+|static\s+|custom\s+|distinct\s+)?(?:web\s*)?(?:pages?|screens?)\b/i;

const SPELLED_COUNTS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

const PAGE_LIST_ITEM_REGEX =
  /\b(home|landing|about(?:\s+us)?|services?|products?|catalog(?:ue)?|showcase|pricing|portfolio|gallery|case\s+studies|blog|faq|testimonials?|contact(?:\s+us)?|team|careers|privacy|terms|dashboard|login|register)\b/gi;

const EXPLICIT_PAGE_SUFFIX_REGEX =
  /\b(home|landing|about(?:\s+us)?|services?|products?|catalog(?:ue)?|showcase|pricing|portfolio|gallery|case\s+studies|blog|faq|testimonials?|contact(?:\s+us)?|team|careers|privacy|terms|dashboard)\s+pages?\b/gi;

const PAGE_ENUMERATION_CLAUSE_REGEX =
  /(?:pages?(?:\s+or\s+screens)?|screens?)\s*(?::|—|-|\(|include|such\s+as|are)\s*([^.;!?\n]+)|([a-z][a-z\s/-]*(?:,\s*[a-z][a-z\s/-]+)+(?:\s*,?\s*and\s+[a-z][a-z\s/-]+)?)\s+pages?\b/gi;

/**
 * Checks whether the client actually enumerated concrete individual page names
 * rather than supplying only an abstract page count such as "five pages" or
 * naming functional widgets like a "contact form" or "pricing calculator".
 */
export function hasNamedPageInventory(rawText: string): boolean {
  const countMatch = PAGE_COUNT_IN_TEXT_PATTERN.exec(rawText);
  const rawCountToken = countMatch?.[1]?.toLowerCase();
  const parsedCount = rawCountToken
    ? SPELLED_COUNTS[rawCountToken] ?? Number(rawCountToken)
    : undefined;
  const requiredMin =
    parsedCount && Number.isFinite(parsedCount) && parsedCount > 2
      ? Math.min(parsedCount, 4)
      : 2;

  const foundPageNames = new Set<string>();

  // 1. Explicit "<name> page(s)" references (excluding functional phrases like "contact form")
  const suffixRegex = new RegExp(EXPLICIT_PAGE_SUFFIX_REGEX.source, "gi");
  let match: RegExpExecArray | null = suffixRegex.exec(rawText);
  while (match !== null) {
    if (match[1]) {
      foundPageNames.add(match[1].toLowerCase().trim());
    }
    match = suffixRegex.exec(rawText);
  }

  // 2. Explicit page-list enumerations such as "five-page website (Home, About, Services, Portfolio, and Contact pages)"
  const clauseRegex = new RegExp(PAGE_ENUMERATION_CLAUSE_REGEX.source, "gi");
  let clauseMatch: RegExpExecArray | null = clauseRegex.exec(rawText);
  while (clauseMatch !== null) {
    const snippet = clauseMatch[1] ?? clauseMatch[2] ?? "";
    const tokenRegex = new RegExp(PAGE_LIST_ITEM_REGEX.source, "gi");
    let tokenHit: RegExpExecArray | null = tokenRegex.exec(snippet);
    while (tokenHit !== null) {
      if (tokenHit[1]) {
        foundPageNames.add(tokenHit[1].toLowerCase().trim());
      }
      tokenHit = tokenRegex.exec(snippet);
    }
    clauseMatch = clauseRegex.exec(rawText);
  }

  return foundPageNames.size >= requiredMin;
}

function isOnlinePaymentsExplicitlyExcluded(
  rawText: string,
  requirements: readonly Requirement[]
): boolean {
  if (PAYMENT_EXCLUSION_TEXT_PATTERN.test(rawText)) {
    return true;
  }

  return requirements.some((req) => {
    const text = `${req.title} ${req.description}`.toLowerCase();
    return req.title.startsWith("Explicit exclusion:") && text.includes("payment");
  });
}

function extractExcludedTopicKeywords(
  requirements: readonly Requirement[]
): string[] {
  const stop = new Set([
    "explicit",
    "exclusion",
    "release",
    "first",
    "initial",
    "phase",
    "online",
    "feature",
    "required",
    "needed",
    "client",
    "excluded",
  ]);
  const tokens: string[] = [];
  for (const req of requirements) {
    if (!req.title.startsWith("Explicit exclusion:")) continue;
    const words = req.title
      .replace(/^Explicit exclusion:\s*/i, "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !stop.has(w));
    tokens.push(...words);
  }
  return Array.from(new Set(tokens));
}

/**
 * Augments AI-extracted missing decisions with context-specific unanswered decisions
 * for the detected project category without inventing requirements or duplicating
 * items already mentioned (including explicit exclusions).
 */
export function detectContextMissingDecisions(
  context: ProjectContextInfo,
  rawText: string,
  aiMissing: readonly RawAiMissingDecision[],
  existingRequirements: readonly Requirement[]
): RawAiMissingDecision[] {
  if (context.isNonProject) {
    const hasObjectiveMissing = aiMissing.some(
      (item) => item.category === "objective" || item.category === "project_type"
    );
    if (hasObjectiveMissing && aiMissing.length > 0) {
      return [aiMissing[0]!];
    }
    return [
      {
        category: "objective",
        title: "Project scope and software objective",
        description:
          "No software project type, deliverable, feature, budget, or deadline was found in the message.",
        rationale:
          "Ask the client to share what product they want to build before preparing project scope.",
      },
    ];
  }

  const paymentsExcluded = isOnlinePaymentsExplicitlyExcluded(
    rawText,
    existingRequirements
  );
  const excludedKeywords = extractExcludedTopicKeywords(existingRequirements);

  // Filter out spurious payment/excluded-feature missing gaps when client explicitly excluded them.
  const combined: RawAiMissingDecision[] = aiMissing.filter((item) => {
    const itemText = `${item.title} ${item.description}`.toLowerCase();
    if (
      paymentsExcluded &&
      /\b(?:payment\s+gateway|online\s+payment|payment\s+integration|payment\s+processing|payment\s+methods?|card\s+payment|upi\s+payment|stripe|razorpay|paypal|checkout\s+payment)\b/i.test(
        itemText
      )
    ) {
      return false;
    }
    if (
      excludedKeywords.length > 0 &&
      excludedKeywords.some(
        (kw) =>
          itemText.includes(kw) &&
          /\b(?:setup|integration|workflow|provider|configure|implement|require)\b/i.test(
            itemText
          )
      )
    ) {
      return false;
    }
    return true;
  });
function formatMissingDecisionAsQuestion(
  item: RawAiMissingDecision
): RawAiMissingDecision {
  const cleanTitle = item.title
    .trim()
    .replace(/[.:]+$/, "")
    .replace(/^(?:clarify|open\s+question|confirm|question)\s+(?!:)/i, (prefix) =>
      `${prefix.trim()}: `
    );
  const cleanDesc = item.description.trim();

  const alreadyQuestionTitle =
    /^(?:clarify\s*:|open\s+question\s*:|confirm\s*:|question\s*:|whether\s+|should\s+|will\s+|who\s+|what\s+|which\s+|how\s+|are\s+)/i.test(
      cleanTitle
    ) || cleanTitle.endsWith("?");

  const formattedTitle = alreadyQuestionTitle
    ? cleanTitle.endsWith("?")
      ? cleanTitle
      : `${cleanTitle}?`
    : `Clarify: ${cleanTitle}?`;

  const alreadyDecisionFramed =
    /^(?:open\s+(?:clarification\s+)?question|clarify\s*:)/i.test(cleanDesc);

  const formattedDescription = alreadyDecisionFramed
    ? cleanDesc
    : cleanDesc.includes("Not assumed as a confirmed requirement")
      ? `Open clarification question — ${cleanDesc}`
      : `Open clarification question — ${cleanDesc} (Not assumed as a confirmed requirement.)`;

  return {
    category: item.category,
    title: formattedTitle,
    description: formattedDescription,
    rationale: item.rationale.trim(),
  };
}

  const templates: MissingDecisionTemplate[] = [
    ...(CONTEXT_SPECIFIC_TEMPLATES[context.projectType] ?? []),
    ...CORE_WEB_MISSING_TEMPLATES,
  ];

  const hasCountInTextOrReqs =
    PAGE_COUNT_IN_TEXT_PATTERN.test(rawText) ||
    existingRequirements.some(
      (req) => req.category === "pages_screens" && req.status !== "missing"
    );
  const namedInventoryReady = hasNamedPageInventory(rawText);

  if (
    context.hasUiSurface &&
    hasCountInTextOrReqs &&
    !namedInventoryReady &&
    !combined.some((item) => item.category === "pages_screens") &&
    !existingRequirements.some(
      (req) => req.category === "pages_screens" && req.status === "missing"
    )
  ) {
    combined.push({
      category: "pages_screens",
      title: "Specific names and purpose of each page",
      description:
        "Page count is stated, but individual page names and section details are not specified.",
      rationale:
        "Confirm exact page names and content sections before UX wireframing (never invent page names).",
    });
  }

  for (const template of templates) {
    if (!context.hasUiSurface && (template.category === "pages_screens" || template.category === "design")) {
      continue;
    }
    if (template.topicKey === "pages_screens" && namedInventoryReady) {
      continue;
    }
    if (
      template.topicKey === "pages_screens" &&
      hasCountInTextOrReqs &&
      combined.some((item) => item.category === "pages_screens")
    ) {
      continue;
    }

    const alreadyCoveredInText = template.satisfiedPattern
      ? template.satisfiedPattern.test(rawText)
      : false;
    const alreadyCoveredInItems = hasExistingTopicOrCategory(
      combined,
      existingRequirements,
      template
    );

    if (!alreadyCoveredInText && !alreadyCoveredInItems) {
      combined.push({
        category: template.category,
        title: template.title,
        description: template.description,
        rationale: template.rationale,
      });
    }
  }

  return combined.map(formatMissingDecisionAsQuestion);
}
