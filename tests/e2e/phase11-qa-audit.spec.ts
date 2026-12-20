import { expect, test, type Page } from "@playwright/test";
import { createDevPreviewFixture } from "../../lib/fixtures/dev-preview";

const VIEWPORTS = [
  { name: "375x812", width: 375, height: 812 },
  { name: "390x844", width: 390, height: 844 },
  { name: "768x1024", width: 768, height: 1024 },
  { name: "1024x768", width: 1024, height: 768 },
  { name: "1440x900", width: 1440, height: 900 },
  { name: "1920x1080", width: 1920, height: 1080 },
] as const;

async function auditPageAccessibility(page: Page, routeLabel: string) {
  const report = await page.evaluate(() => {
    function isExposedInA11yTree(el: Element): boolean {
      let current: Element | null = el;
      while (current) {
        if (current.hasAttribute("hidden")) return false;
        if (current.getAttribute("aria-hidden") === "true") return false;
        const style = window.getComputedStyle(current);
        if (style.display === "none" || style.visibility === "hidden") {
          return false;
        }
        current = current.parentElement;
      }
      return true;
    }

    const lang = document.documentElement.lang;
    const title = document.title;
    const viewport =
      document.querySelector('meta[name="viewport"]')?.getAttribute("content") ??
      "";

    const hasHeader = Boolean(document.querySelector("header"));
    const hasMain = Boolean(document.querySelector("main#main-content"));
    const hasFooter = Boolean(document.querySelector("footer"));

    const headings = Array.from(
      document.querySelectorAll("h1, h2, h3, h4, h5, h6")
    )
      .filter((el) => isExposedInA11yTree(el))
      .map((el) => ({
        level: Number(el.tagName.slice(1)),
        text: el.textContent?.trim() ?? "",
      }));

    const h1Count = headings.filter((h) => h.level === 1).length;
    const skippedHeadings: string[] = [];
    for (let i = 1; i < headings.length; i += 1) {
      const prev = headings[i - 1]!;
      const curr = headings[i]!;
      if (curr.level > prev.level + 1) {
        skippedHeadings.push(
          `h${prev.level} ("${prev.text}") -> h${curr.level} ("${curr.text}")`
        );
      }
    }

    const orphanedInputs = Array.from(
      document.querySelectorAll("input, select, textarea")
    )
      .filter((el) => {
        if (!isExposedInA11yTree(el)) return false;
        if ((el as HTMLInputElement).type === "hidden") return false;
        const inputEl = el as HTMLInputElement;
        const hasLabel = (inputEl.labels?.length ?? 0) > 0;
        const hasAria =
          Boolean(el.getAttribute("aria-label")?.trim()) ||
          Boolean(el.getAttribute("aria-labelledby")?.trim());
        return !hasLabel && !hasAria;
      })
      .map((el) => `${el.tagName}:${el.id || el.getAttribute("name") || "anon"}`);

    const unlabeledControls = Array.from(
      document.querySelectorAll("button, a")
    )
      .filter((el) => {
        if (!isExposedInA11yTree(el)) return false;
        const text = (el.textContent ?? "").trim();
        const ariaLabel = (el.getAttribute("aria-label") ?? "").trim();
        const ariaLabelledBy = (el.getAttribute("aria-labelledby") ?? "").trim();
        const titleAttr = (el.getAttribute("title") ?? "").trim();
        const wrappingLabel = (el.closest("label")?.textContent ?? "").trim();
        const explicitLabel = el.id
          ? (
              document.querySelector(
                `label[for="${CSS.escape(el.id)}"]`
              )?.textContent ?? ""
            ).trim()
          : "";
        return (
          !text &&
          !ariaLabel &&
          !ariaLabelledBy &&
          !titleAttr &&
          !wrappingLabel &&
          !explicitLabel
        );
      })
      .map((el) => el.outerHTML.slice(0, 80));

    return {
      lang,
      title,
      viewport,
      hasHeader,
      hasMain,
      hasFooter,
      h1Count,
      skippedHeadings,
      orphanedInputs,
      unlabeledControls,
      storageCounts: {
        local: window.localStorage.length,
        session: window.sessionStorage.length,
      },
    };
  });

  expect(report.lang, `${routeLabel}: missing html[lang]`).toBe("en");
  expect(report.title.length, `${routeLabel}: empty title`).toBeGreaterThan(0);
  expect(report.viewport, `${routeLabel}: zoom blocked`).not.toContain(
    "user-scalable=no"
  );
  expect(report.hasHeader, `${routeLabel}: missing <header>`).toBe(true);
  expect(report.hasMain, `${routeLabel}: missing <main#main-content>`).toBe(
    true
  );
  expect(report.hasFooter, `${routeLabel}: missing <footer>`).toBe(true);
  expect(report.h1Count, `${routeLabel}: expected exactly 1 <h1>`).toBe(1);
  expect(report.skippedHeadings, `${routeLabel}: heading skip`).toEqual([]);
  expect(report.orphanedInputs, `${routeLabel}: orphaned inputs`).toEqual([]);
  expect(report.unlabeledControls, `${routeLabel}: unlabeled controls`).toEqual(
    []
  );
  expect(report.storageCounts, `${routeLabel}: browser storage write`).toEqual({
    local: 0,
    session: 0,
  });
}

