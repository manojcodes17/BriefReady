import { expect, test } from "@playwright/test";

function createMockedGeminiApiResult(rawText: string) {
  const checkedAt = "2026-12-20T12:00:00.000Z";
  const quote1 = "five-page website with a contact form";
  const q1Start = rawText.indexOf(quote1);

  return {
    analysisId: "analysis-e2e-mock-1",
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
        id: "req-1",
        category: "pages_screens",
        title: "Five-page website with contact form",
        description: "Client requested a five-page site with contact form.",
        status: "unclear",
        sourceType: "ai_suggested",
        humanReviewStatus: "pending_review",
        evidence: [
          {
            quote: quote1,
            startOffset: q1Start >= 0 ? q1Start : 0,
            endOffset: (q1Start >= 0 ? q1Start : 0) + quote1.length,
            matchType: "exact",
            occurrenceIndex: 0,
          },
        ],
        verification: {
          status: "unapplicable",
          checkedAt,
          reason:
            "Awaiting Phase 5 deterministic evidence verification before promotion to confirmed scope.",
        },
        clarificationReason:
          "AI extracted this item as potentially stated, kept Unclear pending deterministic evidence verification and human review.",
      },
      {
        id: "req-2",
        category: "hosting_deployment",
        title: "Hosting ownership",
        description: "Hosting account ownership is not stated.",
        status: "missing",
        sourceType: "ai_suggested",
        humanReviewStatus: "pending_review",
        clarificationReason: "Clarify domain and hosting ownership.",
      },
    ],
    ambiguities: [],
    contradictions: [],
    readiness: {
      settledCount: 0,
      applicableTotal: 9,
      totalCategories: 9,
      summaryLabel: "0 of 9 decisions settled",
      categories: [
        {
          category: "pages_screens",
          label: "Pages or screens",
          status: "unresolved",
          reason: "Awaiting evidence verification.",
        },
        {
          category: "functional_features",
          label: "Functional features",
          status: "unresolved",
          reason: "Awaiting evidence verification.",
        },
        {
          category: "content_ownership",
          label: "Content ownership",
          status: "unresolved",
          reason: "No verified commitment yet.",
        },
        {
          category: "deadline",
          label: "Deadline",
          status: "unresolved",
          reason: "No verified commitment yet.",
        },
        {
          category: "budget",
          label: "Budget",
          status: "unresolved",
          reason: "No verified commitment yet.",
        },
        {
          category: "tech_platform_hosting",
          label: "Technology, platform and hosting",
          status: "unresolved",
          reason: "No verified commitment yet.",
        },
        {
          category: "definition_of_done",
          label: "Definition of done and acceptance criteria",
          status: "unresolved",
          reason: "No verified commitment yet.",
        },
        {
          category: "revisions",
          label: "Revisions",
          status: "unresolved",
          reason: "No verified commitment yet.",
        },
        {
          category: "design_style",
          label: "Design style",
          status: "unresolved",
          reason: "No verified commitment yet.",
        },
      ],
    },
    brief: {
      projectType: "Business website",
      overview: {
        value:
          "Five-page website with contact form (Unverified AI candidate summary).",
        originalGeneratedValue:
          "Five-page website with contact form (Unverified AI candidate summary).",
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: [],
      },
      objectives: [],
      confirmedRequirements: [],
      scopeOfWork: {
        confirmedScope: [],
        unresolvedDecisions: [
          {
            id: "unresolved-1",
            text: "Hosting ownership: Clarify domain and hosting ownership.",
            originalGeneratedText:
              "Hosting ownership: Clarify domain and hosting ownership.",
            sourceType: "ai_suggested",
            isEdited: false,
            linkedRequirementIds: ["req-2"],
          },
        ],
        pendingClientApproval: [
          {
            id: "pending-1",
            text: "Five-page website with contact form — Client requested a five-page site with contact form.",
            originalGeneratedText:
              "Five-page website with contact form — Client requested a five-page site with contact form.",
            sourceType: "ai_suggested",
            isEdited: false,
            linkedRequirementIds: ["req-1"],
          },
        ],
        userProposedAdditions: [],
      },
      deliverablesSummary: [],
      timeline: {
        value: "To be confirmed.",
        originalGeneratedValue: "To be confirmed.",
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: [],
      },
      budget: {
        value: "To be confirmed.",
        originalGeneratedValue: "To be confirmed.",
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: [],
      },
      technologyAndPlatform: {
        value: "To be confirmed.",
        originalGeneratedValue: "To be confirmed.",
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: [],
      },
      hostingAndDeployment: {
        value: "To be confirmed.",
        originalGeneratedValue: "To be confirmed.",
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: [],
      },
      responsibilities: { client: [], developer: [] },
      acceptanceCriteria: [],
      revisionExpectations: {
        value: "To be confirmed.",
        originalGeneratedValue: "To be confirmed.",
        sourceType: "ai_suggested",
        isEdited: false,
        linkedRequirementIds: [],
      },
      itemsToBeConfirmed: [],
      humanReviewNotice: "Draft — Requires Human Review",
    },
    deliverables: [],
    questions: [
      {
        id: "q-1",
        priority: "high",
        impactArea: "client_responsibility",
        category: "hosting_deployment",
        question: "Who will own and pay for hosting and domain registration?",
        rationale: "Blocks deployment planning.",
        relatedRequirementIds: [],
      },
    ],
    clientMessage:
      "Hi team, could you clarify who will own hosting and domain registration?",
    warnings: [
      "Phase 3 AI extraction mode: extracted requirements remain unverified candidates until deterministic verification.",
    ],
  };
}

