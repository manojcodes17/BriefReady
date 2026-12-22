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
        explicitExclusions: [],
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

  test("verifies confirmed deliverables, readiness updates, and zero sticky-navbar overlap during anchor & mobile source jumps", async ({
    page,
  }) => {
    const requestText =
      "We need a five-page website with a contact form. Our budget is ₹25,000 and delivery is required by 15 January 2027. We do not require online payments.";
    const checkedAt = "2026-12-20T15:30:00.000Z";
    const q1 = "five-page website";
    const q2 = "contact form";
    const q3 = "We do not require online payments.";

    const s1 = requestText.indexOf(q1);
    const s2 = requestText.indexOf(q2);
    const s3 = requestText.indexOf(q3);

    const verifiedResult = {
      ...createMockedGeminiApiResult(requestText),
      requirements: [
        {
          id: "req-1",
          category: "pages_screens",
          title: "Five-page website",
          description: "Deliver a five-page website.",
          status: "confirmed",
          sourceType: "client_stated",
          humanReviewStatus: "pending_review",
          evidence: [
            {
              quote: q1,
              startOffset: s1,
              endOffset: s1 + q1.length,
              matchType: "exact",
              occurrenceIndex: 0,
            },
          ],
          verification: {
            status: "verified",
            checkedAt,
            reason: "Verified verbatim quotation passed deterministic checks.",
          },
        },
        {
          id: "req-2",
          category: "functional",
          title: "Contact form",
          description: "Include a contact form.",
          status: "confirmed",
          sourceType: "client_stated",
          humanReviewStatus: "pending_review",
          evidence: [
            {
              quote: q2,
              startOffset: s2,
              endOffset: s2 + q2.length,
              matchType: "exact",
              occurrenceIndex: 0,
            },
          ],
          verification: {
            status: "verified",
            checkedAt,
            reason: "Verified verbatim quotation passed deterministic checks.",
          },
        },
        {
          id: "req-3",
          category: "functional",
          title: "Explicit exclusion: Online payments",
          description: "Client excluded online payments.",
          status: "unclear",
          sourceType: "ai_suggested",
          humanReviewStatus: "pending_review",
          evidence: [
            {
              quote: q3,
              startOffset: s3,
              endOffset: s3 + q3.length,
              matchType: "exact",
              occurrenceIndex: 0,
            },
          ],
          verification: {
            status: "verified",
            checkedAt,
            reason: "Explicit exclusion verified in source text.",
          },
          clarificationReason: "Keep out of active deliverables.",
        },
      ],
      readiness: {
        settledCount: 4,
        applicableTotal: 9,
        totalCategories: 9,
        summaryLabel: "4 of 9 decisions settled",
        categories: [
          {
            category: "pages_screens",
            label: "Pages or screens",
            status: "settled",
            reason: "Five-page website verified.",
          },
          {
            category: "functional_features",
            label: "Functional features",
            status: "settled",
            reason: "Contact form verified.",
          },
          {
            category: "content_ownership",
            label: "Content ownership",
            status: "unresolved",
            reason: "Unspecified.",
          },
          {
            category: "deadline",
            label: "Deadline",
            status: "settled",
            reason: "15 January 2027 verified.",
          },
          {
            category: "budget",
            label: "Budget",
            status: "settled",
            reason: "₹25,000 verified.",
          },
          {
            category: "tech_platform_hosting",
            label: "Technology, platform & hosting",
            status: "unresolved",
            reason: "Unspecified.",
          },
          {
            category: "definition_of_done",
            label: "Definition of done & acceptance",
            status: "unresolved",
            reason: "Unspecified.",
          },
          {
            category: "revisions",
            label: "Revisions",
            status: "unresolved",
            reason: "Unspecified.",
          },
          {
            category: "design_style",
            label: "Design style",
            status: "unresolved",
            reason: "Unspecified.",
          },
        ],
      },
      brief: {
        ...createMockedGeminiApiResult(requestText).brief,
        overview: {
          value:
            "Verified business website scope: Five-page website; contact form. Verified budget: \"Our budget is ₹25,000\". Verified schedule commitments: \"15 January 2027\". Explicit exclusions: Online payments.",
          originalGeneratedValue:
            "Verified business website scope: Five-page website; contact form. Verified budget: \"Our budget is ₹25,000\". Verified schedule commitments: \"15 January 2027\". Explicit exclusions: Online payments.",
          sourceType: "client_stated",
          isEdited: false,
          linkedRequirementIds: ["req-1", "req-2"],
        },
        scopeOfWork: {
          confirmedScope: [
            {
              id: "scope-1",
              text: "Five-page website — Deliver a five-page website.",
              originalGeneratedText:
                "Five-page website — Deliver a five-page website.",
              sourceType: "client_stated",
              isEdited: false,
              linkedRequirementIds: ["req-1"],
            },
          ],
          explicitExclusions: [
            {
              id: "excl-1",
              text: 'Explicit exclusion: Online payments — Explicitly excluded. Client excluded online payments. (Source quote: "We do not require online payments.")',
              originalGeneratedText:
                'Explicit exclusion: Online payments — Explicitly excluded. Client excluded online payments. (Source quote: "We do not require online payments.")',
              sourceType: "client_stated",
              isEdited: false,
              linkedRequirementIds: ["req-3"],
            },
          ],
          unresolvedDecisions: [],
          pendingClientApproval: [],
          userProposedAdditions: [],
        },
      },
      deliverables: [
        {
          id: "del-1",
          title: "Five-page website",
          description: "Deliver a five-page website.",
          supportingRequirementId: "req-1",
          supportingQuote: q1,
          sourceType: "client_stated",
          completed: false,
        },
        {
          id: "del-2",
          title: "Contact form",
          description: "Include a contact form.",
          supportingRequirementId: "req-2",
          supportingQuote: q2,
          sourceType: "client_stated",
          completed: false,
        },
      ],
    };

    await page.route("**/api/analyze", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ result: verifiedResult }),
      });
    });

    await page.goto("/");
    await page.getByLabel("Client project request").fill(requestText);
    await page.getByRole("button", { name: "Analyze Brief" }).click();
    await expect(page).toHaveURL(/\/review$/);
    await expect(page.getByText("4 of 9 decisions settled")).toBeVisible();

    // Check mobile Jump to source quote scrolls Original Request panel below sticky header
    const vp = page.viewportSize();
    if (vp && vp.width < 1024) {
      await page.getByRole("button", { name: /Jump to source quote/i }).first().click();
      await page.waitForTimeout(250);
      const headerBottom = await page
        .locator("header")
        .first()
        .evaluate((el) => el.getBoundingClientRect().bottom);
      const panelTop = await page
        .locator("#original-request-panel")
        .evaluate((el) => el.getBoundingClientRect().top);
      expect(panelTop).toBeGreaterThanOrEqual(headerBottom - 4);
    } else {
      // Navigate to Brief while preserving Zustand memory, verify exclusions bucket & anchor scroll
      await page.getByRole("link", { name: "Open Project Brief" }).click();
      await expect(page).toHaveURL(/\/brief$/);
      await expect(page.getByText("0 of 2 completed")).toBeVisible();
      await expect(
        page.getByRole("heading", { name: /Explicit exclusions \/ Out of scope/i })
      ).toBeVisible();
      await expect(
        page.getByRole("checkbox", { name: /Five-page website/i })
      ).toBeVisible();
      await expect(
        page.getByRole("checkbox", { name: /Online payments/i })
      ).toHaveCount(0);

      // Verify anchor scroll navigation keeps target heading below sticky navbar
      await page.getByRole("link", { name: "How It Works" }).first().click();
      await expect(page).toHaveURL(/\/#how-it-works$/);
      await page.waitForTimeout(250);
      const headerBottom = await page
        .locator("header")
        .first()
        .evaluate((el) => el.getBoundingClientRect().bottom);
      const headingTop = await page
        .locator("#how-it-works-heading")
        .evaluate((el) => el.getBoundingClientRect().top);
      expect(headingTop).toBeGreaterThanOrEqual(headerBottom - 2);
      return;
    }

    // Check deliverables checklist on mobile preserving Zustand in-memory state
    await page.getByRole("link", { name: "Open Project Brief" }).click();
    await expect(page).toHaveURL(/\/brief$/);
    await expect(page.getByText("0 of 2 completed")).toBeVisible();
    await expect(
      page.getByRole("checkbox", { name: /Five-page website/i })
    ).toBeVisible();
    await expect(
      page.getByRole("checkbox", { name: /Online payments/i })
    ).toHaveCount(0);
  });

  test("splits independently implementable capabilities into separate deliverable checkboxes and keeps count-only Pages or screens unresolved", async ({
    page,
  }) => {
    const requestText =
      "The website must have five pages with customer login and order tracking. Budget is ₹50,000.";
    const checkedAt = "2026-12-20T16:10:00.000Z";
    const sPages = requestText.indexOf("five pages");
    const sLogin = requestText.indexOf("customer login");
    const sTrack = requestText.indexOf("order tracking");

    const base = createMockedGeminiApiResult(requestText);
    const phase6Result = {
      ...base,
      requirements: [
        {
          id: "req-pages",
          category: "pages_screens",
          title: "Five pages",
          description: "The website must have five pages.",
          status: "confirmed",
          sourceType: "client_stated",
          humanReviewStatus: "pending_review",
          evidence: [
            {
              quote: "five pages",
              startOffset: sPages,
              endOffset: sPages + "five pages".length,
              matchType: "exact",
              occurrenceIndex: 0,
            },
          ],
          verification: { status: "verified", checkedAt },
        },
        {
          id: "req-login",
          category: "functional",
          title: "Customer login",
          description: "Provide customer login functionality.",
          status: "confirmed",
          sourceType: "client_stated",
          humanReviewStatus: "pending_review",
          evidence: [
            {
              quote: "customer login",
              startOffset: sLogin,
              endOffset: sLogin + "customer login".length,
              matchType: "exact",
              occurrenceIndex: 0,
            },
          ],
          verification: { status: "verified", checkedAt },
        },
        {
          id: "req-track",
          category: "functional",
          title: "Order tracking",
          description: "Provide order tracking functionality.",
          status: "confirmed",
          sourceType: "client_stated",
          humanReviewStatus: "pending_review",
          evidence: [
            {
              quote: "order tracking",
              startOffset: sTrack,
              endOffset: sTrack + "order tracking".length,
              matchType: "exact",
              occurrenceIndex: 0,
            },
          ],
          verification: { status: "verified", checkedAt },
        },
        {
          id: "req-page-names",
          category: "pages_screens",
          title: "Clarify: Specific names and purpose of each page?",
          description:
            "Open clarification question — Page count is stated, but individual page names are omitted.",
          status: "missing",
          sourceType: "ai_suggested",
          humanReviewStatus: "pending_review",
          clarificationReason: "Confirm exact page names before design.",
        },
      ],
      readiness: {
        ...base.readiness,
        settledCount: 2,
        applicableTotal: 9,
        summaryLabel: "2 of 9 decisions settled",
        categories: base.readiness.categories.map((cat) => {
          if (cat.category === "pages_screens") {
            return {
              ...cat,
              status: "unresolved",
              reason:
                "Page count is confirmed, while individual page names remain unresolved.",
            };
          }
          if (cat.category === "functional_features" || cat.category === "budget") {
            return {
              ...cat,
              status: "settled",
              reason: "Verified commitments settled.",
            };
          }
          return cat;
        }),
      },
      deliverables: [
        {
          id: "del-1",
          title: "Five pages",
          description: "The website must have five pages.",
          supportingRequirementId: "req-pages",
          supportingQuote: "five pages",
          sourceType: "client_stated",
          completed: false,
        },
        {
          id: "del-2",
          title: "Customer login",
          description: "Provide customer login functionality.",
          supportingRequirementId: "req-login",
          supportingQuote: "customer login",
          sourceType: "client_stated",
          completed: false,
        },
        {
          id: "del-3",
          title: "Order tracking",
          description: "Provide order tracking functionality.",
          supportingRequirementId: "req-track",
          supportingQuote: "order tracking",
          sourceType: "client_stated",
          completed: false,
        },
      ],
    };

    await page.route("**/api/analyze", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ result: phase6Result }),
      });
    });

    await page.goto("/");
    await page.getByLabel("Client project request").fill(requestText);
    await page.getByRole("button", { name: "Analyze Brief" }).click();
    await expect(page).toHaveURL(/\/review$/);

    await page.getByRole("button", { name: /Show 9-category breakdown/i }).click();
    await expect(
      page.getByText(/Page count is confirmed, while individual page names remain unresolved/i)
    ).toBeVisible();

    await page.getByRole("link", { name: "Open Project Brief" }).click();
    await expect(page).toHaveURL(/\/brief$/);
    await expect(page.getByText("0 of 3 completed")).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /Customer login/i })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /Order tracking/i })).toBeVisible();
    await page.getByRole("checkbox", { name: /Customer login/i }).click();
    await expect(page.getByText("1 of 3 completed")).toBeVisible();
  });

  test("supports inline requirement editing, notes, evidence review, item removal, and draft reset inside BriefEditor while keeping conflicting budgets and deadlines unresolved", async ({
    page,
  }) => {
    const requestText =
      "We need customer login. Our budget is ₹25,000. Wait, our budget is ₹60,000. Complete within three days, or final delivery next month.";
    const checkedAt = "2026-12-20T16:35:00.000Z";
    const sLogin = requestText.indexOf("customer login");

    const base = createMockedGeminiApiResult(requestText);
    const conflictBriefResult = {
      ...base,
      requirements: [
        {
          id: "req-login",
          category: "functional",
          title: "Customer login",
          description: "Provide customer login workflow.",
          status: "confirmed",
          sourceType: "client_stated",
          humanReviewStatus: "pending_review",
          evidence: [
            {
              quote: "customer login",
              startOffset: sLogin,
              endOffset: sLogin + "customer login".length,
              matchType: "exact",
              occurrenceIndex: 0,
            },
          ],
          verification: { status: "verified", checkedAt },
        },
      ],
      brief: {
        ...base.brief,
        confirmedRequirements: [
          {
            id: "conf-req-1",
            text: 'Customer login: Provide customer login workflow. (Source quote: "customer login")',
            originalGeneratedText:
              'Customer login: Provide customer login workflow. (Source quote: "customer login")',
            sourceType: "client_stated",
            isEdited: false,
            linkedRequirementIds: ["req-login"],
          },
        ],
        budget: {
          value:
            "To be confirmed. Potential budget conflict detected — clarify agreed budget ceiling before locking commercial terms.",
          originalGeneratedValue:
            "To be confirmed. Potential budget conflict detected — clarify agreed budget ceiling before locking commercial terms.",
          sourceType: "ai_suggested",
          isEdited: false,
          linkedRequirementIds: [],
        },
        timeline: {
          value:
            "To be confirmed. Potential timeline conflict detected — confirm final milestone and launch dates before locking schedule.",
          originalGeneratedValue:
            "To be confirmed. Potential timeline conflict detected — confirm final milestone and launch dates before locking schedule.",
          sourceType: "ai_suggested",
          isEdited: false,
          linkedRequirementIds: [],
        },
      },
      deliverables: [
        {
          id: "del-1",
          title: "Customer login",
          description: "Provide customer login workflow.",
          supportingRequirementId: "req-login",
          supportingQuote: "customer login",
          sourceType: "client_stated",
          completed: false,
        },
      ],
    };

    await page.route("**/api/analyze", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ result: conflictBriefResult }),
      });
    });

    await page.goto("/");
    await page.getByLabel("Client project request").fill(requestText);
    await page.getByRole("button", { name: "Analyze Brief" }).click();
    await expect(page).toHaveURL(/\/review$/);

    await page.getByRole("link", { name: "Open Project Brief" }).click();
    await expect(page).toHaveURL(/\/brief$/);

    // Conflicting budget and timeline must remain unresolved
    await expect(page.getByLabel("Budget")).toHaveValue(/Potential budget conflict/i);
    await expect(page.getByLabel("Timeline")).toHaveValue(/Potential timeline conflict/i);

    // Inspect inline supporting evidence right inside BriefEditor
    await page.getByRole("button", { name: "Evidence" }).first().click();
    await expect(page.getByText(/Verified client quotation:/i)).toBeVisible();

    // Edit confirmed requirement description + add note -> attribution updates cleanly
    await page
      .getByRole("button", { name: /Edit item Customer login:/i })
      .click();
    await page
      .getByLabel(/Item text/i)
      .fill("Customer login with email verification");
    await page
      .getByLabel(/Developer or client note/i)
      .fill("Verify SMTP provider before sprint 1");
    await page.getByRole("button", { name: "Save item" }).click();

    const briefEditor = page.getByRole("region", {
      name: "Structured project brief",
    });
    await expect(
      briefEditor.getByText("Customer login with email verification")
    ).toBeVisible();
    await expect(
      page.getByText("Note: Verify SMTP provider before sprint 1")
    ).toBeVisible();
    await expect(page.getByText("Modified", { exact: true })).toBeVisible();

    // Remove the item and reset draft to restore original verified item
    await page
      .getByRole("button", { name: /Remove item Customer login with email verification/i })
      .click();
    await expect(
      page.getByText("No confirmed requirements verified yet.")
    ).toBeVisible();

    await page.getByRole("button", { name: "Reset draft" }).click();
    await expect(
      page.getByText(/Provide customer login workflow/i).first()
    ).toBeVisible();
  });

  test("supports priority filtering, rationale/scope linking, question selection, client message customization, and reset on Clarification Questions page", async ({
    page,
  }) => {
    const requestText =
      "We need a modern website with customer login. Our budget and launch timeline are not yet fixed.";
    const base = createMockedGeminiApiResult(requestText);
    const qResult = {
      ...base,
      questions: [
        {
          id: "q-1",
          priority: "high",
          impactArea: "cost",
          category: "budget",
          question: "What budget ceiling is approved for this project?",
          rationale: "Blocks estimating backend architecture and scope.",
          relatedRequirementIds: ["req-missing-budget"],
        },
        {
          id: "q-2",
          priority: "medium",
          impactArea: "client_responsibility",
          category: "hosting_deployment",
          question:
            "Who owns the domain and hosting account and manages deployment access?",
          rationale:
            "Clarifies hosting billing, platform selection, and administrative credentials.",
          relatedRequirementIds: ["req-hosting"],
        },
        {
          id: "q-3",
          priority: "low",
          impactArea: "scope",
          category: "design",
          question: "Which visual reference websites reflect your preferred style?",
          rationale: "Translates subjective style preferences into concrete layout references.",
          relatedRequirementIds: [],
        },
      ],
      requirements: [
        {
          id: "req-missing-budget",
          category: "budget",
          title: "Clarify: Project budget ceiling?",
          description: "Open clarification question — Budget is not stated.",
          status: "missing",
          sourceType: "ai_suggested",
          humanReviewStatus: "pending_review",
          clarificationReason: "Needed to lock commercial range.",
        },
        {
          id: "req-hosting",
          category: "hosting_deployment",
          title: "Clarify: Hosting & domain ownership?",
          description: "Open clarification question — Hosting owner omitted.",
          status: "missing",
          sourceType: "ai_suggested",
          humanReviewStatus: "pending_review",
          clarificationReason: "Clarify domain and hosting ownership.",
        },
      ],
      clientMessage: [
        "Hi team, thank you for sharing the details for your business website.",
        "",
        "Before finalizing scope, timeline, and deliverables, could you please clarify a few key points:",
        "",
        "1. What budget ceiling is approved for this project?",
        "2. Who owns the domain and hosting account and manages deployment access?",
        "3. Which visual reference websites reflect your preferred style?",
        "",
        "Once confirmed, we will finalize the project brief and lock confirmed deliverables.",
      ].join("\n"),
    };

    await page.route("**/api/analyze", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ result: qResult }),
      });
    });

    await page.goto("/");
    await page.getByLabel("Client project request").fill(requestText);
    await page.getByRole("button", { name: "Analyze Brief" }).click();
    await expect(page).toHaveURL(/\/review$/);

    await page.getByRole("link", { name: "Open Project Brief" }).click();
    await expect(page).toHaveURL(/\/brief$/);
    await page
      .getByRole("link", { name: /Proceed to Clarification Questions/i })
      .click();
    await expect(page).toHaveURL(/\/questions$/);

    // Filter by Medium priority, verify non-matching sections hide cleanly, then restore All
    await page
      .getByRole("button", { name: /Filter Medium — Affects Price \(1\)/i })
      .click();
    await expect(
      page.getByText("Medium — Affects Price (1)")
    ).toBeVisible();
    await expect(page.getByText("High — Blocks Work (1)")).toHaveCount(0);

    await page.getByRole("button", { name: "All (3)" }).click();
    await expect(page.getByText("High — Blocks Work (1)")).toBeVisible();

    // Linked scope pill appears inside Why this matters drawer
    await expect(page.getByText("Related scope items:")).toBeVisible();
    await expect(
      page.getByText("Clarify: Project budget ceiling?").first()
    ).toBeVisible();

    // Unchecking one question automatically excludes it from generated client message draft
    const includeCheckboxes = page.getByRole("checkbox", {
      name: "Include in message",
    });
    await includeCheckboxes.nth(1).click();
    const messageBox = page.getByLabel("Client-ready clarification message");
    await expect(messageBox).not.toHaveValue(/Who owns the domain and hosting/i);
    await expect(page.getByText(/2 of 3 questions selected/i)).toBeVisible();

    // Manual edits survive navigation to /brief and back to /questions
    await messageBox.fill("Custom clarification follow-up for Friday call.");
    await expect(page.getByText("Modified from generated draft")).toBeVisible();

    await page.getByRole("link", { name: "Back to Project Brief" }).click();
    await expect(page).toHaveURL(/\/brief$/);
    await page
      .getByRole("link", { name: /Proceed to Clarification Questions/i })
      .click();
    await expect(page).toHaveURL(/\/questions$/);
    await expect(messageBox).toHaveValue(
      "Custom clarification follow-up for Friday call."
    );

    // Reset restores full generated draft and all 3 selected questions
    await page.getByRole("button", { name: "Reset message" }).click();
    await expect(messageBox).toHaveValue(/Who owns the domain and hosting/i);
    await expect(page.getByText(/3 of 3 questions selected/i)).toBeVisible();

    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);
  });

  test("maintains strict 9-category readiness badges, separates all 5 scope-lock boundaries, and demotes user-edited confirmed items to Pending client approval until reset", async ({
    page,
  }) => {
    const requestText =
      "We need a headless backend API only service with customer login. We do not require online payments in the first release. Our budget is ₹25,000, wait—our max budget is ₹60,000.";
    const checkedAt = "2026-12-20T17:20:00.000Z";
    const sLogin = requestText.indexOf("customer login");

    const base = createMockedGeminiApiResult(requestText);
    const scopeLockResult = {
      ...base,
      projectType: "Headless API / Backend service",
      readiness: {
        settledCount: 1,
        applicableTotal: 7,
        totalCategories: 9 as const,
        summaryLabel: "1 of 7 decisions settled",
        categories: [
          {
            category: "pages_screens",
            label: "Pages or screens",
            status: "not_applicable",
            reason: "Backend / API service without user interface screens requested.",
          },
          {
            category: "functional_features",
            label: "Functional features",
            status: "settled",
            reason: "1 verified commitment settled.",
          },
          {
            category: "content_ownership",
            label: "Content ownership",
            status: "unresolved",
            reason: "No confirmed decision recorded yet.",
          },
          {
            category: "deadline",
            label: "Deadline",
            status: "unresolved",
            reason: "No target date specified.",
          },
          {
            category: "budget",
            label: "Budget",
            status: "unresolved",
            reason: "Conflicting budget amounts.",
          },
          {
            category: "tech_platform_hosting",
            label: "Technology, platform and hosting",
            status: "unresolved",
            reason: "Hosting omitted.",
          },
          {
            category: "definition_of_done",
            label: "Definition of done and acceptance criteria",
            status: "unresolved",
            reason: "Acceptance criteria omitted.",
          },
          {
            category: "revisions",
            label: "Revisions",
            status: "unresolved",
            reason: "Revisions omitted.",
          },
          {
            category: "design_style",
            label: "Design style",
            status: "not_applicable",
            reason: "Backend / API service without user interface screens requested.",
          },
        ],
      },
      requirements: [
        {
          id: "req-api-login",
          category: "functional",
          title: "Customer login",
          description: "Token authentication API endpoint.",
          status: "confirmed",
          sourceType: "client_stated",
          humanReviewStatus: "pending_review",
          evidence: [
            {
              quote: "customer login",
              startOffset: sLogin,
              endOffset: sLogin + "customer login".length,
              matchType: "exact",
              occurrenceIndex: 0,
            },
          ],
          verification: { status: "verified", checkedAt },
        },
      ],
      brief: {
        ...base.brief,
        projectType: "Headless API / Backend service",
        confirmedRequirements: [
          {
            id: "conf-req-1",
            text: 'Customer login: Token authentication API endpoint. (Source quote: "customer login")',
            originalGeneratedText:
              'Customer login: Token authentication API endpoint. (Source quote: "customer login")',
            sourceType: "client_stated",
            isEdited: false,
            linkedRequirementIds: ["req-api-login"],
          },
        ],
        scopeOfWork: {
          confirmedScope: [
            {
              id: "scope-1",
              text: "Customer login — Token authentication API endpoint.",
              originalGeneratedText:
                "Customer login — Token authentication API endpoint.",
              sourceType: "client_stated",
              isEdited: false,
              linkedRequirementIds: ["req-api-login"],
            },
          ],
          explicitExclusions: [
            {
              id: "excl-1",
              text: 'Explicit exclusion: Online payments — Excluded in the first release.',
              originalGeneratedText:
                'Explicit exclusion: Online payments — Excluded in the first release.',
              sourceType: "client_stated",
              isEdited: false,
              linkedRequirementIds: [],
            },
          ],
          unresolvedDecisions: [
            {
              id: "unresolved-1",
              text: "Resolve conflict candidate: Budget conflict",
              originalGeneratedText: "Resolve conflict candidate: Budget conflict",
              sourceType: "ai_suggested",
              isEdited: false,
              linkedRequirementIds: [],
            },
          ],
          pendingClientApproval: [],
          userProposedAdditions: [],
        },
      },
      deliverables: [
        {
          id: "del-1",
          title: "Customer login",
          description: "Token authentication API endpoint.",
          supportingRequirementId: "req-api-login",
          supportingQuote: "customer login",
          sourceType: "client_stated",
          completed: false,
        },
      ],
    };

    await page.route("**/api/analyze", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ result: scopeLockResult }),
      });
    });

    await page.goto("/");
    await page.getByLabel("Client project request").fill(requestText);
    await page.getByRole("button", { name: "Analyze Brief" }).click();
    await expect(page).toHaveURL(/\/review$/);

    // Readiness denominator adjustment explanation and explicit category status badges
    await expect(page.getByText("1 of 7 decisions settled")).toBeVisible();
    await expect(
      page.getByText(/Denominator adjusted from 9 to 7/i)
    ).toBeVisible();
    await page.getByRole("button", { name: /Show 9-category breakdown/i }).click();
    await expect(page.getByText("Not applicable", { exact: true }).first()).toBeVisible();

    await page.getByRole("link", { name: "Open Project Brief" }).click();
    await expect(page).toHaveURL(/\/brief$/);

    await expect(page.getByText("Confirmed scope (1)")).toBeVisible();
    await expect(page.getByText("Pending client approval (0)")).toBeVisible();

    // Edit confirmed requirement -> demoted out of Confirmed scope into Pending client approval
    await page
      .getByRole("button", { name: /Edit item Customer login:/i })
      .click();
    await page
      .getByLabel(/Item text/i)
      .fill("Customer login with hardware MFA keys");
    await page.getByRole("button", { name: "Save item" }).click();

    await expect(page.getByText("Confirmed scope (0)")).toBeVisible();
    await expect(page.getByText("Pending client approval (1)")).toBeVisible();
    await expect(
      page.getByText("Customer login with hardware MFA keys").nth(1)
    ).toBeVisible();

    // Checking deliverable does NOT imply client approval
    await page.getByRole("checkbox", { name: /Customer login/i }).click();
    await expect(page.getByText("1 of 1 completed")).toBeVisible();
    await expect(page.getByText("Confirmed scope (0)")).toBeVisible();

    // Reset draft restores confirmedScope cleanly
    await page.getByRole("button", { name: "Reset draft" }).click();
    await expect(page.getByText("Confirmed scope (1)")).toBeVisible();
    await expect(page.getByText("Pending client approval (0)")).toBeVisible();

    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);
  });

  test("distinguishes edited requirements awaiting approval, explains unchanged deliverables in UI & clipboard exports, removes internal phase jargon, and passes keyboard & tablet/mobile checks", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);

    const requestText =
      "We need customer login and order tracking. Budget is ₹50,000 and launch is 10 February 2027.";
    const checkedAt = "2026-12-20T17:45:00.000Z";
    const sLogin = requestText.indexOf("customer login");
    const sTrack = requestText.indexOf("order tracking");

    const base = createMockedGeminiApiResult(requestText);
    const phase10Result = {
      ...base,
      warnings: [
        "Verification summary (gemini-3.5-flash-lite · Web application): 2 confirmed from verified client quotes, 0 needing clarification or excluded, 0 open decision prompt(s).",
      ],
      requirements: [
        {
          id: "req-login",
          category: "functional",
          title: "Customer login",
          description: "Provide customer login.",
          status: "confirmed",
          sourceType: "client_stated",
          humanReviewStatus: "pending_review",
          evidence: [
            {
              quote: "customer login",
              startOffset: sLogin,
              endOffset: sLogin + "customer login".length,
              matchType: "exact",
              occurrenceIndex: 0,
            },
          ],
          verification: {
            status: "verified",
            checkedAt,
            reason: "Concrete specification verified directly against client wording.",
            semanticNote:
              "Evidence verification passed: source quote and surrounding context support this requirement.",
          },
        },
        {
          id: "req-track",
          category: "functional",
          title: "Order tracking",
          description: "Provide order tracking.",
          status: "confirmed",
          sourceType: "client_stated",
          humanReviewStatus: "pending_review",
          evidence: [
            {
              quote: "order tracking",
              startOffset: sTrack,
              endOffset: sTrack + "order tracking".length,
              matchType: "exact",
              occurrenceIndex: 0,
            },
          ],
          verification: {
            status: "verified",
            checkedAt,
            reason: "Concrete specification verified directly against client wording.",
          },
        },
      ],
      brief: {
        ...base.brief,
        confirmedRequirements: [
          {
            id: "conf-req-1",
            text: 'Customer login: Provide customer login. (Source quote: "customer login")',
            originalGeneratedText:
              'Customer login: Provide customer login. (Source quote: "customer login")',
            sourceType: "client_stated",
            isEdited: false,
            linkedRequirementIds: ["req-login"],
          },
          {
            id: "conf-req-2",
            text: 'Order tracking: Provide order tracking. (Source quote: "order tracking")',
            originalGeneratedText:
              'Order tracking: Provide order tracking. (Source quote: "order tracking")',
            sourceType: "client_stated",
            isEdited: false,
            linkedRequirementIds: ["req-track"],
          },
        ],
        scopeOfWork: {
          ...base.brief.scopeOfWork,
          confirmedScope: [
            {
              id: "scope-1",
              text: "Customer login — Provide customer login.",
              originalGeneratedText: "Customer login — Provide customer login.",
              sourceType: "client_stated",
              isEdited: false,
              linkedRequirementIds: ["req-login"],
            },
            {
              id: "scope-2",
              text: "Order tracking — Provide order tracking.",
              originalGeneratedText: "Order tracking — Provide order tracking.",
              sourceType: "client_stated",
              isEdited: false,
              linkedRequirementIds: ["req-track"],
            },
          ],
        },
      },
      deliverables: [
        {
          id: "del-1",
          title: "Customer login",
          description: "Provide customer login.",
          supportingRequirementId: "req-login",
          supportingQuote: "customer login",
          sourceType: "client_stated",
          completed: false,
        },
        {
          id: "del-2",
          title: "Order tracking",
          description: "Provide order tracking.",
          supportingRequirementId: "req-track",
          supportingQuote: "order tracking",
          sourceType: "client_stated",
          completed: false,
        },
      ],
    };

    await page.route("**/api/analyze", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ result: phase10Result }),
      });
    });

    await page.goto("/");
    // Verify keyboard skip link accessibility on Tab press
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: "Skip to main content" })
    ).toBeFocused();

    await page.getByLabel("Client project request").fill(requestText);
    await page.getByRole("button", { name: "Analyze Brief" }).click();
    await expect(page).toHaveURL(/\/review$/);

    // No internal engineering jargon in UI warnings or breakdown
    await expect(page.getByText(/Phase 5 deterministic verification/i)).toHaveCount(0);
    await expect(page.getByText(/Verification summary/i)).toBeVisible();

    // Check tablet viewport (768x1024) has zero overflow on /review
    await page.setViewportSize({ width: 768, height: 1024 });
    const tabletOverflowReview = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(tabletOverflowReview).toBe(false);

    await page.getByRole("link", { name: "Open Project Brief" }).click();
    await expect(page).toHaveURL(/\/brief$/);

    // Edit one confirmed requirement -> UI clearly separates pending edit and explains Deliverables retention
    await page
      .getByRole("button", { name: /Edit item Customer login:/i })
      .click();
    await page
      .getByLabel(/Item text/i)
      .fill("Customer login with hardware passkeys");
    await page.getByRole("button", { name: "Save item" }).click();

    await expect(
      page.getByText(/Awaiting client approval — modified from verified client wording/i)
    ).toBeVisible();
    await expect(
      page.getByText(/Why original deliverables remain unchanged:/i)
    ).toBeVisible();

    // Expand Evidence drawer on edited requirement -> displays Original verified wording too
    await page.getByRole("button", { name: "Evidence" }).first().click();
    await expect(page.getByText(/Original verified wording:/i)).toBeVisible();

    // Copied Project Brief preserves strict separation between Confirmed Requirements & User-Edited Requirements
    await page.getByRole("button", { name: "Copy Project Brief" }).click();
    const copiedBrief = await page.evaluate(() => navigator.clipboard.readText());
    expect(copiedBrief).toContain(
      "## User-Edited Requirements (Awaiting Client Approval — Not Client-Confirmed)"
    );
    expect(copiedBrief).toContain("Customer login with hardware passkeys [user edited]");
    expect(copiedBrief).toContain("Original verified wording:");

    // Copied Checklist preserves deliverables retention explanation
    await page.getByRole("button", { name: "Copy Checklist" }).click();
    const copiedChecklist = await page.evaluate(() =>
      navigator.clipboard.readText()
    );
    expect(copiedChecklist).toContain(
      "Deliverables retain original verified client-stated commitments"
    );

    // Verify 375x812 small-mobile viewport has zero overflow on /brief
    await page.setViewportSize({ width: 375, height: 812 });
    const mobileOverflowBrief = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(mobileOverflowBrief).toBe(false);
  });
});
