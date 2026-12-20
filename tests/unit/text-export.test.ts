import { describe, expect, it } from "vitest";
import { createDevPreviewFixture } from "@/lib/fixtures/dev-preview";
import {
  formatAllOutputsText,
  formatClarificationQuestionsText,
  formatDeliverablesChecklistText,
  formatProjectBriefText,
} from "@/lib/generators/text-export";

describe("deterministic clipboard export formatting", () => {
  it("formats project brief sections and reflects edits accurately", () => {
    const fixture = createDevPreviewFixture();
    const text = formatProjectBriefText(fixture.brief);

    expect(text).toContain("Draft — Requires Human Review");
    expect(text).toContain("## Project Overview");
    expect(text).toContain("## Scope of Work — Confirmed Scope");
    expect(text).toContain("To be confirmed.");
  });

  it("formats deliverables checklist with user completion marks", () => {
    const fixture = createDevPreviewFixture();
    const firstId = fixture.deliverables[0]?.id ?? "";
    const text = formatDeliverablesChecklistText(fixture.deliverables, {
      [firstId]: true,
    });

    expect(text).toContain("- [x]");
    expect(text).toContain("- [ ]");
  });

  it("formats prioritized clarification questions and combined output", () => {
    const fixture = createDevPreviewFixture();
    const questionsText = formatClarificationQuestionsText(fixture);
    const allText = formatAllOutputsText(fixture, fixture.brief, {});

    expect(questionsText).toContain("High — Blocks Work");
    expect(questionsText).toContain("Medium — Affects Price");
    expect(allText).toContain("# Client Clarification Message");
    expect(allText).toContain("# Confirmed Deliverables Checklist");
  });
});
