import type {
  AmbiguityFlag,
  EvidenceQuote,
  RawAiAmbiguousExpression,
} from "@/types/brief";

interface VaguePatternDefinition {
  readonly term: string;
  readonly pattern: RegExp;
  readonly explanation: string;
  readonly suggestedQuestion: string;
}

const VAGUE_EXPRESSION_CATALOG: readonly VaguePatternDefinition[] = [
  {
    term: "modern",
    pattern: /\bmodern\b/gi,
    explanation:
      "'Modern' is subjective and can mean dark minimal, corporate clean, editorial, or animated styling.",
    suggestedQuestion:
      "Can you share 2–3 reference websites or brand guidelines showing the visual style you prefer?",
  },
  {
    term: "simple",
    pattern: /\bsimple\b/gi,
    explanation:
      "'Simple' is ambiguous regarding both UI density and underlying workflow complexity.",
    suggestedQuestion:
      "Which specific pages or steps should stay minimal, and are any advanced filters or admin controls excluded?",
  },
  {
    term: "minimal",
    pattern: /\bminimal(?:ist)?\b/gi,
    explanation:
      "'Minimal' describes subjective aesthetic restraint rather than exact section counts or interactive controls.",
    suggestedQuestion:
      "Which visual sections should stay stripped back versus detailed for visitors?",
  },
  {
    term: "clean",
    pattern: /\bclean\b/gi,
    explanation:
      "'Clean' reflects aesthetic taste without defining spacing, color system, or component layout.",
    suggestedQuestion:
      "Do you have visual mockups, a color palette, or sample interfaces representing your preferred layout?",
  },
  {
    term: "professional",
    pattern: /\bprofessional\b/gi,
    explanation:
      "'Professional' describes tone rather than verifiable UI deliverables, copy style, or branding criteria.",
    suggestedQuestion:
      "Will brand typography, logo files, and tone-of-voice copy be supplied to match your company branding?",
  },
  {
    term: "user-friendly",
    pattern: /\buser[- ]friendly\b|\beasy[- ]to[- ]use\b|\bintuitive\b/gi,
    explanation:
      "'User-friendly' needs measurable usability targets (target user persona, accessibility compliance, and key task flow).",
    suggestedQuestion:
      "Which primary user journeys must be optimized first, and are there accessibility criteria (e.g., WCAG AA) required?",
  },
  {
    term: "fast",
    pattern: /\b(?:blazing[- ]fast|high[- ]performance|fast|quick)\b/gi,
    explanation:
      "'Fast' lacks measurable performance thresholds (page load budget, API latency, or Core Web Vitals targets).",
    suggestedQuestion:
      "Are there specific performance targets (such as mobile load under 2.5s, API latency, or Core Web Vitals) required at launch?",
  },
  {
    term: "secure",
    pattern: /\b(?:highly[- ]secure|secure|safety)\b/gi,
    explanation:
      "'Secure' spans authentication, role permissions, input validation, rate limiting, and compliance scope.",
    suggestedQuestion:
      "Which security controls are required for Phase 1 (authentication method, role access, audit logs, compliance)?",
  },
  {
    term: "affordable",
    pattern: /\b(?:budget[- ]friendly|cost[- ]effective|low[- ]cost|affordable)\b/gi,
    explanation:
      "'Affordable' does not define a numeric budget ceiling or payment milestone limit.",
    suggestedQuestion:
      "What exact budget range or ceiling is allocated so features can be prioritized accordingly?",
  },
  {
    term: "ASAP",
    pattern: /\b(?:as\s+soon\s+as\s+possible|asap|urgently|urgent|immediately)\b/gi,
    explanation:
      "Urgency phrases like 'ASAP' do not provide a calendar delivery date or kickoff milestone.",
    suggestedQuestion:
      "What is your specific target calendar date for launch, and is phased MVP delivery acceptable?",
  },
  {
    term: "scalable",
    pattern: /\b(?:enterprise[- ]scale|scalable)\b/gi,
    explanation:
      "'Scalable' requires realistic concurrent user, record volume, and infrastructure expectations.",
    suggestedQuestion:
      "What expected user traffic, catalog size, or concurrent session volume should the first release support?",
  },
  {
    term: "high-quality",
    pattern: /\b(?:high[- ]quality|world[- ]class|top[- ]notch)\b/gi,
    explanation:
      "Qualitative quality phrases must be translated into testable acceptance criteria.",
    suggestedQuestion:
      "What specific acceptance criteria or testing benchmarks define sign-off for completion?",
  },
  {
    term: "similar to another website",
    pattern:
      /\b(?:similar\s+to\s+(?:another|other|existing|competitor|top)\s+(?:web)?sites?(?:\s+[a-z]+)?|similar\s+to\s+[a-z0-9.-]+\.[a-z]{2,}|(?:looks?|style|design)\s+(?:similar\s+to|like)\s+[a-z0-9.-]+(?:\.[a-z]{2,})?|similar\s+to\s+[a-z0-9][a-z0-9.-]{1,28})\b/gi,
    explanation:
      "Comparing to another website leaves open whether layout, exact features, or performance parity is requested.",
    suggestedQuestion:
      "Which exact capabilities or visual elements from that reference site are needed vs. out of scope?",
  },
];

