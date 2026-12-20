import type { EvidenceQuote } from "@/types/brief";

export interface WhitespaceIndex {
  readonly normalized: string;
  readonly normToRawStart: readonly number[];
  readonly normToRawEnd: readonly number[];
}

/**
 * Collapses whitespace runs cleanly into single spaces while retaining exact UTF-16
 * index mappings back to every original character range in `rawText`.
 */
export function buildWhitespaceIndex(rawText: string): WhitespaceIndex {
  const normChars: string[] = [];
  const normToRawStart: number[] = [];
  const normToRawEnd: number[] = [];

  let i = 0;
  // Skip leading whitespace in normalized view cleanly
  while (i < rawText.length && /\s/.test(rawText[i] ?? "")) {
    i += 1;
  }

  while (i < rawText.length) {
    const ch = rawText[i] ?? "";
    if (/\s/.test(ch)) {
      const wsStart = i;
      while (i < rawText.length && /\s/.test(rawText[i] ?? "")) {
        i += 1;
      }
      // Do not append trailing whitespace after the end of content
      if (i < rawText.length) {
        normChars.push(" ");
        normToRawStart.push(wsStart);
        normToRawEnd.push(i);
      }
    } else {
      normChars.push(ch);
      normToRawStart.push(i);
      normToRawEnd.push(i + 1);
      i += 1;
    }
  }

  return {
    normalized: normChars.join(""),
    normToRawStart,
    normToRawEnd,
  };
}

/**
 * Locates literal or whitespace-normalized occurrences of a candidate quotation in `rawText`.
 * Every returned EvidenceQuote always maps back 1:1 to `rawText.slice(startOffset, endOffset)`.
 */
export function findQuotationOccurrences(
  rawText: string,
  candidateQuote: string,
  wsIndex?: WhitespaceIndex
): EvidenceQuote[] {
  const trimmed = candidateQuote.trim();
  if (trimmed.length < 2) return [];

  // Strategy 1: Exact substring match (case-sensitive literal text)
  const exactMatches: EvidenceQuote[] = [];
  let searchFrom = 0;
  let exactOcc = 0;

  while (searchFrom < rawText.length) {
    const startOffset = rawText.indexOf(trimmed, searchFrom);
    if (startOffset === -1) break;

    const endOffset = startOffset + trimmed.length;
    exactMatches.push({
      quote: rawText.slice(startOffset, endOffset),
      startOffset,
      endOffset,
      matchType: "exact",
      occurrenceIndex: exactOcc,
    });
    exactOcc += 1;
    searchFrom = startOffset + Math.max(trimmed.length, 1);
  }

  if (exactMatches.length > 0) {
    return exactMatches;
  }

  // Strategy 2: Safe whitespace-normalized matching (handles CRLF, multiple spaces, wrapped lines)
  const normalizedNeedle = trimmed.replace(/\s+/g, " ");
  if (normalizedNeedle.length < 2) return [];

  const index = wsIndex ?? buildWhitespaceIndex(rawText);
  const wsMatches: EvidenceQuote[] = [];
  let normFrom = 0;
  let wsOcc = 0;

  while (normFrom < index.normalized.length) {
    const normStart = index.normalized.indexOf(normalizedNeedle, normFrom);
    if (normStart === -1) break;

    const normLast = normStart + normalizedNeedle.length - 1;
    const rawStart = index.normToRawStart[normStart];
    const rawEnd = index.normToRawEnd[normLast];

    if (
      rawStart !== undefined &&
      rawEnd !== undefined &&
      rawEnd > rawStart &&
      rawEnd <= rawText.length
    ) {
      wsMatches.push({
        quote: rawText.slice(rawStart, rawEnd),
        startOffset: rawStart,
        endOffset: rawEnd,
        matchType: "normalized_whitespace",
        occurrenceIndex: wsOcc,
      });
      wsOcc += 1;
    }

    normFrom = normStart + Math.max(normalizedNeedle.length, 1);
  }

  return wsMatches;
}

/**
 * Resolves AI-proposed quotations deterministically without inventing or fabricating evidence.
 */
export function resolveEvidenceQuotes(
  rawText: string,
  candidateQuotes: readonly string[],
  usedStartsByText: Map<string, number>,
  wsIndex?: WhitespaceIndex
): { matched: EvidenceQuote[]; rejectedQuotes: string[] } {
  const index = wsIndex ?? buildWhitespaceIndex(rawText);
  const matched: EvidenceQuote[] = [];
  const rejectedQuotes: string[] = [];
  const seenSpanKeys = new Set<string>();

  for (const rawQuote of candidateQuotes) {
    const trimmed = rawQuote.trim();
    if (!trimmed) continue;

    const occurrences = findQuotationOccurrences(rawText, trimmed, index);
    if (occurrences.length === 0) {
      rejectedQuotes.push(trimmed);
      continue;
    }

    const cursorKey = trimmed.replace(/\s+/g, " ");
    const nextIdx = usedStartsByText.get(cursorKey) ?? 0;
    const chosen = occurrences[nextIdx] ?? occurrences[0];

    if (chosen) {
      usedStartsByText.set(cursorKey, (nextIdx + 1) % occurrences.length);
      const spanKey = `${chosen.startOffset}:${chosen.endOffset}`;
      if (!seenSpanKeys.has(spanKey)) {
        seenSpanKeys.add(spanKey);
        matched.push(chosen);
      }
    }
  }

  return { matched, rejectedQuotes };
}

const STANDALONE_PAGE_COUNT_REGEX =
  /\b(?:\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)[-\s]+(?:core\s+|main\s+|primary\s+|marketing\s+|static\s+|custom\s+|distinct\s+)?(?:web\s*)?(?:pages?|screens?)\b/gi;

/**
 * Finds deterministic verbatim evidence spans in `rawText` expressing an explicit numeric
 * or spelled-out page/screen count when AI extraction omitted `pages_screens`.
 */
export function findExplicitPageCountMatches(
  rawText: string
): Array<{ countText: string; evidence: EvidenceQuote }> {
  const results: Array<{ countText: string; evidence: EvidenceQuote }> = [];
  const regex = new RegExp(STANDALONE_PAGE_COUNT_REGEX.source, "gi");
  let match: RegExpExecArray | null = regex.exec(rawText);
  let occ = 0;

  while (match !== null) {
    const startOffset = match.index;
    const countText = match[0];
    const endOffset = startOffset + countText.length;
    results.push({
      countText,
      evidence: {
        quote: rawText.slice(startOffset, endOffset),
        startOffset,
        endOffset,
        matchType: "exact",
        occurrenceIndex: occ,
      },
    });
    occ += 1;
    match = regex.exec(rawText);
  }

  return results;
}
