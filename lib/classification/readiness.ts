import { looksLikeDistinctProjectMilestones } from "@/lib/ambiguity";
import { hasNamedPageInventory } from "@/lib/classification/missing-decisions";
import type { ProjectContextInfo } from "@/lib/classification/project-context";
import { computeReadinessScore, READINESS_CATEGORIES } from "@/lib/readiness/categories";
import type {
  AmbiguityFlag,
  ConfirmedRequirement,
  ContradictionFlag,
  ReadinessCategoryId,
  ReadinessCategoryState,
  ReadinessScore,
  Requirement,
} from "@/types/brief";

function matchesReadinessCategory(
  readinessId: ReadinessCategoryId,
  req: Requirement
): boolean {
  switch (readinessId) {
    case "pages_screens":
      return req.category === "pages_screens";
    case "functional_features":
      return (
        req.category === "functional" || req.category === "non_functional"
      );
    case "content_ownership":
      return req.category === "content_ownership";
    case "deadline":
      return req.category === "deadline";
    case "budget":
      return req.category === "budget";
    case "tech_platform_hosting":
      return (
        req.category === "technical" || req.category === "hosting_deployment"
      );
    case "definition_of_done":
      return req.category === "acceptance_criteria";
    case "revisions":
      return req.category === "revisions";
    case "design_style":
      return req.category === "design";
  }
}

function isRelevantAmbiguityForCategory(
  readinessId: ReadinessCategoryId,
  amb: AmbiguityFlag,
  matchingReqs: readonly Requirement[]
): boolean {
  const overlapsReq = matchingReqs.some(
    (req) =>
      req.status !== "missing" &&
      req.evidence.some(
        (ev) =>
          ev.startOffset < amb.evidence.endOffset &&
          ev.endOffset > amb.evidence.startOffset
      )
  );
  if (overlapsReq) return true;

  const term = amb.term.toLowerCase();
  if (readinessId === "design_style") {
    return /\b(?:modern|clean|simple|minimal|minimalist|professional|sleek|intuitive|high-quality|similar|aesthetic)\b/i.test(
      term
    );
  }
  if (readinessId === "functional_features") {
    return /\b(?:fast|quick|secure|safe|scalable|reliable|robust|responsive|user-friendly|easy-to-use|high-performance|blazing|intuitive|seo-ready)\b/i.test(
      term
    );
  }
  if (readinessId === "deadline") {
    return /\b(?:asap|soon|urgent|immediately|rapid)\b/i.test(term);
  }
  if (readinessId === "budget") {
    return /\b(?:affordable|cheap|reasonable|cost-effective|budget-friendly|low-cost)\b/i.test(
      term
    );
  }
  return false;
}

/**
 * Computes BriefReady's deterministic 9-category readiness score using verified
 * requirements. A category transitions to `settled` ONLY when it holds at least one
 * verified confirmed commitment, complete category details (e.g., named pages when page
 * count is specified), and zero open unclear/rejected/missing gaps, ambiguities, or conflicts.
 */