test.describe("Phase 11 comprehensive QA, accessibility, responsive & privacy audit", () => {
  test("passes landmark, heading-order, labeled-input, and privacy checks across empty & populated routes on all 6 viewports", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => consoleErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    // Empty states directly visited without active analysis
    for (const emptyPath of ["/", "/review", "/brief", "/questions"]) {
      await page.goto(emptyPath);
      await auditPageAccessibility(page, `empty:${emptyPath}`);
    }

    const fixture = createDevPreviewFixture();
    await page.route("**/api/analyze", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ result: fixture }),
      });
    });

    await page.goto("/");
    await page.getByLabel("Client project request").fill(fixture.request.rawText);
    await page.getByRole("button", { name: "Analyze Brief" }).click();
    await page.waitForURL("**/review");

    // Audit populated /review -> /brief -> /questions across all 6 viewports
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const routeCheck of [
        { navName: "Review", urlMatch: /\/review$/, label: `review@${vp.name}` },
        { navName: "Brief", urlMatch: /\/brief$/, label: `brief@${vp.name}` },
        {
          navName: "Questions",
          urlMatch: /\/questions$/,
          label: `questions@${vp.name}`,
        },
      ]) {
        const desktopNavLink = page
          .getByRole("navigation", { name: "Primary" })
          .getByRole("link", { name: routeCheck.navName });
        if (await desktopNavLink.isVisible()) {
          await desktopNavLink.click();
        } else {
          await page
            .getByRole("button", { name: "Open navigation menu" })
            .click();
          await page
            .getByRole("navigation", { name: "Mobile navigation" })
            .getByRole("link", { name: routeCheck.navName })
            .click();
        }
        await expect(page).toHaveURL(routeCheck.urlMatch);
        await auditPageAccessibility(page, routeCheck.label);

        const hasOverflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth
        );
        expect(hasOverflow, `Overflow at ${routeCheck.label}`).toBe(false);
      }
    }

    expect(consoleErrors).toEqual([]);
  });

  test("enforces unsaved-work beforeunload guard, reduced-motion visibility, and API timeout/oversized recovery", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });

    // Oversized input (> 8000 chars) blocks request client-side and timeout recovery preserves input
    await page.goto("/");
    const textarea = page.getByLabel("Client project request");
    await textarea.fill("Need website features. ".repeat(360));
    await page.getByRole("button", { name: "Analyze Brief" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      /8,000/i
    );

    const validText = createDevPreviewFixture().request.rawText;
    await textarea.fill(validText);

    let attempts = 0;
    await page.route("**/api/analyze", async (route) => {
      attempts += 1;
      if (attempts === 1) {
        await route.fulfill({
          status: 504,
          contentType: "application/json",
          body: JSON.stringify({
            error: {
              code: "TIMEOUT",
              message: "The AI analysis timed out before completing.",
              retryable: true,
            },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ result: createDevPreviewFixture() }),
      });
    });

    await page.getByRole("button", { name: "Analyze Brief" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      /timed out/i
    );
    await expect(textarea).toHaveValue(validText);

    await page.getByRole("button", { name: "Retry analysis" }).click();
    await page.waitForURL("**/review");

    // Navigate to Brief and check beforeunload behavior cleanly
    await page.getByRole("link", { name: "Open Project Brief" }).click();
    await expect(page).toHaveURL(/\/brief$/);

    const preventBeforeEdit = await page.evaluate(() => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(preventBeforeEdit).toBe(false);

    // Trigger manual edit
    await page.getByRole("button", { name: /^Edit item /i }).first().click();
    await page
      .getByLabel("Item text (editing changes Client stated to User edited)")
      .fill("Six-page layout with extra gallery");
    await page.getByRole("button", { name: "Save item" }).click();

    const preventAfterEdit = await page.evaluate(() => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(preventAfterEdit).toBe(true);

    // Resetting restores clean state and clears storage/guard cleanly
    await page.getByRole("button", { name: "Reset draft" }).click();
    const preventAfterReset = await page.evaluate(() => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(preventAfterReset).toBe(false);

    const storageAfterWorkflow = await page.evaluate(() => ({
      local: window.localStorage.length,
      session: window.sessionStorage.length,
    }));
    expect(storageAfterWorkflow).toEqual({ local: 0, session: 0 });
  });
});
