import { findQuotationOccurrences } from "@/lib/evidence/quotations";
import {
  findExplicitProjectTypeHits,
  recognizeProjectContext,
} from "@/lib/classification/project-context";
import {
  BUDGET_RANGE_REGEX,
  CURRENCY_TOKEN,
  hasDistinctConflictingBudgetAmounts,
} from "@/lib/ambiguity/domain";
import { extractLocalClause } from "@/lib/evidence/semantics";
import type {
  ContradictionFlag,
  ContradictionStatement,
  EvidenceQuote,
  RawAiPotentialContradiction,
} from "@/types/brief";

const MILESTONE_STAGE_PATTERN =
  /\b(phase\s*1|mvp|prototype|wireframes?|mockups?|alpha|beta|staging(?:\s+review)?|dev(?:elopment)?\s+milestone|design\s+(?:approval|milestone)|initial\s+draft|initial\s+prototype|first\s+milestone|stage\s*1|sprint\s*1|v1|release\s*1|pilot|demo)\b/i;

const FINAL_STAGE_PATTERN =
  /\b(final\s+(?:delivery|launch|site|version|release|product|build|handover)|full\s+launch|production\s+(?:launch|release)|phase\s*[2-9]|second\s+(?:milestone|stage|phase)|stage\s*[2-9]|post-?launch|later\s+phase|next\s+(?:month|quarter)|in\s+\d+\s+(?:weeks?|months?))\b/i;

const CONDITIONAL_CONTEXT_PATTERN =
  /\b(if\s+(?:the\s+)?(?:budget|time|resources?)|maybe|might|optional(?:ly)?|depending\s+on|for\s+(?:a\s+)?later\s+phase|phase\s*[2-9])\b/i;

const OPTIONAL_SPEND_PATTERN =
  /\b(?:optional|add-?on|additional\s+(?:spend|budget|cost|fee|expenditure)|extra\s+(?:for|if)|separate\s+budget\s+for|up\s+to\s+.*\s+(?:extra|additional|later|phase\s*[2-9]))\b/i;

const RELEASE_QUALIFIER_PATTERN =
  /\b(in\s+(?:the\s+)?(?:first|initial|current)\s+release|for\s+(?:phase\s*1|v1|mvp|now))\b/i;

const MONTH_MAP: Record<string, string> = {
  january: "01",
  jan: "01",
  february: "02",
  feb: "02",
  march: "03",
  mar: "03",
  april: "04",
  apr: "04",
  may: "05",
  june: "06",
  jun: "06",
  july: "07",
  jul: "07",
  august: "08",
  aug: "08",
  september: "09",
  sep: "09",
  sept: "09",
  october: "10",
  oct: "10",
  november: "11",
  nov: "11",
  december: "12",
  dec: "12",
};

const DEADLINE_WINDOW_REGEX =
  /\b(?:(?:completed?|deliver(?:y|ed)?|launch(?:ed)?|finish(?:ed)?|due)\s+(?:within|by|in|on)\s+(?:\d+|one|two|three|four|five|six|seven|ten|next)\s+(?:days?|weeks?|months?)|(?:final\s+(?:delivery|launch)?\s*(?:deadline|date|is\s+(?:due|required))?|delivery\s+(?:required|date|deadline|is\s+due)|target\s+(?:launch|delivery)|due)\s*(?:is|on|by|for|due)?\s*(?:next\s+(?:week|month|quarter)|\d{1,2}\s+[a-z]+\s+20\d{2}|[a-z]+\s+\d{1,2}(?:,?\s+20\d{2})?|20\d{2}-\d{2}-\d{2})|\b(?:by|on)\s+(?:\d{1,2}\s+(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)(?:\s+20\d{2})?|(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\s+\d{1,2}(?:,?\s+20\d{2})?|20\d{2}-\d{2}-\d{2}))/gi;

const BUDGET_AMOUNT_REGEX = new RegExp(
  `\\b(?:fixed\\s+budget|total\\s+budget|budget|cost\\s+ceiling|max(?:imum)?\\s+(?:budget|spend)|allocated\\s+budget)\\s+(?:is|of|capped\\s+at|around|at|range(?:s)?\\s+(?:from|of)?)?\\s*((?:between\\s+)?(?:${CURRENCY_TOKEN})(?:\\s*(?:to|[-–—]|through|and)\\s*(?:(?:${CURRENCY_TOKEN})|[\\d,]+(?:\\.\\d{1,2})?))?)`,
  "gi"
);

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

  return earlyQuotes.length > 0 && laterQuotes.length > 0;
}

/**
 * Produces a comparable canonical key for either relative durations (`days:3`, `days:30`)
 * or calendar dates (`cal:2027-01-15`, `cal:*-03-15`) so two distinct calendar launch dates
 * reliably detect as conflicting while identical dates do not.
 */
