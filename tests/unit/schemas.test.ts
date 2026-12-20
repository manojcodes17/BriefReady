import { describe, expect, it } from "vitest";
import {
  EvidenceQuoteSchema,
  RequirementSchema,
} from "@/lib/validation/schemas";

describe("Requirement and Evidence Zod invariants", () => {
  it("validates a confirmed requirement with verified evidence offsets", () => {
    const parsed = RequirementSchema.safeParse({
      id: "req-1",
      category: "budget",
      title: "Fixed project budget",
      description: "Project budget is set to ₹25,000.",
      status: "confirmed",
      sourceType: "client_stated",
      humanReviewStatus: "pending_review",
      evidence: [
        {
          quote: "Our budget is ₹25,000",
          startOffset: 48,
          endOffset: 69,
          matchType: "exact",
          occurrenceIndex: 0,
        },
      ],
      verification: {
        status: "verified",
        checkedAt: "2026-12-20T10:00:00.000Z",
      },
    });

    expect(parsed.success).toBe(true);
  });

  it("rejects confirmed requirements without supporting evidence", () => {
    const parsed = RequirementSchema.safeParse({
      id: "req-2",
      category: "functional",
      title: "Online checkout",
      description: "Online card checkout.",
      status: "confirmed",
      sourceType: "client_stated",
      humanReviewStatus: "pending_review",
      evidence: [],
      verification: {
        status: "verified",
        checkedAt: "2026-12-20T10:00:00.000Z",
      },
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects missing requirements that attempt to include fabricated evidence", () => {
    const parsed = RequirementSchema.safeParse({
      id: "req-3",
      category: "hosting_deployment",
      title: "Hosting account ownership",
      description: "Hosting ownership is not specified.",
      status: "missing",
      sourceType: "ai_suggested",
      humanReviewStatus: "pending_review",
      clarificationReason: "Need to know who pays for and owns hosting.",
      evidence: [
        {
          quote: "Deploy to cloud",
          startOffset: 0,
          endOffset: 15,
          matchType: "exact",
          occurrenceIndex: 0,
        },
      ],
    });

    expect(parsed.success).toBe(false);
  });

  it("enforces endOffset > startOffset on EvidenceQuoteSchema", () => {
    const invalidQuote = EvidenceQuoteSchema.safeParse({
      quote: "ASAP",
      startOffset: 10,
      endOffset: 10,
      matchType: "exact",
      occurrenceIndex: 0,
    });

    expect(invalidQuote.success).toBe(false);
  });
});
