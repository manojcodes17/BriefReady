import type {
  ConfirmedRequirement,
  EvidenceQuote,
  ProjectBrief,
  Requirement,
} from "@/types/brief";
import type {
  AcceptanceCriterionKind,
  AcceptanceCriterionRecord,
} from "@/types/traceability";

const ACCEPTANCE_STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "all",
  "prior",
  "before",
  "after",
  "must",
  "shall",
  "should",
  "will",
  "pass",
  "check",
  "checks",
  "criteria",
  "criterion",
  "acceptance",
  "definition",
  "done",
  "sign",
  "off",
  "project",
  "website",
  "application",
  "system",
  "platform",
  "software",
  "confirmed",
  "final",
  "launch",
  "mobile",
  "desktop",
  "responsive",
  "online",
  "support",
  "supports",
  "supporting",
  "remain",
  "stay",
  "load",
  "loading",
  "time",
  "below",
  "under",
  "within",
  "least",
  "most",
  "score",
  "users",
  "user",
  "concurrent",
  "simultaneous",
  "seconds",
  "second",
  "milliseconds",
  "millisecond",
  "minutes",
  "minute",
  "hours",
  "hour",
  "fast",
  "quick",
  "clean",
  "modern",
  "simple",
  "basic",
  "good",
  "total",
  "release",
  "first",
  "flow",
  "flows",
  "feature",
  "features",
  "page",
  "pages",
  "screen",
  "screens",
  "achieve",
  "make",
  "build",
  "deliver",
  "require",
  "required",
  "requires",
  "verified",
  "tracked",
  "distinctly",
]);

const COMPONENT_GROUPS: ReadonlyArray<{
  readonly key: string;
  readonly pattern: RegExp;
}> = [
  {
    key: "booking",
    pattern: /\b(?:appointment|booking|bookings|schedule|scheduling|reservation)\b/i,
  },
  {
    key: "api",
    pattern: /\b(?:api|apis|endpoint|endpoints|rest|graphql|webhook|backend|microservice)\b/i,
  },
  {
    key: "homepage",
    pattern: /\b(?:homepage|home\s+page|landing\s+page)\b/i,
  },
  {
    key: "pages_website",
    pattern:
      /\b(?:five[- ]page|multi[- ]page|\d+[- ]page|marketing\s+website|clinic\s+website|business\s+website|brochure\s+website|website\s+structure|page\s+structure)\b/i,
  },
  {
    key: "checkout",
    pattern: /\b(?:checkout|cart|basket|order(?:s|ing)?|purchase|payment)\b/i,
  },
  {
    key: "catalog",
    pattern: /\b(?:catalog|catalogue|product\s+list|showcase|portfolio|gallery)\b/i,
  },
  {
    key: "csv",
    pattern: /\b(?:csv|import|export|spreadsheet)\b/i,
  },
  {
    key: "auth",
    pattern: /\b(?:login|auth|authentication|signup|sign[- ]up|account|password)\b/i,
  },
  {
    key: "email",
    pattern: /\b(?:email|emails|notification|notifications|smtp|alert|alerts|sms)\b/i,
  },
  {
    key: "contact_form",
    pattern: /\b(?:contact\s+form|inquiry\s+form|lead\s+form)\b/i,
  },
  {
    key: "search",
    pattern: /\b(?:search|searchable|filter|filtering)\b/i,
  },
  {
    key: "dashboard",
    pattern: /\b(?:dashboard|admin\s+panel|portal|analytics)\b/i,
  },
];

const NARROW_COMPONENT_KEYS = new Set([
  "booking",
  "api",
  "homepage",
  "checkout",
  "catalog",
  "csv",
  "auth",
  "email",
  "contact_form",
  "search",
  "dashboard",
]);

const GLOBAL_ACCEPTANCE_PHRASE =
  /\b(?:all\s+(?:features?|deliverables?)|final\s+(?:launch|handover|sign-?off)|before\s+launch|prior\s+to\s+(?:launch|sign-?off|handover)|entire\s+(?:site|website|app|system))\b/i;

