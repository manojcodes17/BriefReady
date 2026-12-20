import {
  buildWhitespaceIndex,
  findQuotationOccurrences,
  type WhitespaceIndex,
} from "@/lib/evidence/quotations";
import type { RawAiCandidateRequirement } from "@/types/brief";

const NON_SPLITTABLE_CONCEPT_PAIRS =
  /\b(?:terms\s+and\s+conditions|header\s+and\s+footer|headers?\s+and\s+footers?|light\s+and\s+dark|dark\s+and\s+light|search\s+and\s+filter(?:ing)?|filter\s+and\s+sort(?:ing)?|sorting\s+and\s+filtering|import\s+and\s+export|sign\s+in\s+and\s+sign\s+out|log\s+in\s+and\s+log\s+out|create\s+and\s+edit|view\s+and\s+edit|read\s+and\s+write|drag\s+and\s+drop|title\s+and\s+description|responsive\s+and\s+mobile-?friendly|backup\s+and\s+recovery|email\s+and\s+password|username\s+and\s+password|roles?\s+and\s+permissions?)\b/i;

const IMPLEMENTABLE_CAPABILITY_PATTERN =
  /\b(?:log\s*in|sign\s*-?up|sign\s*in|registration|register|account|accounts|profile|profiles|auth(?:entication)?|sso|oauth|order\s+tracking|tracking|tracker|catalog|catalogue|showcase|form|inquiry|contact\s+form|cart|shopping\s+cart|checkout|payment|billing|subscription|subscriptions|invoice|invoices|dashboard|portal|admin|analytics|report|reporting|reports|export|import|csv|pdf|upload|download|notification|notifications|alert|alerts|email|chat|messaging|booking|bookings|appointment|appointments|calendar|review|reviews|rating|ratings|wishlist|wish\s+list|compare|cms|blog|sitemap|search|webhook|webhooks|api|audit|sync|inventory|shipping|feed)\b/i;

const TRAILING_CONDITION_NOISE =
  /\b(?:if\s+(?:the\s+)?budget|if\s+time|maybe|might|optional|later\s+phase|in\s+phase\s*[2-9])\b/i;

function normalizeSubPhrase(segment: string): string {
  return segment
    .trim()
    .replace(
      /^(?:and|or|plus|also|with|including|as\s+well\s+as|we\s+(?:need|require|want|must\s+have)|provide|include|build|create|support)\s+/i,
      ""
    )
    .replace(/^(?:a|an|the|any|some)\s+/i, "")
    .replace(/[.?!,;:]+$/g, "")
    .trim();
}

function isCompoundCandidateTitle(title: string): boolean {
  if (NON_SPLITTABLE_CONCEPT_PAIRS.test(title)) {
    return false;
  }
  const parts = title
    .split(/(?:,\s+and\s+|,\s+|\s+and\s+|\s+\+\s+|\s+&\s+)/i)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length >= 2 && parts.filter(isDistinctCapabilitySegment).length >= 2;
}

function toCapabilityTitle(phrase: string): string {
  const cleaned = phrase.replace(/\s+/g, " ").trim();
  if (!cleaned) return cleaned;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function isDistinctCapabilitySegment(segment: string): boolean {
  if (segment.length < 4) return false;
  if (TRAILING_CONDITION_NOISE.test(segment)) return false;
  if (IMPLEMENTABLE_CAPABILITY_PATTERN.test(segment)) return true;

  const words = segment
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2);
  return words.length >= 2;
}

function splitQuoteIntoCapabilitySegments(quote: string): string[] {
  if (NON_SPLITTABLE_CONCEPT_PAIRS.test(quote)) {
    return [];
  }

  const rawParts = quote
    .split(/(?:,\s+and\s+|,\s+|\s+and\s+|\s+\+\s+|\s+&\s+)/i)
    .map(normalizeSubPhrase)
    .filter(Boolean);

  if (rawParts.length < 2) {
    return [];
  }

  const valid = rawParts.filter(isDistinctCapabilitySegment);
  if (valid.length < 2 || valid.length !== rawParts.length) {
    return [];
  }

  return valid;
}

