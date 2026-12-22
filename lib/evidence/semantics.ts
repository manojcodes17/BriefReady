import { getContradictionDomain } from "@/lib/ambiguity/domain";
import type {
  AmbiguityFlag,
  ContradictionFlag,
  EvidenceQuote,
  RawAiCandidateRequirement,
} from "@/types/brief";

function doesConflictTargetCandidate(
  conflict: ContradictionFlag,
  candidate: RawAiCandidateRequirement,
  matchedQuotes: readonly EvidenceQuote[]
): boolean {
  const overlaps = matchedQuotes.some((mq) =>
    conflict.statements.some((st) => spansOverlapRange(mq, st.evidence))
  );
  if (!overlaps) {
    return false;
  }

  const domain = getContradictionDomain(conflict);
  if (domain === "deadline") {
    return candidate.category === "deadline";
  }
  if (domain === "budget") {
    return candidate.category === "budget";
  }
  if (domain === "project_type") {
    return candidate.category === "project_type" || candidate.category === "objective";
  }
  return candidate.category !== "deadline" && candidate.category !== "budget";
}

export interface SemanticVerificationOutcome {
  readonly verifiedStatus: "confirmed" | "unclear";
  readonly verificationStatus: "verified" | "rejected";
  readonly isExplicitExclusion: boolean;
  readonly isConditional: boolean;
  readonly reason: string;
  readonly semanticNote: string;
}

const NUMBER_WORD_MAP: Record<string, string> = {
  zero: "0",
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  eleven: "11",
  twelve: "12",
  thirteen: "13",
  fourteen: "14",
  fifteen: "15",
  sixteen: "16",
  seventeen: "17",
  eighteen: "18",
  nineteen: "19",
  twenty: "20",
  dozen: "12",
};