const ALL_PAGES_OR_SCREENS_PHRASE =
  /\b(?:all\s+(?:web\s+)?(?:pages?|screens?|forms?)|all\s+ui)\b/i;

const UI_ACCESSIBILITY_METRIC_PATTERN =
  /\b(?:lighthouse|accessibility|wcag(?:\s+(?:2\.[012]\s+)?(?:a|aa|aaa))?|core\s+web\s+vitals|cls|lcp|inp|performance\s+score|seo\s+score)\b/i;

const SYSTEM_SLA_PATTERN =
  /\b(?:concurrent\s+users?|simultaneous\s+users?|users?\s+(?:concurrently|simultaneously)|uptime|availability|requests?\s+per\s+second|rps|qps|throughput)\b/i;

const HEADLESS_OR_NON_UI_PATTERN =
  /\b(?:api|apis|backend|microservice|webhook|database|worker|cron|smtp|batch)\b/i;

const UI_SURFACE_ITEM_PATTERN =
  /\b(?:ui|frontend|front[- ]end|page|pages|homepage|landing|website|screen|screens|form|forms|modal|navigation|menu|dashboard|portal|gallery|showcase|checkout\s+(?:ui|page|flow))\b/i;

const OUTBOUND_MESSAGING_HEAD_PATTERN =
  /\b(?:e-?mails?|notifications?|alerts?|sms|reminders?|newsletters?|messages?)\s*$/i;

const INTERACTIVE_OR_COMPUTE_ANCHOR_PATTERN =
  /\b(?:login|authentication|signup|sign[- ]up|checkout|cart|calendar|dashboard|portal|endpoints?|microservice|server|gateway|payment\s+processing|website)\b/i;

const LEADING_TEMPORAL_CONDITION_PATTERN =
  /^(?:when|after|upon|once|whenever)\b[^,.;\n]+,\s*(.+)$/i;

const TRAILING_TRIGGER_REFERENCE_PATTERN =
  /\b(?:(?:sent|triggered|emitted|dispatched|generated|fired|initiated|invoked|executed|linked|connected|associated|tied|bound)\s+(?:by|to|on|upon|when|after|from|with|during|following)|in\s+response\s+to|upon\s+(?:a|an|each|every|successful|completing|submitting)?|after\s+(?:a|an|each|every|completing|submitting|successful)?|following\s+(?:a|an|each|every)|when\s+(?:a|an|the|any)?\s*(?:user|client|customer|booking|payment|order|api|form)\b)\b[^.?!;\n]*/gi;

const NON_SYSTEM_ITEM_PATTERN =
  /\b(?:budget|invoice|pricing|deadline|milestone|revisions?|explicit\s+exclusion|out\s+of\s+scope|content\s+ownership|design\s+style)\b/i;

const ASPIRATIONAL_OR_HEDGED_PATTERN =
  /\b(?:hope\s+to|hopes?\s+to|wish(?:es|ing)?\s+to|aspire\s+to|aim(?:s|ing)?\s+to|strive\s+to|try\s+to|ideally|preferably|if\s+possible|maybe|might|approximately|approx\.?|roughly|around|estimated?|nice\s+to\s+have|if\s+(?:the\s+)?budget\s+permits?|many\s+users|lots\s+of\s+users|large\s+number\s+of\s+users|high\s+traffic)\b/i;

const EXPLICIT_OBLIGATION_PATTERN =
  /\b(?:must|shall|required\s+to|is\s+required|needs\s+to|has\s+to|cannot\s+exceed|guaranteed\s+to)\b/i;

const NUMERIC_VALUE_TOKEN_PATTERN =
  /(?:\b\d+(?:\.\d+)?\b|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)\b)/i;

