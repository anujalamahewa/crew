// The one browser check in `npm run check` (`npm run frame:check`, with
// playwright.frame.config.ts): every screen (e2e/routes.ts) sits in the frame
// every site shares (e2e/frame.ts), so a page with other margins, a title of
// another size or another gap under it, other bars or body text never ships.
// Each is opened once, as SIGN_IN_AS and, on a site with a sign-in, once more as
// its visitors see it: what's private shows them a sign-in, and what's public
// has no admin's tools.
// It's then resized to each of the project's devices (DEVICES in
// e2e/project.ts), a few at a time in the tabs of one browser: they share what
// they load, so it takes seconds. What's off is drawn in e2e-failures/frame/
// beside a page that isn't (e2e/failures.ts), except on CI, where nobody would
// see it.
// It checks only this, in Chromium: what else a page must pass, the popups and
// the iPhone's and iPad's own browser are `npm run e2e`'s, which checks the
// frame too and so leaves this file out.
// Shared baseline from crew's templates: don't edit per project.

import { rmSync } from "node:fs";
import { join } from "node:path";
import {
  type BrowserContext,
  type CDPSession,
  type Page,
  type PlaywrightTestOptions,
  test,
  type TestInfo,
} from "@playwright/test";
import { pictureFailure } from "./failures";
import { type Frame, frameOf, type FrameProblem, frameProblems } from "./frame";
import { atTop, openScreen, SETTLE } from "./inspect";
import { DEVICES, FRAME_EXCEPTIONS, SIGN_IN_AS } from "./project";
import { type Screen, SCREENS } from "./routes";
import { sessionToken } from "./server";
import { excused, spacingOf } from "./spacing";

/** How many pages are open at once. */
const TABS = 4;
/**
 * What a page gets to settle after a resize, in ms. One that's off gets SETTLE
 * at the first size and SOON at the next ones, where it has already landed.
 */
const MOMENT = 50;
const SOON = 500;
/** The most pages drawn: one wrong everywhere (a header) shows in any of them. */
const PICTURES = 5;

type Size = { device: string; width: number; height: number; touch: boolean };

/** Each device's screen, once (a dark device has its light one's). */
const SIZES = DEVICES.flatMap(({ name = "", use }): Size[] => {
  const { viewport, hasTouch }: Partial<PlaywrightTestOptions> = use ?? {};
  return viewport
    ? [{ device: name, ...viewport, touch: hasTouch ?? false }]
    : [];
}).filter(
  ({ width, height }, i, all) =>
    all.findIndex((s) => s.width === width && s.height === height) === i,
);

/** Who opens the pages ("" is SIGN_IN_AS), and what they can open. */
type Viewer = { who: string; context: BrowserContext; screens: Screen[] };

/** A visitor's pages: each once, as its own tabs can be only the admin's. */
const VISITED = SCREENS.filter(
  ({ url }, i) => SCREENS.findIndex((other) => other.url === url) === i,
).map(({ route, url, name }): Screen => ({ route, url, name }));

/** A browser tab, and Chromium's own controls for it. */
type Tab = { page: Page; chrome: CDPSession };

/** What's off the frame on a screen at one size. */
type Off = { size: Size; frame: Frame; problems: FrameProblem[] };

/**
 * A tab that leaves out what Next fetches ahead for every link on show (a HEAD
 * request and a small file each): the local server takes longer over those than
 * over the page itself. Not with Playwright's route(), which turns the
 * browser's cache off.
 */
async function openTab(context: BrowserContext): Promise<Tab> {
  const page = await context.newPage();
  const chrome = await context.newCDPSession(page);
  chrome.on("Fetch.requestPaused", ({ requestId, request }) => {
    const ahead = request.method === "HEAD" || request.url.includes("_rsc=");
    const sent = ahead
      ? chrome.send("Fetch.failRequest", { requestId, errorReason: "Aborted" })
      : chrome.send("Fetch.continueRequest", { requestId });
    sent.catch(() => undefined); // the tab has gone on to another page
  });
  await chrome.send("Fetch.enable", {
    patterns: [{ urlPattern: "*", resourceType: "Fetch" }],
  });
  return { page, chrome };
}

/** Makes the tab this device's size, with its touch screen (or its mouse). */
async function resize({ page, chrome }: Tab, size: Size) {
  await page.setViewportSize({ width: size.width, height: size.height });
  // Buttons are bigger for a finger: `@media (pointer: coarse)`.
  await chrome.send("Emulation.setTouchEmulationEnabled", {
    enabled: size.touch,
    maxTouchPoints: size.touch ? 5 : 1,
  });
}

/** What's off on the screen that's open, at this size, or null. */
async function offAt(
  tab: Tab,
  { route }: Screen,
  size: Size,
  settle: number,
): Promise<Off | null> {
  await resize(tab, size);
  const until = Date.now() + settle;
  for (;;) {
    // oxlint-disable-next-line no-await-in-loop -- again while it's off
    await atTop(tab.page, MOMENT);
    // oxlint-disable-next-line no-await-in-loop -- as above
    const frame = await frameOf(tab.page, await spacingOf(tab.page));
    const problems = frameProblems(frame, excused(route, FRAME_EXCEPTIONS));
    if (!problems.length) return null;
    if (Date.now() > until) return { size, frame, problems };
  }
}

/** A screen, what's off at each size, and why it couldn't be measured. */
type Result = { viewer: Viewer; screen: Screen; off: Off[]; error?: string };

