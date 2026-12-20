// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/analyze/route";
import { MAX_CLIENT_REQUEST_CHARS } from "@/lib/security/config";

const originalApiKey = process.env.GEMINI_API_KEY;
const originalModel = process.env.GEMINI_MODEL;

afterEach(() => {
  if (originalApiKey === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = originalApiKey;
  }

  if (originalModel === undefined) {
    delete process.env.GEMINI_MODEL;
  } else {
    process.env.GEMINI_MODEL = originalModel;
  }
});

describe("POST /api/analyze (Phase 1 validation & honest 501)", () => {
  it("returns HTTP 400 for malformed JSON", async () => {
    const request = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad-json",
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("INVALID_INPUT");
  });

  it("returns HTTP 400 EMPTY_INPUT for blank requestText", async () => {
    const request = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestText: "   " }),
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("EMPTY_INPUT");
  });

  it("returns HTTP 413 INPUT_TOO_LONG when exceeding max characters", async () => {
    const request = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requestText: "x".repeat(MAX_CLIENT_REQUEST_CHARS + 5),
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(413);
    const body = await response.json();
    expect(body.error.code).toBe("INPUT_TOO_LONG");
  });

  it("returns explicitly labelled HTTP 501 for valid requests without leaking secrets", async () => {
    process.env.GEMINI_API_KEY = "super-secret-test-key-never-expose";
    process.env.GEMINI_MODEL = "gemini-2.5-flash";

    const request = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requestText:
          "We need a five-page website with a contact form and ₹25,000 budget.",
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(501);
    const rawText = await response.text();
    expect(rawText).not.toContain("super-secret-test-key-never-expose");

    const body = JSON.parse(rawText);
    expect(body.error.code).toBe("NOT_IMPLEMENTED");
    expect(body.meta.processingMode).toBe("unimplemented");
    expect(body.meta.aiConfigured).toBe(true);
    expect(body.meta.configuredModel).toBe("gemini-2.5-flash");
  });
});