const MEASURABLE_NFR_METRIC_PATTERN =
  /\b(?:lighthouse|accessibility|wcag(?:\s+(?:2\.[012]\s+)?(?:a|aa|aaa))?|performance\s+score|seo\s+score|best\s+practices\s+score|core\s+web\s+vitals|lcp|cls|inp|ttfb|response\s+time|latency|load(?:\s+time)?|render(?:ing)?|concurrent\s+users?|simultaneous\s+users?|users?\s+(?:concurrently|simultaneously)|requests?\s+per\s+second|rps|qps|throughput|uptime|availability|error\s+rate|crash[- ]free|ms|milliseconds?|seconds?|minutes?|fps|score)\b|%/i;

const MEASURABLE_THRESHOLD_OR_UNIT_PATTERN =
  /(?:>=|<=|[><]=?|%|\b(?:at\s+least|at\s+most|no\s+more\s+than|no\s+less\s+than|within|under|below|less\s+than|more\s+than|minimum(?:\s+of)?|maximum(?:\s+of)?|up\s+to|ms|milliseconds?|seconds?|concurrent|simultaneous|wcag|rps|qps|fps)\b)/i;

const NEGATION_PATTERN =
  /\b(?:do\s+not\s+(?:need|require|want|include|support)|don['’]?t\s+(?:need|require|want|include)|not\s+(?:required|needed|included)|exclud(?:e|ed|ing)\b|without\b)\b/i;

function extractTopicTokens(text: string): Set<string> {
  const tokens = new Set<string>();
  const matches = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  for (const token of matches) {
    if (token.length < 3 || ACCEPTANCE_STOP_WORDS.has(token)) continue;
    tokens.add(token);
  }
  return tokens;
}

function extractComponentKeys(text: string): Set<string> {
  const keys = new Set<string>();
  for (const group of COMPONENT_GROUPS) {
    if (group.pattern.test(text)) {
      keys.add(group.key);
    }
  }
  return keys;
}

/**
 * Removes leading temporal triggers ("When payments succeed, ...") and trailing passive
 * triggering-event clauses ("sent upon booking", "triggered by REST API",
 * "linked to homepage actions") so referenced triggers are not conflated with
 * primary component ownership.
 */
function stripTriggerAndEventClauses(text: string): string {
  const sentences = text.split(/(?<=[.!?\n])\s+/);
  const cleanedSentences = sentences.map((sentence) => {
    let working = sentence.trim();
    const leadingMatch = LEADING_TEMPORAL_CONDITION_PATTERN.exec(working);
    if (leadingMatch?.[1]) {
      working = leadingMatch[1].trim();
    }
    return working.replace(TRAILING_TRIGGER_REFERENCE_PATTERN, "").trim();
  });
  return cleanedSentences.filter(Boolean).join(" ").trim();
}

const GENERIC_MESSAGING_MODIFIERS = new Set([
  "email",
  "emails",
  "mail",
  "notification",
  "notifications",
  "alert",
  "alerts",
  "sms",
  "message",
  "messages",
  "reminder",
  "reminders",
  "newsletter",
  "newsletters",
  "automated",
  "auto",
  "realtime",
  "real",
  "user",
  "client",
  "customer",
  "system",
  "instant",
  "send",
  "sent",
  "deliver",
  "delivery",
  "receive",
  "receiving",
]);

function stripVerbPredicate(text: string): string {
  return text
    .replace(
      /\b(?:must|shall|should|needs?\s+to|has\s+to|will|can|may)\b[\s\S]*$/i,
      ""
    )
    .replace(/[.,;:!?]+$/g, "")
    .trim();
}

function isPureMessagingSegment(segment: string): boolean {
  const subjectOnly = stripVerbPredicate(segment);
  return (
    OUTBOUND_MESSAGING_HEAD_PATTERN.test(subjectOnly) &&
    !INTERACTIVE_OR_COMPUTE_ANCHOR_PATTERN.test(subjectOnly)
  );
}

function extractMessagingSubjectModifiers(
  title: string,
  description = ""
): Set<string> {
  const mods = new Set<string>();
  const combined = [title, description]
    .filter(Boolean)
    .map((part) => stripTriggerAndEventClauses(part))
    .join(" ");

  const segments = combined
    .split(/\b(?:and|&|\+|as\s+well\s+as)\b|[,/]/i)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const seg of segments) {
    if (!isPureMessagingSegment(seg)) continue;
    const subjectOnly = stripVerbPredicate(seg);
    for (const tok of extractTopicTokens(subjectOnly)) {
      if (!GENERIC_MESSAGING_MODIFIERS.has(tok)) {
        mods.add(tok);
      }
    }
  }
  return mods;
}

/**
 * Resolves primary target component keys across coordinated clauses while separating
 * outbound messaging artifacts (e.g., "Payment receipt emails", "Confirmation emails
 * sent upon booking") from transaction/UI components unless explicitly coordinated
 * (e.g., "Payment processing and payment receipt emails").
 */
function extractPrimaryComponentKeys(
  title: string,
  description = ""
): Set<string> {
  const keys = new Set<string>();
  const primaryTitle = stripTriggerAndEventClauses(title);
  const primaryDesc = stripTriggerAndEventClauses(description);

  const collectFromText = (text: string) => {
    const segments = text
      .split(/\b(?:and|&|\+|as\s+well\s+as)\b|[,/]/i)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const seg of segments) {
      if (isPureMessagingSegment(seg)) {
        keys.add("email");
        continue;
      }
      for (const comp of extractComponentKeys(seg)) {
        keys.add(comp);
      }
    }
  };

  if (primaryTitle) {
    collectFromText(primaryTitle);
  }
  // Only expand with description segments when the title is not itself a standalone pure messaging artifact
  // (or when description introduces distinct non-messaging items via coordination)
  if (primaryDesc) {
    const titleIsSoleMessaging =
      Boolean(primaryTitle) &&
      !/\b(?:and|&|\+|as\s+well\s+as)\b|[,/]/i.test(primaryTitle) &&
      isPureMessagingSegment(primaryTitle);

    if (!titleIsSoleMessaging) {
      collectFromText(primaryDesc);
    } else if (/\b(?:and|&|\+|as\s+well\s+as)\b/i.test(primaryDesc)) {
      collectFromText(primaryDesc);
    } else {
      keys.add("email");
    }
  }

  return keys;
}

