import type { ContradictionFlag } from "@/types/brief";

export type ConflictDomain = "deadline" | "budget" | "project_type" | "feature";

export const CURRENCY_TOKEN =
  "(?:₹|\\$|€|£|\\binr\\b|\\busd\\b|\\beur\\b)\\s*[\\d,]+(?:\\.\\d{1,2})?|\\b[\\d,]+(?:\\.\\d{1,2})?\\s*(?:inr|usd|eur|rupees?|dollars?)\\b";

export const BUDGET_RANGE_REGEX = new RegExp(
  `(?:between\\s+)?(${CURRENCY_TOKEN})\\s*(?:to|[-–—]|through|and)\\s*(?:(${CURRENCY_TOKEN})|([\\d,]+(?:\\.\\d{1,2})?))`,
  "gi"
);

const OPTIONAL_SPEND_CLAUSE_REGEX =
  /[^.,!?\n;]*\b(?:optional(?:ly)?|add-?on|additional\s+(?:spend|budget|cost|fee|expenditure)|if\s+(?:the\s+)?budget\s+permits|later\s+phase|phase\s*[2-9]|nice\s+to\s+have)\b[^.!?\n]*/gi;

/**
 * Classifies a ContradictionFlag cleanly into its affected decision domain
 * using its summary and explanation before falling back to statement text, so a
 * deadline conflict never poisons budget, page, or functional categories.
 */
export function getContradictionDomain(conflict: ContradictionFlag): ConflictDomain {
  const headerText = `${conflict.summary} ${conflict.explanation}`.toLowerCase();

  if (
    /\b(?:competing\s+project\s+types?|project\s+types?|deliverable\s+types?)\b/i.test(
      headerText
    )
  ) {
    return "project_type";
  }

  if (
    /\b(?:inclusion\s+and\s+exclusion|contradictory\s+inclusion|both\s+requests?.*excludes?)\b/i.test(
      headerText
    )
  ) {
    return "feature";
  }

  if (
    /\b(?:deadlines?|timelines?|delivery\s+(?:dates?|timeframes?|deadlines?|windows?|schedules?)|launch\s+dates?|due\s+dates?|schedules?|turnarounds?|within\s+\d+\s+days?|days?|weeks?|months?)\b/i.test(
      headerText
    )
  ) {
    return "deadline";
  }

  if (/\b(?:budgets?|cost\s+ceilings?|currencies?|fees?|spends?|pricing|prices?|expenditures?)\b/i.test(headerText)) {
    return "budget";
  }

  const statementText = conflict.statements
    .map((s) => s.evidence.quote)
    .join(" ")
    .toLowerCase();

  const hasCurrencyInStatements = new RegExp(CURRENCY_TOKEN, "i").test(statementText);
  const hasDateOrDurationInStatements =
    /\b(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec|\d{4}-\d{2}-\d{2}|\d+\s+(?:days?|weeks?|months?)|delivery|deadline|due)\b/i.test(
      statementText
    );

  if (hasDateOrDurationInStatements && !hasCurrencyInStatements) {
    return "deadline";
  }
  if (hasCurrencyInStatements && !hasDateOrDurationInStatements) {
    return "budget";
  }

  return "feature";
}

/**
 * Checks whether multiple currency numbers represent genuinely competing base
 * budgets rather than a single explicit budget range or an optional/phase-2 spend clause.
 */
export function hasDistinctConflictingBudgetAmounts(text: string): boolean {
  const masked = text
    .replace(BUDGET_RANGE_REGEX, " budget_range ")
    .replace(OPTIONAL_SPEND_CLAUSE_REGEX, " optional_spend ");

  const matches = masked.match(new RegExp(CURRENCY_TOKEN, "gi"));
  if (!matches) return false;
  const distinctDigits = new Set(
    matches.map((m) => m.replace(/[^\d.]/g, "")).filter(Boolean)
  );
  return distinctDigits.size > 1;
}