async function look(tab: Tab, viewer: Viewer, screen: Screen): Promise<Result> {
  const off: Off[] = [];
  try {
    await openScreen(tab.page, screen);
    for (const size of SIZES) {
      // oxlint-disable-next-line no-await-in-loop -- one page, resized
      const found = await offAt(tab, screen, size, off.length ? SOON : SETTLE);
      if (found) off.push(found);
    }
    return { viewer, screen, off };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { viewer, screen, off, error: message.split("\n")[0] ?? "" };
  }
}

/** What was wrong with a page only when it was first opened. */
const once: string[] = [];

/**
 * A page that's off is opened again before it counts. On a busy computer one
 * can be measured before its scripts have arrived, with its cards still where
 * they rise from; what's wrong with a page itself is wrong both times.
 */
async function measure(
  tab: Tab,
  viewer: Viewer,
  screen: Screen,
): Promise<Result> {
  const first = said(await look(tab, viewer, screen));
  if (!first.length) return { viewer, screen, off: [] };
  const again = await look(tab, viewer, screen);
  if (!said(again).length) once.push(...first);
  return again;
}

/**
 * What's wrong with a screen, a line for each thing: as it is at the first size
 * it's off, then the others (off there too, by as much or not).
 */
function said({ viewer, screen, off, error }: Result): string[] {
  const title = [screen.url, screen.tab && `(${screen.tab})`, viewer.who]
    .filter(Boolean)
    .join(" ");
  const faults = new Map<string, { what: string; on: string[] }>();
  for (const { size, problems } of off)
    for (const { what } of problems) {
      const kind = what.replace(/[\d.]+/g, "#");
      const fault = faults.get(kind);
      if (fault) fault.on.push(size.device);
      else faults.set(kind, { what, on: [size.device] });
    }
  return [
    ...[...faults.values()].map(
      ({ what, on: [first, ...more] }) =>
        `${title} on ${first}: ${what}${more.length ? `; also on ${more.join(", ")}` : ""}`,
    ),
    ...(error === undefined ? [] : [`${title}: couldn't be opened: ${error}`]),
  ];
}

/** Draws a screen at the first size it's off, beside one of the good ones. */
async function draw(
  info: TestInfo,
  { viewer: { who, context }, screen, off: [first] }: Result,
  good: Screen[],
) {
  if (!first) return;
  const { size, frame, problems } = first;
  const tab = await openTab(context);
  await openScreen(tab.page, screen);
  await resize(tab, size);
  await atTop(tab.page);
  await pictureFailure(tab.page, info, {
    name: `${screen.name}${who && "-signed-out"}-${size.device}`,
    title: `${screen.name} on ${size.device}${who && `, ${who}`}`,
    problems: problems.map(({ what }) => what),
    marks: problems.flatMap(({ box }) => (box ? [box] : [])),
    frame,
    others: good.map((other) => ({
      name: other.name,
      open: async (page) => {
        const chrome = await page.context().newCDPSession(page);
        await openScreen(page, other);
        await resize({ page, chrome }, size);
        await atTop(page);
        return []; // it passed a moment ago
      },
    })),
  });
  await tab.page.close();
}

test("every page is in the frame", async ({
  browser,
  context,
  baseURL,
}, info) => {
  const pictures = join(
    info.project.testDir,
    "..",
    "e2e-failures",
    info.project.name,
  );
  rmSync(pictures, { recursive: true, force: true });
  const viewers: Viewer[] = [{ who: "", context, screens: SCREENS }];
  if (SIGN_IN_AS) {
    await context.addCookies([
      { name: "session", value: sessionToken(SIGN_IN_AS), url: baseURL ?? "" },
    ]);
    viewers.push({
      who: "signed out",
      context: await browser.newContext(),
      screens: VISITED,
    });
  }

  const results: Result[] = [];
  for (const viewer of viewers) {
    const queue = [...viewer.screens];
    // oxlint-disable-next-line no-await-in-loop -- TABS pages at a time, not twice that
    await Promise.all(
      Array.from({ length: Math.min(TABS, queue.length) }, async () => {
        const tab = await openTab(viewer.context);
        for (let screen = queue.shift(); screen; screen = queue.shift())
          // oxlint-disable-next-line no-await-in-loop -- one at a time in a tab
          results.push(await measure(tab, viewer, screen));
        await tab.page.close();
      }),
    );
  }

  if (once.length)
    process.stdout.write(
      `Wrong when first opened, right the second time:\n${once.map((line) => `  ${line}\n`).join("")}`,
    );
  const wrong = results.filter((result) => said(result).length);
  if (!wrong.length) {
    process.stdout.write(
      `Frame: ${SCREENS.length} page(s) at ${SIZES.length} sizes${SIGN_IN_AS ? ", signed in and signed out" : ""}: the same margins, title, bars and body text on each.\n`,
    );
    return;
  }
  if (!process.env.CI) {
    const good = results
      .filter((result) => !wrong.includes(result))
      .filter(({ screen }) => !excused(screen.route, FRAME_EXCEPTIONS).size);
    for (const result of wrong.slice(0, PICTURES))
      // oxlint-disable-next-line no-await-in-loop -- a page at a time
      await draw(
        info,
        result,
        good
          .filter(({ viewer }) => viewer === result.viewer)
          .map(({ screen }) => screen),
      );
  }
  throw new Error(
    [
      `${wrong.length} of ${results.length} page(s) aren't in the frame every site shares (src/styles/_crew-layout.scss):`,
      ...wrong.flatMap(said).map((line) => `  ${line}`),
      "One that differs on purpose goes in FRAME_EXCEPTIONS (e2e/project.ts), with why.",
    ].join("\n"),
  );
});
