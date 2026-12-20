import type { ProjectContextInfo } from "@/lib/classification/project-context";
import { computeReadinessScore, READINESS_CATEGORIES } from "@/lib/readiness/categories";
import type {
  AmbiguityFlag,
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

/**
 * Integrates extracted Phase 4 signals with BriefReady's deterministic 9-category
 * readiness indicator. Unverified Phase 4 AI candidates never mark categories `settled`
 * ahead of Phase 5 evidence verification, while genuinely non-UI services adjust cleanly.
 */
export function buildPhase4Readiness(
  context: ProjectContextInfo,
  requirements: readonly Requirement[],
  ambiguities: readonly AmbiguityFlag[],
  contradictions: readonly ContradictionFlag[]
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
    const unclearSignals = matchingReqs.filter((r) => r.status === "unclear");
    const missingSignals = matchingReqs.filter((r) => r.status === "missing");

    if (def.id === "deadline" && contradictions.length > 0) {
      return {
        category: def.id,
        label: def.label,
        status: "unresolved",
        reason:
          "Potential timeline conflict detected between quoted statements — requires client confirmation.",
      };
    }

    if (
      def.id === "design_style" &&
      ambiguities.some((a) =>
        /modern|clean|simple|minimal|professional|similar/i.test(a.term)
      )
    ) {
      return {
        category: def.id,
        label: def.label,
        status: "unresolved",
        reason:
          "Subjective design expression flagged — request concrete visual references.",
      };
    }

    if (unclearSignals.length > 0 && missingSignals.length === 0) {
      return {
        category: def.id,
        label: def.label,
        status: "unresolved",
        reason: `${unclearSignals.length} client-quoted candidate(s) extracted — awaiting Phase 5 evidence verification and confirmation.`,
      };
    }

    if (unclearSignals.length > 0 && missingSignals.length > 0) {
      return {
        category: def.id,
        label: def.label,
        status: "unresolved",
        reason: `Candidate scope partially stated alongside ${missingSignals.length} open decision(s).`,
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
