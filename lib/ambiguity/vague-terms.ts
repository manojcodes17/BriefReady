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
    pattern: /\buser[- ]friendly\b|\beasy\s+to\s+use\b/gi,
    explanation:
      "'User-friendly' needs measurable usability targets (target user persona, accessibility compliance, key task flow).",
    suggestedQuestion:
      "Which primary user journeys must be optimized first, and are there accessibility criteria (e.g., WCAG AA) required?",
  },
  {
    term: "fast",
    pattern: /\bfast\b|\bhigh[- ]performance\b|\bquick\b/gi,
    explanation:
      "'Fast' lacks measurable performance thresholds (page load budget, Core Web Vitals, caching targets).",
    suggestedQuestion:
      "Are there specific performance targets (such as mobile load under 2.5s or Core Web Vitals) required at launch?",
  },
  {
    term: "secure",
    pattern: /\bsecure\b|\bsafety\b|\bhighly\s+secure\b/gi,
    explanation:
      "'Secure' spans authentication, role permissions, encryption, rate limiting, and compliance scope.",
    suggestedQuestion:
      "Which security controls are required for Phase 1 (authentication method, role access, audit logs, compliance)?",
  },
  {
    term: "affordable",
    pattern: /\baffordable\b|\bbudget[- ]friendly\b|\blow\s+cost\b/gi,
    explanation:
      "'Affordable' does not define a numeric budget ceiling or payment milestone limit.",
    suggestedQuestion:
      "What exact budget range or ceiling is allocated so features can be prioritized accordingly?",
  },
  {
    term: "ASAP",
    pattern: /\basap\b|\bas\s+soon\s+as\s+possible\b|\burgent(?:ly)?\b|\bimmediately\b/gi,
    explanation:
      "Urgency phrases like 'ASAP' do not provide a calendar delivery date or kickoff milestone.",
    suggestedQuestion:
      "What is your specific target calendar date for launch, and is phased MVP delivery acceptable?",
  },
  {
    term: "scalable",
    pattern: /\bscalable\b|\benterprise[- ]scale\b/gi,
    explanation:
      "'Scalable' requires realistic concurrent user, record volume, and infrastructure expectations.",
    suggestedQuestion:
      "What expected user traffic, catalog size, or concurrent session volume should the first release support?",
  },
  {
    term: "high-quality",
    pattern: /\bhigh[- ]quality\b|\bworld[- ]class\b|\btop[- ]notch\b/gi,
    explanation:
      "Qualitative quality phrases must be translated into testable acceptance criteria.",
    suggestedQuestion:
      "What specific acceptance criteria or testing benchmarks define sign-off for completion?",
  },
  {
    term: "similar to another website",
    pattern: /\b(?:similar\s+to|like)\s+(?:top\s+agency\s+sites|[a-z0-9.-]+\.[a-z]{2,}|other\s+websites?)\b/gi,
    explanation:
      "Comparing to another website leaves open whether layout, exact features, or performance parity is requested.",
    suggestedQuestion:
      "Which exact capabilities or visual elements from that reference site are needed vs. out of scope?",
  },
];

function findLiteralMatches(rawText: string, phrase: string): EvidenceQuote[] {
  const needle = phrase.length > 0 && rawText.includes(phrase) ? phrase : phrase.trim();
  if (!needle) return [];

  const matches: EvidenceQuote[] = [];
  let searchFrom = 0;
  let occurrenceIndex = 0;

  while (searchFrom < rawText.length) {
    const startOffset = rawText.indexOf(needle, searchFrom);
    if (startOffset === -1) break;

    matches.push({
      quote: needle,
      startOffset,
      endOffset: startOffset + needle.length,
      matchType: "exact",
      occurrenceIndex,
    });
    occurrenceIndex += 1;
    searchFrom = startOffset + Math.max(needle.length, 1);
  }

  return matches;
}

function overlapsExisting(
  spans: readonly { start: number; end: number }[],
  start: number,
  end: number
): boolean {
  return spans.some((span) => start < span.end && end > span.start);
}

/**
 * Merges Gemini-detected ambiguous wording with deterministic Section 4.3 subjective
 * expression detection while rejecting ungrounded quotes and preventing overlap collisions.
 */
export function detectAmbiguousExpressions(
  rawText: string,
  aiAmbiguities: readonly RawAiAmbiguousExpression[]
): { flags: AmbiguityFlag[]; ungroundedCount: number } {
  const flags: AmbiguityFlag[] = [];
  const usedSpans: { start: number; end: number }[] = [];
  let ungroundedCount = 0;

  for (const aiItem of aiAmbiguities) {
    const quoteCandidates = findLiteralMatches(rawText, aiItem.quote);
    const termCandidates =
      quoteCandidates.length > 0
        ? quoteCandidates
        : findLiteralMatches(rawText, aiItem.term);

    const chosen = termCandidates.find(
      (occ) => !overlapsExisting(usedSpans, occ.startOffset, occ.endOffset)
    );

    if (!chosen) {
      ungroundedCount += 1;
      continue;
    }

    usedSpans.push({ start: chosen.startOffset, end: chosen.endOffset });
    flags.push({
      id: `amb-${flags.length + 1}`,
      term: aiItem.term.trim() || chosen.quote,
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
          id: `amb-${flags.length + 1}`,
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
  return { flags, ungroundedCount };
}
