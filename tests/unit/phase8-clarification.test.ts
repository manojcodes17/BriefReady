import { beforeEach, describe, expect, it } from "vitest";
import { mapGeminiExtractionToAnalysisResult } from "@/lib/ai";
import { buildPrioritizedClarificationQuestions } from "@/lib/classification";
import { formatAllOutputsText } from "@/lib/generators/text-export";
import { useBriefStore } from "@/store/brief-store";
import type { RawGeminiExtraction } from "@/types/brief";

describe("Phase 8 clarification workflow — prioritization, deduplication, and client message builder", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    useBriefStore.getState().clearWorkspace();
  });

  it("maps security, urgency, performance, cost, and cosmetic ambiguities to appropriate priorities and distinct topic buckets", () => {
    const rawText =
      "We need a modern, user-friendly website that is fast and secure and delivered ASAP for our clinic.";

    const extraction: RawGeminiExtraction = {
      projectCategory: "Business website",
      summaryNotice: "Vague website request with urgency and security wording.",
      candidateRequirements: [],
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

    expect(result.questions.length).toBeLessThanOrEqual(7);

    const securityQuestion = result.questions.find((q) =>
      /security\s+controls?/i.test(q.question)
    );
    const asapQuestion = result.questions.find((q) =>
      /target\s+calendar\s+date/i.test(q.question)
    );
    const performanceQuestion = result.questions.find((q) =>
      /performance\s+targets|core\s+web\s+vitals/i.test(q.question)
    );
    const hostingQuestion = result.questions.find((q) =>
      /domain\s+and\s+hosting\s+account/i.test(q.question)
    );

    expect(securityQuestion?.priority).toBe("high");
    expect(securityQuestion?.impactArea).toBe("security");
    expect(asapQuestion?.priority).toBe("high");
    expect(asapQuestion?.impactArea).toBe("timeline");
    expect(performanceQuestion?.priority).toBe("medium");
    expect(performanceQuestion?.impactArea).toBe("feasibility");
    expect(hostingQuestion?.priority).toBe("medium");
    expect(hostingQuestion?.question).toContain("deployment and admin access");
    expect(hostingQuestion?.question).toContain("ongoing maintenance");
  });

  it("deduplicates conflated AI 'fast and secure' questions against security while keeping single-topic performance benchmarks and Section 4.14 hosting coverage", () => {
    const rawText =
      "We need a fast and secure portal with customer login delivered ASAP.";

    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      {
        projectCategory: "Web application",
        summaryNotice: "Portal request.",
        candidateRequirements: [],
        conditionalRequirements: [],
        explicitExclusions: [],
        ambiguousWording: [],
        missingDecisions: [],
        potentialContradictions: [],
        clarificationQuestions: [
          {
            priority: "high",
            impactArea: "security",
            category: "non_functional",
            question:
              "What specific security standards, compliance requirements, or authentication measures are expected?",
            rationale: "Defines security baseline.",
          },
          {
            priority: "medium",
            impactArea: "scope",
            category: "non_functional",
            question:
              "What specific performance metrics and security requirements define 'fast' and 'secure'?",
            rationale: "Conflated fast and secure prompt.",
          },
          {
            priority: "medium",
            impactArea: "cost",
            category: "hosting_deployment",
            question: "What are your preferred hosting and deployment platforms?",
            rationale: "Narrow platform-only hosting prompt.",
          },
          {
            priority: "high",
            impactArea: "timeline",
            category: "deadline",
            question: "What is the exact target delivery date replacing 'ASAP'?",
            rationale: "Replaces ASAP ambiguity.",
          },
          {
            priority: "high",
            impactArea: "timeline",
            category: "deadline",
            question:
              "What exact calendar date or target timeframe is required for final delivery?",
            rationale: "Duplicate calendar date phrasing.",
          },
        ],
      },
      "gemini-3.5-flash-lite"
    );

    const securityQuestions = result.questions.filter((q) =>
      /\bsecurity\b/i.test(q.question)
    );
    const performanceQuestions = result.questions.filter((q) =>
      /\bperformance\b/i.test(q.question)
    );
    const hostingQuestions = result.questions.filter((q) =>
      q.category === "hosting_deployment"
    );
    const deadlineQuestions = result.questions.filter(
      (q) => q.category === "deadline"
    );

    expect(securityQuestions).toHaveLength(1);
    expect(performanceQuestions).toHaveLength(1);
    expect(hostingQuestions).toHaveLength(1);
    expect(deadlineQuestions).toHaveLength(1);
    expect(hostingQuestions[0]?.question).toContain("domain and hosting account");
    expect(hostingQuestions[0]?.question).toContain("ongoing maintenance");
  });

  it("assigns accurate cost/timeline impact areas to budget and deadline contradictions without creating duplicate budget/deadline prompts", () => {
    const rawText =
      "Build a web application with user accounts. Our budget is ₹25,000 for this project. Actually our max budget is ₹60,000. The website must be completed within three days. The final delivery deadline is next month.";

    const extraction: RawGeminiExtraction = {
      projectCategory: "Web application",
      summaryNotice: "App with conflicting budget and timeline commitments.",
      candidateRequirements: [
        {
          category: "budget",
          title: "Budget",
          description: "Budget is ₹25,000.",
          proposedStatus: "confirmed",
          supportingQuotes: ["Budget is ₹25,000"],
        },
        {
          category: "deadline",
          title: "Deadline",
          description: "Complete within three days.",
          proposedStatus: "confirmed",
          supportingQuotes: ["Complete within three days"],
        },
      ],
      conditionalRequirements: [],
      explicitExclusions: [],
      ambiguousWording: [],
      missingDecisions: [],
      potentialContradictions: [],
      clarificationQuestions: [
        {
          priority: "high",
          impactArea: "cost",
          category: "budget",
          question: "What budget range is allocated for this project?",
          rationale: "Redundant generic budget prompt.",
        },
      ],
    };

    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      extraction,
      "gemini-3.5-flash-lite"
    );

    const budgetQuestions = result.questions.filter((q) =>
      /budget/i.test(`${q.question} ${q.category}`)
    );
    const conflictQuestions = result.questions.filter(
      (q) =>
        q.question.includes("mentions two budget figures") ||
        q.question.includes("final delivery")
    );

    expect(conflictQuestions).toHaveLength(2);
    expect(conflictQuestions[0]?.question).not.toContain("Potential conflict:");
    expect(conflictQuestions[1]?.question).not.toContain("Potential conflict:");
    expect(
      conflictQuestions.find((q) => q.category === "budget")?.impactArea
    ).toBe("cost");
    expect(
      conflictQuestions.find((q) => q.category === "deadline")?.impactArea
    ).toBe("timeline");
    expect(budgetQuestions).toHaveLength(1);
  });

  it("does not invent questions on already-settled single-value categories or inject technical bloat into non-project greetings", () => {
    const settledRawText = [
      "Build a three-page Business website (Home, Services, Contact) hosted on our Vercel account with our domain example.com.",
      "Client will provide all text copywriting and images ready before kickoff.",
      "Fixed budget is ₹40,000 and delivery deadline is 15 February 2027.",
      "Include 2 revision rounds, follow brand style guide in Figma, and pass mobile/desktop acceptance criteria check before final sign-off.",
    ].join(" ");

    const settledExtraction: RawGeminiExtraction = {
      projectCategory: "Business website",
      summaryNotice: "Well-specified website scope.",
      candidateRequirements: [
        {
          category: "budget",
          title: "Budget ₹40,000",
          description: "Budget is ₹40,000.",
          proposedStatus: "confirmed",
          supportingQuotes: ["Fixed budget is ₹40,000"],
        },
        {
          category: "deadline",
          title: "Launch 15 February 2027",
          description: "Delivery by 15 February 2027.",
          proposedStatus: "confirmed",
          supportingQuotes: ["delivery deadline is 15 February 2027"],
        },
        {
          category: "hosting_deployment",
          title: "Client Vercel hosting",
          description: "Hosted on client Vercel account with example.com domain.",
          proposedStatus: "confirmed",
          supportingQuotes: ["hosted on our Vercel account with our domain example.com"],
        },
      ],
      conditionalRequirements: [],
      explicitExclusions: [],
      ambiguousWording: [],
      missingDecisions: [],
      potentialContradictions: [],
      clarificationQuestions: [
        {
          priority: "high",
          impactArea: "cost",
          category: "budget",
          question: "What is your maximum budget ceiling?",
          rationale: "Redundant AI question despite settled budget.",
        },
        {
          priority: "medium",
          impactArea: "client_responsibility",
          category: "hosting_deployment",
          question: "Who will host this site?",
          rationale: "Redundant AI question despite settled Vercel hosting.",
        },
      ],
    };

    const settledResult = mapGeminiExtractionToAnalysisResult(
      settledRawText,
      settledExtraction,
      "gemini-3.5-flash-lite"
    );

    expect(
      settledResult.questions.some((q) =>
        /maximum budget ceiling|who will host/i.test(q.question)
      )
    ).toBe(false);

    const nonProject = buildPrioritizedClarificationQuestions(
      [
        {
          priority: "medium",
          impactArea: "feasibility",
          category: "hosting_deployment",
          question: "Do you prefer AWS or Vercel?",
          rationale: "Should not trigger on greeting.",
        },
      ],
      [
        {
          id: "req-obj",
          category: "objective",
          title: "Clarify: Project scope and software objective?",
          description: "Open clarification question — No project scope provided.",
          status: "missing",
          sourceType: "ai_suggested",
          humanReviewStatus: "pending_review",
          clarificationReason: "Ask what product they want to build.",
        },
      ],
      [],
      [],
      "Non-project or unclear message"
    );

    expect(nonProject.questions).toHaveLength(1);
    expect(nonProject.questions[0]?.category).toBe("objective");
  });

  it("manages client clarification message selection, manual editing, rebuilding, resetting, and export cleanly in memory", () => {
    const rawText = "We need a five-page website ASAP.";
    const result = mapGeminiExtractionToAnalysisResult(
      rawText,
      {
        projectCategory: "Business website",
        summaryNotice: "Minimal 5-page website request.",
        candidateRequirements: [
          {
            category: "pages_screens",
            title: "Five pages",
            description: "Five-page marketing site.",
            proposedStatus: "confirmed",
            supportingQuotes: ["five-page website"],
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

    useBriefStore.getState().setAnalysisSuccess(result);
    const initial = useBriefStore.getState();

    expect(initial.clientMessageDraft).toBe(result.clientMessage);
    expect(initial.includedQuestionIds).toEqual(
      result.questions.map((q) => q.id)
    );
    expect(initial.isClientMessageEdited).toBe(false);

    const firstId = result.questions[0]!.id;
    const firstQuestionText = result.questions[0]!.question;

    // Toggling off an item rebuilds draft message when unedited
    useBriefStore.getState().toggleQuestionInMessage(firstId);
    let current = useBriefStore.getState();
    expect(current.includedQuestionIds).not.toContain(firstId);
    expect(current.clientMessageDraft).not.toContain(firstQuestionText);
    expect(current.isClientMessageEdited).toBe(false);

    // Custom message edits persist and flow into formatAllOutputsText
    useBriefStore
      .getState()
      .updateClientMessage("Hello Priya, please confirm our Q1 launch target.");
    current = useBriefStore.getState();
    expect(current.isClientMessageEdited).toBe(true);

    const allOutputs = formatAllOutputsText(
      result,
      current.editedBrief!,
      current.checklistProgress,
      current.clientMessageDraft
    );
    expect(allOutputs).toContain("Hello Priya, please confirm our Q1 launch target.");

    // Sync from selected regenerates numbered message without including excluded question
    useBriefStore.getState().rebuildClientMessageFromSelected();
    current = useBriefStore.getState();
    expect(current.clientMessageDraft).toContain("Before finalizing scope");
    expect(current.clientMessageDraft).not.toContain(firstQuestionText);

    // Reset restores all questions and original generated client message
    useBriefStore.getState().resetClientMessage();
    current = useBriefStore.getState();
    expect(current.clientMessageDraft).toBe(result.clientMessage);
    expect(current.includedQuestionIds).toEqual(
      result.questions.map((q) => q.id)
    );
    expect(current.isClientMessageEdited).toBe(false);
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });
});
