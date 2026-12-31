// Every kind of popup (POPUPS in e2e/project.ts), opened in a real browser
// as SIGN_IN_AS, on each device: centred on every one (and on its side, phones
// and iPads: the -landscape projects). A popup is only opened, never saved, so
// the database doesn't change. Its measurements are kept like the pages'
// (e2e/screenshots.ts) as popup-<name>, and one that fails is drawn beside one
// with nothing wrong (e2e/failures.ts).
// A popup is opened by e2e/popups.ts (the UI audit uses the same helpers).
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

import { expect, test } from "@playwright/test";
import { TAP_AIM } from "./checks";
import { clearFailure, type Other, pictureFailure } from "./failures";
import { inspectPopup } from "./inspect";
import { closePopup, popupApplies } from "./popups";
import { POPUPS, SIGN_IN_AS } from "./project";
import { keepPage } from "./screenshots";
import { sessionToken } from "./server";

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
    const width = page.viewportSize()?.width ?? 768;
    test.skip(!popupApplies(popup, width), "not on this device");

    const name = `popup-${popup.name}`;
    let found: Awaited<ReturnType<typeof inspectPopup>>;
    try {
      found = await inspectPopup(page, popup);
    } catch (err) {
      // Its button is gone, or it never opened: draw what's there.
      const problems = [err instanceof Error ? err.message : String(err)];
      await pictureFailure(page, info, {
        name,
        problems,
        popup: true,
        others: [],
      });
      throw err;
    }
    if (!found) {
      test.skip(true, `no trigger button: needs ${popup.needs}`);
      return;
    }

    const { dialog, layout, marks, small } = found;
    if (small.length)
      info.annotations.push({
        type: `under ${TAP_AIM}px`,
        description: small.join("; "),
      });
    // Copies: what follows can't add to what the popup did.
    const errors = [...found.errors];
    const problems = [...found.problems];
    const wrong = [...errors, ...problems];
    if (wrong.length)
      await pictureFailure(page, info, {
        name,
        problems: wrong,
        marks,
        popup: true,
        others: POPUPS.filter(
          (other) =>
            other !== popup &&
            popupApplies(other, width) &&
            !other.signedOut === !popup.signedOut,
        ).map((other): Other => ({
          name: `popup-${other.name}`,
          open: async (tab) => {
            const it = await inspectPopup(tab, other);
            return it ? [...it.errors, ...it.problems] : ["nothing to open"];
          },
        })),
      });
    else clearFailure(info, name);
    await keepPage(page, info, name, { ...layout, problems: wrong });

    await closePopup(dialog);
    expect.soft(errors).toEqual([]);
    expect(problems).toEqual([]);
  });
}
