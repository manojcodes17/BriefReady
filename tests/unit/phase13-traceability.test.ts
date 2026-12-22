import { beforeEach, describe, expect, it } from "vitest";
import { verifyCandidateSemantics } from "@/lib/evidence/semantics";
import { createDevPreviewFixture } from "@/lib/fixtures/dev-preview";
import { formatTraceabilitySummaryText } from "@/lib/generators/text-export";
import { computeReadinessScore } from "@/lib/readiness/categories";
import { HUMAN_REVIEW_NOTICE } from "@/lib/security/config";
import {
  allocateNextRequirementCode,
  allocateRequirementCodes,
  buildBriefExportDocument,
  buildTraceabilityMatrix,
  formatRequirementCode,
  isValidatedQuestionLink,
  isVerifiedMeasurableAcceptanceRequirement,
  matchAcceptanceCriteriaToItem,
} from "@/lib/traceability";
import { useBriefStore } from "@/store/brief-store";
import type {
  AnalysisResult,
  BriefListItem,
  BriefSectionContent,
  ConfirmedRequirement,
  EvidenceQuote,
  Requirement,
  SourceType,
} from "@/types/brief";

function makeQuote(source: string, needle: string): EvidenceQuote {
  const startOffset = source.indexOf(needle);
  if (startOffset === -1) {
    throw new Error(`Quote not found in source: ${needle}`);
  }
  return {
    quote: needle,
    startOffset,
    endOffset: startOffset + needle.length,
    matchType: "exact",
    occurrenceIndex: 0,
  };
}

function makeSection(
  value: string,
  sourceType: SourceType = "client_stated",
  linkedRequirementIds: string[] = []
): BriefSectionContent {
  return {
    value,
    originalGeneratedValue: value,
    sourceType,
    isEdited: false,
    linkedRequirementIds,
  };
}

function makeListItem(
  id: string,
  text: string,
  sourceType: SourceType = "client_stated",
  linkedRequirementIds: string[] = [],
  note?: string
): BriefListItem {
  return {
    id,
    text,
    originalGeneratedText: text,
    sourceType,
    isEdited: false,
    linkedRequirementIds,
    ...(note ? { note } : {}),
  };
}

