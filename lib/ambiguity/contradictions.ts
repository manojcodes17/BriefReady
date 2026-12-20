import type {
  ContradictionFlag,
  ContradictionStatement,
  EvidenceQuote,
  RawAiPotentialContradiction,
} from "@/types/brief";

const MILESTONE_STAGE_PATTERN =
  /\b(phase\s*1|mvp|prototype|wireframe|mockups?|alpha|beta|initial\s+draft|initial\s+prototype|first\s+milestone|stage\s*1)\b/i;

const FINAL_STAGE_PATTERN =
  /\b(final\s+(?:delivery|launch|site|version|release|product|build|handover)|full\s+launch|production\s+(?:launch|release)|phase\s*[2-9]|second\s+(?:milestone|stage|phase)|stage\s*[2-9]|post-?launch|later\s+phase|next\s+(?:month|quarter)|in\s+\d+\s+(?:weeks?|months?))\b/i;

export type QuoteResolverFn = (
  rawText: string,
  quotes: readonly string[],
  cursor: Map<string, number>
) => { matched: EvidenceQuote[]; ungroundedCount: number };

function looksLikeDistinctProjectMilestones(
  quotes: readonly EvidenceQuote[]
): boolean {
  if (quotes.length < 2) return false;

  const earlyQuotes = quotes.filter((q) =>
    MILESTONE_STAGE_PATTERN.test(q.quote)
  );
  const laterQuotes = quotes.filter(
    (q) =>
      FINAL_STAGE_PATTERN.test(q.quote) &&
      !MILESTONE_STAGE_PATTERN.test(q.quote)
  );

  // Treat quotes as staggered milestones when one explicitly labels an early stage
  // (e.g., prototype, wireframe, Phase 1 MVP) and another describes the subsequent/final launch.
  return earlyQuotes.length > 0 && laterQuotes.length > 0;
}

/**
 * Validates AI-flagged potential contradictions conservatively:
 * requires at least two verbatim substrings in rawText and filters out non-conflicting
 * phased milestone statements so staggered timelines are not mislabelled as contradictions.
 */
export function evaluatePotentialContradictions(
  rawText: string,
  rawConflicts: readonly RawAiPotentialContradiction[],
  resolveQuotes: QuoteResolverFn
): {
  contradictions: ContradictionFlag[];
  milestoneNotes: string[];
  ungroundedWarnings: string[];
  ungroundedCount: number;
} {
  const contradictions: ContradictionFlag[] = [];
  const milestoneNotes: string[] = [];
  const ungroundedWarnings: string[] = [];
  let ungroundedCount = 0;

  rawConflicts.forEach((conflict, idx) => {
    const { matched, ungroundedCount: dropped } = resolveQuotes(
      rawText,
      conflict.supportingQuotes,
      new Map<string, number>()
    );
    ungroundedCount += dropped;

    if (matched.length < 2 || !matched[0] || !matched[1]) {
      ungroundedWarnings.push(
        `Potential conflict ("${conflict.summary}") lacked two verbatim quotes and was omitted from conflict cards pending human inspection.`
      );
      return;
    }

    if (looksLikeDistinctProjectMilestones(matched)) {
      milestoneNotes.push(
        `Staggered milestone statements preserved without marking as a conflict: "${matched[0].quote}" alongside "${matched[1].quote}". Verify milestone schedule breakdown.`
      );
      return;
    }

    const statements: [
      ContradictionStatement,
      ContradictionStatement,
      ...ContradictionStatement[],
    ] = [
      { evidence: matched[0] },
      { evidence: matched[1] },
      ...matched.slice(2).map((evidence) => ({ evidence })),
    ];

    const normalizedSummary = /^potential\s+conflict/i.test(conflict.summary.trim())
      ? conflict.summary.trim()
      : `Potential conflict: ${conflict.summary.trim()}`;

    contradictions.push({
      id: `conflict-${idx + 1}`,
      summary: normalizedSummary,
      explanation: conflict.explanation.trim(),
      statements,
    });
  });

  return {
    contradictions,
    milestoneNotes,
    ungroundedWarnings,
    ungroundedCount,
  };
}