function isValidQuoteSpan(rawText: string, quote: EvidenceQuote): boolean {
  return (
    quote.quote.trim().length > 0 &&
    quote.startOffset >= 0 &&
    quote.endOffset > quote.startOffset &&
    quote.endOffset <= rawText.length
  );
}

function extractSentenceAroundQuote(
  rawText: string,
  quote: EvidenceQuote
): string {
  if (!rawText) return quote.quote;
  const start = Math.max(0, Math.min(quote.startOffset, rawText.length));
  const end = Math.max(start, Math.min(quote.endOffset, rawText.length));

  let left = start;
  while (left > 0 && !/[.!?\n]/.test(rawText[left - 1] ?? "")) {
    left -= 1;
  }
  let right = end;
  while (right < rawText.length && !/[.!?\n]/.test(rawText[right] ?? "")) {
    right += 1;
  }
  return rawText.slice(left, right).trim() || quote.quote;
}

/**
 * Validates whether an evidence-backed requirement establishes an explicit,
 * measurable acceptance obligation (either explicit `acceptance_criteria` or a
 * concrete, quantifiable `non_functional` / benchmark obligation) while strictly
 * rejecting aspirational, hedged, subjective, negated, currency, or deadline statements.
 */
export function isVerifiedMeasurableAcceptanceRequirement(
  rawText: string,
  req: Requirement
): boolean {
  if (
    req.status !== "confirmed" ||
    req.sourceType !== "client_stated" ||
    req.verification.status !== "verified"
  ) {
    return false;
  }

  if (
    req.title.startsWith("Explicit exclusion:") ||
    req.title.startsWith("Conditional:")
  ) {
    return false;
  }

  const validQuotes = req.evidence.filter((ev) => isValidQuoteSpan(rawText, ev));
  if (validQuotes.length === 0) {
    return false;
  }

  const combinedQuotes = validQuotes.map((ev) => ev.quote).join(" ");
  const sentenceContexts = validQuotes
    .map((ev) => extractSentenceAroundQuote(rawText, ev))
    .join(" ");
  const evaluationCorpus = `${combinedQuotes} ${sentenceContexts}`;

  if (
    ASPIRATIONAL_OR_HEDGED_PATTERN.test(evaluationCorpus) ||
    NEGATION_PATTERN.test(evaluationCorpus)
  ) {
    return false;
  }

  if (req.category === "acceptance_criteria") {
    return true;
  }

  if (
    req.category !== "non_functional" &&
    req.category !== "technical" &&
    req.category !== "functional"
  ) {
    return false;
  }

  // Never misclassify pure currency/budget, structural page counts, or calendar dates as measurable NFR acceptance
  if (/(?:₹|\$|€|£|\binr\b|\busd\b|\beur\b)/i.test(combinedQuotes)) {
    return false;
  }

  return (
    EXPLICIT_OBLIGATION_PATTERN.test(evaluationCorpus) &&
    NUMERIC_VALUE_TOKEN_PATTERN.test(combinedQuotes) &&
    MEASURABLE_NFR_METRIC_PATTERN.test(combinedQuotes) &&
    MEASURABLE_THRESHOLD_OR_UNIT_PATTERN.test(combinedQuotes)
  );
}

