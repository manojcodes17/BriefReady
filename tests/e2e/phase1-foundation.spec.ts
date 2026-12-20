import { expect, test } from "@playwright/test";

test.describe("BriefReady Phase 1 foundation", () => {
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

  test("validates empty input and returns honest Phase 1 501 response on valid input", async ({
    page,
  }) => {
    await page.goto("/");

    await page.getByRole("button", { name: "Analyze Brief" }).click();
    await expect(
      page.getByText(
        "Please paste a client project request before starting analysis."
      )
    ).toBeVisible();

    const sampleRequest =
      "We need a five-page website with a contact form. Budget is ₹25,000.";
    const textarea = page.getByLabel("Client project request");
    await textarea.fill(sampleRequest);

    await page.getByRole("button", { name: "Analyze Brief" }).click();

    await expect(
      page.getByText("Phase 1 Foundation Active (HTTP 501)")
    ).toBeVisible();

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
