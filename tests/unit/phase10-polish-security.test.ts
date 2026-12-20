// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import nextConfig from "@/next.config";
import { POST } from "@/app/api/analyze/route";
import { mapGeminiExtractionToAnalysisResult } from "@/lib/ai";
import {
  formatAllOutputsText,
  formatDeliverablesChecklistText,
  formatProjectBriefText,
} from "@/lib/generators/text-export";
import {
  checkAnalyzeRateLimit,
  resetAnalyzeRateLimitStore,
} from "@/lib/security/rate-limit";
import { useBriefStore } from "@/store/brief-store";
import type { RawGeminiExtraction } from "@/types/brief";

const originalMaxRate = process.env.BRIEFREADY_RATE_LIMIT_MAX_REQUESTS;
const originalRateWindow = process.env.BRIEFREADY_RATE_LIMIT_WINDOW_MS;
const originalApiKey = process.env.GEMINI_API_KEY;

describe("Phase 10 security hardening, copy distinctions, and professional wording", () => {
  beforeEach(() => {
    resetAnalyzeRateLimitStore();
    useBriefStore.getState().clearWorkspace();
  });

  afterEach(() => {
    resetAnalyzeRateLimitStore();
    if (originalMaxRate === undefined) {
      delete process.env.BRIEFREADY_RATE_LIMIT_MAX_REQUESTS;
    } else {
      process.env.BRIEFREADY_RATE_LIMIT_MAX_REQUESTS = originalMaxRate;
    }
    if (originalRateWindow === undefined) {
      delete process.env.BRIEFREADY_RATE_LIMIT_WINDOW_MS;
    } else {
      process.env.BRIEFREADY_RATE_LIMIT_WINDOW_MS = originalRateWindow;
    }
    if (originalApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalApiKey;
    }
  });

  it("enforces bounded per-instance burst rate limits, raw byte bounds, no-store headers, and Next.js HTTP security headers", async () => {
    const decision1 = checkAnalyzeRateLimit("203.0.113.10", 2, 60_000, 1000);
    const decision2 = checkAnalyzeRateLimit("203.0.113.10", 2, 60_000, 1500);
    const decisionBlocked = checkAnalyzeRateLimit("203.0.113.10", 2, 60_000, 2000);

    expect(decision1.allowed).toBe(true);
    expect(decision1.remaining).toBe(1);
    expect(decision2.allowed).toBe(true);
    expect(decision2.remaining).toBe(0);
    expect(decisionBlocked.allowed).toBe(false);
    expect(decisionBlocked.retryAfterSeconds).toBeGreaterThanOrEqual(59);

    process.env.BRIEFREADY_RATE_LIMIT_MAX_REQUESTS = "2";
    process.env.BRIEFREADY_RATE_LIMIT_WINDOW_MS = "60000";
    delete process.env.GEMINI_API_KEY;

    const makeReq = (body: string) =>
      new Request("http://localhost/api/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.77",
        },
        body,
      });

    const first = await POST(makeReq(JSON.stringify({ requestText: "   " })));
    expect(first.headers.get("cache-control")).toBe("no-store, max-age=0");
    expect(first.headers.get("x-ratelimit-limit")).toBe("2");

    await POST(makeReq(JSON.stringify({ requestText: "   " })));

    const limited = await POST(makeReq(JSON.stringify({ requestText: "   " })));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
    const limitedJson = await limited.json();
    expect(limitedJson.error.code).toBe("RATE_LIMITED");

    const huge = await POST(
      new Request("http://localhost/api/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.88",
        },
        body: JSON.stringify({ requestText: "a".repeat(70_000) }),
      })
    );
    expect(huge.status).toBe(413);
    const hugeJson = await huge.json();
    expect(hugeJson.error.code).toBe("INPUT_TOO_LONG");

    const headerRules = await nextConfig.headers?.();
    const rootHeaders = headerRules?.[0]?.headers ?? [];
    const headerKeys = rootHeaders.map((h) => h.key.toLowerCase());
    expect(headerKeys).toContain("x-content-type-options");
    expect(headerKeys).toContain("x-frame-options");
    expect(headerKeys).toContain("referrer-policy");
    expect(headerKeys).toContain("permissions-policy");
    expect(headerKeys).toContain("content-security-policy");
  });

  it("separates user-edited requirements from confirmed requirements and preserves deliverable-retention explanations in copied outputs", () => {
    const rawText =
      "We need customer login and order tracking. Our budget is ₹50,000 and delivery is 10 February 2027.";
    const extraction: RawGeminiExtraction = {
      projectCategory: "Web application",
      summaryNotice: "Portal build.",
      candidateRequirements: [
        {
          category: "functional",
          title: "Customer login and order tracking",
          description: "Provide customer login and order tracking.",
          proposedStatus: "confirmed",
          supportingQuotes: ["customer login and order tracking"],
        },
        {
          category: "budget",
          title: "Budget ₹50,000",
          description: "Budget is ₹50,000.",
          proposedStatus: "confirmed",
          supportingQuotes: ["Our budget is ₹50,000"],
        },
      ],
      conditionalRequirements: [],
      explicitExclusions: [],
      ambiguousWording: [],
      missingDecisions: [],
      potentialContradictions: [],
      clarificationQuestions: [],
    };

    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      extraction,
      "gemini-3.5-flash-lite"
    );

    useBriefStore.getState().setAnalysisSuccess(result);
    const loginItem = useBriefStore.getState().editedBrief!.confirmedRequirements[0]!;
    useBriefStore
      .getState()
      .updateBriefListItem(
        "confirmedRequirements",
        loginItem.id,
        "Customer login with biometric WebAuthn",
        "Check security effort"
      );

    const editedBrief = useBriefStore.getState().editedBrief!;
    const exportedBrief = formatProjectBriefText(editedBrief);

    const confirmedSectionSlice = exportedBrief
      .split("## Confirmed Requirements")[1]
      ?.split("## ")[0];
    expect(confirmedSectionSlice).toContain("Order tracking");
    expect(confirmedSectionSlice).not.toContain("Customer login with biometric WebAuthn");

    expect(exportedBrief).toContain(
      "## User-Edited Requirements (Awaiting Client Approval — Not Client-Confirmed)"
    );
    expect(exportedBrief).toContain(
      "Customer login with biometric WebAuthn [user edited] (Check security effort) — Awaiting client approval"
    );
    expect(exportedBrief).toContain("Original verified wording:");

    const checklistExport = formatDeliverablesChecklistText(
      result.deliverables,
      useBriefStore.getState().checklistProgress,
      true
    );
    expect(checklistExport).toContain(
      "Deliverables retain original verified client-stated commitments while user-edited requirement versions remain under Pending Client Approval"
    );

    const allExport = formatAllOutputsText(
      result,
      editedBrief,
      useBriefStore.getState().checklistProgress
    );
    expect(allExport).toContain(
      "## User-Edited Requirements (Awaiting Client Approval — Not Client-Confirmed)"
    );
    expect(allExport).toContain(
      "Deliverables retain original verified client-stated commitments"
    );
  });

  it("replaces internal engineering phase jargon with clear user-facing copy across warnings, evidence metadata, and fallback overviews", () => {
    const rawText = "We need a website with customer login.";
    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      {
        projectCategory: "Business website",
        summaryNotice: "Business site.",
        candidateRequirements: [
          {
            category: "functional",
            title: "Customer login",
            description: "Customer authentication feature.",
            proposedStatus: "confirmed",
            supportingQuotes: ["customer login"],
          },
        ],
        conditionalRequirements: [],
        explicitExclusions: [],
        ambiguousWording: [],
        missingDecisions: [],
        potentialContradictions: [],
        clarificationQuestions: [],
      },
      "gemini-3.5-flash-lite"
    );

    expect(result.warnings.join(" ")).not.toMatch(/Phase \d/i);
    expect(result.warnings.join(" ")).not.toMatch(/deterministic verification/i);
    expect(result.warnings[0]).toContain("Verification summary");

    for (const req of result.requirements) {
      if (req.status !== "missing") {
        expect(req.verification.reason ?? "").not.toMatch(
          /Phase \d|deterministic/i
        );
        expect(req.verification.semanticNote ?? "").not.toMatch(
          /Phase \d|deterministic/i
        );
      }
    }

    const emptyResult = mapGeminiExtractionToAnalysisResult(
      "Hello, how are you?",
      {
        projectCategory: "Non-project or unclear message",
        summaryNotice: "Greeting only.",
        candidateRequirements: [],
        conditionalRequirements: [],
        explicitExclusions: [],
        ambiguousWording: [],
        missingDecisions: [],
        potentialContradictions: [],
        clarificationQuestions: [],
      },
      "gemini-3.5-flash-lite"
    );

    expect(emptyResult.brief.overview.value).not.toMatch(
      /Phase \d|deterministic/i
    );
  });
});