function findMatchesCaseFlexible(rawText: string, needle: string): EvidenceQuote[] {
  const cleaned = needle.trim();
  if (!cleaned) return [];

  const exactMatches: EvidenceQuote[] = [];
  let searchFrom = 0;
  let occIdx = 0;

  while (searchFrom < rawText.length) {
    const idx = rawText.indexOf(cleaned, searchFrom);
    if (idx === -1) break;
    exactMatches.push({
      quote: cleaned,
      startOffset: idx,
      endOffset: idx + cleaned.length,
      matchType: "exact",
      occurrenceIndex: occIdx,
    });
    occIdx += 1;
    searchFrom = idx + Math.max(cleaned.length, 1);
  }

  if (exactMatches.length > 0) return exactMatches;

  // Case-insensitive literal slice fallback (returns exact verbatim slice of rawText)
  const escaped = cleaned.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const ciRegex = new RegExp(escaped, "gi");
  const ciMatches: EvidenceQuote[] = [];
  let ciOcc = 0;
  let match: RegExpExecArray | null = ciRegex.exec(rawText);

  while (match !== null) {
    const matchedSlice = rawText.slice(match.index, match.index + match[0].length);
    ciMatches.push({
      quote: matchedSlice,
      startOffset: match.index,
      endOffset: match.index + matchedSlice.length,
      matchType: "exact",
      occurrenceIndex: ciOcc,
    });
    ciOcc += 1;
    match = ciRegex.exec(rawText);
  }

  return ciMatches;
}

function countDistinctCatalogTermsInString(text: string): number {
  let count = 0;
  for (const def of VAGUE_EXPRESSION_CATALOG) {
    const regex = new RegExp(def.pattern.source, def.pattern.flags);
    if (regex.test(text)) {
      count += 1;
    }
  }
  return count;
}

function overlapsExisting(
  spans: readonly { start: number; end: number }[],
  start: number,
  end: number
): boolean {
  return spans.some((span) => start < span.end && end > span.start);
}

/**
 * Anchors an AI ambiguity candidate strictly to its narrowest literal expression span
 * inside rawText so a compound sentence quote (e.g., "modern and user-friendly website")
 * never suppresses neighboring ambiguous terms in the same sentence.
 */