function createRichTraceabilityScenario(): AnalysisResult {
  const checkedAt = "2026-12-22T05:00:00.000Z";
  const rawText = [
    "Build a five-page clinic website with online appointment booking and patient FAQ.",
    "Appointment booking must send instant confirmation emails to patients.",
    "Total fixed budget is ₹60,000.",
    "First release excludes insurance claim processing.",
    "If budget permits later, we may add a patient mobile app.",
    "Launch deadline is 10 February 2027, though management also asked to finish by 25 January 2027.",
    "Acceptance criterion: Appointment booking must pass mobile Lighthouse accessibility >= 95.",
  ].join("\n");

  const bookingQuote = makeQuote(rawText, "online appointment booking");
  const emailQuote = makeQuote(
    rawText,
    "Appointment booking must send instant confirmation emails to patients."
  );
  const pagesQuote = makeQuote(rawText, "five-page clinic website");
  const budgetQuote = makeQuote(rawText, "Total fixed budget is ₹60,000.");
  const exclusionQuote = makeQuote(
    rawText,
    "First release excludes insurance claim processing."
  );
  const conditionalQuote = makeQuote(
    rawText,
    "If budget permits later, we may add a patient mobile app."
  );
  const deadlineQ1 = makeQuote(rawText, "10 February 2027");
  const deadlineQ2 = makeQuote(rawText, "finish by 25 January 2027");
  const accQuote = makeQuote(
    rawText,
    "Appointment booking must pass mobile Lighthouse accessibility >= 95."
  );

  const readiness = computeReadinessScore([
    {
      category: "pages_screens",
      label: "Pages or screens",
      status: "unresolved",
      reason: "Count is known (5 pages) but page names remain unspecified.",
    },
    {
      category: "functional_features",
      label: "Functional features",
      status: "settled",
      reason: "Appointment booking and email confirmations are confirmed.",
    },
    {
      category: "content_ownership",
      label: "Content ownership",
      status: "unresolved",
      reason: "FAQ copy and doctor photos provider is unspecified.",
    },
    {
      category: "deadline",
      label: "Deadline",
      status: "unresolved",
      reason: "Two conflicting final launch dates exist.",
    },
    {
      category: "budget",
      label: "Budget",
      status: "settled",
      reason: "Fixed budget ₹60,000 stated.",
    },
    {
      category: "tech_platform_hosting",
      label: "Technology, platform and hosting",
      status: "unresolved",
      reason: "Hosting provider unspecified.",
    },
    {
      category: "definition_of_done",
      label: "Definition of done and acceptance criteria",
      status: "settled",
      reason: "Explicit accessibility criterion >= 95 stated for booking flows.",
    },
    {
      category: "revisions",
      label: "Revisions",
      status: "unresolved",
      reason: "Revision rounds omitted.",
    },
    {
      category: "design_style",
      label: "Design style",
      status: "unresolved",
      reason: "Visual style preferences omitted.",
    },
  ]);

  return {
    analysisId: "scenario-traceability-rich",
    createdAt: checkedAt,
    processingMode: "gemini",
    projectType: "Business website",
    request: {
      rawText,
      submittedAt: checkedAt,
      characterCount: rawText.length,
    },
    requirements: [
      {
        id: "req-booking",
        category: "functional",
        title: "Online appointment booking with instant confirmation emails",
        description:
          "Patients can schedule appointments online and receive automated confirmation emails.",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [bookingQuote, emailQuote],
        verification: { status: "verified", checkedAt },
      },
      {
        id: "req-pages",
        category: "pages_screens",
        title: "Five-page clinic website structure",
        description: "Website consists of five pages with exact page titles pending.",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [pagesQuote],
        verification: { status: "verified", checkedAt },
      },
      {
        id: "req-budget",
        category: "budget",
        title: "Fixed total budget ₹60,000",
        description: "Total project budget capped at ₹60,000.",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [budgetQuote],
        verification: { status: "verified", checkedAt },
      },
      {
        id: "req-exclusion",
        category: "functional",
        title: "Explicit exclusion: Insurance claim processing",
        description:
          "Insurance claim processing is excluded from the first release.",
        status: "unclear",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        clarificationReason:
          "Confirm first-release boundary excludes insurance workflows.",
        evidence: [exclusionQuote],
        verification: { status: "verified", checkedAt },
      },
      {
        id: "req-conditional-app",
        category: "functional",
        title: "Conditional: Patient mobile app",
        description: "Patient mobile app depends on remaining budget later.",
        status: "unclear",
        sourceType: "ai_suggested",
        humanReviewStatus: "pending_review",
        clarificationReason:
          "Conditional feature remains outside confirmed deliverables unless approved.",
        evidence: [conditionalQuote],
        verification: { status: "verified", checkedAt },
      },
      {
        id: "req-deadline",
        category: "deadline",
        title: "Conflicting final launch deadline",
        description: "Requests cite both 25 January 2027 and 10 February 2027.",
        status: "unclear",
        sourceType: "client_stated",
        humanReviewStatus: "flagged",
        clarificationReason: "Resolve exact final launch date.",
        evidence: [deadlineQ1, deadlineQ2],
        verification: { status: "verified", checkedAt },
      },
      {
        id: "req-acc-booking",
        category: "acceptance_criteria",
        title: "Mobile Lighthouse accessibility >= 95 for appointment booking",
        description:
          "Appointment booking must pass mobile Lighthouse accessibility >= 95.",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [accQuote],
        verification: { status: "verified", checkedAt },
      },
      {
        id: "req-missing-hosting",
        category: "hosting_deployment",
        title: "Hosting and domain ownership not specified",
        description: "Hosting environment and domain credentials were not stated.",
        status: "missing",
        sourceType: "ai_suggested",
        humanReviewStatus: "flagged",
        clarificationReason: "Specify hosting account and domain registrar.",
      },
    ],
    ambiguities: [],
    contradictions: [
      {
        id: "contra-deadline",
        summary: "Conflicting launch deadlines: 25 January 2027 vs 10 February 2027.",
        explanation: "Client mentioned two distinct launch dates in the same request.",
        statements: [
          { requirementId: "req-deadline", evidence: deadlineQ1 },
          { requirementId: "req-deadline", evidence: deadlineQ2 },
        ],
      },
    ],
    questions: [
      {
        id: "q-pages-names",
        priority: "medium",
        category: "pages_screens",
        question: "Which five page titles should be included in the clinic website?",
        rationale: "Five pages are requested, but individual page names were omitted.",
        impactArea: "scope",
        relatedRequirementIds: ["req-pages"],
      },
      {
        id: "q-deadline",
        priority: "high",
        category: "deadline",
        question: "Which final launch date applies: 25 January 2027 or 10 February 2027?",
        rationale: "Resolves conflicting launch deadlines before milestone planning.",
        impactArea: "timeline",
        relatedRequirementIds: ["req-deadline", "req-booking"],
      },
      {
        id: "q-hosting",
        priority: "high",
        category: "hosting_deployment",
        question: "Who will provide the production hosting and domain account?",
        rationale: "Required for launch deployment.",
        impactArea: "feasibility",
        relatedRequirementIds: ["req-missing-hosting"],
      },
    ],
    readiness,
    brief: {
      projectType: "Business website",
      humanReviewNotice: HUMAN_REVIEW_NOTICE,
      overview: makeSection(
        "Five-page clinic website with online appointment booking and confirmation emails within a ₹60,000 fixed budget.",
        "client_stated",
        ["req-booking", "req-pages", "req-budget"]
      ),
      objectives: [
        makeListItem(
          "obj-1",
          "Deliver online clinic appointment booking with email confirmations.",
          "client_stated",
          ["req-booking"]
        ),
      ],
      confirmedRequirements: [
        makeListItem(
          "brief-booking",
          "Online appointment booking with instant confirmation emails",
          "client_stated",
          ["req-booking"]
        ),
        makeListItem(
          "brief-pages",
          "Five-page clinic website structure",
          "client_stated",
          ["req-pages"]
        ),
      ],
      scopeOfWork: {
        confirmedScope: [
          makeListItem(
            "scope-booking",
            "Appointment booking module + email notifications",
            "client_stated",
            ["req-booking"]
          ),
          makeListItem(
            "scope-pages",
            "Five-page responsive clinic layout",
            "client_stated",
            ["req-pages"]
          ),
        ],
        explicitExclusions: [
          makeListItem(
            "excl-insurance",
            "Insurance claim processing (excluded in first release)",
            "client_stated",
            ["req-exclusion"]
          ),
        ],
        unresolvedDecisions: [
          makeListItem(
            "unres-deadline",
            "Final launch deadline (25 January vs 10 February 2027)",
            "client_stated",
            ["req-deadline"]
          ),
          makeListItem(
            "unres-hosting",
            "Hosting and domain account ownership",
            "ai_suggested",
            ["req-missing-hosting"]
          ),
        ],
        pendingClientApproval: [
          makeListItem(
            "pend-app",
            "Conditional: Patient mobile app if budget permits later",
            "ai_suggested",
            ["req-conditional-app"]
          ),
        ],
        userProposedAdditions: [],
      },
      deliverablesSummary: [
        makeListItem("delsum-1", "Online Appointment Booking Flow", "client_stated", [
          "req-booking",
        ]),
        makeListItem("delsum-2", "Automated Patient Email Confirmations", "client_stated", [
          "req-booking",
        ]),
        makeListItem("delsum-3", "Five-Page Clinic Website", "client_stated", ["req-pages"]),
      ],
      timeline: makeSection(
        "Pending clarification between 25 January 2027 and 10 February 2027.",
        "client_stated",
        ["req-deadline"]
      ),
      budget: makeSection("₹60,000 fixed total.", "client_stated", ["req-budget"]),
      technologyAndPlatform: makeSection(
        "Pending client confirmation.",
        "ai_suggested"
      ),
      hostingAndDeployment: makeSection("Not specified by client.", "ai_suggested"),
      responsibilities: {
        client: [],
        developer: [],
      },
      acceptanceCriteria: [
        makeListItem(
          "acc-item-booking",
          "Appointment booking must pass mobile Lighthouse accessibility >= 95.",
          "client_stated",
          ["req-acc-booking"]
        ),
        makeListItem(
          "acc-item-pages",
          "Responsive desktop and mobile verification across five clinic pages.",
          "ai_suggested",
          ["req-pages"],
          "Suggested QA criterion — awaiting client approval."
        ),
      ],
      revisionExpectations: makeSection("Not specified by client.", "ai_suggested"),
      itemsToBeConfirmed: [
        makeListItem("tbc-pages", "Confirm exact names of all five pages", "ai_suggested", [
          "req-pages",
        ]),
      ],
    },
    deliverables: [
      {
        id: "del-booking-ui",
        title: "Online Appointment Booking Flow",
        description: "Interactive booking form with date/slot selection.",
        sourceType: "client_stated",
        supportingRequirementId: "req-booking",
        supportingQuote: bookingQuote.quote,
        completed: false,
      },
      {
        id: "del-booking-email",
        title: "Automated Patient Email Confirmations",
        description: "Send confirmation email upon appointment booking submission.",
        sourceType: "client_stated",
        supportingRequirementId: "req-booking",
        supportingQuote: emailQuote.quote,
        completed: false,
      },
      {
        id: "del-pages",
        title: "Five-Page Clinic Website",
        description: "Deliver five structured pages with responsive layout.",
        sourceType: "client_stated",
        supportingRequirementId: "req-pages",
        supportingQuote: pagesQuote.quote,
        completed: false,
      },
    ],
    clientMessage: "Hi, could you please clarify the five page titles and launch deadline?",
    warnings: [],
  };
}