export interface BuildAcceptanceCriteriaOptions {
  readonly originalBrief?: ProjectBrief;
  readonly removedReqIds?: ReadonlySet<string>;
  readonly editedReqIds?: ReadonlyMap<string, string>;
}

/**
 * Classifies acceptance criteria cleanly across all four origins
 * (`client_stated`, `missing`, `ai_suggested`, `user_proposed`) while
 * supporting evidence-backed measurable non-functional obligations without
 * duplicating requirements or promoting subjective/removed/edited items.
 */
export function buildAcceptanceCriteriaRecords(
  rawText: string,
  requirements: readonly Requirement[],
  editedBrief: ProjectBrief,
  codeMap: Readonly<Record<string, string>>,
  options: BuildAcceptanceCriteriaOptions = {}
): AcceptanceCriterionRecord[] {
  const records: AcceptanceCriterionRecord[] = [];
  const reqById = new Map(requirements.map((r) => [r.id, r]));
  const seenKeys = new Set<string>();
  const removedReqIds = options.removedReqIds ?? new Set<string>();
  const editedReqIds = options.editedReqIds ?? new Map<string, string>();

  const removedAcceptanceReqIds = new Set<string>();
  if (options.originalBrief) {
    const activeAccIds = new Set(editedBrief.acceptanceCriteria.map((i) => i.id));
    for (const origItem of options.originalBrief.acceptanceCriteria) {
      if (!activeAccIds.has(origItem.id)) {
        for (const reqId of origItem.linkedRequirementIds) {
          removedAcceptanceReqIds.add(reqId);
        }
      }
    }
  }

  const toCodes = (ids: readonly string[]) =>
    ids.map((id) => codeMap[id]).filter((code): code is string => Boolean(code));

  // 1. Track explicit brief acceptance criteria list items (client-stated vs edited vs AI)
  for (const item of editedBrief.acceptanceCriteria) {
    const linkedReqs = item.linkedRequirementIds
      .map((id) => reqById.get(id))
      .filter((req): req is Requirement => req !== undefined);

    const hasRemovedLink = linkedReqs.some((r) => removedReqIds.has(r.id));
    const hasEditedLink = linkedReqs.some((r) => editedReqIds.has(r.id));

    const verifiedClientSource =
      !item.isEdited &&
      !hasRemovedLink &&
      !hasEditedLink &&
      item.sourceType === "client_stated" &&
      linkedReqs.some(
        (req): req is ConfirmedRequirement =>
          req.status === "confirmed" &&
          req.verification.status === "verified" &&
          !ASPIRATIONAL_OR_HEDGED_PATTERN.test(
            req.evidence
              .map((ev) => extractSentenceAroundQuote(rawText, ev))
              .join(" ")
          ) &&
          req.evidence.some((ev) => isValidQuoteSpan(rawText, ev))
      );

    const quotes: EvidenceQuote[] = verifiedClientSource
      ? linkedReqs.flatMap((r) => (r.status !== "missing" ? r.evidence : []))
      : [];

    const origin = verifiedClientSource
      ? "client_stated"
      : item.isEdited ||
        hasEditedLink ||
        hasRemovedLink ||
        item.sourceType === "user_edited" ||
        item.sourceType === "user_added"
      ? "user_proposed"
      : "ai_suggested";

    const status =
      origin === "client_stated" ? "confirmed" : "pending_confirmation";
    const kind: AcceptanceCriterionKind =
      origin === "ai_suggested" ? "suggested" : "explicit_acceptance";

    const linkedIds = linkedReqs.map((r) => r.id);
    for (const id of linkedIds) seenKeys.add(id);
    seenKeys.add(item.text.trim().toLowerCase());

    records.push({
      id: item.id,
      text: item.text,
      origin,
      status,
      kind,
      linkedRequirementIds: linkedIds,
      linkedRequirementCodes: toCodes(linkedIds),
      supportingQuotes: quotes,
      ...(hasRemovedLink
        ? {
            note: "Linked requirement removed from brief draft — awaiting client confirmation.",
          }
        : item.isEdited || hasEditedLink
        ? {
            note: "Modified in brief — requires client confirmation before treating as accepted.",
          }
        : item.note
        ? { note: item.note }
        : origin === "ai_suggested"
        ? { note: "AI-suggested criterion — requires explicit client approval." }
        : {}),
    });
  }

  // 2. Track extracted acceptance_criteria and measurable non-functional obligations without duplicating existing records
  for (const req of requirements) {
    if (seenKeys.has(req.id)) continue;

    const isExplicitAcceptanceCategory = req.category === "acceptance_criteria";
    const isMeasurableNfr =
      !isExplicitAcceptanceCategory &&
      isVerifiedMeasurableAcceptanceRequirement(rawText, req);

    if (!isExplicitAcceptanceCategory && !isMeasurableNfr) {
      continue;
    }

    const kind: AcceptanceCriterionKind = isExplicitAcceptanceCategory
      ? req.status === "missing"
        ? "sign_off_gap"
        : "explicit_acceptance"
      : "measurable_nfr";

    const validQuotes =
      req.status !== "missing"
        ? req.evidence.filter((ev) => isValidQuoteSpan(rawText, ev))
        : [];

    if (removedReqIds.has(req.id) || removedAcceptanceReqIds.has(req.id)) {
      seenKeys.add(req.id);
      records.push({
        id: `acc-${req.id}`,
        text: `${req.title}: ${req.description}`,
        origin: "user_proposed",
        status: "pending_confirmation",
        kind,
        linkedRequirementIds: [req.id],
        linkedRequirementCodes: toCodes([req.id]),
        supportingQuotes: validQuotes,
        note: "Removed from brief draft — awaiting client confirmation before dropping acceptance requirement.",
      });
      continue;
    }

    const editedText = editedReqIds.get(req.id);
    if (editedText !== undefined) {
      seenKeys.add(req.id);
      records.push({
        id: `acc-${req.id}`,
        text: editedText,
        origin: "user_proposed",
        status: "pending_confirmation",
        kind,
        linkedRequirementIds: [req.id],
        linkedRequirementCodes: toCodes([req.id]),
        supportingQuotes: validQuotes,
        note: "Modified in brief — requires client confirmation before treating as accepted.",
      });
      continue;
    }

    if (isVerifiedMeasurableAcceptanceRequirement(rawText, req)) {
      seenKeys.add(req.id);
      records.push({
        id: `acc-${req.id}`,
        text: `${req.title}: ${req.description}`,
        origin: "client_stated",
        status: "confirmed",
        kind,
        linkedRequirementIds: [req.id],
        linkedRequirementCodes: toCodes([req.id]),
        supportingQuotes: validQuotes,
        ...(isMeasurableNfr
          ? {
              note: "Verified measurable non-functional obligation — distinct from overall formal client sign-off criteria.",
            }
          : {}),
      });
    } else if (req.status === "unclear" || req.status === "confirmed") {
      const origin =
        req.sourceType === "user_edited" || req.sourceType === "user_added"
          ? "user_proposed"
          : "ai_suggested";
      seenKeys.add(req.id);
      records.push({
        id: `acc-${req.id}`,
        text: `${req.title}: ${req.description}`,
        origin,
        status: "pending_confirmation",
        kind: isExplicitAcceptanceCategory ? "suggested" : kind,
        linkedRequirementIds: [req.id],
        linkedRequirementCodes: toCodes([req.id]),
        supportingQuotes: validQuotes,
        note:
          req.clarificationReason ??
          "Unconfirmed acceptance criterion — requires binding client approval.",
      });
    } else if (req.status === "missing") {
      seenKeys.add(req.id);
      records.push({
        id: `acc-${req.id}`,
        text: req.title,
        origin: "missing",
        status: "missing",
        kind: "sign_off_gap",
        linkedRequirementIds: [req.id],
        linkedRequirementCodes: toCodes([req.id]),
        supportingQuotes: [],
        note: req.clarificationReason,
      });
    }
  }

  // 3. Detect user-proposed additions specifically framing acceptance / sign-off / testing
  for (const addition of editedBrief.scopeOfWork.userProposedAdditions) {
    const combined = `${addition.text} ${addition.note ?? ""}`;
    if (
      /\b(?:acceptance|definition\s+of\s+done|sign-?off|qa\s+check|lighthouse|end-?to-?end\s+test|uat)\b/i.test(
        combined
      ) &&
      !seenKeys.has(addition.text.trim().toLowerCase())
    ) {
      records.push({
        id: `acc-${addition.id}`,
        text: addition.text,
        origin: "user_proposed",
        status: "pending_confirmation",
        kind: "explicit_acceptance",
        linkedRequirementIds: [addition.id],
        linkedRequirementCodes: toCodes([addition.id]),
        supportingQuotes: [],
        note:
          addition.note ??
          "User-proposed acceptance criterion — awaiting client approval.",
      });
    }
  }

  return records;
}