export function buildPhase5Readiness(
  context: ProjectContextInfo,
  requirements: readonly Requirement[],
  ambiguities: readonly AmbiguityFlag[],
  contradictions: readonly ContradictionFlag[],
  rawText?: string
): ReadinessScore {
  const states: ReadinessCategoryState[] = READINESS_CATEGORIES.map((def) => {
    if (
      !context.isNonProject &&
      !context.hasUiSurface &&
      (def.id === "pages_screens" || def.id === "design_style")
    ) {
      return {
        category: def.id,
        label: def.label,
        status: "not_applicable",
        reason:
          "Backend / API service without user interface screens requested.",
      };
    }

    const matchingReqs = requirements.filter((req) =>
      matchesReadinessCategory(def.id, req)
    );
    const confirmedSignals = matchingReqs.filter(
      (r): r is ConfirmedRequirement =>
        r.status === "confirmed" && r.verification.status === "verified"
    );
    const openUnclearSignals = matchingReqs.filter(
      (r) =>
        r.status === "unclear" &&
        !(
          r.title.startsWith("Explicit exclusion:") &&
          r.verification.status === "verified"
        )
    );
    const missingSignals = matchingReqs.filter((r) => r.status === "missing");

    const hasBudgetSplitInConfirmed =
      def.id === "budget" &&
      confirmedSignals.length > 1 &&
      new Set(
        confirmedSignals
          .flatMap((sig) =>
            `${sig.description} ${sig.evidence.map((e) => e.quote).join(" ")}`
              .match(/(?:₹|\$|€|£|\binr\b|\busd\b|\beur\b)\s*[\d,]+|\b[\d,]+\s*(?:inr|usd|eur|rupees?|dollars?)\b/gi) ?? []
          )
          .map((m) => m.replace(/[^\d]/g, ""))
          .filter(Boolean)
      ).size > 1;

    const deadlineEvidenceQuotes = confirmedSignals.flatMap(
      (sig) => sig.evidence
    );
    const hasDeadlineSplitInConfirmed =
      def.id === "deadline" &&
      confirmedSignals.length > 1 &&
      !looksLikeDistinctProjectMilestones(deadlineEvidenceQuotes) &&
      new Set(
        confirmedSignals.map((sig) =>
          sig.evidence
            .map((e) => e.quote.trim().toLowerCase())
            .join(" ")
        )
      ).size > 1;

    const hasConflict =
      hasBudgetSplitInConfirmed ||
      hasDeadlineSplitInConfirmed ||
      contradictions.some((c) => {
        const conflictText = `${c.summary} ${c.explanation}`;
        if (
          def.id === "deadline" &&
          /\b(?:deadline|timeline|delivery|days?|weeks?|months?|schedule)\b/i.test(
            conflictText
          )
        ) {
          return true;
        }
        if (def.id === "budget" && /\bbudget\b/i.test(conflictText)) {
          return true;
        }
        return c.statements.some((st) =>
          matchingReqs.some(
            (req) =>
              req.status !== "missing" &&
              req.evidence.some(
                (ev) =>
                  ev.startOffset < st.evidence.endOffset &&
                  ev.endOffset > st.evidence.startOffset
              )
          )
        );
      });

    if (hasConflict) {
      return {
        category: def.id,
        label: def.label,
        status: "unresolved",
        reason:
          "Potential conflict detected between quoted statements — requires client clarification before settling.",
      };
    }

    const categoryAmbiguities = ambiguities.filter((amb) =>
      isRelevantAmbiguityForCategory(def.id, amb, matchingReqs)
    );

    if (categoryAmbiguities.length > 0 && confirmedSignals.length === 0) {
      return {
        category: def.id,
        label: def.label,
        status: "unresolved",
        reason: `Unresolved subjective wording (${categoryAmbiguities.map((a) => `"${a.term}"`).join(", ")}) requires clarification before settling.`,
      };
    }

    if (
      confirmedSignals.length > 0 &&
      openUnclearSignals.length === 0 &&
      missingSignals.length === 0 &&
      categoryAmbiguities.length === 0
    ) {
      if (def.id === "pages_screens") {
        const combinedPagesText = `${rawText ?? ""} ${confirmedSignals
          .map(
            (s) =>
              `${s.title} ${s.description} ${s.evidence.map((e) => e.quote).join(" ")}`
          )
          .join(" ")}`;
        const countPattern =
          /\b(?:\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[-\s]+(?:core\s+|main\s+|web\s*)?(?:pages?|screens?)\b/i;
        if (
          countPattern.test(combinedPagesText) &&
          !hasNamedPageInventory(combinedPagesText)
        ) {
          return {
            category: def.id,
            label: def.label,
            status: "unresolved",
            reason:
              "Page count is confirmed, while individual page names and layout details still require clarification before Pages or screens is settled.",
          };
        }
      }

      return {
        category: def.id,
        label: def.label,
        status: "settled",
        reason: `${confirmedSignals.length} verified client commitment(s) passed quote and semantic verification with zero open gaps.`,
      };
    }

    if (
      confirmedSignals.length > 0 &&
      (openUnclearSignals.length > 0 ||
        missingSignals.length > 0 ||
        categoryAmbiguities.length > 0)
    ) {
      const reason =
        def.id === "pages_screens" && missingSignals.length > 0
          ? `Page count is confirmed, while ${missingSignals.length + openUnclearSignals.length} open question(s) (individual page names / structure) remain before Pages or screens is settled.`
          : `${confirmedSignals.length} verified commitment(s) present, but ${openUnclearSignals.length + missingSignals.length + categoryAmbiguities.length} open question(s) or ambiguities remain in this category.`;
      return {
        category: def.id,
        label: def.label,
        status: "unresolved",
        reason,
      };
    }

    if (openUnclearSignals.length > 0 && missingSignals.length === 0) {
      return {
        category: def.id,
        label: def.label,
        status: "unresolved",
        reason: `${openUnclearSignals.length} client-quoted statement(s) held Unclear (conditional, subjective, or rejected claim) awaiting client confirmation.`,
      };
    }

    if (openUnclearSignals.length > 0 && missingSignals.length > 0) {
      return {
        category: def.id,
        label: def.label,
        status: "unresolved",
        reason: `Partial unclear statements alongside ${missingSignals.length} open decision prompt(s).`,
      };
    }

    if (missingSignals.length > 0) {
      return {
        category: def.id,
        label: def.label,
        status: "unresolved",
        reason:
          missingSignals[0]?.clarificationReason ||
          "Missing decision identified — clarification question generated.",
      };
    }

    return {
      category: def.id,
      label: def.label,
      status: "unresolved",
      reason: "No verified client commitment stated yet.",
    };
  });

  return computeReadinessScore(states);
}

/** Backwards-compatible aliases across development phases. */
export const buildPhase4Readiness = buildPhase5Readiness;
export const buildPhase6Readiness = buildPhase5Readiness;