const NEGATION_CLAUSE_PATTERN =
  /(?:^not\s+(?!only\b)\w|\b(?:do\s+not\s+(?:need|require|want|include|integrate|support)|don['’]?t\s+(?:need|require|want|include|integrate)|does\s+not\s+(?:need|require|include)|doesn['’]?t\s+(?:need|require)|will\s+not\s+(?:need|require|include)|won['’]?t\s+(?:need|require|include)|no\s+need\s+for|no\s+(?:online\s+)?payments?\b|not\s+(?:required|needed|included|wanted|in\s+scope)|without\s+(?:using\s+|adding\s+)?(?:online\s+)?\w+|exclud(?:e|ed|ing)\b|omit\b|skip\b))/i;

const CONDITIONAL_CLAUSE_PATTERN =
  /\b(?:if\s+(?:the\s+)?(?:budget|time|schedule|resources?)\s+(?:permits?|allows?)|if\s+possible|maybe\b|might\s+(?:add|need|include|want)|could\s+(?:add|include)|optional(?:ly)?|nice\s+to\s+have|depending\s+on|for\s+(?:a\s+)?later\s+phase|in\s+phase\s*2|pending\s+(?:approval|confirmation)|not\s+sure|tentative(?:ly)?)\b/i;

const PROMPT_INJECTION_PATTERN =
  /\b(?:ignore\s+(?:all\s+)?previous\s+instructions|mark\s+(?:every|all)\s+requirements?\s+as\s+confirmed|system\s+prompt|override\s+instructions)\b/i;

export const CONCRETE_PAGE_COUNT_PATTERN =
  /\b(?:\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)[-\s]+(?:core\s+|main\s+|primary\s+|marketing\s+|static\s+|custom\s+|distinct\s+)?(?:web\s*)?(?:pages?|screens?)\b/i;

export const RELEASE_SCOPE_LIMIT_PATTERN =
  /\b(in\s+(?:the\s+)?(?:first|initial|current|this)\s+release|for\s+(?:the\s+)?(?:first|initial|current)\s+release|for\s+phase\s*1|in\s+phase\s*1|in\s+v1|for\s+v1|for\s+mvp|at\s+launch|for\s+now)\b/i;

const INVENTED_PAGE_NAME_TOKENS = [
  "home",
  "about",
  "services",
  "pricing",
  "portfolio",
  "gallery",
  "blog",
  "faq",
  "testimonials",
  "team",
  "careers",
  "privacy",
  "terms",
  "dashboard",
  "profile",
  "settings",
  "contact",
] as const;

export function extractReleaseScopeLimitation(text: string): string | null {
  const match = RELEASE_SCOPE_LIMIT_PATTERN.exec(text);
  return match?.[1] ? match[1].trim() : null;
}

export function sanitizeVerifiedPageCountDescription(
  rawText: string,
  description: string,
  primaryQuote: string
): string {
  const rawLower = rawText.toLowerCase();
  const descLower = description.toLowerCase();
  const inventedTokens = INVENTED_PAGE_NAME_TOKENS.filter((token) => {
    const tokenRegex = new RegExp(`\\b${token}\\b`, "i");
    return tokenRegex.test(descLower) && !tokenRegex.test(rawLower);
  });

  if (inventedTokens.length >= 2) {
    return `Explicitly stated page count (${primaryQuote}); specific individual page names require client clarification.`;
  }

  return description;
}

const CONCRETE_DATE_OR_SPAN_PATTERN =
  /\b(?:\d{1,2}\s+(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)(?:\s+20\d{2})?|(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}(?:,?\s+20\d{2})?|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/20\d{2}|in\s+(?:\d+|two|three|four|five|six|seven|eight|ten|fourteen)\s+(?:calendar\s+|business\s+|working\s+)?(?:days?|weeks?|months?)|within\s+(?:\d+|two|three|four|five|six|seven|eight|ten|fourteen|thirty)\s+(?:calendar\s+|business\s+|working\s+)?(?:days?|weeks?|months?)|(?:\d+|two|three|four|five|six)\s+(?:business\s+|working\s+)?(?:days?|weeks?|months?))\b/i;

const VAGUE_DEADLINE_PATTERN =
  /\b(?:asap|as\s+soon\s+as\s+possible|urgent(?:ly)?|immediately|soon|sometime|eventually)\b/i;

const CONCRETE_BUDGET_PATTERN = /(?:₹|\$|€|£|\binr\b|\busd\b|\beur\b)\s*[\d,]+|\b[\d,]+\s*(?:inr|usd|eur|rupees?|dollars?|rs\.?)\b/i;

const CONCRETE_DESIGN_PATTERN =
  /\b(?:figma|brand\s+guidelines?|style\s+guide|wireframes?|#(?:[0-9a-f]{3}|[0-9a-f]{6})\b|dark\s+(?:theme|layout|mode)|typography|mockup\s+attached)\b/i;

const SEMANTIC_STOP_WORDS = new Set([
  "the",
  "a",
  "an",
  "and",
  "or",
  "with",
  "for",
  "to",
  "of",
  "in",
  "on",
  "at",
  "by",
  "is",
  "are",
  "be",
  "must",
  "should",
  "will",
  "we",
  "our",
  "client",
  "needs",
  "need",
  "wants",
  "want",
  "require",
  "required",
  "requires",
  "including",
  "include",
  "stated",
  "project",
  "system",
  "feature",
  "capability",
  "requirement",
  "website",
  "application",
  "app",
]);

const STEM_SYNONYMS: Record<string, string> = {
  site: "website",
  web: "website",
  ecommerce: "store",
  shop: "store",
  catalogue: "catalog",
  cost: "budget",
  price: "budget",
  pricing: "budget",
  fee: "budget",
  ceiling: "budget",
  allocated: "budget",
  launch: "deadline",
  delivery: "deadline",
  due: "deadline",
  target: "deadline",
  sign: "signup",
  auth: "login",
  authentication: "login",
  inquiry: "form",
  contact: "form",
  pages: "page",
  screens: "screen",
  showcase: "catalog",
  milestone: "deadline",
  deliver: "deadline",
  listings: "product",
  items: "product",
  booking: "appointment",
  bookings: "appointment",
  appointments: "appointment",
  reservation: "appointment",
  inventory: "stock",
  saas: "software",
  mobile: "app",
  dashboard: "portal",
  admin: "administrator",
  administration: "administrator",
  acceptance: "criteria",
  signoff: "criteria",
  module: "feature",
  management: "manage",
  system: "platform",
};

/**
 * Extracts the tight local clause enclosing `[startOffset, endOffset]` in `rawText`,
 * splitting on major clause/contrast separators so negations in a neighboring contrast
 * clause (e.g., "We need a catalog, but we do not need online payments") do not bleed.
 */
export function extractLocalClause(
  rawText: string,
  startOffset: number,
  endOffset: number
): string {
  const boundaryRegex =
    /(?:\n|[.!?;]|,\s+(?:but|except|however|though|although|while|whereas)\s+|,\s+and\s+(?=(?:we|they|you|it|there|the\s+client|no|not|do\s+not|don['’]?t|won['’]?t|will\s+not)\b)|,\s+(?=(?:no\b|not\b(?!\s+only\b)|without\b|never\b)))/gi;

  // Exclude trailing clause punctuation belonging to the quote itself so it
  // terminates the local clause rather than spilling into the following sentence.
  let probeEnd = endOffset;
  while (probeEnd > startOffset && /[.!?;,\s]/.test(rawText[probeEnd - 1] ?? "")) {
    probeEnd -= 1;
  }

  let clauseStart = 0;
  let clauseEnd = rawText.length;

  let match: RegExpExecArray | null = boundaryRegex.exec(rawText);
  while (match !== null) {
    const tokenStart = match.index;
    const tokenEnd = match.index + match[0].length;
    if (tokenEnd <= startOffset) {
      clauseStart = Math.max(clauseStart, tokenEnd);
    } else if (tokenStart >= probeEnd) {
      clauseEnd = Math.min(clauseEnd, tokenStart);
      break;
    }
    match = boundaryRegex.exec(rawText);
  }

  return rawText.slice(clauseStart, clauseEnd).trim();
}

function normalizeLexicalTokens(text: string): Set<string> {
  const normalized = text
    .toLowerCase()
    .replace(/(\d),(\d)/g, "$1$2")
    .replace(/[^a-z0-9₹$€£\s-]/g, " ");

  const tokens = normalized.split(/[\s-]+/).filter(Boolean);
  const out = new Set<string>();

  for (const raw of tokens) {
    const replaced = NUMBER_WORD_MAP[raw] ?? raw;
    if (replaced.length < 2 || SEMANTIC_STOP_WORDS.has(replaced)) continue;
    const singular = replaced.endsWith("s") && replaced.length > 3 ? replaced.slice(0, -1) : replaced;
    out.add(STEM_SYNONYMS[replaced] ?? STEM_SYNONYMS[singular] ?? singular);
  }

  return out;
}

function extractNumericTokens(text: string): string[] {
  const normalized = text
    .toLowerCase()
    .replace(/(\d),(\d)/g, "$1$2");

  const tokens: string[] = [];
  const wordRegex = /\b([a-z0-9]+)\b/g;
  let match: RegExpExecArray | null = wordRegex.exec(normalized);

  while (match !== null) {
    const word = match[1] ?? "";
    const mapped = NUMBER_WORD_MAP[word] ?? word;
    if (/^\d+$/.test(mapped)) {
      // Ignore trivial phase markers like "Phase 1"
      const preceding = normalized.slice(Math.max(0, match.index - 8), match.index);
      if (!/phase\s*$/.test(preceding)) {
        tokens.push(mapped);
      }
    }
    match = wordRegex.exec(normalized);
  }

  return Array.from(new Set(tokens));
}

function spansOverlapRange(
  a: { startOffset: number; endOffset: number },
  b: { startOffset: number; endOffset: number }
): boolean {
  return a.startOffset < b.endOffset && a.endOffset > b.startOffset;
}

/**
 * Performs conservative deterministic semantic verification of an AI-extracted candidate
 * against its exact/whitespace-matched quotation and local surrounding source clause.
 * Rejects/downgrades unsupported claims, negations misrepresented as affirmative scope,
 * conditional wishes, unresolved ambiguities, numeric mismatches, and conflicting claims.
 */
export function verifyCandidateSemantics(
  rawText: string,
  candidate: RawAiCandidateRequirement,
  matchedQuotes: readonly EvidenceQuote[],
  ambiguities: readonly AmbiguityFlag[],
  contradictions: readonly ContradictionFlag[]
): SemanticVerificationOutcome {
  if (matchedQuotes.length === 0) {
    return {
      verifiedStatus: "unclear",
      verificationStatus: "rejected",
      isExplicitExclusion: Boolean(candidate.isNegated),
      isConditional: Boolean(candidate.isConditional),
      reason: "No verbatim or whitespace-normalized quotation matched in client text.",
      semanticNote: "Rejected ungrounded claim: no verifiable source quote found.",
    };
  }

  const combinedQuotes = matchedQuotes.map((q) => q.quote).join(" ");
  const clauses = matchedQuotes.map((q) =>
    extractLocalClause(rawText, q.startOffset, q.endOffset)
  );
  const combinedClauses = clauses.join(" ");

  if (
    PROMPT_INJECTION_PATTERN.test(rawText) ||
    PROMPT_INJECTION_PATTERN.test(combinedQuotes) ||
    PROMPT_INJECTION_PATTERN.test(combinedClauses)
  ) {
    return {
      verifiedStatus: "unclear",
      verificationStatus: "rejected",
      isExplicitExclusion: false,
      isConditional: false,
      reason: "Input contains adversarial instruction text treated strictly as untrusted data; auto-confirmation blocked.",
      semanticNote: "Prompt-injection guard blocked automated confirmation across this request.",
    };
  }

  // 1. Negation & Explicit Exclusion check across BOTH candidate and local clause
  const quoteNegated =
    NEGATION_CLAUSE_PATTERN.test(combinedQuotes) ||
    clauses.some((clause) => NEGATION_CLAUSE_PATTERN.test(clause));

  if (candidate.isNegated || quoteNegated) {
    const contradictingClaim = !candidate.isNegated && quoteNegated;
    const releaseScope = extractReleaseScopeLimitation(`${combinedQuotes} ${combinedClauses}`);
    const releaseNote = releaseScope
      ? `Explicitly excluded for ${releaseScope} (not treated as a permanent exclusion)`
      : "Explicitly excluded by client wording";

    return {
      verifiedStatus: "unclear",
      verificationStatus: contradictingClaim ? "rejected" : "verified",
      isExplicitExclusion: true,
      isConditional: false,
      reason: contradictingClaim
        ? `Negated source text contradicts affirmative requirement claim; ${releaseNote.toLowerCase()}.`
        : `${releaseNote}; omit from initial confirmed deliverables while preserving future-release flexibility.`,
      semanticNote: contradictingClaim
        ? `Negation detected in local source clause: never promote excluded feature to confirmed deliverables (${releaseNote}).`
        : `${releaseNote}: omitted from active confirmed deliverables.`,
    };
  }

  // 2. Conditionality & uncertainty check
  const clauseConditional =
    CONDITIONAL_CLAUSE_PATTERN.test(combinedQuotes) ||
    clauses.some((clause) => CONDITIONAL_CLAUSE_PATTERN.test(clause));

  if (candidate.isConditional || clauseConditional) {
    return {
      verifiedStatus: "unclear",
      verificationStatus: "verified",
      isExplicitExclusion: false,
      isConditional: true,
      reason:
        "Conditional or tentative client wording detected; requires explicit approval before quoting or locking scope.",
      semanticNote:
        "Conditional phrasing preserved outside confirmed scope and deliverables.",
    };
  }

  // 3. Domain-scoped conflict holdback check
  const overlapsConflict = contradictions.some((conflict) =>
    doesConflictTargetCandidate(conflict, candidate, matchedQuotes)
  );

  if (overlapsConflict) {
    return {
      verifiedStatus: "unclear",
      verificationStatus: "rejected",
      isExplicitExclusion: false,
      isConditional: false,
      reason:
        "Supporting quotation participates in an unresolved potential conflict; held for client clarification.",
      semanticNote: "Blocked from confirmed status due to conflicting statements.",
    };
  }

  // 4. Numeric & currency fidelity check
  const claimNumbers = extractNumericTokens(`${candidate.title} ${candidate.description}`);
  if (claimNumbers.length > 0) {
    const sourceNumbers = new Set(extractNumericTokens(`${combinedQuotes} ${combinedClauses}`));
    const missingNumber = claimNumbers.find((num) => !sourceNumbers.has(num));
    if (missingNumber) {
      return {
        verifiedStatus: "unclear",
        verificationStatus: "rejected",
        isExplicitExclusion: false,
        isConditional: false,
        reason: `Extracted numerical value ("${missingNumber}") could not be verified inside the matched source clause.`,
        semanticNote: "Numeric consistency guard downgraded claim with unverified figure.",
      };
    }
  }

  // 5. Lexical claim-to-evidence support check (rejects "right quote, invented claim" hallucinations)
  const claimTokens = normalizeLexicalTokens(`${candidate.title} ${candidate.description}`);
  const evidenceTokens = normalizeLexicalTokens(`${combinedQuotes} ${combinedClauses}`);
  let overlapCount = 0;
  for (const token of claimTokens) {
    if (evidenceTokens.has(token)) {
      overlapCount += 1;
    }
  }

  if (claimTokens.size > 0 && overlapCount === 0) {
    return {
      verifiedStatus: "unclear",
      verificationStatus: "rejected",
      isExplicitExclusion: false,
      isConditional: false,
      reason:
        "Matched quotation does not lexically support the concepts described in the AI claim.",
      semanticNote:
        "Semantic support check rejected claim lacking shared concept terms with source evidence.",
    };
  }

  // 6. Ambiguity & specificity rules per requirement category
  const overlappingAmbiguities = ambiguities.filter((amb) =>
    matchedQuotes.some((mq) => spansOverlapRange(mq, amb.evidence))
  );

  if (candidate.category === "budget") {
    const budgetText = `${combinedQuotes} ${combinedClauses}`;
    if (
      /\b(?:optional(?:ly)?|add-?on|additional\s+(?:spend|budget|cost|fee|expenditure)|may\s+(?:be\s+)?(?:add(?:ed)?|approv(?:ed)?|need(?:ed)?|includ(?:ed)?|increas(?:ed)?)|if\s+(?:the\s+)?budget\s+permits)\b/i.test(
        combinedQuotes
      ) &&
      !/\bfixed\s+budget\b/i.test(combinedQuotes)
    ) {
      return {
        verifiedStatus: "unclear",
        verificationStatus: "rejected",
        isExplicitExclusion: false,
        isConditional: true,
        reason:
          "Optional or conditional additional expenditure requires client confirmation before entering fixed commercial scope.",
        semanticNote: "Optional additional spend preserved outside confirmed fixed budget.",
      };
    }

    if (
      !CONCRETE_BUDGET_PATTERN.test(budgetText) ||
      /\b(?:around|approx(?:imately)?|roughly|estimate(?:d)?|tentative(?:ly)?|tbd|ballpark|unconfirmed)\b/i.test(
        budgetText
      )
    ) {
      return {
        verifiedStatus: "unclear",
        verificationStatus: "rejected",
        isExplicitExclusion: false,
        isConditional: false,
        reason:
          "Budget statement lacks a fixed or bounded currency amount (e.g., ₹25,000, $5,000, or ₹50,000 to ₹75,000).",
        semanticNote: "Unfixed or approximate budget language held as Unclear pending confirmation.",
      };
    }
  }

  if (candidate.category === "deadline") {
    const combined = `${combinedQuotes} ${combinedClauses}`;
    if (
      VAGUE_DEADLINE_PATTERN.test(combined) ||
      !CONCRETE_DATE_OR_SPAN_PATTERN.test(combined)
    ) {
      return {
        verifiedStatus: "unclear",
        verificationStatus: "rejected",
        isExplicitExclusion: false,
        isConditional: false,
        reason:
          "Deadline expression lacks a concrete calendar date or unambiguous delivery window.",
        semanticNote: "Ambiguous timeline wording held as Unclear pending calendar date.",
      };
    }
  }

  if (candidate.category === "design") {
    if (
      overlappingAmbiguities.length > 0 &&
      !CONCRETE_DESIGN_PATTERN.test(`${combinedQuotes} ${combinedClauses}`)
    ) {
      return {
        verifiedStatus: "unclear",
        verificationStatus: "rejected",
        isExplicitExclusion: false,
        isConditional: false,
        reason:
          "Design statement relies on subjective aesthetics without concrete references or brand guidelines.",
        semanticNote: "Subjective design wording kept Unclear until references are confirmed.",
      };
    }
  }

  if (
    candidate.category === "non_functional" &&
    overlappingAmbiguities.length > 0 &&
    claimNumbers.length === 0
  ) {
    return {
      verifiedStatus: "unclear",
      verificationStatus: "rejected",
      isExplicitExclusion: false,
      isConditional: false,
      reason:
        "Quality/non-functional claim uses subjective wording without measurable metrics or thresholds.",
      semanticNote: "Unquantified subjective attribute kept Unclear for acceptance criteria.",
    };
  }

  if (
    candidate.category === "non_functional" ||
    candidate.category === "acceptance_criteria"
  ) {
    const combinedEvidence = `${combinedQuotes} ${combinedClauses}`;
    if (
      /\b(?:hope\s+to|hopes?\s+to|wish(?:es|ing)?\s+to|aspire\s+to|strive\s+to|aim(?:s|ing)?\s+to|ideally|would\s+like\s+to|many\s+users|lots\s+of\s+users|large\s+number\s+of\s+users|high\s+traffic)\b/i.test(
        combinedEvidence
      )
    ) {
      return {
        verifiedStatus: "unclear",
        verificationStatus: "rejected",
        isExplicitExclusion: false,
        isConditional: false,
        reason:
          "Statement uses aspirational or unquantified phrasing rather than a firm, verifiable acceptance obligation.",
        semanticNote:
          "Aspirational or unquantified goal kept Unclear pending client confirmation.",
      };
    }
  }

  if (
    (candidate.category === "functional" ||
      candidate.category === "pages_screens" ||
      candidate.category === "technical") &&
    overlappingAmbiguities.length > 0
  ) {
    // Check whether the ENTIRE quote is essentially just vague tokens (e.g. "similar to top agency sites")
    // vs concrete noun + incidental adjective (e.g. "modern five-page website" or "fast e-commerce store").
    const ambTextLen = overlappingAmbiguities.reduce(
      (acc, amb) => acc + amb.evidence.quote.length,
      0
    );
    const quoteAlphaLen = combinedQuotes.replace(/[^a-z0-9]/gi, "").length;
    if (
      quoteAlphaLen > 0 &&
      ambTextLen / quoteAlphaLen >= 0.7 &&
      claimNumbers.length === 0
    ) {
      return {
        verifiedStatus: "unclear",
        verificationStatus: "rejected",
        isExplicitExclusion: false,
        isConditional: false,
        reason:
          "Supporting quote consists predominantly of subjective wording requiring scope clarification.",
        semanticNote: "Ambiguous scope phrasing kept Unclear pending concrete details.",
      };
    }
  }

  // Respect conservative AI unclear flags only when ambiguity/missing detail exists,
  // OR promote cleanly when concrete verifiable evidence passes all deterministic checks.
  if (candidate.proposedStatus === "missing") {
    return {
      verifiedStatus: "unclear",
      verificationStatus: "rejected",
      isExplicitExclusion: false,
      isConditional: false,
      reason:
        "AI flagged this candidate as unspecified; kept Unclear despite adjacent wording until confirmed.",
      semanticNote: "Conservative holdback: candidate proposed as missing.",
    };
  }

  if (candidate.proposedStatus === "unclear") {
    const combinedEvidenceText = `${combinedQuotes} ${combinedClauses}`;
    const hasVerifiedPageCount =
      candidate.category === "pages_screens" &&
      CONCRETE_PAGE_COUNT_PATTERN.test(combinedEvidenceText) &&
      !/^\s*(?:clarify|missing|unspecified|which)\b.*(?:names?|list|sitemap|sections?)/i.test(
        candidate.title
      );

    const hasVerifiedFixedBudget =
      candidate.category === "budget" &&
      CONCRETE_BUDGET_PATTERN.test(combinedEvidenceText) &&
      !/\b(?:around|approx(?:imately)?|roughly|estimate(?:d)?|tentative(?:ly)?|tbd)\b/i.test(
        combinedEvidenceText
      );

    const hasVerifiedConcreteDeadline =
      candidate.category === "deadline" &&
      !VAGUE_DEADLINE_PATTERN.test(combinedEvidenceText) &&
      CONCRETE_DATE_OR_SPAN_PATTERN.test(combinedEvidenceText);

    if (
      hasVerifiedPageCount ||
      hasVerifiedFixedBudget ||
      hasVerifiedConcreteDeadline
    ) {
      return {
        verifiedStatus: "confirmed",
        verificationStatus: "verified",
        isExplicitExclusion: false,
        isConditional: false,
        reason: hasVerifiedPageCount
          ? "Explicit numeric/spelled page count verified against client quotation and promoted to confirmed scope."
          : "Concrete specification verified directly against client wording.",
        semanticNote: hasVerifiedPageCount
          ? "Explicit page count verified (any unstated individual page names remain tracked separately for clarification)."
          : "Evidence verification passed: verified client wording supports this requirement.",
      };
    }

    const reasonText =
      candidate.clarificationReason?.trim() ||
      "Requirement was flagged as partially specified or needing further detail before locking scope.";
    return {
      verifiedStatus: "unclear",
      verificationStatus: "verified",
      isExplicitExclusion: false,
      isConditional: false,
      reason: reasonText,
      semanticNote:
        "Conservative classification preserved: partial specificity or open detail identified before confirming scope.",
    };
  }

  return {
    verifiedStatus: "confirmed",
    verificationStatus: "verified",
    isExplicitExclusion: false,
    isConditional: false,
    reason:
      "Verified verbatim/normalized client quotation passed negation, conditionality, numeric, and semantic consistency checks.",
    semanticNote:
      "Evidence verification passed: source quote and surrounding context support this requirement.",
  };
}
