import type {
  ConfirmedRequirement,
  EvidenceQuote,
  ProjectBrief,
  Requirement,
} from "@/types/brief";
import type { AcceptanceCriterionRecord } from "@/types/traceability";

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
  "pass",
  "check",
  "checks",
  "criteria",
  "acceptance",
  "definition",
  "done",
  "sign",
  "off",
  "project",
  "website",
  "system",
  "confirmed",
  "final",
  "launch",
]);

function extractTopicTokens(text: string): Set<string> {
  const tokens = new Set<string>();
  const matches = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  for (const token of matches) {
    if (token.length < 3 || ACCEPTANCE_STOP_WORDS.has(token)) continue;
    tokens.add(token);
  }
  return tokens;
}

const GLOBAL_ACCEPTANCE_PHRASE =
  /\b(?:all\s+(?:pages?|screens?|features?|deliverables?)|final\s+(?:launch|handover|sign-?off)|before\s+launch|prior\s+to\s+(?:launch|sign-?off|handover)|entire\s+(?:site|website|app|system))\b/i;

function isValidQuoteSpan(rawText: string, quote: EvidenceQuote): boolean {
  return (
    quote.quote.trim().length > 0 &&
    quote.startOffset >= 0 &&
    quote.endOffset > quote.startOffset &&
    quote.endOffset <= rawText.length
  );
}

/**
 * Classifies acceptance criteria cleanly across all four origins
 * (`client_stated`, `missing`, `ai_suggested`, `user_proposed`) while
 * preventing AI suggestions or manual user proposals from inflating confirmed acceptance.
 */
export function buildAcceptanceCriteriaRecords(
  rawText: string,
  requirements: readonly Requirement[],
  editedBrief: ProjectBrief,
  codeMap: Readonly<Record<string, string>>
): AcceptanceCriterionRecord[] {
  const records: AcceptanceCriterionRecord[] = [];
  const reqById = new Map(requirements.map((r) => [r.id, r]));
  const seenKeys = new Set<string>();

  const toCodes = (ids: readonly string[]) =>
    ids.map((id) => codeMap[id]).filter((code): code is string => Boolean(code));

  const acceptanceReqs = requirements.filter(
    (req) => req.category === "acceptance_criteria"
  );

  // 1. Track explicit brief acceptance criteria list items (distinguishing client-stated vs edited vs AI)
  for (const item of editedBrief.acceptanceCriteria) {
    const linkedReqs = item.linkedRequirementIds
      .map((id) => reqById.get(id))
      .filter((req): req is Requirement => req !== undefined);

    const verifiedClientSource =
      !item.isEdited &&
      item.sourceType === "client_stated" &&
      linkedReqs.some(
        (req): req is ConfirmedRequirement =>
          req.status === "confirmed" &&
          req.verification.status === "verified" &&
          req.evidence.some((ev) => isValidQuoteSpan(rawText, ev))
      );

    const quotes: EvidenceQuote[] = verifiedClientSource
      ? linkedReqs.flatMap((r) => (r.status !== "missing" ? r.evidence : []))
      : [];

    const origin = verifiedClientSource
      ? "client_stated"
      : item.isEdited || item.sourceType === "user_edited" || item.sourceType === "user_added"
      ? "user_proposed"
      : "ai_suggested";

    const status =
      origin === "client_stated" ? "confirmed" : "pending_confirmation";

    const linkedIds = linkedReqs.map((r) => r.id);
    for (const id of linkedIds) seenKeys.add(id);
    seenKeys.add(item.text.trim().toLowerCase());

    records.push({
      id: item.id,
      text: item.text,
      origin,
      status,
      linkedRequirementIds: linkedIds,
      linkedRequirementCodes: toCodes(linkedIds),
      supportingQuotes: quotes,
      ...(item.isEdited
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

  // 2. Track extracted acceptance_criteria requirements not already represented in brief list
  for (const req of acceptanceReqs) {
    if (seenKeys.has(req.id)) continue;

    if (
      req.status === "confirmed" &&
      req.verification.status === "verified" &&
      req.evidence.some((ev) => isValidQuoteSpan(rawText, ev))
    ) {
      records.push({
        id: `acc-${req.id}`,
        text: `${req.title}: ${req.description}`,
        origin: "client_stated",
        status: "confirmed",
        linkedRequirementIds: [req.id],
        linkedRequirementCodes: toCodes([req.id]),
        supportingQuotes: req.evidence,
      });
    } else if (req.status === "unclear") {
      const origin =
        req.sourceType === "user_edited" || req.sourceType === "user_added"
          ? "user_proposed"
          : "ai_suggested";
      records.push({
        id: `acc-${req.id}`,
        text: `${req.title}: ${req.description}`,
        origin,
        status: "pending_confirmation",
        linkedRequirementIds: [req.id],
        linkedRequirementCodes: toCodes([req.id]),
        supportingQuotes: req.evidence.filter((ev) => isValidQuoteSpan(rawText, ev)),
        note: req.clarificationReason,
      });
    } else if (req.status === "missing") {
      records.push({
        id: `acc-${req.id}`,
        text: req.title,
        origin: "missing",
        status: "missing",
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
 * or deliverable without inventing links or counting pending/missing suggestions
 * as satisfied acceptance.
 */
export function matchAcceptanceCriteriaToItem(
  itemTitle: string,
  itemDescription: string,
  allCriteria: readonly AcceptanceCriterionRecord[]
): AcceptanceCriterionRecord[] {
  const itemTokens = extractTopicTokens(`${itemTitle} ${itemDescription}`);
  const matched: AcceptanceCriterionRecord[] = [];

  for (const criterion of allCriteria) {
    if (criterion.status === "missing") continue;

    if (GLOBAL_ACCEPTANCE_PHRASE.test(criterion.text)) {
      matched.push(criterion);
      continue;
    }

    const critTokens = extractTopicTokens(`${criterion.text} ${criterion.note ?? ""}`);
    let overlaps = false;
    for (const tok of critTokens) {
      if (itemTokens.has(tok)) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) {
      matched.push(criterion);
    }
  }

  return matched;
}
