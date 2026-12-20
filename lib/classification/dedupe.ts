import type { EvidenceQuote, Requirement } from "@/types/brief";

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "with",
  "for",
  "and",
  "or",
  "to",
  "of",
  "in",
  "on",
  "is",
  "are",
  "be",
  "not",
  "client",
  "project",
  "website",
  "system",
  "requirement",
  "feature",
  "stated",
  "clarify",
  "missing",
  "unspecified",
]);

function extractTokens(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9₹$\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
  return new Set(words);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function quotesOverlap(
  a: readonly EvidenceQuote[],
  b: readonly EvidenceQuote[]
): boolean {
  for (const qa of a) {
    for (const qb of b) {
      if (qa.startOffset < qb.endOffset && qa.endOffset > qb.startOffset) {
        return true;
      }
      if (qa.quote.toLowerCase() === qb.quote.toLowerCase()) {
        return true;
      }
    }
  }
  return false;
}

function isSameRequirementConcept(a: Requirement, b: Requirement): boolean {
  if (a.status !== b.status) return false;

  const isExclusionA = a.title.startsWith("Explicit exclusion:");
  const isExclusionB = b.title.startsWith("Explicit exclusion:");
  if (isExclusionA !== isExclusionB) return false;

  const isConditionalA = a.title.startsWith("Conditional:");
  const isConditionalB = b.title.startsWith("Conditional:");
  if (isConditionalA !== isConditionalB) return false;

  const normTitleA = a.title.trim().toLowerCase();
  const normTitleB = b.title.trim().toLowerCase();
  const tokensA = extractTokens(`${a.title} ${a.description}`);
  const tokensB = extractTokens(`${b.title} ${b.description}`);
  const sim = jaccardSimilarity(tokensA, tokensB);

  if (a.status === "missing" && a.category === b.category) {
    if (
      a.category === "budget" ||
      a.category === "deadline" ||
      a.category === "hosting_deployment" ||
      a.category === "content_ownership" ||
      a.category === "revisions" ||
      a.category === "acceptance_criteria"
    ) {
      return true;
    }
    return sim >= 0.45;
  }

  if (a.status !== "missing" && b.status !== "missing") {
    if (a.category === b.category && normTitleA === normTitleB) {
      return true;
    }
    if (a.category === b.category && quotesOverlap(a.evidence, b.evidence)) {
      // Never merge two distinct functional capabilities solely because they quote
      // the same surrounding sentence; require meaningful concept token overlap.
      return sim >= 0.55;
    }
    if (a.category === b.category && sim >= 0.72) {
      return true;
    }
  }

  return a.category === b.category && sim >= 0.8;
}

function mergeTwoRequirements(primary: Requirement, duplicate: Requirement): Requirement {
  if (primary.status === "missing" || duplicate.status === "missing") {
    return primary;
  }

  const seenSpans = new Set<string>(
    primary.evidence.map((q) => `${q.startOffset}:${q.endOffset}`)
  );
  const mergedEvidence: EvidenceQuote[] = [...primary.evidence];

  for (const q of duplicate.evidence) {
    const key = `${q.startOffset}:${q.endOffset}`;
    if (!seenSpans.has(key)) {
      seenSpans.add(key);
      mergedEvidence.push(q);
    }
  }

  mergedEvidence.sort((a, b) => a.startOffset - b.startOffset);
  const [first, ...rest] = mergedEvidence;
  if (!first) return primary;
  const nextEvidence: [EvidenceQuote, ...EvidenceQuote[]] = [first, ...rest];

  const richerDescription =
    duplicate.description.length > primary.description.length
      ? duplicate.description
      : primary.description;

  return {
    ...primary,
    description: richerDescription,
    evidence: nextEvidence,
  };
}

/**
 * Detects and merges duplicate or overlapping extracted requirements while preserving
 * all unique verified quote spans and maintaining explicit polarity distinctions.
 */
export function deduplicateRequirements(requirements: readonly Requirement[]): {
  deduplicated: Requirement[];
  mergedCount: number;
} {
  const result: Requirement[] = [];
  let mergedCount = 0;

  for (const req of requirements) {
    const matchIndex = result.findIndex((existing) =>
      isSameRequirementConcept(existing, req)
    );

    if (matchIndex === -1) {
      result.push(req);
      continue;
    }

    const existing = result[matchIndex];
    if (existing) {
      result[matchIndex] = mergeTwoRequirements(existing, req);
      mergedCount += 1;
    }
  }

  return { deduplicated: result, mergedCount };
}