/**
 * Matches verified acceptance criteria to an individual confirmed requirement
 * or deliverable without inflating unrelated deliverables or counting unconfirmed
 * suggestions as satisfied acceptance.
 */
export function matchAcceptanceCriteriaToItem(
  itemTitle: string,
  itemDescription: string,
  allCriteria: readonly AcceptanceCriterionRecord[],
  itemReqId?: string
): AcceptanceCriterionRecord[] {
  const itemText = `${itemTitle} ${itemDescription}`;
  const cleanedItemText = `${stripTriggerAndEventClauses(itemTitle)} ${stripTriggerAndEventClauses(itemDescription)}`.trim();
  const itemTokens = extractTopicTokens(cleanedItemText || itemText);
  const itemComponents = extractPrimaryComponentKeys(itemTitle, itemDescription);
  const itemEmailModifiers = extractMessagingSubjectModifiers(
    itemTitle,
    itemDescription
  );
  const isNonSystemItem = NON_SYSTEM_ITEM_PATTERN.test(itemText);
  const isPureMessagingDeliverable =
    itemComponents.has("email") && itemComponents.size === 1;
  const isHeadlessOnlyItem =
    ((HEADLESS_OR_NON_UI_PATTERN.test(cleanedItemText || itemText) ||
      isPureMessagingDeliverable) &&
      !UI_SURFACE_ITEM_PATTERN.test(itemTitle) &&
      !UI_SURFACE_ITEM_PATTERN.test(stripTriggerAndEventClauses(itemDescription)));

  const matched: AcceptanceCriterionRecord[] = [];
  const seenIds = new Set<string>();

  const pushUnique = (criterion: AcceptanceCriterionRecord) => {
    if (!seenIds.has(criterion.id)) {
      seenIds.add(criterion.id);
      matched.push(criterion);
    }
  };

  for (const criterion of allCriteria) {
    if (criterion.status === "missing") continue;

    // 1. Direct owner-requirement match
    if (itemReqId && criterion.linkedRequirementIds.includes(itemReqId)) {
      pushUnique(criterion);
      continue;
    }

    // 2. Explicit global pre-launch / all-deliverables criteria
    if (GLOBAL_ACCEPTANCE_PHRASE.test(criterion.text) && !isNonSystemItem) {
      pushUnique(criterion);
      continue;
    }

    const critComponents = extractPrimaryComponentKeys(criterion.text);
    const critNarrowComponents = Array.from(critComponents).filter((c) =>
      NARROW_COMPONENT_KEYS.has(c)
    );
    const isUiCriterion = UI_ACCESSIBILITY_METRIC_PATTERN.test(criterion.text);
    const criterionExplicitlyTargetsEmail = critComponents.has("email");
    const criterionExplicitlyTargetsApi = critComponents.has("api");

    // 2b. Shared page/screen UI obligations ("All web pages and forms must...")
    if (ALL_PAGES_OR_SCREENS_PHRASE.test(criterion.text)) {
      if (!isNonSystemItem && !isHeadlessOnlyItem && !isPureMessagingDeliverable) {
        pushUnique(criterion);
      }
      continue;
    }

    // 3. Narrow primary-component check prevents triggered/referenced artifacts from cross-leaking
    if (critNarrowComponents.length > 0) {
      if (
        isUiCriterion &&
        isHeadlessOnlyItem &&
        !(isPureMessagingDeliverable && criterionExplicitlyTargetsEmail) &&
        !(HEADLESS_OR_NON_UI_PATTERN.test(itemTitle) && criterionExplicitlyTargetsApi)
      ) {
        continue;
      }

      let componentOverlap = false;
      for (const comp of critNarrowComponents) {
        if (comp === "email" && itemComponents.has("email")) {
          const critEmailModifiers = extractMessagingSubjectModifiers(criterion.text);
          if (critEmailModifiers.size > 0 && itemEmailModifiers.size > 0) {
            let sharedEmailTopic = false;
            for (const m of critEmailModifiers) {
              if (itemEmailModifiers.has(m)) {
                sharedEmailTopic = true;
                break;
              }
            }
            if (!sharedEmailTopic) {
              continue;
            }
          }
          componentOverlap = true;
          break;
        }
        if (itemComponents.has(comp)) {
          componentOverlap = true;
          break;
        }
        if (comp === "homepage" && itemComponents.has("pages_website")) {
          componentOverlap = true;
          break;
        }
      }
      if (componentOverlap) {
        pushUnique(criterion);
      }
      continue;
    }

    // 4. Whole-frontend UI metrics (e.g., "Mobile Lighthouse accessibility score must be at least 95.")
    if (criterion.kind === "measurable_nfr" && isUiCriterion) {
      if (!isNonSystemItem && !isHeadlessOnlyItem && !isPureMessagingDeliverable) {
        pushUnique(criterion);
      }
      continue;
    }

    // 5. Whole-system SLA metrics (e.g., "The system must support 500 concurrent users.")
    if (
      criterion.kind === "measurable_nfr" &&
      SYSTEM_SLA_PATTERN.test(criterion.text)
    ) {
      if (!isNonSystemItem && !isPureMessagingDeliverable) {
        pushUnique(criterion);
      }
      continue;
    }

    // 6. Specific non-stop-word topic overlap fallback on primary clauses only
    if (isPureMessagingDeliverable && !criterionExplicitlyTargetsEmail) {
      continue;
    }
    const critTokens = extractTopicTokens(
      stripTriggerAndEventClauses(criterion.text) || criterion.text
    );
    let overlaps = false;
    for (const tok of critTokens) {
      if (itemTokens.has(tok)) {
        overlaps = true;
        break;
      }
    }
    if (overlaps && !isNonSystemItem) {
      pushUnique(criterion);
    }
  }

  return matched;
}
