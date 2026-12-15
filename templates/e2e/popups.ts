// Opening a popup (POPUPS in e2e/project.ts) for the e2e tests and the UI
// audit. A popup is a Bootstrap modal (role="dialog" or "alertdialog") or a
// native <dialog>; it may sit behind a tab, exist only on phones or only on
// wider screens. The helpers press the buttons by name and wait until it has
// slid into place; they never save anything.
// Shared baseline from crew's templates: don't edit per project.

import { expect, type Locator, type Page } from "@playwright/test";
import type { Popup } from "./types";

/** Bootstrap's md breakpoint: narrower is the phone layout. */
export const MD = 768;

/** Whether this popup exists on a screen this wide (phone layout under md). */
export function popupApplies(popup: Popup, width: number) {
  const phone = width < MD;
  return phone ? popup.phone !== null : popup.wide !== null;
}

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
export async function settled(page: Page, box: Locator) {
  await expect
    .poll(async () => {
      const before = await box.boundingBox();
      await page.waitForTimeout(100);
      return JSON.stringify(before) === JSON.stringify(await box.boundingBox());
    })
    .toBe(true);
}

/**
 * Opens a popup on its route, in the way this screen width uses.
 *
 * Returns null when the popup `needs` data the local database doesn't have
 * (the caller skips it). Any other popup throws when its trigger is missing:
 * a renamed or deleted button is a finding, not a skip.
 */
export async function openPopup(
  page: Page,
  popup: Popup,
): Promise<Locator | null> {
  const phone = (page.viewportSize()?.width ?? MD) < MD;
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
    // The first button waits for the page's data. A popup that needs data the
    // local database lacks is skipped; any other must find its button.
    if (i === 0 && popup.needs) {
      // oxlint-disable-next-line no-await-in-loop -- presses happen in order
      const found = await target
        .waitFor({ timeout: 15_000 })
        .then(() => true)
        .catch(() => false);
      if (!found) return null;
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
  // Done loading (a popup that fetches something), then in place.
  await expect(dialog.locator(".spinner-border")).toHaveCount(0);
  const content = dialog.locator(".modal-content");
  await settled(page, (await content.count()) ? content : dialog);
  return dialog;
}

/** Its close button ("Close") closes it. */
export async function closePopup(dialog: Locator) {
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(dialog).toBeHidden();
}
