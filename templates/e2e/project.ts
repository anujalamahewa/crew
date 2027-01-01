// This project's settings for the e2e tests. Every other file in e2e/ (and
// playwright.config.ts) is the shared baseline from the crew plugin's
// templates, copied unchanged: change behaviour for this project here.
// This is crew's starting point: copy it to e2e/project.ts and fill it in.

import type { Page, Project } from "@playwright/test";
import {
  DESKTOP,
  IPAD,
  IPAD_LANDSCAPE,
  PHONE,
  PHONE_LANDSCAPE,
} from "./devices";
import type { FrameException, Popup, Server } from "./types";

/** Port of the local test server (wrangler pages dev on out/). */
export const PORT = 8790;

/**
 * The devices every test runs on (Playwright projects; each name is a
 * screenshot folder, and e2e-screenshots-latest/<name>.png the run's
 * screenshots merged in FLOW order). Visitors are on iPhone and iPad (Safari),
 * so those run in WebKit. Phones and iPads run every page and popup in
 * portrait and on their side: iOS Safari can't lock the orientation, and on
 * its side a phone has only 352px of height (a sheet's title, fields and
 * buttons must fit). Desktop is landscape only. Light mode only: no dark
 * devices for now.
 */
export const DEVICES: Project[] = [
  { name: "mobile", use: { ...PHONE } },
  { name: "mobile-landscape", use: { ...PHONE_LANDSCAPE } },
  { name: "tablet", use: { ...IPAD } },
  { name: "tablet-landscape", use: { ...IPAD_LANDSCAPE } },
  { name: "desktop", use: { ...DESKTOP } },
];

/**
 * Who the tests sign in as (a `session` cookie signed with a test secret,
 * see sessionToken() in e2e/server.ts), or null to test signed out. Use an
 * account that sees every page (an admin).
 */
export const SIGN_IN_AS: string | null = null;

/**
 * Extra bindings for the test server, beside SESSION_SECRET (they replace
 * .dev.vars), e.g. "TELEGRAM_API_URL=http://127.0.0.1:8791" for a fake.
 */
export const BINDINGS: string[] = [];

/**
 * A server of the project's own instead of e2e/server.ts's (e.g. the smoke
 * test's, with fakes and test data), or null. It must sign sessions with
 * process.env.E2E_SECRET, and serve on PORT. Playwright loads this file as
 * CommonJS: load an ES module (.mjs) with `await import()` inside start().
 * A bug hunt saves and sends things on it: fake every service that sends a
 * message or costs money (e2e/server.ts's blanks the project's keys instead).
 */
export const SERVER: Server | null = null;

/**
 * Routes that show something else for a query: each query is another screen,
 * named <route>-<suffix> ("" keeps the route's name). Dynamic routes
 * ([slug]) must be listed here with example paths, each a screen named after
 * its path, or with {} to skip them (nothing to show yet).
 * e.g. { "/offers": { "": "", hnb: "?bank=HNB" },
 *        "/talks/[slug]": { "": "/talks/my-talk" } }
 */
export const QUERIES: Record<string, Record<string, string>> = {};

/**
 * Pages with tabs that aren't routes of their own (role="tab" buttons): each
 * tab is another screen, named <route>-<tab>, opened by clicking it.
 * e.g. { "/admin": ["Update", "History"] }
 */
export const TABS: Record<string, string[]> = {};

/**
 * The order a visitor goes through the site, for the merged screenshot of
 * each device (e2e/flow.ts): screen names as the screenshots are named (a
 * route's name, <route>-<query or tab>, popup-<name>). Screens left out
 * follow, pages A to Z then popups; [] keeps that order for all of them.
 * e.g. ["home", "offers", "offers-hnb", "popup-add-user", "admin"]
 */
export const FLOW: string[] = [];

/**
 * Screens whose data differs on every run (logs, forecasts, a countdown, a
 * map): a screenshot replaces theirs only on a new width or over 10% of
 * pixels, instead of a new size or over 1%.
 */
export const DATA_SCREENS = new Set<string>([]);

/**
 * Pages that leave the frame every page shares on purpose (e2e/frame.ts: side
 * margins, the space above the content, the header, the footer; "text", the size
 * of the title and the body text; and "spacing", the gap under the title, and how
 * high up the title is and the cards' gaps compared with the other pages'). Name
 * only the rules the page breaks, and say why: the rest are still checked.
 * e.g. [{ route: "/play", rules: ["header"], why: "A full-screen game" }]
 */
export const FRAME_EXCEPTIONS: FrameException[] = [];

/** API calls that fail on purpose on a route, by route (the page shows the error). */
export const EXPECTED_FAILURES: Record<string, string> = {};

/**
 * Runs on every page just before its screenshot, scrolled to the top (e.g.
 * check that a back-to-top button is hidden there), or null.
 */
export const BEFORE_SCREENSHOT: ((page: Page) => Promise<void>) | null = null;

/**
 * Every kind of popup, opened (never saved) by e2e/popups.spec.mts. [] when
 * the project has none.
 * e.g. { name: "add-user", route: "/admin", press: ["Add user"] }
 */
export const POPUPS: Popup[] = [];
