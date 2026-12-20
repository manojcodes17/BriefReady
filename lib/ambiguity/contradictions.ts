import type {
  ContradictionFlag,
  ContradictionStatement,
  EvidenceQuote,
  RawAiPotentialContradiction,
} from "@/types/brief";

const MILESTONE_STAGE_PATTERN =
  /\b(phase\s*1|phase\s*2|mvp|prototype|wireframe|mockups?|alpha|beta|first\s+milestone|second\s+milestone|stage\s*\d+|post-?launch|later\s+phase)\b/i;

const FINAL_STAGE_PATTERN =
  /\b(final\s+delivery|final\s+launch|full\s+launch|phase\s*2|second\s+milestone|production\s+launch|next\s+month|next\s+quarter)\b/i;

export type QuoteResolverFn = (
  rawText: string,
  quotes: readonly string[],
  cursor: Map<string, number>
) => { matched: EvidenceQuote[]; ungroundedCount: number };

function looksLikeDistinctProjectMilestones(
  quotes: readonly EvidenceQuote[]
): boolean {
  if (quotes.length < 2) return false;

  const hasExplicitEarlyMilestone = quotes.some((q) =>
    MILESTONE_STAGE_PATTERN.test(q.quote)
  );
  const hasExplicitLaterMilestone = quotes.some((q) =>
    FINAL_STAGE_PATTERN.test(q.quote)
  );

  // Only treat quotes as staggered milestones when at least one explicitly names a
  // preliminary milestone/phase (e.g., "Phase 1 MVP" vs "Phase 2 rollout") rather than
  // calling the overall website finished by two contradictory deadlines.
  return hasExplicitEarlyMilestone && hasExplicitLaterMilestone;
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