export function normalizeDeadlineComparableKey(text: string): string | null {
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
  if (/next\s+month/.test(lower)) return "days:30";
  if (/next\s+week/.test(lower)) return "days:7";
  if (/next\s+quarter/.test(lower)) return "days:90";

  const isoMatch = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(lower);
  if (isoMatch) {
    return `cal:${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  const dmyMatch =
    /\b(\d{1,2})\s+(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)(?:\s+(20\d{2}))?\b/.exec(
      lower
    );
  if (dmyMatch) {
    const day = dmyMatch[1]!.padStart(2, "0");
    const month = MONTH_MAP[dmyMatch[2]!] ?? "00";
    const year = dmyMatch[3] ?? "*";
    return `cal:${year}-${month}-${day}`;
  }

  const mdyMatch =
    /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\s+(\d{1,2})(?:,?\s+(20\d{2}))?\b/.exec(
      lower
    );
  if (mdyMatch) {
    const month = MONTH_MAP[mdyMatch[1]!] ?? "00";
    const day = mdyMatch[2]!.padStart(2, "0");
    const year = mdyMatch[3] ?? "*";
    return `cal:${year}-${month}-${day}`;
  }

  const unitMatch = /\b(\d+|one|two|three|four|five|six|seven|ten)\s+(days?|weeks?|months?)\b/.exec(
    lower
  );
  if (unitMatch) {
    const rawNum = unitMatch[1] ?? "";
    const n = wordNum[rawNum] ?? Number(rawNum);
    const unit = unitMatch[2] ?? "";
    if (Number.isFinite(n)) {
      if (unit.startsWith("day")) return `days:${n}`;
      if (unit.startsWith("week")) return `days:${n * 7}`;
      if (unit.startsWith("month")) return `days:${n * 30}`;
    }
  }

  return null;
}

function normalizeCurrencyAmount(text: string): string {
  return text.replace(/[^\d]/g, "");
}

function isSingleBudgetRangeExpression(text: string): boolean {
  const regex = new RegExp(BUDGET_RANGE_REGEX.source, "i");
  return regex.test(text);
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
  const deadlineHits: Array<{ quote: EvidenceQuote; clause: string; key: string | null }> = [];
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
          key:
            normalizeDeadlineComparableKey(slice) ??
            normalizeDeadlineComparableKey(clause),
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
        first.key !== null &&
        candidate.key !== null &&
        first.key !== candidate.key &&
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

  // 2. Competing base fixed budget figures (never flagging valid single ranges or optional add-on spend)
  const budgetHits: Array<{ quote: EvidenceQuote; amount: string }> = [];
  const bRegex = new RegExp(BUDGET_AMOUNT_REGEX.source, "gi");
  let bMatch: RegExpExecArray | null = bRegex.exec(rawText);
  while (bMatch !== null) {
    const slice = rawText.slice(bMatch.index, bMatch.index + bMatch[0].length);
    const valuePart = bMatch[1] ?? slice;
    const clause = extractLocalClause(
      rawText,
      bMatch.index,
      bMatch.index + slice.length
    );

    if (
      !isSingleBudgetRangeExpression(valuePart) &&
      !isSingleBudgetRangeExpression(clause) &&
      !MILESTONE_STAGE_PATTERN.test(clause) &&
      !CONDITIONAL_CONTEXT_PATTERN.test(clause) &&
      !OPTIONAL_SPEND_PATTERN.test(clause)
    ) {
      const amountDigits = normalizeCurrencyAmount(valuePart);
      if (amountDigits) {
        const ev = findQuotationOccurrences(rawText, slice)[0];
        if (ev) {
          budgetHits.push({ quote: ev, amount: amountDigits });
        }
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
          "Multiple conflicting fixed budget values appear without distinguishing a range or optional scope.",
        statements: [
          { evidence: firstBudget.quote },
          { evidence: competingBudget.quote },
        ],
      });
    }
  }

  // 3. Direct affirmative vs negated inclusion contradiction on the SAME feature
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

  // 4. Genuinely conflicting explicit project type declarations (delegates cleanly to project-context rules)
  const resolvedContext = recognizeProjectContext(rawText);
  if (resolvedContext.hasConflictingTypes) {
    const typeHits = findExplicitProjectTypeHits(rawText);
    const firstType = typeHits[0];
    const secondType = typeHits.find((h) => firstType && h.kind !== firstType.kind);
    if (firstType && secondType) {
      const evA = findQuotationOccurrences(rawText, firstType.quote)[0];
      const evB = findQuotationOccurrences(rawText, secondType.quote)[0];
      if (evA && evB && !spansOverlap(evA, evB) && !alreadyCovered(evA, evB)) {
        discovered.push({
          summary: `Potential conflict: Competing project types (${firstType.kind} vs. ${secondType.kind})`,
          explanation:
            "The client request explicitly declares competing project alternatives; confirm the primary deliverable before locking scope.",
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
 * and filtering phased milestones, compatible project modules/delivery forms, and valid single
 * budget ranges) and augments with deterministic conflict detection.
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

  const projectContext = recognizeProjectContext(rawText);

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

    const combinedConflictHeader = `${conflict.summary} ${conflict.explanation}`.toLowerCase();
    const looksLikeProjectTypeConflictClaim =
      /\b(?:project\s+type|competing.*(?:website|app|system|saas|store)|vs\.?|compatible)\b/i.test(
        combinedConflictHeader
      ) &&
      !/\b(?:budget|deadline|timeline|delivery|payment|login|date)\b/i.test(
        combinedConflictHeader
      );

    if (looksLikeProjectTypeConflictClaim && !projectContext.hasConflictingTypes) {
      return;
    }

    if (
      /\bbudget\b/i.test(combinedConflictHeader) &&
      !hasDistinctConflictingBudgetAmounts(
        matched.map((m) => extractLocalClause(rawText, m.startOffset, m.endOffset)).join(". ")
      )
    ) {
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
