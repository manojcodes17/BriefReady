import { expect, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "375x812", width: 375, height: 812 },
  { name: "390x844", width: 390, height: 844 },
  { name: "768x1024", width: 768, height: 1024 },
  { name: "1024x768", width: 1024, height: 768 },
  { name: "1440x900", width: 1440, height: 900 },
  { name: "1920x1080", width: 1920, height: 1080 },
] as const;

test.describe("BriefReady Phase 2 UI/UX verification", () => {
  test("renders landing page cleanly across all 6 viewports with zero overflow or console errors", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => consoleErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/");

      await expect(
        page.getByRole("heading", {
          level: 1,
          name: "From vague requests to clear project briefs.",
        })
      ).toBeVisible();

      await expect(
        page.getByRole("heading", { level: 2, name: "How It Works" })
      ).toBeVisible();

      await expect(
        page.getByRole("heading", {
          level: 2,
          name: "Built to prevent scope creep",
        })
      ).toBeVisible();

      const hasOverflow = await page.evaluate(() => {
        return (
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth
        );
      });
      expect(hasOverflow, `Horizontal overflow detected at ${vp.name}`).toBe(
        false
      );
    }

    const footer = page.locator("footer");
    await expect(
      footer.getByText("BriefReady", { exact: true })
    ).toBeVisible();
    await expect(
      footer.getByText(
        "Evidence-backed requirement extraction and project brief drafting for developers and freelancers."
      )
    ).toBeVisible();
    await expect(
      footer.getByText("Google Gemini (a third-party AI provider)", {
        exact: false,
      })
    ).toBeVisible();
    await expect(
      footer.getByText(
        "Core principle: AI proposes. Code verifies. Humans approve."
      )
    ).toBeVisible();
    await expect(
      footer.getByText("Team HexaNexus", { exact: false })
    ).toBeVisible();
    await expect(
      footer.getByText("Team HexaNexus (pending final confirmation)")
    ).toHaveCount(0);
    await expect(footer.locator("nav")).toHaveCount(0);
    await expect(footer.locator("a")).toHaveCount(0);

    const primaryNav = page.getByRole("navigation", { name: "Primary" });
    for (const label of [
      "Intake",
      "How It Works",
      "Features",
      "Review",
      "Brief",
      "Questions",
    ]) {
      await expect(primaryNav.getByRole("link", { name: label })).toBeVisible();
    }

    expect(consoleErrors).toEqual([]);
  });

  test("supports mobile navigation drawer, Try Sample Request, and mobile source jump", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await page.getByRole("button", { name: "Try Sample Request" }).click();
    const textarea = page.getByLabel("Client project request");
    await expect(textarea).toContainText("five-page business website");

    const menuToggle = page.getByRole("button", {
      name: "Open navigation menu",
    });
    await menuToggle.click();
    const mobileNav = page.getByRole("navigation", { name: "Mobile navigation" });
    await expect(mobileNav).toBeVisible();
    for (const label of [
      "Intake",
      "How It Works",
      "Features",
      "Review",
      "Brief",
      "Questions",
    ]) {
      await expect(mobileNav.getByRole("link", { name: label })).toBeVisible();
    }
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("navigation", { name: "Mobile navigation" })
    ).toHaveCount(0);

    await page.goto("/review");
    await page
      .getByRole("button", { name: "Load sample UI fixture" })
      .click();

    await page
      .getByRole("button", { name: "Jump to source quote" })
      .first()
      .click();
    await expect(
      page.locator('[data-evidence-active="true"]')
    ).toBeVisible();

    const mobileOverflow = await page.evaluate(() => {
      return (
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
      );
    });
    expect(mobileOverflow).toBe(false);
  });

  test("exercises complete preview fixture workflow across review, brief, and questions", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/review");

    await page
      .getByRole("button", { name: "Load sample UI fixture" })
      .click();

    await expect(page).toHaveURL(/\/review$/);
    await expect(
      page.getByText("Development UI Preview Fixture")
    ).toBeVisible();
    await expect(page.getByText("Draft — Requires Human Review")).toBeVisible();
    await expect(page.getByText("2 of 9 decisions settled")).toBeVisible();
    await expect(page.getByText(/Potential conflicts detected/i)).toBeVisible();
    await expect(page.getByText(/Ambiguous expressions detected/i)).toBeVisible();
    await expect(page.getByText(/Highlighted offset/i)).toHaveCount(0);
    await expect(page.getByText(/Highlighted quotation:/i)).toBeVisible();

    await page
      .getByRole("button", { name: /Show 9-category breakdown/i })
      .click();
    await expect(
      page.getByText("Five-page website scope is explicitly stated.")
    ).toBeVisible();

    const statusFilterGroup = page.getByRole("group", {
      name: "Filter requirements by status",
    });
    await statusFilterGroup.getByRole("button", { name: /Unclear/i }).click();
    await expect(
      page.getByRole("heading", {
        name: "Conflicting delivery timeline expectations",
      })
    ).toBeVisible();

    await statusFilterGroup.getByRole("button", { name: /^All/i }).click();
    await page.getByRole("button", { name: /product catalog.*#2/i }).click();
    await expect(
      page.locator('[data-evidence-active="true"]')
    ).toContainText("product catalog");

    await page.getByRole("link", { name: /Open Project Brief/i }).click();
    await expect(page).toHaveURL(/\/brief$/);
    await expect(
      page.locator('[aria-label="Human review required"]:visible')
    ).toContainText("Draft — Requires Human Review");

    const overviewField = page.getByLabel("Project overview");
    await overviewField.fill("Edited overview for client validation.");
    await expect(page.getByText("Modified from draft")).toBeVisible();

    const scopeLockPanel = page.getByRole("region", {
      name: "Scope-lock boundary",
    });
    await scopeLockPanel
      .getByLabel("Proposed addition")
      .fill("Staging preview URL");
    await scopeLockPanel.getByRole("button", { name: "Add proposal" }).click();
    await expect(
      scopeLockPanel.getByText("Staging preview URL")
    ).toBeVisible();

    await page
      .getByRole("checkbox", { name: /Five-page website build/i })
      .click();
    await expect(page.getByText("1 of 3 completed")).toBeVisible();

    await page.getByRole("button", { name: "Reset draft" }).click();
    await expect(page.getByText("0 of 3 completed")).toBeVisible();

    await page
      .getByRole("link", { name: /Proceed to Clarification Questions/i })
      .click();
    await expect(page).toHaveURL(/\/questions$/);
    await expect(page.getByText("High — Blocks Work (2)")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Copy Client Message" })
    ).toBeVisible();

    await page.getByRole("button", { name: "Exit preview" }).click();
    await expect(
      page.getByText("No clarification questions generated yet")
    ).toBeVisible();
  });
});