/**
 * Deterministically decomposes compound AI-extracted `functional` / `deliverable`
 * candidates (such as "customer login and order tracking") into independent candidates
 * whenever each sub-capability matches verbatim/normalized text in `rawText`, ensuring
 * separate requirements and separate deliverables checklist items.
 */
export function decomposeCompoundFunctionalCandidates(
  rawText: string,
  candidates: readonly RawAiCandidateRequirement[],
  wsIndex?: WhitespaceIndex
): RawAiCandidateRequirement[] {
  const index = wsIndex ?? buildWhitespaceIndex(rawText);
  const output: RawAiCandidateRequirement[] = [];

  for (const candidate of candidates) {
    if (
      (candidate.category !== "functional" && candidate.category !== "deliverable") ||
      candidate.isNegated ||
      candidate.proposedStatus === "missing"
    ) {
      output.push(candidate);
      continue;
    }

    // Case 1: One candidate bundled multiple non-overlapping quotes (e.g., ["customer login", "order tracking"])
    if (candidate.supportingQuotes.length >= 2) {
      const normalizedQuotes = candidate.supportingQuotes
        .map(normalizeSubPhrase)
        .filter(isDistinctCapabilitySegment);

      const allGrounded =
        normalizedQuotes.length === candidate.supportingQuotes.length &&
        normalizedQuotes.every(
          (q) => findQuotationOccurrences(rawText, q, index).length > 0
        );

      const distinctTerms = new Set(normalizedQuotes.map((q) => q.toLowerCase()));
      if (allGrounded && distinctTerms.size >= 2) {
        for (const subQuote of normalizedQuotes) {
          const hit = findQuotationOccurrences(rawText, subQuote, index)[0];
          if (!hit) continue;
          output.push({
            category: candidate.category,
            title: toCapabilityTitle(subQuote),
            description: `Provide ${subQuote.toLowerCase()} functionality as stated by the client.`,
            proposedStatus: candidate.proposedStatus,
            supportingQuotes: [hit.quote],
            clarificationReason: candidate.clarificationReason,
            isConditional: candidate.isConditional,
            isNegated: candidate.isNegated,
          });
        }
        continue;
      }
    }

    // Case 2: Single quote lists 2+ independent implementable capabilities (e.g., "customer login and order tracking")
    const primaryQuote = candidate.supportingQuotes[0]?.trim();
    if (!primaryQuote) {
      output.push(candidate);
      continue;
    }

    const segments = splitQuoteIntoCapabilitySegments(primaryQuote);
    if (segments.length >= 2) {
      // Check if siblings in `candidates` already separated these sub-capabilities individually
      const titleIsSingular = !isCompoundCandidateTitle(candidate.title);
      const matchingSubSegment = titleIsSingular
        ? segments.find(
            (seg) =>
              candidate.title.toLowerCase().includes(seg.toLowerCase()) ||
              seg.toLowerCase().includes(candidate.title.toLowerCase())
          )
        : undefined;

      if (matchingSubSegment) {
        const subHit = findQuotationOccurrences(rawText, matchingSubSegment, index)[0];
        if (subHit) {
          output.push({
            ...candidate,
            supportingQuotes: [subHit.quote],
          });
          continue;
        }
      }

      const resolvedHits = segments
        .map((seg) => ({
          segment: seg,
          hit: findQuotationOccurrences(rawText, seg, index)[0],
        }))
        .filter((entry) => Boolean(entry.hit));

      if (resolvedHits.length === segments.length) {
        for (const entry of resolvedHits) {
          if (!entry.hit) continue;
          output.push({
            category: candidate.category,
            title: toCapabilityTitle(entry.segment),
            description: `Provide ${entry.segment.toLowerCase()} functionality as stated by the client.`,
            proposedStatus: candidate.proposedStatus,
            supportingQuotes: [entry.hit.quote],
            clarificationReason: candidate.clarificationReason,
            isConditional: candidate.isConditional,
            isNegated: candidate.isNegated,
          });
        }
        continue;
      }
    }

    output.push(candidate);
  }

  return output;
}
