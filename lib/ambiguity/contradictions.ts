import { findQuotationOccurrences } from "@/lib/evidence/quotations";
import { findExplicitProjectTypeHits } from "@/lib/classification/project-context";
import { extractLocalClause } from "@/lib/evidence/semantics";
import type {
  ContradictionFlag,
  ContradictionStatement,
  EvidenceQuote,
  RawAiPotentialContradiction,
} from "@/types/brief";

const MILESTONE_STAGE_PATTERN =
  /\b(phase\s*1|mvp|prototype|wireframe|mockups?|alpha|beta|initial\s+draft|initial\s+prototype|first\s+milestone|stage\s*1|sprint\s*1|v1|release\s*1|pilot|demo)\b/i;

const FINAL_STAGE_PATTERN =
  /\b(final\s+(?:delivery|launch|site|version|release|product|build|handover)|full\s+launch|production\s+(?:launch|release)|phase\s*[2-9]|second\s+(?:milestone|stage|phase)|stage\s*[2-9]|post-?launch|later\s+phase|next\s+(?:month|quarter)|in\s+\d+\s+(?:weeks?|months?))\b/i;

const CONDITIONAL_CONTEXT_PATTERN =
  /\b(if\s+(?:the\s+)?(?:budget|time)|maybe|might|optional|depending\s+on|for\s+(?:a\s+)?later\s+phase|phase\s*[2-9])\b/i;

const RELEASE_QUALIFIER_PATTERN =
  /\b(in\s+(?:the\s+)?(?:first|initial|current)\s+release|for\s+(?:phase\s*1|v1|mvp|now))\b/i;

const DEADLINE_WINDOW_REGEX =
  /\b(?:(?:completed?|deliver(?:ed)?|launch(?:ed)?|finish(?:ed)?|due)\s+(?:within|by|in)\s+(?:\d+|one|two|three|four|five|six|seven|ten|next)\s+(?:days?|weeks?|months?)|final\s+(?:delivery\s+)?deadline\s+is\s+(?:next\s+(?:week|month|quarter)|\d{1,2}\s+[a-z]+\s+20\d{2}|[a-z]+\s+\d{1,2}(?:,?\s+20\d{2})?)|\bby\s+\d{1,2}\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)(?:\s+20\d{2})?)/gi;

const BUDGET_AMOUNT_REGEX =
  /\b(?:budget|cost\s+ceiling|max(?:imum)?\s+(?:budget|spend)|allocated\s+budget)\s+(?:is|of|capped\s+at|around)?\s*((?:₹|\$|€|£)\s*[\d,]+|\b[\d,]+\s*(?:inr|usd|eur|rupees?|dollars?)\b)/gi;

const FEATURE_POLARITY_AFFIRMATIVE =
  /\b(?:we\s+(?:need|require|want|must\s+have)|must\s+include|include)\s+(?:an?\s+)?([a-z][a-z0-9\s-]{3,36}?)(?=[.,;\n]|$)/gi;

const FEATURE_POLARITY_NEGATED =
  /\b(?:we\s+do\s+not\s+(?:need|require|want)|do\s+not\s+(?:need|require|want|include)|not\s+(?:required|needed)|without)\s+(?:an?\s+)?([a-z][a-z0-9\s-]{3,36}?)(?=[.,;\n]|$)/gi;

export type QuoteResolverFn = (
  rawText: string,
  quotes: readonly string[],
  cursor: Map<string, number>
) => { matched: EvidenceQuote[]; ungroundedCount: number };

function spansOverlap(a: EvidenceQuote, b: EvidenceQuote): boolean {
  return a.startOffset < b.endOffset && a.endOffset > b.startOffset;
}

export function looksLikeDistinctProjectMilestones(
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

function normalizeTimeEstimateDays(text: string): number | null {
  const lower = text.toLowerCase();
  const wordNum: Record<string, number> = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    ten: 10,
  };
  if (/next\s+month/.test(lower)) return 30;
  if (/next\s+week/.test(lower)) return 7;
  if (/next\s+quarter/.test(lower)) return 90;

  const unitMatch = /\b(\d+|one|two|three|four|five|six|seven|ten)\s+(days?|weeks?|months?)\b/.exec(
    lower
  );
  if (unitMatch) {
    const rawNum = unitMatch[1] ?? "";
    const n = wordNum[rawNum] ?? Number(rawNum);
    const unit = unitMatch[2] ?? "";
    if (Number.isFinite(n)) {
      if (unit.startsWith("day")) return n;
      if (unit.startsWith("week")) return n * 7;
      if (unit.startsWith("month")) return n * 30;
    }
  }

  // Absolute calendar date counts as distinct timestamp tag
  if (/\b\d{1,2}\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)\b/.test(lower)) {
    return -1;
  }

  return null;
}