describe("Phase 13 — Requirement Traceability Intelligence", () => {
  beforeEach(() => {
    useBriefStore.getState().clearWorkspace();
  });

  it("allocates stable human-readable REQ-### identifiers that never get reused after removal", () => {
    expect(formatRequirementCode(1)).toBe("REQ-001");
    expect(formatRequirementCode(12)).toBe("REQ-012");

    const scenario = createRichTraceabilityScenario();
    const initial = allocateRequirementCodes(scenario.requirements, scenario.brief);
    expect(initial.codeMap["req-booking"]).toBe("REQ-001");
    expect(initial.codeMap["req-pages"]).toBe("REQ-002");
    expect(initial.nextNumber).toBe(scenario.requirements.length + 1);

    const withFirstAddition = allocateNextRequirementCode(
      "user-addition-1",
      initial.codeMap,
      initial.nextNumber
    );
    expect(withFirstAddition.codeMap["user-addition-1"]).toBe("REQ-009");
    expect(withFirstAddition.nextNumber).toBe(10);

    const mapAfterRemoval = { ...withFirstAddition.codeMap };
    delete mapAfterRemoval["user-addition-1"];

    const withSecondAddition = allocateNextRequirementCode(
      "user-addition-2",
      mapAfterRemoval,
      withFirstAddition.nextNumber
    );
    expect(withSecondAddition.codeMap["user-addition-2"]).toBe("REQ-010");
    expect(withSecondAddition.nextNumber).toBe(11);
  });

  it("validates 1:N quotes and deliverables cleanly while zeroing evidence on missing & user items", () => {
    const scenario = createRichTraceabilityScenario();
    const matrix = buildTraceabilityMatrix(scenario);

    const bookingRow = matrix.rows.find((r) => r.requirementId === "req-booking")!;
    expect(bookingRow.requirementCode).toBe("REQ-001");
    expect(bookingRow.evidence).toHaveLength(2);
    expect(bookingRow.linkedDeliverables).toHaveLength(2);
    expect(
      bookingRow.linkedDeliverables.every((d) => d.hasVerifiedSource && !d.isOrphaned)
    ).toBe(true);

    const missingHostingRow = matrix.rows.find(
      (r) => r.requirementId === "req-missing-hosting"
    )!;
    expect(missingHostingRow.evidence).toEqual([]);
    expect(missingHostingRow.scopeStatus).toBe("unresolved_decision");
    expect(missingHostingRow.linkedQuestions.map((q) => q.id)).toContain("q-hosting");

    // Client-stated confirmed item defensively flagged if quote evidence is missing
    const brokenScenario: AnalysisResult = {
      ...scenario,
      requirements: scenario.requirements.map((r) =>
        r.id === "req-budget" && r.status === "confirmed"
          ? ({
              ...r,
              evidence: [] as unknown as ConfirmedRequirement["evidence"],
            } as unknown as ConfirmedRequirement)
          : r
      ),
    };
    const brokenMatrix = buildTraceabilityMatrix(brokenScenario);
    const brokenBudgetRow = brokenMatrix.rows.find((r) => r.requirementId === "req-budget")!;
    expect(brokenBudgetRow.hasUnsupportedLinks).toBe(true);
    expect(brokenBudgetRow.unsupportedReason).toMatch(/missing verified supporting evidence/i);
  });

  it("blocks spurious cross-topic question links and counts orphan question refs without fabricating rows", () => {
    const scenario = createRichTraceabilityScenario();
    const bookingReq = scenario.requirements.find((r) => r.id === "req-booking")!;
    const deadlineQuestion = scenario.questions.find((q) => q.id === "q-deadline")!;

    expect(isValidatedQuestionLink(deadlineQuestion, bookingReq)).toBe(false);

    const withOrphanQuestion: AnalysisResult = {
      ...scenario,
      questions: [
        ...scenario.questions,
        {
          id: "q-orphan",
          priority: "low",
          category: "revisions",
          question: "How many design revision rounds are included?",
          rationale: "Revisions missing.",
          impactArea: "scope",
          relatedRequirementIds: ["non-existent-req-id"],
        },
      ],
    };

    const matrix = buildTraceabilityMatrix(withOrphanQuestion);
    expect(matrix.rows).toHaveLength(scenario.requirements.length);
    expect(matrix.orphanQuestionLinksCount).toBe(1);
  });

  it("separates client-stated, AI-suggested, missing, and user-proposed acceptance criteria and ignores checklist completion", () => {
    const scenario = createRichTraceabilityScenario();
    const uncheckedMatrix = buildTraceabilityMatrix(scenario, {
      checklistProgress: {},
    });

    const clientAcc = uncheckedMatrix.acceptanceCriteria.find(
      (a) => a.id === "acc-item-booking"
    )!;
    expect(clientAcc.origin).toBe("client_stated");
    expect(clientAcc.status).toBe("confirmed");
    expect(clientAcc.supportingQuotes).toHaveLength(1);

    const aiAcc = uncheckedMatrix.acceptanceCriteria.find(
      (a) => a.id === "acc-item-pages"
    )!;
    expect(aiAcc.origin).toBe("ai_suggested");
    expect(aiAcc.status).toBe("pending_confirmation");

    const checkedMatrix = buildTraceabilityMatrix(scenario, {
      checklistProgress: {
        "del-booking-ui": true,
        "del-booking-email": true,
        "del-pages": true,
      },
    });
    expect(checkedMatrix.coverage.deliverableCompletionProgress.count).toBe(3);
    expect(checkedMatrix.coverage.deliverablesWithAcceptanceCriteria.count).toBe(
      uncheckedMatrix.coverage.deliverablesWithAcceptanceCriteria.count
    );
    expect(
      checkedMatrix.acceptanceCriteria.filter((a) => a.status === "confirmed")
    ).toHaveLength(1);
  });

  it("isolates exclusions, conditional future items, and contradictions cleanly", () => {
    const scenario = createRichTraceabilityScenario();
    const matrix = buildTraceabilityMatrix(scenario);

    const exclusionRow = matrix.rows.find((r) => r.requirementId === "req-exclusion")!;
    expect(exclusionRow.scopeStatus).toBe("explicit_exclusion");
    expect(exclusionRow.pendingApproval).toBe(false);
    expect(exclusionRow.evidence[0]?.quote).toContain("excludes insurance claim processing");

    const conditionalRow = matrix.rows.find(
      (r) => r.requirementId === "req-conditional-app"
    )!;
    expect(conditionalRow.scopeStatus).toBe("pending_client_approval");
    expect(conditionalRow.pendingApproval).toBe(true);
    expect(conditionalRow.linkedDeliverables).toHaveLength(0);

    const deadlineRow = matrix.rows.find((r) => r.requirementId === "req-deadline")!;
    expect(deadlineRow.linkedContradictions).toHaveLength(1);
    expect(deadlineRow.linkedContradictions[0]?.quotes).toHaveLength(2);

    const bookingRow = matrix.rows.find((r) => r.requirementId === "req-booking")!;
    expect(bookingRow.linkedContradictions).toHaveLength(0);
    expect(bookingRow.scopeStatus).toBe("confirmed_scope");
  });

  it("tracks user edits, restorations, user-proposed additions, removals, orphan deliverables, and reset in Zustand store", () => {
    const scenario = createRichTraceabilityScenario();
    useBriefStore.getState().setAnalysisSuccess(scenario);

    expect(useBriefStore.getState().requirementCodeMap["req-booking"]).toBe("REQ-001");
    expect(useBriefStore.getState().nextRequirementNumber).toBe(
      scenario.requirements.length + 1
    );

    useBriefStore
      .getState()
      .updateBriefListItem(
        "confirmedRequirements",
        "brief-booking",
        "Online appointment booking with SMS and email confirmations",
        "Needs Twilio approval"
      );

    let state = useBriefStore.getState();
    expect(state.requirementCodeMap["req-booking"]).toBe("REQ-001");
    expect(state.requirementChangeHistory).toHaveLength(1);
    expect(state.requirementChangeHistory[0]?.requirementCode).toBe("REQ-001");
    expect(state.requirementChangeHistory[0]?.modificationType).toBe("edited");
    expect(state.requirementChangeHistory[0]?.pendingApproval).toBe(true);
    expect(state.requirementChangeHistory[0]?.preservedEvidenceQuotes.length).toBe(2);

    let matrix = buildTraceabilityMatrix(state.analysisResult!, {
      editedBrief: state.editedBrief,
      checklistProgress: state.checklistProgress,
      requirementCodeMap: state.requirementCodeMap,
      nextRequirementNumber: state.nextRequirementNumber,
      changeHistory: state.requirementChangeHistory,
    });
    const editedRow = matrix.rows.find((r) => r.requirementId === "req-booking")!;
    expect(editedRow.isEdited).toBe(true);
    expect(editedRow.pendingApproval).toBe(true);
    expect(editedRow.scopeStatus).toBe("pending_client_approval");
    expect(editedRow.sourceType).toBe("user_edited");
    expect(editedRow.evidence).toHaveLength(2);

    useBriefStore
      .getState()
      .updateBriefListItem(
        "confirmedRequirements",
        "brief-booking",
        "Online appointment booking with instant confirmation emails",
        ""
      );
    state = useBriefStore.getState();
    expect(state.requirementChangeHistory).toHaveLength(2);
    expect(state.requirementChangeHistory[1]?.modificationType).toBe("restored");
    expect(state.requirementChangeHistory[1]?.pendingApproval).toBe(false);

    useBriefStore
      .getState()
      .addUserProposedAddition(
        "Final staging UAT sign-off checklist",
        "Client must sign off staging prior to cutover"
      );
    state = useBriefStore.getState();
    const addedItem1 = state.editedBrief!.scopeOfWork.userProposedAdditions[0]!;
    expect(state.requirementCodeMap[addedItem1.id]).toBe("REQ-009");

    matrix = buildTraceabilityMatrix(state.analysisResult!, {
      editedBrief: state.editedBrief,
      checklistProgress: state.checklistProgress,
      requirementCodeMap: state.requirementCodeMap,
      nextRequirementNumber: state.nextRequirementNumber,
      changeHistory: state.requirementChangeHistory,
    });
    expect(
      matrix.acceptanceCriteria.some(
        (acc) =>
          acc.linkedRequirementIds.includes(addedItem1.id) &&
          acc.origin === "user_proposed" &&
          acc.status === "pending_confirmation"
      )
    ).toBe(true);

    useBriefStore.getState().removeUserProposedAddition(addedItem1.id);
    useBriefStore
      .getState()
      .addUserProposedAddition("CDN setup proposal", "Requires client billing decision");
    state = useBriefStore.getState();
    const addedItem2 = state.editedBrief!.scopeOfWork.userProposedAdditions[0]!;
    expect(state.requirementCodeMap[addedItem2.id]).toBe("REQ-010");
    expect(addedItem2.id).not.toBe(addedItem1.id);

    useBriefStore.getState().removeBriefListItem("confirmedRequirements", "brief-pages");
    state = useBriefStore.getState();
    matrix = buildTraceabilityMatrix(state.analysisResult!, {
      editedBrief: state.editedBrief,
      checklistProgress: state.checklistProgress,
      requirementCodeMap: state.requirementCodeMap,
      nextRequirementNumber: state.nextRequirementNumber,
      changeHistory: state.requirementChangeHistory,
    });
    const removedRow = matrix.rows.find((r) => r.requirementId === "req-pages")!;
    expect(removedRow.isRemovedFromBrief).toBe(true);
    expect(removedRow.scopeStatus).toBe("removed_from_draft");
    expect(removedRow.hasUnsupportedLinks).toBe(true);
    expect(matrix.orphanDeliverables.map((d) => d.id)).toContain("del-pages");
    expect(matrix.coverage.deliverablesWithoutVerifiedSource.count).toBe(1);

    useBriefStore.getState().resetBriefToGenerated();
    state = useBriefStore.getState();
    expect(state.hasManualEdits).toBe(false);
    expect(state.requirementChangeHistory).toEqual([]);
    expect(state.nextRequirementNumber).toBe(11);
    matrix = buildTraceabilityMatrix(state.analysisResult!, {
      editedBrief: state.editedBrief,
      checklistProgress: state.checklistProgress,
      requirementCodeMap: state.requirementCodeMap,
      nextRequirementNumber: state.nextRequirementNumber,
      changeHistory: state.requirementChangeHistory,
    });
    expect(matrix.orphanDeliverables).toHaveLength(0);
    expect(matrix.coverage.deliverablesWithoutVerifiedSource.count).toBe(0);

    useBriefStore.getState().addUserProposedAddition("Post-reset analytics setup");
    const afterResetItem =
      useBriefStore.getState().editedBrief!.scopeOfWork.userProposedAdditions[0]!;
    expect(useBriefStore.getState().requirementCodeMap[afterResetItem.id]).toBe(
      "REQ-011"
    );
  });

  it("computes transparent coverage denominators, handles empty inputs, and produces Phase 13.1 export snapshot + clipboard summary", () => {
    const scenario = createRichTraceabilityScenario();
    const matrix = buildTraceabilityMatrix(scenario);

    expect(matrix.coverage.confirmedWithEvidence).toEqual({
      count: 4,
      total: 4,
      label: "4 of 4 confirmed requirements backed by source quotes",
    });
    expect(matrix.coverage.deliverablesLinkedToVerified).toEqual({
      count: 3,
      total: 3,
      label: "3 of 3 deliverables linked to active verified requirements",
    });
    expect(matrix.coverage.deliverablesWithAcceptanceCriteria.count).toBe(1);
    expect(matrix.coverage.deliverablesWithAcceptanceCriteria.total).toBe(3);

    const emptyScenario: AnalysisResult = {
      ...createDevPreviewFixture(),
      requirements: [],
      deliverables: [],
      questions: [],
      contradictions: [],
      ambiguities: [],
    };
    const emptyMatrix = buildTraceabilityMatrix(emptyScenario);
    expect(emptyMatrix.rows).toEqual([]);
    expect(emptyMatrix.orphanDeliverables).toEqual([]);
    expect(emptyMatrix.coverage.confirmedWithEvidence.count).toBe(0);
    expect(emptyMatrix.coverage.confirmedWithEvidence.total).toBe(0);
    expect(emptyMatrix.coverage.deliverablesLinkedToVerified.total).toBe(0);

    const exportDoc = buildBriefExportDocument(scenario, {
      traceability: matrix,
      hasManualEdits: false,
      generatedAt: "2026-12-22T05:10:00.000Z",
    });
    expect(exportDoc.schemaVersion).toBe("briefready-export/v1");
    expect(exportDoc.projectType).toBe("Business website");
    expect(exportDoc.explicitExclusions).toHaveLength(1);
    expect(exportDoc.conditionalRequirements).toHaveLength(1);
    expect(exportDoc.deliverables).toHaveLength(3);
    expect(exportDoc.traceability.rows).toHaveLength(scenario.requirements.length);
    expect(exportDoc.metadata.hasPendingClientApproval).toBe(true);
    expect(exportDoc.metadata.deliverableCompletionCount).toBe(0);

    const summaryText = formatTraceabilitySummaryText(matrix);
    expect(summaryText).toContain("# Requirement Traceability Summary");
    expect(summaryText).toContain("REQ-001");
    expect(summaryText).toContain("4 of 4 confirmed requirements backed by source quotes");
    expect(summaryText).toContain("## Acceptance Criteria Origins");
  });

  it("coalesces section edits in history while supporting global pre-launch acceptance matching across deliverables", () => {
    const scenario = createRichTraceabilityScenario();
    const globalScenario: AnalysisResult = {
      ...scenario,
      brief: {
        ...scenario.brief,
        acceptanceCriteria: [
          makeListItem(
            "acc-global",
            "All deliverables must pass accessibility checks prior to launch.",
            "client_stated",
            ["req-acc-booking"]
          ),
        ],
      },
    };
    const globalMatrix = buildTraceabilityMatrix(globalScenario);
    expect(globalMatrix.coverage.deliverablesWithAcceptanceCriteria.count).toBe(3);

    useBriefStore.getState().setAnalysisSuccess(scenario);
    useBriefStore.getState().updateBriefSection("budget", "₹60,000");
    useBriefStore.getState().updateBriefSection("budget", "₹65,000 pending");
    let state = useBriefStore.getState();
    expect(state.requirementChangeHistory).toHaveLength(1);
    expect(state.requirementChangeHistory[0]?.modificationType).toBe("edited");
    expect(state.requirementChangeHistory[0]?.modifiedValue).toBe("₹65,000 pending");

    useBriefStore
      .getState()
      .updateBriefSection("budget", "₹60,000 fixed total.");
    state = useBriefStore.getState();
    const restoredEntry = state.requirementChangeHistory.find(
      (entry) => entry.modificationType === "restored"
    );
    expect(restoredEntry?.pendingApproval).toBe(false);
  });

  it("qualifies evidence-backed measurable non-functional obligations without duplicating requirements or bleeding onto unrelated deliverables", () => {
    const base = createRichTraceabilityScenario();
    const checkedAt = "2026-12-22T05:30:00.000Z";
    const nfrText = [
      "Five-page business website homepage with responsive navigation.",
      "Automated order confirmation emails after submission.",
      "REST API backend endpoints for order status.",
      "Mobile Lighthouse accessibility score must be at least 95.",
      "The homepage must load within two seconds.",
      "The system must support 500 concurrent users.",
      "The API response time must remain below 300 milliseconds.",
      "Appointment booking must also load fast without delays.",
    ].join("\n");

    const pagesQ = makeQuote(
      nfrText,
      "Five-page business website homepage with responsive navigation."
    );
    const emailQ = makeQuote(
      nfrText,
      "Automated order confirmation emails after submission."
    );
    const apiQ = makeQuote(
      nfrText,
      "REST API backend endpoints for order status."
    );
    const lighthouseQ = makeQuote(
      nfrText,
      "Mobile Lighthouse accessibility score must be at least 95."
    );
    const homepageSpeedQ = makeQuote(
      nfrText,
      "The homepage must load within two seconds."
    );
    const usersQ = makeQuote(
      nfrText,
      "The system must support 500 concurrent users."
    );
    const apiLatencyQ = makeQuote(
      nfrText,
      "The API response time must remain below 300 milliseconds."
    );

    const reqPages: ConfirmedRequirement = {
      id: "req-nfr-pages",
      category: "pages_screens",
      title: "Five-page business website homepage",
      description: "Responsive website homepage and five core pages.",
      status: "confirmed",
      sourceType: "client_stated",
      humanReviewStatus: "pending_review",
      evidence: [pagesQ],
      verification: { status: "verified", checkedAt },
    };
    const reqEmail: ConfirmedRequirement = {
      id: "req-nfr-email",
      category: "functional",
      title: "Order confirmation emails",
      description: "Send automated confirmation email notifications.",
      status: "confirmed",
      sourceType: "client_stated",
      humanReviewStatus: "pending_review",
      evidence: [emailQ],
      verification: { status: "verified", checkedAt },
    };
    const reqApi: ConfirmedRequirement = {
      id: "req-nfr-api",
      category: "technical",
      title: "REST API backend endpoints",
      description: "Expose backend REST API endpoints for order status.",
      status: "confirmed",
      sourceType: "client_stated",
      humanReviewStatus: "pending_review",
      evidence: [apiQ],
      verification: { status: "verified", checkedAt },
    };
    const reqLighthouse: ConfirmedRequirement = {
      id: "req-nfr-lighthouse",
      category: "non_functional",
      title: "Mobile Lighthouse accessibility >= 95",
      description: "Mobile Lighthouse accessibility score must be at least 95.",
      status: "confirmed",
      sourceType: "client_stated",
      humanReviewStatus: "pending_review",
      evidence: [lighthouseQ],
      verification: { status: "verified", checkedAt },
    };
    const reqHomepageLoad: ConfirmedRequirement = {
      id: "req-nfr-homepage-load",
      category: "non_functional",
      title: "Homepage loads within two seconds",
      description: "The homepage must load within two seconds.",
      status: "confirmed",
      sourceType: "client_stated",
      humanReviewStatus: "pending_review",
      evidence: [homepageSpeedQ],
      verification: { status: "verified", checkedAt },
    };
    const reqConcurrent: ConfirmedRequirement = {
      id: "req-nfr-concurrent",
      category: "non_functional",
      title: "Support 500 concurrent users",
      description: "The system must support 500 concurrent users.",
      status: "confirmed",
      sourceType: "client_stated",
      humanReviewStatus: "pending_review",
      evidence: [usersQ],
      verification: { status: "verified", checkedAt },
    };
    const reqApiLatency: ConfirmedRequirement = {
      id: "req-nfr-api-latency",
      category: "non_functional",
      title: "API response time below 300ms",
      description: "The API response time must remain below 300 milliseconds.",
      status: "confirmed",
      sourceType: "client_stated",
      humanReviewStatus: "pending_review",
      evidence: [apiLatencyQ],
      verification: { status: "verified", checkedAt },
    };
    const reqSignOffGap: Requirement = {
      id: "req-missing-signoff",
      category: "acceptance_criteria",
      title: "Clarify: Final formal client sign-off criteria?",
      description: "Formal handover sign-off steps are missing.",
      status: "missing",
      sourceType: "ai_suggested",
      humanReviewStatus: "flagged",
      clarificationReason: "Formal client handover approval steps are not yet specified.",
    };

    const requirements: Requirement[] = [
      reqPages,
      reqEmail,
      reqApi,
      reqLighthouse,
      reqHomepageLoad,
      reqConcurrent,
      reqApiLatency,
      reqSignOffGap,
    ];

    for (const nfr of [reqLighthouse, reqHomepageLoad, reqConcurrent, reqApiLatency]) {
      expect(isVerifiedMeasurableAcceptanceRequirement(nfrText, nfr)).toBe(true);
    }

    // 1. Validate narrow isolation directly (without whole-system concurrency masking email separation)
    const scopedScenario: AnalysisResult = {
      ...base,
      request: {
        rawText: nfrText,
        submittedAt: checkedAt,
        characterCount: nfrText.length,
      },
      requirements: [
        reqPages,
        reqEmail,
        reqApi,
        reqLighthouse,
        reqHomepageLoad,
        reqApiLatency,
        reqSignOffGap,
      ],
      deliverables: [
        {
          id: "del-pages",
          title: "Five-Page Website Homepage",
          description: "Responsive website homepage and five core pages.",
          sourceType: "client_stated",
          supportingRequirementId: reqPages.id,
          supportingQuote: pagesQ.quote,
          completed: false,
        },
        {
          id: "del-email",
          title: "Automated Order Confirmation Emails",
          description: "Send automated confirmation email notifications.",
          sourceType: "client_stated",
          supportingRequirementId: reqEmail.id,
          supportingQuote: emailQ.quote,
          completed: false,
        },
        {
          id: "del-api",
          title: "REST API Backend Endpoints",
          description: "Expose backend REST API endpoints for order status.",
          sourceType: "client_stated",
          supportingRequirementId: reqApi.id,
          supportingQuote: apiQ.quote,
          completed: false,
        },
      ],
      brief: {
        ...base.brief,
        confirmedRequirements: [
          makeListItem("c-pages", reqPages.title, "client_stated", [reqPages.id]),
          makeListItem("c-email", reqEmail.title, "client_stated", [reqEmail.id]),
          makeListItem("c-api", reqApi.title, "client_stated", [reqApi.id]),
          makeListItem("c-lh", reqLighthouse.title, "client_stated", [reqLighthouse.id]),
          makeListItem("c-hl", reqHomepageLoad.title, "client_stated", [reqHomepageLoad.id]),
          makeListItem("c-lat", reqApiLatency.title, "client_stated", [reqApiLatency.id]),
        ],
        acceptanceCriteria: [],
      },
      contradictions: [],
      ambiguities: [],
      questions: [],
    };

    const scopedMatrix = buildTraceabilityMatrix(scopedScenario);

    // Original category preserved & zero duplicate requirements
    expect(scopedMatrix.rows).toHaveLength(scopedScenario.requirements.length);
    const lhRow = scopedMatrix.rows.find((r) => r.requirementId === reqLighthouse.id)!;
    expect(lhRow.category).toBe("non_functional");

    // Check strict deliverable / requirement relationship isolation:
    const pagesRow = scopedMatrix.rows.find((r) => r.requirementId === reqPages.id)!;
    expect(pagesRow.acceptanceCriteria.map((a) => a.linkedRequirementIds[0])).toEqual(
      expect.arrayContaining([reqLighthouse.id, reqHomepageLoad.id])
    );
    expect(pagesRow.acceptanceCriteria.map((a) => a.linkedRequirementIds[0])).not.toContain(
      reqApiLatency.id
    );

    const apiRow = scopedMatrix.rows.find((r) => r.requirementId === reqApi.id)!;
    expect(apiRow.acceptanceCriteria.map((a) => a.linkedRequirementIds[0])).toEqual([
      reqApiLatency.id,
    ]);
    expect(apiRow.acceptanceCriteria.map((a) => a.linkedRequirementIds[0])).not.toContain(
      reqLighthouse.id
    );

    // Unrelated email notifications inherit NONE of Lighthouse UI, Homepage load, or API response time!
    const emailRow = scopedMatrix.rows.find((r) => r.requirementId === reqEmail.id)!;
    expect(emailRow.acceptanceCriteria).toHaveLength(0);

    // Coverage counts unique deliverables only (2 of 3, NOT 3 of 3) & never double counts
    expect(scopedMatrix.coverage.deliverablesWithAcceptanceCriteria.count).toBe(2);
    expect(scopedMatrix.coverage.deliverablesWithAcceptanceCriteria.total).toBe(3);

    // Whole-system SLA (500 concurrent users) qualifies as measurable_nfr while keeping formal sign-off gap missing
    const fullMatrix = buildTraceabilityMatrix({
      ...scopedScenario,
      requirements,
    });
    const concurrentAcc = fullMatrix.acceptanceCriteria.find(
      (a) => a.linkedRequirementIds.includes(reqConcurrent.id)
    )!;
    expect(concurrentAcc.origin).toBe("client_stated");
    expect(concurrentAcc.status).toBe("confirmed");
    expect(concurrentAcc.kind).toBe("measurable_nfr");

    const signOffGap = fullMatrix.acceptanceCriteria.find(
      (a) => a.linkedRequirementIds.includes(reqSignOffGap.id)
    )!;
    expect(signOffGap.origin).toBe("missing");
    expect(signOffGap.status).toBe("missing");
    expect(signOffGap.kind).toBe("sign_off_gap");
  });

  it("rejects subjective, aspirational, unquantified, removed, and edited claims from confirmed acceptance coverage and verifies BriefExportDocument sections", () => {
    const base = createRichTraceabilityScenario();
    const checkedAt = "2026-12-22T05:35:00.000Z";
    const badText = [
      "The website should be fast.",
      "Make it user-friendly.",
      "It should support many users.",
      "We hope to achieve a Lighthouse score of 95.",
      "Delivery must finish within two days.",
      "Budget must stay under ₹50,000.",
      "Homepage must load within two seconds.",
    ].join("\n");

    const rejectCases: Requirement[] = [
      {
        id: "req-subj-fast",
        category: "non_functional",
        title: "Website should be fast",
        description: "The website should be fast.",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [makeQuote(badText, "The website should be fast.")],
        verification: { status: "verified", checkedAt },
      },
      {
        id: "req-subj-uf",
        category: "non_functional",
        title: "Make it user-friendly",
        description: "Make it user-friendly.",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [makeQuote(badText, "Make it user-friendly.")],
        verification: { status: "verified", checkedAt },
      },
      {
        id: "req-subj-many",
        category: "non_functional",
        title: "Support many users",
        description: "It should support many users.",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [makeQuote(badText, "It should support many users.")],
        verification: { status: "verified", checkedAt },
      },
      {
        id: "req-hope-95",
        category: "non_functional",
        title: "Lighthouse score 95 goal",
        description: "We hope to achieve a Lighthouse score of 95.",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        // Deliberately cropped quote to verify full surrounding sentence inspection catches "hope to"
        evidence: [makeQuote(badText, "Lighthouse score of 95")],
        verification: { status: "verified", checkedAt },
      },
      {
        id: "req-deadline-2d",
        category: "deadline",
        title: "Two-day delivery",
        description: "Delivery must finish within two days.",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [makeQuote(badText, "Delivery must finish within two days.")],
        verification: { status: "verified", checkedAt },
      },
      {
        id: "req-budget-50k",
        category: "budget",
        title: "Budget under 50k",
        description: "Budget must stay under ₹50,000.",
        status: "confirmed",
        sourceType: "client_stated",
        humanReviewStatus: "pending_review",
        evidence: [makeQuote(badText, "Budget must stay under ₹50,000.")],
        verification: { status: "verified", checkedAt },
      },
    ];

    for (const badReq of rejectCases) {
      expect(isVerifiedMeasurableAcceptanceRequirement(badText, badReq)).toBe(false);
    }

    // Verify semantics engine itself downgrades aspirational metric "We hope to achieve a Lighthouse score of 95."
    const hopeSemantic = verifyCandidateSemantics(
      badText,
      {
        category: "non_functional",
        title: "Lighthouse score of 95",
        description: "Achieve a Lighthouse score of 95.",
        proposedStatus: "confirmed",
        supportingQuotes: ["Lighthouse score of 95"],
      },
      [makeQuote(badText, "Lighthouse score of 95")],
      [],
      []
    );
    expect(hopeSemantic.verifiedStatus).toBe("unclear");
    expect(hopeSemantic.verificationStatus).toBe("rejected");

    // Test edit & removal relationship integrity on a verified measurable NFR
    const validLoadReq: ConfirmedRequirement = {
      id: "req-valid-load",
      category: "non_functional",
      title: "Homepage load time within two seconds",
      description: "Homepage must load within two seconds.",
      status: "confirmed",
      sourceType: "client_stated",
      humanReviewStatus: "pending_review",
      evidence: [makeQuote(badText, "Homepage must load within two seconds.")],
      verification: { status: "verified", checkedAt },
    };

    const scenarioWithValid: AnalysisResult = {
      ...base,
      request: { rawText: badText, submittedAt: checkedAt, characterCount: badText.length },
      requirements: [
        ...rejectCases,
        validLoadReq,
        base.requirements.find((r) => r.id === "req-exclusion")!,
        base.requirements.find((r) => r.id === "req-conditional-app")!,
        {
          id: "req-missing-acc",
          category: "acceptance_criteria",
          title: "Clarify: Final client sign-off criteria?",
          description: "Formal handover sign-off missing.",
          status: "missing",
          sourceType: "ai_suggested",
          humanReviewStatus: "flagged",
          clarificationReason: "Define final client acceptance steps.",
        },
      ],
      deliverables: [
        {
          id: "del-load",
          title: "Five-Page Website Homepage",
          description: "Website homepage delivery",
          sourceType: "client_stated",
          supportingRequirementId: validLoadReq.id,
          supportingQuote: "Homepage must load within two seconds.",
          completed: false,
        },
      ],
      brief: {
        ...base.brief,
        confirmedRequirements: [
          makeListItem("brief-load", validLoadReq.title, "client_stated", [
            validLoadReq.id,
          ]),
        ],
        scopeOfWork: {
          ...base.brief.scopeOfWork,
          confirmedScope: [
            makeListItem("scope-load", validLoadReq.title, "client_stated", [
              validLoadReq.id,
            ]),
          ],
          // Verify non-conditional ambiguous item is NOT leaked into export.conditionalRequirements
          pendingClientApproval: [
            makeListItem("pend-amb", "Unclear aesthetic taste", "ai_suggested", []),
            makeListItem(
              "pend-cond",
              "Conditional: Patient mobile app if budget permits later",
              "ai_suggested",
              ["req-conditional-app"]
            ),
          ],
        },
        acceptanceCriteria: [],
      },
      contradictions: [],
      ambiguities: [],
      questions: [],
    };

    useBriefStore.getState().setAnalysisSuccess(scenarioWithValid);

    // Initially: 1 confirmed measurable NFR covering del-load
    let st = useBriefStore.getState();
    let matrix = buildTraceabilityMatrix(st.analysisResult!, {
      editedBrief: st.editedBrief,
      checklistProgress: st.checklistProgress,
      requirementCodeMap: st.requirementCodeMap,
      nextRequirementNumber: st.nextRequirementNumber,
      changeHistory: st.requirementChangeHistory,
    });
    expect(matrix.coverage.deliverablesWithAcceptanceCriteria.count).toBe(1);

    // Edit measurable NFR -> criterion switches to user_proposed / pending_confirmation; confirmed coverage drops to 0!
    useBriefStore
      .getState()
      .updateBriefListItem(
        "confirmedRequirements",
        "brief-load",
        "Homepage must load within four seconds"
      );
    st = useBriefStore.getState();
    matrix = buildTraceabilityMatrix(st.analysisResult!, {
      editedBrief: st.editedBrief,
      checklistProgress: st.checklistProgress,
      requirementCodeMap: st.requirementCodeMap,
      nextRequirementNumber: st.nextRequirementNumber,
      changeHistory: st.requirementChangeHistory,
    });
    expect(matrix.coverage.deliverablesWithAcceptanceCriteria.count).toBe(0);

    // Restore original text -> keeps single REQ-### ID cleanly, restores 1 confirmed acceptance coverage
    const originalLoadCode = st.requirementCodeMap[validLoadReq.id];
    useBriefStore
      .getState()
      .updateBriefListItem("confirmedRequirements", "brief-load", validLoadReq.title);
    st = useBriefStore.getState();
    expect(st.requirementCodeMap[validLoadReq.id]).toBe(originalLoadCode);
    matrix = buildTraceabilityMatrix(st.analysisResult!, {
      editedBrief: st.editedBrief,
      checklistProgress: st.checklistProgress,
      requirementCodeMap: st.requirementCodeMap,
      nextRequirementNumber: st.nextRequirementNumber,
      changeHistory: st.requirementChangeHistory,
    });
    expect(matrix.rows.filter((r) => r.requirementId === validLoadReq.id)).toHaveLength(1);
    expect(matrix.coverage.deliverablesWithAcceptanceCriteria.count).toBe(1);

    // Export contract verification (Section 5 all 9 aspects)
    const exportDoc = buildBriefExportDocument(st.analysisResult!, {
      editedBrief: st.editedBrief,
      checklistProgress: st.checklistProgress,
      requirementCodeMap: st.requirementCodeMap,
      nextRequirementNumber: st.nextRequirementNumber,
      changeHistory: st.requirementChangeHistory,
      traceability: matrix,
    });
    expect(exportDoc.rawRequest).toBe(badText);
    expect(exportDoc.confirmedRequirements).toHaveLength(1);
    expect(exportDoc.measurableAcceptanceCriteria).toHaveLength(1);
    expect(exportDoc.measurableAcceptanceCriteria[0]?.kind).toBe("measurable_nfr");
    expect(exportDoc.missingAcceptanceCriteria).toHaveLength(1);
    expect(exportDoc.explicitExclusions).toHaveLength(1);
    expect(exportDoc.conditionalRequirements).toHaveLength(1);
    expect(exportDoc.conditionalRequirements[0]?.id).toBe("pend-cond");
    expect(exportDoc.pendingClientApproval).toHaveLength(2);
    expect(exportDoc.userModifications).toHaveLength(2);

    // Remove verified measurable NFR -> no active confirmed acceptance left, orphan deliverable surfaced
    useBriefStore
      .getState()
      .removeBriefListItem("confirmedRequirements", "brief-load");
    st = useBriefStore.getState();
    matrix = buildTraceabilityMatrix(st.analysisResult!, {
      editedBrief: st.editedBrief,
      checklistProgress: st.checklistProgress,
      requirementCodeMap: st.requirementCodeMap,
      nextRequirementNumber: st.nextRequirementNumber,
      changeHistory: st.requirementChangeHistory,
    });
    expect(matrix.coverage.deliverablesWithAcceptanceCriteria.count).toBe(0);
    expect(matrix.orphanDeliverables.map((d) => d.id)).toContain("del-load");
  });

  it("prevents cross-component acceptance leakage across triggered notifications/emails while preserving explicit multi-component and shared criteria", () => {
    const base = createRichTraceabilityScenario();
    const checkedAt = "2026-12-22T06:00:00.000Z";
    const text = [
      "Five-page business website homepage.",
      "Online appointment booking.",
      "Automated confirmation emails sent upon booking.",
      "REST API endpoints.",
      "Automated notification emails triggered by an API.",
      "User alerts linked to homepage actions.",
      "Online payment processing checkout.",
      "Payment receipt emails sent after checkout.",
      "Appointment booking must pass mobile Lighthouse accessibility >= 95.",
      "The API response time must remain below 300 milliseconds.",
      "The homepage must load within two seconds.",
      "Payment processing must complete within two seconds.",
      "Payment processing and payment receipt emails must complete within two seconds.",
      "All web pages and booking forms must pass mobile WCAG AA >= 95.",
      "The system must support 500 concurrent users.",
    ].join("\n");

    const q = (needle: string) => makeQuote(text, needle);
    const makeConfReq = (
      id: string,
      category: Requirement["category"],
      title: string,
      description: string,
      quoteNeedle: string
    ): ConfirmedRequirement => ({
      id,
      category,
      title,
      description,
      status: "confirmed",
      sourceType: "client_stated",
      humanReviewStatus: "pending_review",
      evidence: [q(quoteNeedle)],
      verification: { status: "verified", checkedAt },
    });

    // Deliverables / workflows
    const rPages = makeConfReq(
      "r-pages",
      "pages_screens",
      "Five-page website",
      "Five-page business website homepage.",
      "Five-page business website homepage."
    );
    const rBooking = makeConfReq(
      "r-booking",
      "functional",
      "Online appointment booking",
      "Online appointment booking workflow.",
      "Online appointment booking."
    );
    const rBookEmail = makeConfReq(
      "r-book-email",
      "functional",
      "Confirmation emails",
      "Automated confirmation emails sent upon booking.",
      "Automated confirmation emails sent upon booking."
    );
    const rApi = makeConfReq(
      "r-api",
      "technical",
      "REST API endpoints",
      "REST API backend service.",
      "REST API endpoints."
    );
    const rApiEmail = makeConfReq(
      "r-api-email",
      "functional",
      "API notifications",
      "Automated notification emails triggered by an API.",
      "Automated notification emails triggered by an API."
    );
    const rHomeNotif = makeConfReq(
      "r-home-notif",
      "functional",
      "Homepage alerts",
      "User alerts linked to homepage actions.",
      "User alerts linked to homepage actions."
    );
    const rPayment = makeConfReq(
      "r-pay",
      "functional",
      "Online payment processing",
      "Online payment processing checkout.",
      "Online payment processing checkout."
    );
    const rPayEmail = makeConfReq(
      "r-pay-email",
      "functional",
      "Payment receipt emails",
      "Payment receipt emails sent after checkout.",
      "Payment receipt emails sent after checkout."
    );

    // Individual criteria under test
    const critBookingAcc = makeConfReq(
      "c-book-acc",
      "non_functional",
      "Mobile Lighthouse accessibility score",
      "Appointment booking must pass mobile Lighthouse accessibility >= 95.",
      "Appointment booking must pass mobile Lighthouse accessibility >= 95."
    );
    const critApiLat = makeConfReq(
      "c-api-lat",
      "non_functional",
      "API response latency",
      "The API response time must remain below 300 milliseconds.",
      "The API response time must remain below 300 milliseconds."
    );
    const critHomepagePerf = makeConfReq(
      "c-home-perf",
      "non_functional",
      "Homepage load performance",
      "The homepage must load within two seconds.",
      "The homepage must load within two seconds."
    );
    const critPayPerf = makeConfReq(
      "c-pay-perf",
      "non_functional",
      "Payment checkout latency",
      "Payment processing must complete within two seconds.",
      "Payment processing must complete within two seconds."
    );
    const critPayAndEmailPerf = makeConfReq(
      "c-pay-both",
      "non_functional",
      "Cross-component payment SLA",
      "Payment processing and payment receipt emails must complete within two seconds.",
      "Payment processing and payment receipt emails must complete within two seconds."
    );
    const critSharedUi = makeConfReq(
      "c-shared-ui",
      "non_functional",
      "Shared web UI accessibility",
      "All web pages and booking forms must pass mobile WCAG AA >= 95.",
      "All web pages and booking forms must pass mobile WCAG AA >= 95."
    );
    const critSystemConcurrency = makeConfReq(
      "c-sys-users",
      "non_functional",
      "Concurrent users SLA",
      "The system must support 500 concurrent users.",
      "The system must support 500 concurrent users."
    );

    const buildMatrixForCriteria = (criteriaReqs: ConfirmedRequirement[]) =>
      buildTraceabilityMatrix({
        ...base,
        request: { rawText: text, submittedAt: checkedAt, characterCount: text.length },
        requirements: [
          rPages,
          rBooking,
          rBookEmail,
          rApi,
          rApiEmail,
          rHomeNotif,
          rPayment,
          rPayEmail,
          ...criteriaReqs,
        ],
        deliverables: [
          {
            id: "d-pages",
            title: rPages.title,
            description: rPages.description,
            sourceType: "client_stated",
            supportingRequirementId: rPages.id,
            supportingQuote: rPages.evidence[0].quote,
            completed: false,
          },
          {
            id: "d-booking",
            title: rBooking.title,
            description: rBooking.description,
            sourceType: "client_stated",
            supportingRequirementId: rBooking.id,
            supportingQuote: rBooking.evidence[0].quote,
            completed: false,
          },
          {
            id: "d-book-email",
            title: rBookEmail.title,
            description: rBookEmail.description,
            sourceType: "client_stated",
            supportingRequirementId: rBookEmail.id,
            supportingQuote: rBookEmail.evidence[0].quote,
            completed: false,
          },
          {
            id: "d-api",
            title: rApi.title,
            description: rApi.description,
            sourceType: "client_stated",
            supportingRequirementId: rApi.id,
            supportingQuote: rApi.evidence[0].quote,
            completed: false,
          },
          {
            id: "d-api-email",
            title: rApiEmail.title,
            description: rApiEmail.description,
            sourceType: "client_stated",
            supportingRequirementId: rApiEmail.id,
            supportingQuote: rApiEmail.evidence[0].quote,
            completed: false,
          },
          {
            id: "d-home-notif",
            title: rHomeNotif.title,
            description: rHomeNotif.description,
            sourceType: "client_stated",
            supportingRequirementId: rHomeNotif.id,
            supportingQuote: rHomeNotif.evidence[0].quote,
            completed: false,
          },
          {
            id: "d-pay",
            title: rPayment.title,
            description: rPayment.description,
            sourceType: "client_stated",
            supportingRequirementId: rPayment.id,
            supportingQuote: rPayment.evidence[0].quote,
            completed: false,
          },
          {
            id: "d-pay-email",
            title: rPayEmail.title,
            description: rPayEmail.description,
            sourceType: "client_stated",
            supportingRequirementId: rPayEmail.id,
            supportingQuote: rPayEmail.evidence[0].quote,
            completed: false,
          },
          ...criteriaReqs.map((c) => ({
            id: `d-${c.id}`,
            title: c.title,
            description: c.description,
            sourceType: "client_stated" as const,
            supportingRequirementId: c.id,
            supportingQuote: c.evidence[0].quote,
            completed: false,
          })),
        ],
        brief: { ...base.brief, acceptanceCriteria: [] },
        contradictions: [],
        ambiguities: [],
        questions: [],
      });

    // Scenario 1: Booking accessibility vs. confirmation emails sent upon booking
    const m1 = buildMatrixForCriteria([critBookingAcc]);
    expect(m1.rows.find((r) => r.requirementId === rBooking.id)!.acceptanceCriteria).toHaveLength(1);
    expect(m1.rows.find((r) => r.requirementId === critBookingAcc.id)!.acceptanceCriteria).toHaveLength(1);
    expect(m1.rows.find((r) => r.requirementId === rBookEmail.id)!.acceptanceCriteria).toHaveLength(0);
    expect(m1.rows.find((r) => r.requirementId === rPages.id)!.acceptanceCriteria).toHaveLength(0);
    expect(m1.coverage.deliverablesWithAcceptanceCriteria.count).toBe(2);

    // Scenario 2: API latency vs. emails triggered by an API
    const m2 = buildMatrixForCriteria([critApiLat]);
    expect(m2.rows.find((r) => r.requirementId === rApi.id)!.acceptanceCriteria).toHaveLength(1);
    expect(m2.rows.find((r) => r.requirementId === rApiEmail.id)!.acceptanceCriteria).toHaveLength(0);
    expect(m2.coverage.deliverablesWithAcceptanceCriteria.count).toBe(2);

    // Scenario 3: Homepage performance vs. notifications linked to homepage actions
    const m3 = buildMatrixForCriteria([critHomepagePerf]);
    expect(m3.rows.find((r) => r.requirementId === rPages.id)!.acceptanceCriteria).toHaveLength(1);
    expect(m3.rows.find((r) => r.requirementId === rHomeNotif.id)!.acceptanceCriteria).toHaveLength(0);
    expect(m3.coverage.deliverablesWithAcceptanceCriteria.count).toBe(2);

    // Scenario 4: Payment performance vs. payment receipt emails
    const m4 = buildMatrixForCriteria([critPayPerf]);
    expect(m4.rows.find((r) => r.requirementId === rPayment.id)!.acceptanceCriteria).toHaveLength(1);
    expect(m4.rows.find((r) => r.requirementId === rPayEmail.id)!.acceptanceCriteria).toHaveLength(0);
    expect(m4.coverage.deliverablesWithAcceptanceCriteria.count).toBe(2);

    // Scenario 5: Explicitly stated cross-component acceptance criteria ("Payment processing and payment receipt emails must complete within two seconds.")
    const m5 = buildMatrixForCriteria([critPayAndEmailPerf]);
    expect(m5.rows.find((r) => r.requirementId === rPayment.id)!.acceptanceCriteria).toHaveLength(1);
    expect(m5.rows.find((r) => r.requirementId === rPayEmail.id)!.acceptanceCriteria).toHaveLength(1);
    expect(m5.coverage.deliverablesWithAcceptanceCriteria.count).toBe(3);

    // Scenario 6: Genuine shared acceptance criteria across UI pages/forms vs whole-system SLA
    const m6 = buildMatrixForCriteria([critSharedUi]);
    expect(m6.rows.find((r) => r.requirementId === rPages.id)!.acceptanceCriteria).toHaveLength(1);
    expect(m6.rows.find((r) => r.requirementId === rBooking.id)!.acceptanceCriteria).toHaveLength(1);
    expect(m6.rows.find((r) => r.requirementId === rApi.id)!.acceptanceCriteria).toHaveLength(0);
    expect(m6.rows.find((r) => r.requirementId === rBookEmail.id)!.acceptanceCriteria).toHaveLength(0);

    const m7 = buildMatrixForCriteria([critSystemConcurrency]);
    expect(m7.rows.find((r) => r.requirementId === rPages.id)!.acceptanceCriteria).toHaveLength(1);
    expect(m7.rows.find((r) => r.requirementId === rBooking.id)!.acceptanceCriteria).toHaveLength(1);
    expect(m7.rows.find((r) => r.requirementId === rApi.id)!.acceptanceCriteria).toHaveLength(1);
    expect(m7.rows.find((r) => r.requirementId === rPayment.id)!.acceptanceCriteria).toHaveLength(1);
    // Outbound messaging artifacts do not inherit runtime concurrent-user SLA without explicit target
    expect(m7.rows.find((r) => r.requirementId === rBookEmail.id)!.acceptanceCriteria).toHaveLength(0);

    // Verify helper preserves accurate matching when invoked directly
    const directMatches = matchAcceptanceCriteriaToItem(
      "Confirmation emails",
      "Automated confirmation emails sent upon booking.",
      m1.acceptanceCriteria,
      rBookEmail.id
    );
    expect(directMatches).toHaveLength(0);
  });
});
