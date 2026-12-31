// Opens one screen (e2e/routes.ts) or popup (POPUPS in e2e/project.ts) and
// finds what's wrong with it: the checks in e2e/checks.ts, and for a page the
// frame every site shares (e2e/frame.ts). The tests fail on what it finds;
// e2e/failures.ts uses it to find one with nothing wrong, to draw beside one
// that failed.
// Shared baseline from crew's templates: don't edit per project.

import type { Locator, Page } from "@playwright/test";
import {
  imageProblems,
  layoutProblems,
  loadImages,
  popupProblems,
  watchErrors,
} from "./checks";
import { frameProblems } from "./frame";
import { type Box, type Layout, layoutOf } from "./layout";
import { openPopup } from "./popups";
import { DATA_SCREENS, EXPECTED_FAILURES, FRAME_EXCEPTIONS } from "./project";
import type { Screen } from "./routes";
import { excused } from "./spacing";
import type { Popup } from "./types";

/** What was found on a page or popup. */
export type Found = {
  /** Console errors, uncaught exceptions and failed requests. */
  errors: string[];
  /** Everything else that's wrong, and where on the page it is. */
  problems: string[];
  marks: Box[];
  /** Noted, not wrong: targets under 44px, images from a slow site. */
  small: string[];
  slow: string[];
  layout: Layout;
};

export async function inspectScreen(
  page: Page,
  screen: Screen,
): Promise<Found> {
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
  const { problems, small, marks } = await layoutProblems(page);

  // At the top, as a visitor first sees it, whatever the page scrolled to
  // itself (a calendar opening on this month). A moment for what follows the
  // scroll: a toolbar that was stuck lets go of its shadow and grows back.
  await page.evaluate(
    () =>
      new Promise((done) => {
        window.scrollTo(0, 0);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => setTimeout(done, 150)),
        );
      }),
  );
  const layout = await layoutOf(page, { data: DATA_SCREENS.has(screen.name) });
  const frame = layout.frame
    ? frameProblems(layout.frame, excused(screen.route, FRAME_EXCEPTIONS))
    : [];
  return {
    errors,
    problems: [
      ...frame.map(({ what }) => what),
      ...problems,
      ...images.problems,
    ],
    marks: [
      ...frame.flatMap(({ box }) => (box ? [box] : [])),
      ...marks,
      ...images.marks,
    ],
    small,
    slow: images.slow,
    layout,
  };
}

/** The popup open, or null when the local data has nothing to open it with. */
export async function inspectPopup(
  page: Page,
  popup: Popup,
): Promise<(Found & { dialog: Locator }) | null> {
  const errors = watchErrors(page);
  const dialog = await openPopup(page, popup);
  if (!dialog) return null;
  const { problems, small, marks } = await layoutProblems(page, dialog);
  problems.push(...(await popupProblems(dialog)));
  const layout = await layoutOf(page, { popup: true });
  return { errors, problems, marks, small, slow: [], layout, dialog };
}
