import { expect, test } from "@playwright/test";

test.describe("BriefReady foundation & validation", () => {
  test("renders intake shell without horizontal overflow", async ({ page }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "From vague requests to clear project briefs.",
      })
    ).toBeVisible();

    await expect(
      page.getByLabel("Client project request")
    ).toBeVisible();

    await expect(page.getByText("0 / 8,000 characters")).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(() => {
      return (
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
      );
    });
    expect(hasHorizontalOverflow).toBe(false);
  });

  test("validates empty input and preserves input cleanly when API returns an unconfigured or failed response", async ({
    page,
  }) => {
    await page.goto("/");

    await page.getByRole("button", { name: "Analyze Brief" }).click();
    await expect(
      page.getByText(
        "Please paste a client project request before starting analysis."
      )
    ).toBeVisible();

    await page.route("**/api/analyze", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: {
            code: "AI_ERROR",
            message:
              "Google Gemini API key is not configured on the server. Add GEMINI_API_KEY to .env.local to enable live analysis.",
            retryable: false,
          },
        }),
      });
    });

    const sampleRequest =
      "We need a five-page website with a contact form. Budget is ₹25,000.";
    const textarea = page.getByLabel("Client project request");
    await textarea.fill(sampleRequest);

    await page.getByRole("button", { name: "Analyze Brief" }).click();

    await expect(page.getByText("AI analysis unavailable")).toBeVisible();
    await expect(textarea).toHaveValue(sampleRequest);
  });

  test("handles direct navigation to analysis routes gracefully when no analysis exists", async ({
    page,
  }) => {
    for (const route of [
      {
        path: "/review",
        title: "Evidence review requires an analyzed request",
      },
      {
        path: "/brief",
        title: "No draft project brief available yet",
      },
      {
        path: "/questions",
        title: "No clarification questions generated yet",
      },
    ]) {
      await page.goto(route.path);
      await expect(page.getByText(route.title)).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Return to client request intake" })
      ).toBeVisible();
    }

    await page
      .getByRole("link", { name: "Return to client request intake" })
      .click();
    await expect(page).toHaveURL(/\/$/);
  });
});
