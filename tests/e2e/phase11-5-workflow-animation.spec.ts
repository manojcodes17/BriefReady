import { expect, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "375x812", width: 375, height: 812 },
  { name: "390x844", width: 390, height: 844 },
  { name: "768x1024", width: 768, height: 1024 },
  { name: "1024x768", width: 1024, height: 768 },
  { name: "1440x900", width: 1440, height: 900 },
  { name: "1920x1080", width: 1920, height: 1080 },
] as const;

test.describe("Phase 11.5 safe workflow animation polish", () => {
  test("renders directional arrows, particles, and node glow cleanly without overflow across all 6 viewports and pauses when offscreen", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => consoleErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");

    const workflowSection = page.locator("#how-it-works");
    const diagram = workflowSection.locator(".workflow-diagram");
    await expect(diagram).toBeVisible();

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await workflowSection.scrollIntoViewIfNeeded();
      await expect(diagram).toHaveAttribute("data-workflow-paused", "false");

      const metrics = await page.evaluate(() => {
        const overflow =
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth;
        const nodes = document.querySelectorAll("#how-it-works .workflow-node");
        const connectors = document.querySelectorAll(
          '#how-it-works svg[role="presentation"]'
        );
        const hiddenContainers = Array.from(
          document.querySelectorAll("#how-it-works [aria-hidden='true']")
        ).length;

        const firstParticle = document.querySelector(
          "#how-it-works .workflow-particle-1"
        );
        const particleDisplay = firstParticle
          ? window.getComputedStyle(firstParticle).display
          : null;

        return {
          overflow,
          nodeCount: nodes.length,
          connectorCount: connectors.length,
          hiddenContainers,
          particleDisplay,
        };
      });

      expect(metrics.overflow, `Horizontal overflow at ${vp.name}`).toBe(false);
      expect(metrics.nodeCount).toBe(3);
      expect(metrics.connectorCount).toBeGreaterThanOrEqual(2);
      expect(metrics.hiddenContainers).toBeGreaterThan(0);

      if (vp.width >= 768) {
        const desktopArrowVisible = await page
          .locator("#how-it-works .workflow-connector-head-1")
          .first()
          .isVisible();
        expect(desktopArrowVisible).toBe(true);
      } else {
        const mobileArrowVisible = await page
          .locator("#how-it-works .workflow-mobile-arrow")
          .first()
          .isVisible();
        expect(mobileArrowVisible).toBe(true);
      }
    }

    // Verify offscreen IntersectionObserver pause behavior
    await page.setViewportSize({ width: 1280, height: 600 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(diagram).toHaveAttribute("data-workflow-paused", "true");

    await workflowSection.scrollIntoViewIfNeeded();
    await expect(diagram).toHaveAttribute("data-workflow-paused", "false");

    expect(consoleErrors).toEqual([]);
  });

  test("keeps workflow completely visible and legible with continuous motion disabled under prefers-reduced-motion: reduce", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    const workflowSection = page.locator("#how-it-works");
    await workflowSection.scrollIntoViewIfNeeded();

    for (const stepTitle of [
      "Paste your client's request",
      "Review confirmed, unclear and missing requirements",
      "Generate and refine your project brief",
    ]) {
      await expect(
        workflowSection.getByRole("heading", { level: 3, name: stepTitle })
      ).toBeVisible();
    }

    const reducedMotionState = await page.evaluate(() => {
      const particle = document.querySelector(
        "#how-it-works .workflow-particle-1"
      );
      const dash = document.querySelector(
        "#how-it-works .workflow-connector-dash"
      );
      const head = document.querySelector(
        "#how-it-works .workflow-connector-head-1"
      );
      return {
        particleAnimationName: particle
          ? window.getComputedStyle(particle).animationName
          : null,
        dashAnimationName: dash
          ? window.getComputedStyle(dash).animationName
          : null,
        headOpacity: head ? Number(window.getComputedStyle(head).opacity) : 0,
      };
    });

    expect(reducedMotionState.particleAnimationName).toBe("none");
    expect(reducedMotionState.dashAnimationName).toBe("none");
    expect(reducedMotionState.headOpacity).toBeGreaterThanOrEqual(0.7);
  });
});
