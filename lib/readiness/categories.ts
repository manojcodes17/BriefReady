import type {
  ReadinessCategoryId,
  ReadinessCategoryState,
  ReadinessScore,
} from "@/types/brief";

export interface ReadinessCategoryDefinition {
  id: ReadinessCategoryId;
  label: string;
  description: string;
}

export const READINESS_CATEGORIES: readonly ReadinessCategoryDefinition[] = [
  {
    id: "pages_screens",
    label: "Pages or screens",
    description: "Number and scope of primary views, pages, or user screens.",
  },
  {
    id: "functional_features",
    label: "Functional features",
    description: "Specific product capabilities and user workflows.",
  },
  {
    id: "content_ownership",
    label: "Content ownership",
    description: "Who supplies copy, photography, branding, and product data.",
  },
  {
    id: "deadline",
    label: "Deadline",
    description: "Explicit target launch or milestone dates without conflicts.",
  },
  {
    id: "budget",
    label: "Budget",
    description: "Agreed budget range or commercial ceiling.",
  },
  {
    id: "tech_platform_hosting",
    label: "Technology, platform and hosting",
    description: "Target stack, CMS/platform, domain, and hosting ownership.",
  },
  {
    id: "definition_of_done",
    label: "Definition of done and acceptance criteria",
    description: "Measurable sign-off conditions for completion.",
  },
  {
    id: "revisions",
    label: "Revisions",
    description: "Included revision rounds and change-request boundaries.",
  },
  {
    id: "design_style",
    label: "Design style",
    description: "Concrete visual direction, brand assets, or UI references.",
  },
] as const;

/**
 * Calculates readiness strictly from explicit category states.
 * Never invents confidence scores or percentages.
 */
export function computeReadinessScore(
  states: readonly ReadinessCategoryState[]
): ReadinessScore {
  const stateMap = new Map<ReadinessCategoryId, ReadinessCategoryState>();
  for (const state of states) {
    stateMap.set(state.category, state);
  }

  const normalizedCategories: ReadinessCategoryState[] = READINESS_CATEGORIES.map(
    (def) => {
      const existing = stateMap.get(def.id);
      if (existing) {
        return existing;
      }
      return {
        category: def.id,
        label: def.label,
        status: "unresolved",
        reason: "No confirmed decision recorded yet.",
      };
    }
  );

  const applicableCategories = normalizedCategories.filter(
    (item) => item.status !== "not_applicable"
  );
  const settledCount = applicableCategories.filter(
    (item) => item.status === "settled"
  ).length;
  const applicableTotal = applicableCategories.length;

  return {
    settledCount,
    applicableTotal,
    totalCategories: 9,
    summaryLabel: `${settledCount} of ${applicableTotal} decisions settled`,
    categories: normalizedCategories,
  };
}
