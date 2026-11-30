// Every screen (e2e/routes.ts) in a real browser, signed in as SIGN_IN_AS
// (e2e/project.ts), passing e2e/checks.ts: no console errors, uncaught
// exceptions or failed requests, no sideways scrolling, nothing too small to
// tap, no broken images. A full-page screenshot is taken first, kept as
// e2e/screenshots.ts says: committed only when the layout changed. Tap
// targets under 44 px are noted on the test, not failed. The popups are in
// e2e/popups.spec.mts.
// Shared baseline from crew's templates: don't edit per project.

import { expect, test } from "@playwright/test";
import {
  imageProblems,
  layoutProblems,
  loadImages,
  TAP_AIM,
  watchErrors,
} from "./checks";
import {
  BEFORE_SCREENSHOT,
  DATA_SCREENS,
  EXPECTED_FAILURES,
  SIGN_IN_AS,
} from "./project";
import { SCREENS } from "./routes";
import { keepScreenshot } from "./screenshots";
import { sessionToken } from "./server";

// A cold server's first pages (about 20 s), then up to 15 s for the network to go quiet
// and 10 s for images.
test.describe.configure({ timeout: 90_000 });

test.beforeEach(async ({ context, baseURL }) => {
  if (SIGN_IN_AS)
    await context.addCookies([
      { name: "session", value: sessionToken(SIGN_IN_AS), url: baseURL ?? "" },
    ]);
});

for (const screen of SCREENS) {
  test(`${screen.name} loads`, async ({ page }, info) => {
    const errors = watchErrors(page, EXPECTED_FAILURES[screen.route]);

    await page.goto(screen.url, { waitUntil: "domcontentloaded" });
    await page
      .waitForLoadState("networkidle", { timeout: 15_000 })
      .catch(() => undefined);
    if (screen.tab) {
      await page.getByRole("tab", { name: screen.tab }).click();
      await page
        .waitForLoadState("networkidle", { timeout: 10_000 })
        .catch(() => undefined);
    }
    await page.evaluate(() => document.fonts.ready);
    await loadImages(page);
    const images = await imageProblems(page);
    const { problems, small } = await layoutProblems(page);
    problems.push(...images.problems);
    if (images.slow.length)
      info.annotations.push({
        type: "slow images",
        description: images.slow.join(" "),
      });
    if (small.length)
      info.annotations.push({
        type: `under ${TAP_AIM}px`,
        description: small.join("; "),
      });

    // At the top, as a visitor first sees it, whatever the page scrolled to
    // itself (a calendar opening on this month).
    await page.evaluate(() => window.scrollTo(0, 0));
    if (BEFORE_SCREENSHOT) await BEFORE_SCREENSHOT(page);
    await keepScreenshot(page, info, screen.name, {
      fullPage: true,
      data: DATA_SCREENS.has(screen.name),
    });

    expect.soft(errors).toEqual([]);
    expect(problems).toEqual([]);
  });
}
