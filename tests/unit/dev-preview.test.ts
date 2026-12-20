import { describe, expect, it } from "vitest";
import {
  createDevPreviewFixture,
  SAMPLE_REQUEST_PRESETS,
} from "@/lib/fixtures/dev-preview";
import { validateAnalyzeRequestPayload } from "@/lib/validation/input";
import { AnalysisResultSchema } from "@/lib/validation/schemas";

describe("Phase 2 development preview fixture & sample presets", () => {
  it("validates createDevPreviewFixture against AnalysisResultSchema", () => {
    const fixture = createDevPreviewFixture();
    const parsed = AnalysisResultSchema.safeParse(fixture);
    expect(parsed.success).toBe(true);
  });

  it("anchors every confirmed and unclear quote to exact character offsets in rawText", () => {
    const fixture = createDevPreviewFixture();
    const raw = fixture.request.rawText;

    for (const req of fixture.requirements) {
      if (req.status === "missing") {
        expect("evidence" in req && req.evidence !== undefined).toBe(false);
        continue;
      }

      expect(req.evidence.length).toBeGreaterThan(0);
      for (const quote of req.evidence) {
        expect(raw.slice(quote.startOffset, quote.endOffset)).toBe(
          quote.quote
        );
      }
    }
  });

  it("generates deliverables strictly from confirmed requirements", () => {
    const fixture = createDevPreviewFixture();
    const confirmedIds = new Set(
      fixture.requirements
        .filter((req) => req.status === "confirmed")
        .map((req) => req.id)
    );

    expect(fixture.deliverables.length).toBeGreaterThan(0);
    for (const deliverable of fixture.deliverables) {
      expect(confirmedIds.has(deliverable.supportingRequirementId)).toBe(true);
    }
  });

  it("ensures all sample request presets pass payload validation", () => {
    expect(SAMPLE_REQUEST_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const preset of SAMPLE_REQUEST_PRESETS) {
      const validation = validateAnalyzeRequestPayload({
        requestText: preset.requestText,
      });
      expect(validation.ok).toBe(true);
    }
  });
});
