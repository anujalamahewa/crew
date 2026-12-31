// Every screen (e2e/routes.ts) in a real browser, signed in as SIGN_IN_AS
// (e2e/project.ts), passing e2e/checks.ts and e2e/frame.ts: no console errors,
// uncaught exceptions or failed requests, no sideways scrolling, nothing too
// small to tap, no broken images, and the edges, title gap, bars and body text
// every site shares. One that fails is drawn beside a page with nothing wrong
// (e2e/failures.ts); each one's measurements are kept as e2e/screenshots.ts
// says. Tap targets under 44 px are noted on the test, not failed. The popups
// are in e2e/popups.spec.mts.
// Shared baseline from crew's templates: don't edit per project.

import { expect, test } from "@playwright/test";
import { TAP_AIM } from "./checks";
import { clearFailure, type Other, pictureFailure } from "./failures";
import { type Found, inspectScreen } from "./inspect";
import {
  BEFORE_SCREENSHOT,
  DATA_SCREENS,
  FRAME_EXCEPTIONS,
  SIGN_IN_AS,
} from "./project";
import { SCREENS } from "./routes";
import { keepPage } from "./screenshots";
import { sessionToken } from "./server";
import { excused } from "./spacing";

// A cold server's first pages (about 20 s), then up to 15 s for the network to go quiet
// and 10 s for images.
test.describe.configure({ timeout: 90_000 });

test.beforeEach(async ({ context, baseURL }) => {
  if (SIGN_IN_AS)
    await context.addCookies([
      { name: "session", value: sessionToken(SIGN_IN_AS), url: baseURL ?? "" },
    ]);
});

/** Pages that could stand beside a failing one: those with the usual frame. */
const EXAMPLES = SCREENS.filter(
  ({ route }) => !excused(route, FRAME_EXCEPTIONS).size,
).map((screen): Other => ({
  name: screen.name,
  open: async (page) => {
    const { errors, problems } = await inspectScreen(page, screen);
    return [...errors, ...problems];
  },
}));

for (const screen of SCREENS) {
  test(`${screen.name} loads`, async ({ page }, info) => {
    const { name } = screen;
    let found: Found;
    try {
      found = await inspectScreen(page, screen);
      if (BEFORE_SCREENSHOT) await BEFORE_SCREENSHOT(page);
    } catch (err) {
      // It didn't open, or isn't the page it should be: draw what's there.
      const problems = [err instanceof Error ? err.message : String(err)];
      await pictureFailure(page, info, { name, problems, others: [] });
      throw err;
    }

    const { layout, marks, slow, small } = found;
    if (slow.length)
      info.annotations.push({
        type: "slow images",
        description: slow.join(" "),
      });
    if (small.length)
      info.annotations.push({
        type: `under ${TAP_AIM}px`,
        description: small.join("; "),
      });

    // Copies: what follows can't add to what the page did.
    const errors = [...found.errors];
    const problems = [...found.problems];
    const wrong = [...errors, ...problems];
    if (wrong.length)
      await pictureFailure(page, info, {
        name,
        problems: wrong,
        marks,
        frame: layout.frame ?? null,
        others: EXAMPLES.filter((other) => other.name !== name),
      });
    else clearFailure(info, name);
    await keepPage(
      page,
      info,
      name,
      { ...layout, problems: wrong },
      { fullPage: true, data: DATA_SCREENS.has(name) },
    );

    expect.soft(errors).toEqual([]);
    expect(problems).toEqual([]);
  });
}
