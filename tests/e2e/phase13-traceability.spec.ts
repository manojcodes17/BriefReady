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
});
