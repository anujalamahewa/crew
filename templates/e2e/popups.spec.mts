// Every kind of popup (POPUPS in e2e/project.ts), opened in a real browser
// as SIGN_IN_AS, with a screenshot of the screen to review how it looks on
// each device: the popup at the bottom on phones, centred on wider screens
// (an iPhone on its side too: mobile-landscape runs only these). A popup is
// only opened, never saved, so the database doesn't change. The screenshots
// are kept like the pages' (e2e/screenshots.ts) as popup-<name>.png.
// A popup is a Bootstrap modal (role="dialog" or "alertdialog") or a native
// <dialog>; it may sit behind a tab (`tab`), or exist only on phones
// (`wide: null`) or only on wider screens (`phone: null`).
// Each passes the checks in e2e/checks.ts: no console errors, uncaught
// exceptions or failed requests, the popup and its buttons on screen, nothing
// in it too small to tap; and its close button ("Close") closes it.
// Buttons are found by their names (sentence case, a verb first; icon
// buttons by aria-label, e.g. "Edit <name>"), never by test ids. The data is
// the local database's, so a popup that `needs` something there (a bill to
// pay) is skipped when it has nothing to open; any other popup fails when its
// button is missing (renamed or gone).
// The browser has no on-screen keyboard: how a popup sits above the iPhone
// keyboard still needs a real iPhone.
// Shared baseline from crew's templates: don't edit per project.

import { expect, type Locator, type Page, test } from "@playwright/test";
import { layoutProblems, popupProblems, TAP_AIM, watchErrors } from "./checks";
import { POPUPS, SIGN_IN_AS } from "./project";
import { keepScreenshot } from "./screenshots";
import { sessionToken } from "./server";

/** Bootstrap's md breakpoint: narrower is the phone layout. */
const MD = 768;

/**
 * The first visible button with this name (exact, or matching the pattern):
 * a layout can keep a hidden copy for another screen size.
 */
const button = (page: Page, name: string | RegExp) =>
  page
    .getByRole("button", { name, exact: typeof name === "string" })
    .filter({ visible: true })
    .first();

/** Waits until the box stops moving (the popup has slid into place). */
async function settled(page: Page, box: Locator) {
  await expect
    .poll(async () => {
      const before = await box.boundingBox();
      await page.waitForTimeout(100);
      return JSON.stringify(before) === JSON.stringify(await box.boundingBox());
    })
    .toBe(true);
}

for (const popup of POPUPS) {
  test(`popup: ${popup.name}`, async ({ page, context, baseURL }, info) => {
    if (SIGN_IN_AS && !popup.signedOut) {
      await context.addCookies([
        {
          name: "session",
          value: sessionToken(SIGN_IN_AS),
          url: baseURL ?? "",
        },
      ]);
    }
    const errors = watchErrors(page);

    const phone = (page.viewportSize()?.width ?? MD) < MD;
    test.skip(phone && popup.phone === null, "not on phones");
    test.skip(!phone && popup.wide === null, "only on phones");
    const way: { route?: string; press?: (string | RegExp)[] } =
      (phone ? popup.phone : popup.wide) || {};
    const route = way.route ?? popup.route;
    const press = way.press ?? popup.press;

    // Not "networkidle": desktop Chromium can wait on it past the timeout.
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    if (popup.tab) await page.getByRole("tab", { name: popup.tab }).click();
    for (const [i, name] of press.entries()) {
      const target = button(page, name);
      // The first button waits for the page's data. A popup that needs data
      // the local database lacks is skipped; any other must find its button.
      if (i === 0 && popup.needs) {
        // oxlint-disable-next-line no-await-in-loop -- presses happen in order
        const found = await target
          .waitFor({ timeout: 15_000 })
          .then(() => true)
          .catch(() => false);
        test.skip(!found, `no "${String(name)}" button: needs ${popup.needs}`);
      }
      // oxlint-disable-next-line no-await-in-loop -- each opens the next's menu
      await target.click();
    }

    // A dialog, or an "Are you sure?" alertdialog.
    const dialog = page
      .getByRole("dialog")
      .or(page.getByRole("alertdialog"))
      .last();
    await expect(dialog).toBeVisible();
    // Done loading (a popup that fetches something), then in place: a
    // Bootstrap modal's .modal-content, else the dialog itself.
    await expect(dialog.locator(".spinner-border")).toHaveCount(0);
    const content = dialog.locator(".modal-content");
    await settled(page, (await content.count()) ? content : dialog);
    const { problems, small } = await layoutProblems(page, dialog);
    problems.push(...(await popupProblems(dialog)));
    if (small.length)
      info.annotations.push({
        type: `under ${TAP_AIM}px`,
        description: small.join("; "),
      });
    await keepScreenshot(page, info, `popup-${popup.name}`);

    // Its close button closes it.
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog).toBeHidden();
    expect.soft(errors).toEqual([]);
    expect(problems).toEqual([]);
  });
}
