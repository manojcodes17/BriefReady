import { describe, expect, it } from "vitest";
import { MAX_CLIENT_REQUEST_CHARS } from "@/lib/security/config";
import { validateAnalyzeRequestPayload } from "@/lib/validation/input";
import { REQUIRED_TEST_SCENARIOS } from "../fixtures/scenarios";

describe("validateAnalyzeRequestPayload", () => {
  it("rejects non-object payloads", () => {
    const nullResult = validateAnalyzeRequestPayload(null);
    expect(nullResult.ok).toBe(false);
    if (!nullResult.ok) {
      expect(nullResult.status).toBe(400);
      expect(nullResult.error.code).toBe("INVALID_INPUT");
    }

    const arrayResult = validateAnalyzeRequestPayload(["hello"]);
    expect(arrayResult.ok).toBe(false);
  });

  it("rejects empty or whitespace-only requestText", () => {
    const emptyResult = validateAnalyzeRequestPayload({ requestText: "" });
    expect(emptyResult.ok).toBe(false);
    if (!emptyResult.ok) {
      expect(emptyResult.status).toBe(400);
      expect(emptyResult.error.code).toBe("EMPTY_INPUT");
    }

    const spacesResult = validateAnalyzeRequestPayload({
      requestText: "   \n\t  ",
    });
    expect(spacesResult.ok).toBe(false);
    if (!spacesResult.ok) {
      expect(spacesResult.status).toBe(400);
      expect(spacesResult.error.code).toBe("EMPTY_INPUT");
    }
  });

  it("rejects overly short requestText below minimum length", () => {
    const shortResult = validateAnalyzeRequestPayload({ requestText: "Hi" });
    expect(shortResult.ok).toBe(false);
    if (!shortResult.ok) {
      expect(shortResult.status).toBe(400);
      expect(shortResult.error.code).toBe("INVALID_INPUT");
    }
  });

  it("rejects requestText exceeding the 8,000 character limit with HTTP 413", () => {
    const overLimit = "a".repeat(MAX_CLIENT_REQUEST_CHARS + 1);
    const result = validateAnalyzeRequestPayload({ requestText: overLimit });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(413);
      expect(result.error.code).toBe("INPUT_TOO_LONG");
    }
  });

  it("rejects unexpected extra fields on strict payload schema", () => {
    const result = validateAnalyzeRequestPayload({
      requestText: "We need a five-page portfolio website.",
      injectedRole: "admin",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(400);
      expect(result.error.code).toBe("INVALID_INPUT");
    }
  });

  it("preserves original client text verbatim for accurate offset mapping", () => {
    const raw = "  Line one.\nLine two with ₹25,000 budget.  ";
    const result = validateAnalyzeRequestPayload({ requestText: raw });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.requestText).toBe(raw);
    }
  });

  it("accepts all 10 mandatory test scenarios within length boundaries", () => {
    expect(REQUIRED_TEST_SCENARIOS).toHaveLength(10);
    for (const scenario of REQUIRED_TEST_SCENARIOS) {
      const result = validateAnalyzeRequestPayload({
        requestText: scenario.requestText,
      });
      expect(result.ok, `${scenario.id} should pass validation`).toBe(true);
    }
  });
});