test.describe("Phase 3 live intake workflow (mocked /api/analyze integration)", () => {
  test("prevents duplicate requests during submission and navigates on valid Gemini result", async ({
    page,
  }) => {
    const requestText =
      "We need a five-page website with a contact form and budget clarity.";
    let apiCalls = 0;

    await page.route("**/api/analyze", async (route) => {
      apiCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 200));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          result: createMockedGeminiApiResult(requestText),
          meta: {
            processingMode: "gemini",
            validatedCharacterCount: requestText.length,
            configuredModel: "gemini-3.5-flash-lite",
            aiConfigured: true,
          },
        }),
      });
    });

    await page.goto("/");
    await page.getByLabel("Client project request").fill(requestText);

    const submitButton = page.getByRole("button", { name: "Analyze Brief" });
    await submitButton.click();

    await expect(
      page.getByRole("button", { name: "Analyzing..." })
    ).toBeDisabled();

    // Even if a script or rapid keyboard Enter triggers form submit while in flight,
    // submittingRef + isSubmitting lock ensures zero duplicate API requests.
    await page.evaluate(() => {
      const form = document.querySelector("#intake-form form");
      if (form instanceof HTMLFormElement) {
        form.requestSubmit();
      }
    });

    await expect(page).toHaveURL(/\/review$/);
    expect(apiCalls).toBe(1);
    await expect(page.getByText("Development UI Preview Fixture")).toHaveCount(0);
    await expect(page.getByText("0 of 9 decisions settled")).toBeVisible();
    await expect(page.getByText(/Highlighted offset/i)).toHaveCount(0);

    const hasMobileOrDesktopOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(hasMobileOrDesktopOverflow).toBe(false);

    await page.getByRole("link", { name: /Open Project Brief/i }).click();
    await expect(page).toHaveURL(/\/brief$/);
    await expect(page.getByText("Confirmed scope (0)")).toBeVisible();
    await expect(page.getByText("0 of 0 completed")).toBeVisible();
  });

  test("preserves input without substituting fixtures on rate-limit error and succeeds on retry", async ({
    page,
  }) => {
    const requestText =
      "We need a five-page website with a contact form for our clinic.";
    let attempt = 0;

    await page.route("**/api/analyze", async (route) => {
      attempt += 1;
      if (attempt === 1) {
        await route.fulfill({
          status: 429,
          contentType: "application/json",
          body: JSON.stringify({
            error: {
              code: "RATE_LIMITED",
              message:
                "Gemini API rate limit or quota reached. Please wait briefly and try again.",
              retryable: true,
              retryAfterSeconds: 15,
            },
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          result: createMockedGeminiApiResult(requestText),
        }),
      });
    });

    await page.goto("/");
    const textarea = page.getByLabel("Client project request");
    await textarea.fill(requestText);
    await page.getByRole("button", { name: "Analyze Brief" }).click();

    await expect(
      page.getByText("Rate limit or quota reached", { exact: true })
    ).toBeVisible();
    await expect(textarea).toHaveValue(requestText);

    await page.getByRole("button", { name: "Retry analysis" }).click();
    await expect(page).toHaveURL(/\/review$/);
    expect(attempt).toBe(2);
  });

  test("renders separate clickable ambiguity warning cards and preserves ambiguity underlines beneath overlapping broader quotes", async ({
    page,
  }) => {
    const requestText =
      "We need a modern and user-friendly website that is fast and secure.";
    const checkedAt = "2026-12-20T14:55:00.000Z";
    const fullQuote = "modern and user-friendly website that is fast and secure";
    const fullStart = requestText.indexOf(fullQuote);

    const makeQuote = (term: string) => {
      const start = requestText.indexOf(term);
      return {
        quote: term,
        startOffset: start,
        endOffset: start + term.length,
        matchType: "exact",
        occurrenceIndex: 0,
      };
    };

    const resultPayload = {
      ...createMockedGeminiApiResult(
        "We need a five-page website with a contact form. We need a modern and user-friendly website that is fast and secure."
      ),
      request: {
        rawText: requestText,
        submittedAt: checkedAt,
        characterCount: requestText.length,
      },
      requirements: [
        {
          id: "req-broad-ux",
          category: "non_functional",
          title: "Website quality and UX targets",
          description: "Client expects modern, user-friendly, fast, and secure behavior.",
          status: "unclear",
          sourceType: "ai_suggested",
          humanReviewStatus: "pending_review",
          evidence: [
            {
              quote: fullQuote,
              startOffset: fullStart,
              endOffset: fullStart + fullQuote.length,
              matchType: "exact",
              occurrenceIndex: 0,
            },
          ],
          verification: {
            status: "unapplicable",
            checkedAt,
            reason: "Awaiting deterministic verification.",
          },
          clarificationReason: "Requires measurable targets.",
        },
      ],
      ambiguities: [
        {
          id: "amb-1",
          term: "modern",
          evidence: makeQuote("modern"),
          explanation: "Subjective styling reference.",
          suggestedQuestion: "Share visual design examples.",
        },
        {
          id: "amb-2",
          term: "user-friendly",
          evidence: makeQuote("user-friendly"),
          explanation: "Requires usability and accessibility criteria.",
          suggestedQuestion: "Which WCAG or workflow targets apply?",
        },
        {
          id: "amb-3",
          term: "fast",
          evidence: makeQuote("fast"),
          explanation: "Needs page load budget.",
          suggestedQuestion: "What load speed threshold applies?",
        },
        {
          id: "amb-4",
          term: "secure",
          evidence: makeQuote("secure"),
          explanation: "Needs authentication and protection scope.",
          suggestedQuestion: "Which security controls are required?",
        },
      ],
    };

    await page.route("**/api/analyze", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ result: resultPayload }),
      });
    });

    await page.goto("/");
    await page.getByLabel("Client project request").fill(requestText);
    await page.getByRole("button", { name: "Analyze Brief" }).click();

    await expect(page).toHaveURL(/\/review$/);
    const ambSection = page.getByRole("region", {
      name: "Ambiguous wording detected",
    });
    await expect(
      ambSection.getByText("Ambiguous expressions detected (4)")
    ).toBeVisible();

    for (const term of ["modern", "user-friendly", "fast", "secure"]) {
      await expect(
        ambSection.getByRole("button", { name: new RegExp(term, "i") })
      ).toBeVisible();
    }

    const originalTabButton = page.getByRole("button", {
      name: "Original Request",
    });
    if (await originalTabButton.isVisible()) {
      await originalTabButton.click();
    }

    // Broad active highlight preserves individual dashed ambiguity markers beneath it
    await expect(
      page.locator('[data-evidence-active="true"][data-ambiguity-term="user-friendly"]')
    ).toBeVisible();
    await expect(
      page.locator('[data-evidence-active="true"][data-ambiguity-term="secure"]')
    ).toBeVisible();

    // Clicking individual ambiguity card highlights only that exact term
    await ambSection.getByRole("button", { name: /user-friendly/i }).click();
    await expect(
      page.locator('[data-evidence-active="true"]')
    ).toHaveText("user-friendly");
  });
});
