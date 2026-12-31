// Opens one screen (e2e/routes.ts) or popup (POPUPS in e2e/project.ts) and
// finds what's wrong with it: the checks in e2e/checks.ts, and for a page the
// frame every site shares (e2e/frame.ts). The tests fail on what it finds;
// e2e/failures.ts uses it to find one with nothing wrong, to draw beside one
// that failed.
// Shared baseline from crew's templates: don't edit per project.

import type { Locator, Page, Request, Response } from "@playwright/test";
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

/** The page has all it asked for after this long without asking again, in ms. */
const QUIET = 500;

/** How long a page that's off the frame gets to settle, in ms. */
export const SETTLE = 3_000;

/**
 * Follows what the page asks for. quiet() waits until every request has its
 * answer and there's nothing new for a moment, or until `most` ms have passed.
 * Playwright's own "networkidle" also waits for answers nobody reads: a link's
 * prefetch that 404s (windowsPrefetch in e2e/checks.ts) never ends in Chromium,
 * so every page there took the whole timeout.
 */
function watchNetwork(page: Page) {
  const waiting = new Set<Request>();
  let last = Date.now();
  const asked = (request: Request) => {
    waiting.add(request);
    last = Date.now();
  };
  const ended = (request: Request) => {
    waiting.delete(request);
    last = Date.now();
  };
  const answered = (response: Response) => ended(response.request());
  page.on("request", asked);
  page.on("response", answered);
  page.on("requestfailed", ended);
  return {
    quiet: async (most: number) => {
      const until = Date.now() + most;
      while (
        Date.now() < until &&
        (waiting.size > 0 || Date.now() - last < QUIET)
      )
        // oxlint-disable-next-line no-await-in-loop -- waits between looks
        await page.waitForTimeout(50);
    },
    stop: () => {
      page.off("request", asked);
      page.off("response", answered);
      page.off("requestfailed", ended);
    },
  };
}

/** Opens a screen and waits for what's on it: its data, its tab, its fonts. */
export async function openScreen(page: Page, screen: Screen) {
  const network = watchNetwork(page);
  try {
    await page.goto(screen.url, { waitUntil: "domcontentloaded" });
    await network.quiet(15_000);
    if (screen.tab) {
      await page.getByRole("tab", { name: screen.tab }).click();
      await network.quiet(10_000);
    }
    await page.evaluate(() => document.fonts.ready);
  } finally {
    network.stop();
  }
}

/**
 * Takes the page to its top, as a visitor first sees it, whatever it scrolled
 * to itself (a calendar opening on this month). Then a moment, in ms, for what
 * follows a scroll: a toolbar that was stuck lets go of its shadow and grows
 * back.
 */
export async function atTop(page: Page, moment = 150) {
  await page.evaluate(
    (ms) =>
      new Promise((done) => {
        window.scrollTo(0, 0);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => setTimeout(done, ms)),
        );
      }),
    moment,
  );
}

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
  await openScreen(page, screen);
  await loadImages(page);
  const images = await imageProblems(page);
  const { problems, small, marks } = await layoutProblems(page);

  const measured = async () => {
    await atTop(page);
    const layout = await layoutOf(page, {
      data: DATA_SCREENS.has(screen.name),
    });
    const frame = layout.frame
      ? frameProblems(layout.frame, excused(screen.route, FRAME_EXCEPTIONS))
      : [];
    return { layout, frame };
  };
  const until = Date.now() + SETTLE;
  let { layout, frame } = await measured();
  // What comes under the title can still be landing.
  while (frame.length && Date.now() < until)
    // oxlint-disable-next-line no-await-in-loop -- again while it's off
    ({ layout, frame } = await measured());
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