function resolveNarrowAiSpan(
  rawText: string,
  aiItem: RawAiAmbiguousExpression,
  usedSpans: readonly { start: number; end: number }[]
): EvidenceQuote | null {
  const term = aiItem.term.trim();
  const quote = aiItem.quote.trim();

  // If the AI combined 2+ distinct subjective expressions into one bundled term
  // (e.g., "modern and user-friendly"), let the deterministic detector emit each one independently.
  if (countDistinctCatalogTermsInString(term) >= 2) {
    return null;
  }

  const contextSpans = quote ? findMatchesCaseFlexible(rawText, quote) : [];
  const termSpans = term ? findMatchesCaseFlexible(rawText, term) : [];

  if (termSpans.length > 0) {
    const insideQuoteContext = termSpans.find(
      (occ) =>
        !overlapsExisting(usedSpans, occ.startOffset, occ.endOffset) &&
        contextSpans.some(
          (ctx) =>
            occ.startOffset >= ctx.startOffset && occ.endOffset <= ctx.endOffset
        )
    );
    if (insideQuoteContext) return insideQuoteContext;

    const firstUnusedTerm = termSpans.find(
      (occ) => !overlapsExisting(usedSpans, occ.startOffset, occ.endOffset)
    );
    if (firstUnusedTerm) return firstUnusedTerm;
  }

  // Only fall back to quote span directly if it is concise (<= 4 words) and does not bundle multiple catalog terms
  const wordCount = quote.split(/\s+/).filter(Boolean).length;
  if (
    wordCount > 0 &&
    wordCount <= 4 &&
    countDistinctCatalogTermsInString(quote) <= 1
  ) {
    return (
      contextSpans.find(
        (occ) => !overlapsExisting(usedSpans, occ.startOffset, occ.endOffset)
      ) ?? null
    );
  }

  return null;
}

/**
 * Merges Gemini-detected ambiguous wording with deterministic Section 4.3 subjective
 * expression detection. Guarantees every distinct expression (hyphenated, repeated, or
 * co-occurring in the same sentence) receives its own individual flag, explanation,
 * clarification question, and clickable highlight span.
 */
export function detectAmbiguousExpressions(
  rawText: string,
  aiAmbiguities: readonly RawAiAmbiguousExpression[]
): { flags: AmbiguityFlag[]; ungroundedCount: number } {
  const flags: AmbiguityFlag[] = [];
  const usedSpans: { start: number; end: number }[] = [];
  let ungroundedCount = 0;

  for (const aiItem of aiAmbiguities) {
    const rawTermPresent =
      aiItem.term.trim().length > 0 &&
      findMatchesCaseFlexible(rawText, aiItem.term).length > 0;
    const rawQuotePresent =
      aiItem.quote.trim().length > 0 &&
      findMatchesCaseFlexible(rawText, aiItem.quote).length > 0;

    if (!rawTermPresent && !rawQuotePresent) {
      ungroundedCount += 1;
      continue;
    }

    const chosen = resolveNarrowAiSpan(rawText, aiItem, usedSpans);
    if (!chosen) {
      continue;
    }

    usedSpans.push({ start: chosen.startOffset, end: chosen.endOffset });
    flags.push({
      id: "pending",
      term: chosen.quote,
      evidence: chosen,
      explanation: aiItem.explanation.trim(),
      suggestedQuestion: aiItem.suggestedQuestion.trim(),
    });
  }

  for (const def of VAGUE_EXPRESSION_CATALOG) {
    const regex = new RegExp(def.pattern.source, def.pattern.flags);
    let occurrenceIndex = 0;
    let match: RegExpExecArray | null = regex.exec(rawText);

    while (match !== null) {
      const matchedText = match[0];
      const startOffset = match.index;
      const endOffset = startOffset + matchedText.length;

      if (!overlapsExisting(usedSpans, startOffset, endOffset)) {
        usedSpans.push({ start: startOffset, end: endOffset });
        flags.push({
          id: "pending",
          term: matchedText,
          evidence: {
            quote: matchedText,
            startOffset,
            endOffset,
            matchType: "exact",
            occurrenceIndex,
          },
          explanation: def.explanation,
          suggestedQuestion: def.suggestedQuestion,
        });
      }

      occurrenceIndex += 1;
      match = regex.exec(rawText);
    }
  }

  flags.sort((a, b) => a.evidence.startOffset - b.evidence.startOffset);
  const numberedFlags: AmbiguityFlag[] = flags.map((flag, idx) => ({
    ...flag,
    id: `amb-${idx + 1}`,
  }));

  return { flags: numberedFlags, ungroundedCount };
}
