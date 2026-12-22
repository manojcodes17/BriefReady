import { expect, test } from "@playwright/test";
import { createDevPreviewFixture } from "../../lib/fixtures/dev-preview";

const VIEWPORTS = [
  { name: "375x812", width: 375, height: 812 },
  { name: "390x844", width: 390, height: 844 },
  { name: "768x1024", width: 768, height: 1024 },
  { name: "1024x768", width: 1024, height: 768 },
  { name: "1440x900", width: 1440, height: 900 },
  { name: "1920x1080", width: 1920, height: 1080 },
] as const;

test.describe("Phase 13 — Interactive Requirement Traceability Matrix & Cross-Navigation", () => {
  test("displays stable REQ-### badges, filters/expands deterministically with zero extra API calls, tracks edits/removals/resets, and stays responsive across all 6 viewports", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => consoleErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    const fixture = createDevPreviewFixture();
    let analyzeApiCallCount = 0;

    await page.route("**/api/analyze", async (route) => {
      analyzeApiCallCount += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ result: fixture }),
      });
    });

    // 1. Run single mocked analysis from Intake
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await page.getByLabel("Client project request").fill(fixture.request.rawText);
    await page.getByRole("button", { name: "Analyze Brief" }).click();
    await page.waitForURL("**/review");
    expect(analyzeApiCallCount).toBe(1);

    // 2. Verify Review shows REQ-001 badge and Traceability Matrix quick link
    await expect(page.getByText("REQ-001").first()).toBeVisible();
    await page
      .getByRole("link", { name: "Traceability Matrix" })
      .first()
      .click();
    await page.waitForURL("**/brief#traceability-matrix");

    const matrixSection = page.locator("#traceability-matrix");
    await expect(matrixSection).toBeVisible();
    await expect(
      matrixSection.getByRole("heading", { name: "Requirement traceability matrix" })
    ).toBeVisible();

    // 3. Verify coverage cards & separate progress notice (no AI confidence %)
    await expect(matrixSection.getByText("Confirmed w/ evidence")).toBeVisible();
    await expect(
      matrixSection.getByText("Deliverables w/ verified reqs")
    ).toBeVisible();
    await expect(
      matrixSection.getByText("Deliverables w/o verified source")
    ).toBeVisible();
    await expect(
      matrixSection.getByText(/checklist items checked \(user progress only/i)
    ).toBeVisible();

    // 4. Desktop table visibility, search filtering, status filtering, and row expansion
    const desktopTable = matrixSection.getByRole("table", {
      name: "Requirement traceability matrix",
    });
    await expect(desktopTable).toBeVisible();
    await expect(desktopTable.getByText("REQ-001")).toBeVisible();

    await matrixSection
      .getByLabel("Search traceability matrix")
      .fill("CSV import");
    await expect(desktopTable.getByText("REQ-002")).toBeVisible();
    await expect(desktopTable.getByText("REQ-001")).toHaveCount(0);

    await matrixSection.getByLabel("Search traceability matrix").fill("");
    await matrixSection.getByRole("button", { name: /^Missing$/ }).click();
    await expect(
      desktopTable.getByText("Unresolved decision").first()
    ).toBeVisible();
    await desktopTable
      .getByRole("button", { name: /^Expand traceability details/i })
      .first()
      .click();
    await expect(
      matrixSection.getByText(/No client quotation exists yet/i).first()
    ).toBeVisible();
    await matrixSection.getByRole("button", { name: /^All$/ }).click();

    await desktopTable
      .getByRole("button", { name: "Expand traceability details for REQ-001" })
      .click();
    await expect(
      desktopTable.getByText("Supporting client evidence (1)")
    ).toBeVisible();

    // 5. Cross-navigate via evidence link -> /review#requirement-req-pages
    await desktopTable
      .getByRole("link", { name: /five-page website with a contact form/i })
      .click();
    await page.waitForURL("**/review#requirement-req-pages");
    await expect(page.locator("#requirement-req-pages")).toBeVisible();

    // Return to /brief and navigate to /questions via primary nav to check REQ-### tags
    await page
      .getByRole("navigation", { name: "Primary" })
      .getByRole("link", { name: "Questions" })
      .click();
    await page.waitForURL("**/questions");
    await expect(page.getByText("Related scope items:").first()).toBeVisible();

    await page
      .getByRole("link", { name: "Traceability Matrix" })
      .first()
      .click();
    await page.waitForURL("**/brief#traceability-matrix");

    // 6. Test live session editing, non-reuse of REQ-### numbers, orphan deliverable warning & Reset draft
    const editBtn = page
      .getByRole("button", {
        name: /Edit item Five-page website/i,
      })
      .first();
    await editBtn.click();
    await page
      .getByLabel("Item text (editing changes Client stated to User edited)")
      .fill("Six-page responsive website with contact form");
    await page.getByRole("button", { name: "Save item" }).click();

    await expect(
      matrixSection.getByText("Requirement change history (1)")
    ).toBeVisible();
    await expect(
      matrixSection.getByText("Pending client approval").first()
    ).toBeVisible();

    // Add + remove + add user proposal -> monotonic codes never reused
    await page.getByLabel("Proposed addition").fill("Temporary staging preview");
    await page.getByRole("button", { name: "Add proposal" }).click();
    const expectedCode1 = `REQ-${String(fixture.requirements.length + 1).padStart(3, "0")}`;
    await expect(desktopTable.getByText(expectedCode1)).toBeVisible();

    await page
      .getByRole("button", {
        name: "Remove proposed addition Temporary staging preview",
      })
      .click();
    await page.getByLabel("Proposed addition").fill("Permanent analytics setup");
    await page.getByRole("button", { name: "Add proposal" }).click();
    const expectedCode2 = `REQ-${String(fixture.requirements.length + 2).padStart(3, "0")}`;
    await expect(desktopTable.getByText(expectedCode2)).toBeVisible();
    await expect(desktopTable.getByText(expectedCode1)).toHaveCount(0);

    // Removing edited confirmed item raises orphan deliverable warning
    await page
      .getByRole("button", {
        name: /Remove item Six-page responsive website/i,
      })
      .first()
      .click();
    await expect(
      matrixSection.getByText(/deliverable\(s\) lack an active verified source/i)
    ).toBeVisible();

    // Reset draft restores original confirmed item, clears orphan warning & active change history
    await page.getByRole("button", { name: "Reset draft" }).click();
    await expect(
      matrixSection.getByText("Requirement change history (0)")
    ).toBeVisible();
    await expect(
      matrixSection.getByText(/deliverable\(s\) lack an active verified source/i)
    ).toHaveCount(0);

    // 7. Verify desktop table vs mobile card swap & zero horizontal overflow across all 6 viewports
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(100);

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(
        overflow.scrollWidth,
        `Horizontal overflow detected on /brief at ${vp.name}`
      ).toBeLessThanOrEqual(overflow.clientWidth + 1);

      if (vp.width < 1024) {
        await expect(desktopTable).toBeHidden();
        await expect(
          matrixSection.getByRole("button", { name: "Inspect trace" }).first()
        ).toBeVisible();
      } else {
        await expect(desktopTable).toBeVisible();
      }
    }

    // 8. Expand mobile traceability card at 390x844 to verify zero-overflow inspection on phone
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileCardsContainer = matrixSection.locator("div.lg\\:hidden");
    const firstMobileExpand = mobileCardsContainer
      .getByRole("button", { name: /Inspect trace|Hide details/ })
      .first();
    if ((await firstMobileExpand.textContent())?.includes("Inspect trace")) {
      await firstMobileExpand.click();
    }
    await expect(
      mobileCardsContainer
        .getByText("Requirement specification & attribution")
        .first()
    ).toBeVisible();
    const mobileExpandedOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(mobileExpandedOverflow.scrollWidth).toBeLessThanOrEqual(
      mobileExpandedOverflow.clientWidth + 1
    );

    // Strictly verify ZERO additional Gemini /api/analyze requests occurred during traceability interactions!
    expect(analyzeApiCallCount).toBe(1);
    expect(consoleErrors).toEqual([]);
  });

  test("renders measurable non-functional acceptance criteria cleanly while preventing subjective inflation and cross-deliverable leakage", async ({
    page,
  }) => {
    const base = createDevPreviewFixture();
    const checkedAt = "2026-12-22T05:45:00.000Z";
    const rawText = [
      "Build a five-page business website homepage with automated confirmation emails and a REST API.",
      "The API response time must remain below 300 milliseconds.",
      "We hope to achieve a Lighthouse score of 95.",
    ].join("\n");

    const qPages = {
      quote: "five-page business website homepage",
      startOffset: rawText.indexOf("five-page business website homepage"),
      endOffset:
        rawText.indexOf("five-page business website homepage") +
        "five-page business website homepage".length,
      matchType: "exact" as const,
      occurrenceIndex: 0,
    };
    const qEmail = {
      quote: "automated confirmation emails",
      startOffset: rawText.indexOf("automated confirmation emails"),
      endOffset:
        rawText.indexOf("automated confirmation emails") +
        "automated confirmation emails".length,
      matchType: "exact" as const,
      occurrenceIndex: 0,
    };
    const qApi = {
      quote: "REST API",
      startOffset: rawText.indexOf("REST API"),
      endOffset: rawText.indexOf("REST API") + "REST API".length,
      matchType: "exact" as const,
      occurrenceIndex: 0,
    };
    const qApiLatency = {
      quote: "The API response time must remain below 300 milliseconds.",
      startOffset: rawText.indexOf(
        "The API response time must remain below 300 milliseconds."
      ),
      endOffset:
        rawText.indexOf(
          "The API response time must remain below 300 milliseconds."
        ) + "The API response time must remain below 300 milliseconds.".length,
      matchType: "exact" as const,
      occurrenceIndex: 0,
    };
    const qHope = {
      quote: "We hope to achieve a Lighthouse score of 95.",
      startOffset: rawText.indexOf("We hope to achieve a Lighthouse score of 95."),
      endOffset:
        rawText.indexOf("We hope to achieve a Lighthouse score of 95.") +
        "We hope to achieve a Lighthouse score of 95.".length,
      matchType: "exact" as const,
      occurrenceIndex: 0,
    };

    const payload = {
      ...base,
      request: { rawText, submittedAt: checkedAt, characterCount: rawText.length },
      requirements: [
        {
          id: "req-e2e-pages",
          category: "pages_screens" as const,
          title: "Five-page business website homepage",
          description: "Build five-page website homepage.",
          status: "confirmed" as const,
          sourceType: "client_stated" as const,
          humanReviewStatus: "pending_review" as const,
          evidence: [qPages],
          verification: { status: "verified" as const, checkedAt },
        },
        {
          id: "req-e2e-email",
          category: "functional" as const,
          title: "Automated confirmation emails",
          description: "Send automated confirmation email notifications.",
          status: "confirmed" as const,
          sourceType: "client_stated" as const,
          humanReviewStatus: "pending_review" as const,
          evidence: [qEmail],
          verification: { status: "verified" as const, checkedAt },
        },
        {
          id: "req-e2e-api",
          category: "technical" as const,
          title: "REST API endpoints",
          description: "Implement backend REST API endpoints.",
          status: "confirmed" as const,
          sourceType: "client_stated" as const,
          humanReviewStatus: "pending_review" as const,
          evidence: [qApi],
          verification: { status: "verified" as const, checkedAt },
        },
        {
          id: "req-e2e-latency",
          category: "non_functional" as const,
          title: "API response time below 300ms",
          description: "The API response time must remain below 300 milliseconds.",
          status: "confirmed" as const,
          sourceType: "client_stated" as const,
          humanReviewStatus: "pending_review" as const,
          evidence: [qApiLatency],
          verification: { status: "verified" as const, checkedAt },
        },
        {
          id: "req-e2e-hope",
          category: "non_functional" as const,
          title: "Aspirational Lighthouse score of 95",
          description: "We hope to achieve a Lighthouse score of 95.",
          status: "unclear" as const,
          sourceType: "client_stated" as const,
          humanReviewStatus: "flagged" as const,
          clarificationReason: "Aspirational goal lacks a binding acceptance commitment.",
          evidence: [qHope],
          verification: { status: "rejected" as const, checkedAt },
        },
      ],
      deliverables: [
        {
          id: "del-e2e-pages",
          title: "Five-Page Website Homepage",
          description: "Deliver website homepage.",
          sourceType: "client_stated" as const,
          supportingRequirementId: "req-e2e-pages",
          supportingQuote: qPages.quote,
          completed: false,
        },
        {
          id: "del-e2e-email",
          title: "Automated Confirmation Emails",
          description: "Deliver confirmation emails.",
          sourceType: "client_stated" as const,
          supportingRequirementId: "req-e2e-email",
          supportingQuote: qEmail.quote,
          completed: false,
        },
        {
          id: "del-e2e-api",
          title: "REST API Endpoints",
          description: "Deliver backend REST API.",
          sourceType: "client_stated" as const,
          supportingRequirementId: "req-e2e-api",
          supportingQuote: qApi.quote,
          completed: false,
        },
      ],
      brief: {
        ...base.brief,
        acceptanceCriteria: [],
      },
      ambiguities: [],
      contradictions: [],
      questions: [],
    };

    let analyzeCalls = 0;
    await page.route("**/api/analyze", async (route) => {
      analyzeCalls += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ result: payload }),
      });
    });

    await page.goto("/");
    await page.getByLabel("Client project request").fill(rawText);
    await page.getByRole("button", { name: "Analyze Brief" }).click();
    await page.waitForURL("**/review");

    await page.getByRole("link", { name: "Traceability Matrix" }).first().click();
    await page.waitForURL("**/brief#traceability-matrix");

    const matrixSection = page.locator("#traceability-matrix");
    await expect(
      matrixSection.getByText("Deliverables with client-stated acceptance criteria", {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      matrixSection.getByText("Client stated · Measurable NFR · Confirmed")
    ).toBeVisible();
    await expect(
      matrixSection.getByText(/1 of 3 deliverables with client-stated acceptance criteria/i)
    ).toBeVisible();
    expect(analyzeCalls).toBe(1);
  });

  test("does not leak appointment booking accessibility criteria onto triggered confirmation emails", async ({
    page,
  }) => {
    const base = createDevPreviewFixture();
    const checkedAt = "2026-12-22T06:05:00.000Z";
    const rawText = [
      "Build a five-page business website with online appointment booking and confirmation emails.",
      "Appointment booking must pass mobile Lighthouse accessibility >= 95.",
    ].join("\n");

    const q = (needle: string) => ({
      quote: needle,
      startOffset: rawText.indexOf(needle),
      endOffset: rawText.indexOf(needle) + needle.length,
      matchType: "exact" as const,
      occurrenceIndex: 0,
    });

    const payload = {
      ...base,
      request: { rawText, submittedAt: checkedAt, characterCount: rawText.length },
      requirements: [
        {
          id: "req-e2e-web",
          category: "pages_screens" as const,
          title: "Five-page website",
          description: "A five-page business website.",
          status: "confirmed" as const,
          sourceType: "client_stated" as const,
          humanReviewStatus: "pending_review" as const,
          evidence: [q("five-page business website")],
          verification: { status: "verified" as const, checkedAt },
        },
        {
          id: "req-e2e-book",
          category: "functional" as const,
          title: "Online appointment booking",
          description: "Interactive appointment booking workflow.",
          status: "confirmed" as const,
          sourceType: "client_stated" as const,
          humanReviewStatus: "pending_review" as const,
          evidence: [q("online appointment booking")],
          verification: { status: "verified" as const, checkedAt },
        },
        {
          id: "req-e2e-email",
          category: "functional" as const,
          title: "Confirmation emails",
          description: "Automated confirmation emails sent upon booking.",
          status: "confirmed" as const,
          sourceType: "client_stated" as const,
          humanReviewStatus: "pending_review" as const,
          evidence: [q("confirmation emails")],
          verification: { status: "verified" as const, checkedAt },
        },
        {
          id: "req-e2e-a11y",
          category: "non_functional" as const,
          title: "Mobile Lighthouse accessibility >= 95",
          description: "Appointment booking must pass mobile Lighthouse accessibility >= 95.",
          status: "confirmed" as const,
          sourceType: "client_stated" as const,
          humanReviewStatus: "pending_review" as const,
          evidence: [
            q("Appointment booking must pass mobile Lighthouse accessibility >= 95."),
          ],
          verification: { status: "verified" as const, checkedAt },
        },
      ],
      deliverables: [
        {
          id: "d-web",
          title: "Five-page website",
          description: "A five-page business website.",
          sourceType: "client_stated" as const,
          supportingRequirementId: "req-e2e-web",
          supportingQuote: "five-page business website",
          completed: false,
        },
        {
          id: "d-book",
          title: "Online appointment booking",
          description: "Interactive appointment booking workflow.",
          sourceType: "client_stated" as const,
          supportingRequirementId: "req-e2e-book",
          supportingQuote: "online appointment booking",
          completed: false,
        },
        {
          id: "d-email",
          title: "Confirmation emails",
          description: "Automated confirmation emails sent upon booking.",
          sourceType: "client_stated" as const,
          supportingRequirementId: "req-e2e-email",
          supportingQuote: "confirmation emails",
          completed: false,
        },
        {
          id: "d-a11y",
          title: "Mobile Lighthouse accessibility >= 95",
          description: "Appointment booking must pass mobile Lighthouse accessibility >= 95.",
          sourceType: "client_stated" as const,
          supportingRequirementId: "req-e2e-a11y",
          supportingQuote:
            "Appointment booking must pass mobile Lighthouse accessibility >= 95.",
          completed: false,
        },
      ],
      brief: { ...base.brief, acceptanceCriteria: [] },
      ambiguities: [],
      contradictions: [],
      questions: [],
    };

    await page.route("**/api/analyze", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ result: payload }),
      });
    });

    await page.goto("/");
    await page.getByLabel("Client project request").fill(rawText);
    await page.getByRole("button", { name: "Analyze Brief" }).click();
    await page.waitForURL("**/review");

    await page.getByRole("link", { name: "Traceability Matrix" }).first().click();
    await page.waitForURL("**/brief#traceability-matrix");

    const matrixSection = page.locator("#traceability-matrix");
    await expect(
      matrixSection.getByText(
        /2 of 4 deliverables with client-stated acceptance criteria/i
      )
    ).toBeVisible();
  });
});
