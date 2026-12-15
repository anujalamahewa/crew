// Every kind of popup (POPUPS in e2e/project.ts), opened in a real browser
// as SIGN_IN_AS, with a screenshot of the screen to review how it looks on
// each device: the popup at the bottom on phones, centred on wider screens
// (and on its side, phones and iPads: the -landscape projects). A popup is
// only opened, never saved, so the database doesn't change. The screenshots
// are kept like the pages' (e2e/screenshots.ts) as popup-<name>.png.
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
import { layoutProblems, popupProblems, TAP_AIM, watchErrors } from "./checks";
import { closePopup, openPopup, popupApplies } from "./popups";
import { POPUPS, SIGN_IN_AS } from "./project";
import { keepScreenshot } from "./screenshots";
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
    const errors = watchErrors(page);

    test.skip(
      !popupApplies(popup, page.viewportSize()?.width ?? 768),
      "not on this device",
    );
    const dialog = await openPopup(page, popup);
    if (!dialog) {
      test.skip(true, `no trigger button: needs ${popup.needs}`);
      return;
    }

    const { problems, small } = await layoutProblems(page, dialog);
    problems.push(...(await popupProblems(dialog)));
    if (small.length)
      info.annotations.push({
        type: `under ${TAP_AIM}px`,
        description: small.join("; "),
      });
    await keepScreenshot(page, info, `popup-${popup.name}`);

    await closePopup(dialog);
    expect.soft(errors).toEqual([]);
    expect(problems).toEqual([]);
  });
}
