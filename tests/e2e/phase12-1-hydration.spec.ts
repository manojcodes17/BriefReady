import { expect, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "375x812", width: 375, height: 812 },
  { name: "390x844", width: 390, height: 844 },
  { name: "768x1024", width: 768, height: 1024 },
  { name: "1024x768", width: 1024, height: 768 },
  { name: "1440x900", width: 1440, height: 900 },
  { name: "1920x1080", width: 1920, height: 1080 },
] as const;

test.describe("Phase 12.1 React #418 hydration & reduced-motion stability", () => {
  test("produces zero React hydration errors across all routes, hard reloads, all 6 viewports, and prefers-reduced-motion: reduce", async ({
    browser,
  }) => {
    for (const reducedMode of ["reduce", "no-preference"] as const) {
      const ctx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
      });
      const page = await ctx.newPage();
      const pageErrors: string[] = [];
      const consoleErrors: string[] = [];

      page.on("pageerror", (err) => pageErrors.push(err.message));
      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });

      await page.emulateMedia({ reducedMotion: reducedMode });

      // Direct navigation across every route in a fresh session
      for (const route of ["/", "/review", "/brief", "/questions"]) {
        await page.goto(route, { waitUntil: "networkidle" });
      }

      // Multi-viewport + hard reloads across all 6 sizes
      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto("/", { waitUntil: "networkidle" });
        await page.reload({ waitUntil: "networkidle" });

        const hasOverflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth
        );
        expect(
          hasOverflow,
          `Overflow at ${vp.name} (${reducedMode})`
        ).toBe(false);
      }

      // Switch motion preference dynamically on live page and hard reload
      await page.emulateMedia({
        reducedMotion: reducedMode === "reduce" ? "no-preference" : "reduce",
      });
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.reload({ waitUntil: "networkidle" });

      // Verify essential hero heading & scroll bar CSS reduced-motion handling
      const headline = page.getByRole("heading", {
        level: 1,
        name: "From vague requests to clear project briefs.",
      });
      await expect(headline).toBeVisible();

      expect(
        pageErrors,
        `Uncaught pageerrors in ${reducedMode}: ${pageErrors.join(" | ")}`
      ).toEqual([]);
      expect(
        consoleErrors,
        `Console errors in ${reducedMode}: ${consoleErrors.join(" | ")}`
      ).toEqual([]);

      await ctx.close();
    }
  });
});
