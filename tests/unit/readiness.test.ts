import { describe, expect, it } from "vitest";
import {
  computeReadinessScore,
  READINESS_CATEGORIES,
} from "@/lib/readiness/categories";

describe("computeReadinessScore", () => {
  it("tracks all 9 mandatory brief readiness categories", () => {
    expect(READINESS_CATEGORIES).toHaveLength(9);
  });

  it("computes settled decisions deterministically across 9 categories", () => {
    const result = computeReadinessScore([
      {
        category: "pages_screens",
        label: "Pages or screens",
        status: "settled",
        reason: "Five pages explicitly specified.",
      },
      {
        category: "functional_features",
        label: "Functional features",
        status: "settled",
        reason: "Contact form specified.",
      },
      {
        category: "deadline",
        label: "Deadline",
        status: "settled",
        reason: "15 January 2027 confirmed.",
      },
      {
        category: "budget",
        label: "Budget",
        status: "settled",
        reason: "₹25,000 confirmed.",
      },
      {
        category: "content_ownership",
        label: "Content ownership",
        status: "settled",
        reason: "Client will provide text and images.",
      },
      {
        category: "design_style",
        label: "Design style",
        status: "settled",
        reason: "Brand style guide linked.",
      },
    ]);

    expect(result.settledCount).toBe(6);
    expect(result.applicableTotal).toBe(9);
    expect(result.totalCategories).toBe(9);
    expect(result.summaryLabel).toBe("6 of 9 decisions settled");
  });

  it("adjusts denominator explicitly when a category is genuinely not applicable", () => {
    const result = computeReadinessScore([
      {
        category: "pages_screens",
        label: "Pages or screens",
        status: "settled",
        reason: "Three API endpoints defined.",
      },
      {
        category: "design_style",
        label: "Design style",
        status: "not_applicable",
        reason: "Headless backend service with no UI.",
      },
    ]);

    expect(result.settledCount).toBe(1);
    expect(result.applicableTotal).toBe(8);
    expect(result.summaryLabel).toBe("1 of 8 decisions settled");
  });
});