function normalizeCurrencyAmount(text: string): string {
  return text.replace(/[^\d]/g, "");
}

function detectDeterministicContradictions(
  rawText: string,
  existingFlags: readonly ContradictionFlag[]
): ContradictionFlag[] {
  const discovered: Array<{
    summary: string;
    explanation: string;
    statements: [ContradictionStatement, ContradictionStatement];
  }> = [];

  const alreadyCovered = (a: EvidenceQuote, b: EvidenceQuote) =>
    existingFlags.some(
      (flag) =>
        flag.statements.some((s) => spansOverlap(s.evidence, a)) &&
        flag.statements.some((s) => spansOverlap(s.evidence, b))
    );

  // 1. Competing non-milestone delivery deadlines in the same request
  const deadlineHits: Array<{ quote: EvidenceQuote; clause: string; norm: number | null }> = [];
  const dRegex = new RegExp(DEADLINE_WINDOW_REGEX.source, "gi");
  let dMatch: RegExpExecArray | null = dRegex.exec(rawText);
  while (dMatch !== null) {
    const slice = rawText.slice(dMatch.index, dMatch.index + dMatch[0].length);
    const clause = extractLocalClause(
      rawText,
      dMatch.index,
      dMatch.index + slice.length
    );
    if (
      !MILESTONE_STAGE_PATTERN.test(clause) &&
      !CONDITIONAL_CONTEXT_PATTERN.test(clause)
    ) {
      const ev = findQuotationOccurrences(rawText, slice)[0];
      if (ev) {
        deadlineHits.push({
          quote: ev,
          clause,
          norm: normalizeTimeEstimateDays(clause),
        });
      }
    }
    dMatch = dRegex.exec(rawText);
  }

  if (deadlineHits.length >= 2 && deadlineHits[0] && deadlineHits[1]) {
    const first = deadlineHits[0];
    const conflicting = deadlineHits.find(
      (candidate, idx) =>
        idx > 0 &&
        !spansOverlap(first.quote, candidate.quote) &&
        first.norm !== candidate.norm &&
        first.quote.quote.toLowerCase() !== candidate.quote.quote.toLowerCase()
    );
    if (conflicting && !alreadyCovered(first.quote, conflicting.quote)) {
      discovered.push({
        summary: "Potential conflict: Conflicting overall delivery timelines",
        explanation:
          "Request contains two competing delivery timeframes without labeling sequential milestones.",
        statements: [
          { evidence: first.quote },
          { evidence: conflicting.quote },
        ],
      });
    }
  }

  // 2. Competing overall budget figures across clauses
  const budgetHits: Array<{ quote: EvidenceQuote; amount: string }> = [];
  const bRegex = new RegExp(BUDGET_AMOUNT_REGEX.source, "gi");
  let bMatch: RegExpExecArray | null = bRegex.exec(rawText);
  while (bMatch !== null) {
    const slice = rawText.slice(bMatch.index, bMatch.index + bMatch[0].length);
    const clause = extractLocalClause(
      rawText,
      bMatch.index,
      bMatch.index + slice.length
    );
    const amountDigits = normalizeCurrencyAmount(bMatch[1] ?? slice);
    if (amountDigits && !MILESTONE_STAGE_PATTERN.test(clause) && !CONDITIONAL_CONTEXT_PATTERN.test(clause)) {
      const ev = findQuotationOccurrences(rawText, slice)[0];
      if (ev) {
        budgetHits.push({ quote: ev, amount: amountDigits });
      }
    }
    bMatch = bRegex.exec(rawText);
  }

  if (budgetHits.length >= 2 && budgetHits[0]) {
    const firstBudget = budgetHits[0];
    const competingBudget = budgetHits.find(
      (b, idx) => idx > 0 && b.amount !== firstBudget.amount
    );
    if (competingBudget && !alreadyCovered(firstBudget.quote, competingBudget.quote)) {
      discovered.push({
        summary: "Potential conflict: Competing project budget amounts",
        explanation:
          "Multiple conflicting fixed budget values appear without distinguishing phased or optional scope.",
        statements: [
          { evidence: firstBudget.quote },
          { evidence: competingBudget.quote },
        ],
      });
    }
  }

  // 3. Direct affirmative vs negated inclusion contradiction on the SAME feature (ignoring distinct features & release-limited exclusions)
  const affirmativeFeatures: Array<{ subject: string; quote: EvidenceQuote }> = [];
  const aRegex = new RegExp(FEATURE_POLARITY_AFFIRMATIVE.source, "gi");
  let aMatch: RegExpExecArray | null = aRegex.exec(rawText);
  while (aMatch !== null) {
    const subject = (aMatch[1] ?? "").trim().toLowerCase();
    const slice = rawText.slice(aMatch.index, aMatch.index + aMatch[0].length);
    const clause = extractLocalClause(rawText, aMatch.index, aMatch.index + slice.length);
    if (
      subject.length >= 4 &&
      !CONDITIONAL_CONTEXT_PATTERN.test(clause) &&
      !RELEASE_QUALIFIER_PATTERN.test(clause)
    ) {
      const ev = findQuotationOccurrences(rawText, slice)[0];
      if (ev) affirmativeFeatures.push({ subject, quote: ev });
    }
    aMatch = aRegex.exec(rawText);
  }

  const nRegex = new RegExp(FEATURE_POLARITY_NEGATED.source, "gi");
  let nMatch: RegExpExecArray | null = nRegex.exec(rawText);
  while (nMatch !== null) {
    const negSubject = (nMatch[1] ?? "")
      .replace(RELEASE_QUALIFIER_PATTERN, "")
      .trim()
      .toLowerCase();
    const slice = rawText.slice(nMatch.index, nMatch.index + nMatch[0].length);
    const clause = extractLocalClause(rawText, nMatch.index, nMatch.index + slice.length);
    if (negSubject.length >= 4 && !RELEASE_QUALIFIER_PATTERN.test(clause)) {
      const evNeg = findQuotationOccurrences(rawText, slice)[0];
      if (evNeg) {
        const matchingAffirmative = affirmativeFeatures.find(
          (aff) =>
            !spansOverlap(aff.quote, evNeg) &&
            (aff.subject === negSubject ||
              aff.subject.includes(negSubject) ||
              negSubject.includes(aff.subject))
        );
        if (matchingAffirmative && !alreadyCovered(matchingAffirmative.quote, evNeg)) {
          discovered.push({
            summary: `Potential conflict: Contradictory inclusion and exclusion of "${negSubject}"`,
            explanation:
              "One statement requests this capability while another excludes it without separating release phases.",
            statements: [
              { evidence: matchingAffirmative.quote },
              { evidence: evNeg },
            ],
          });
        }
      }
    }
    nMatch = nRegex.exec(rawText);
  }

  // 4. Conflicting explicit project type statements (e.g., "business website" vs "personal portfolio website" or "e-commerce store")
  const typeHits = findExplicitProjectTypeHits(rawText);
  const distinctTypeKinds = new Set(typeHits.map((h) => h.kind));
  const isCompanionMobileAndWeb =
    distinctTypeKinds.size === 2 &&
    distinctTypeKinds.has("Mobile application") &&
    distinctTypeKinds.has("Web application") &&
    !/\b(?:instead(?:\s+of)?|actually|rather\s+than|not\s+a|not\s+an)\b/i.test(
      rawText
    );
  if (distinctTypeKinds.size >= 2 && !isCompanionMobileAndWeb && typeHits[0] && typeHits[1]) {
    const firstType = typeHits[0];
    const secondType = typeHits.find((h) => h.kind !== firstType.kind);
    if (secondType) {
      const evA = findQuotationOccurrences(rawText, firstType.quote)[0];
      const evB = findQuotationOccurrences(rawText, secondType.quote)[0];
      if (evA && evB && !spansOverlap(evA, evB) && !alreadyCovered(evA, evB)) {
        discovered.push({
          summary: `Potential conflict: Competing project types (${firstType.kind} vs. ${secondType.kind})`,
          explanation:
            "The client request explicitly declares multiple conflicting project types; confirm the primary deliverable before locking scope.",
          statements: [{ evidence: evA }, { evidence: evB }],
        });
      }
    }
  }

  return discovered.map((item, idx) => ({
    id: `conflict-${existingFlags.length + idx + 1}`,
    ...item,
  }));
}

/**
 * Validates AI-flagged potential contradictions conservatively (requiring two grounded quotes
 * and filtering phased milestones) and augments with deterministic conflict checks for
 * competing deadlines, competing budgets, and same-feature polarity contradictions.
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

  const deterministicExtras = detectDeterministicContradictions(
    rawText,
    contradictions
  );
  contradictions.push(...deterministicExtras);

  return {
    contradictions,
    milestoneNotes,
    ungroundedWarnings,
    ungroundedCount,
  };
}
