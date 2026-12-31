// What a run keeps of each page and popup: always its measurements, its
// picture only when asked. The element boxes (e2e/layout.ts) go to
// e2e-screenshots-latest/<device>/<name>.layout.json, and replace the kept
// e2e/screenshots/<device>/<name>.layout.json (gitignored: the last layout
// change on this machine) when a box moved by more than 2px; the ones they
// replace move to e2e-screenshots-previous/, and e2e-screenshots-diff/ lists
// what moved. Only a page that fails is drawn (e2e/failures.ts).
// E2E_PICTURES=all also takes every page's picture, beside its measurements,
// for a change numbers can't show (a colour, a missing icon): one replaces its
// kept copy when it has a new size, over 1% of its pixels changed (a data
// screenshot: over 10%, height ignored) or a box moved, with the changed pixels
// in red in e2e-screenshots-diff/; e2e/flow.ts then merges each device's.
// Every picture has its elements outlined, so misalignment shows: blue
// around boxes, orange around controls (links, buttons, fields, tabs); text
// and hidden elements have none. The outlines take no space, so the layout is
// the page's own. OUTLINES numbers their style: a kept picture taken with
// another (or none) is replaced on the next run, as a style change.
// Shared baseline from crew's templates: don't edit per project.

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import type { Page, TestInfo } from "@playwright/test";
import { type Change, compareScreenshots } from "./diff";
import { compareLayouts, type Layout } from "./layout";

/** Every page's picture, not only the failing ones'. */
const ALL = process.env.E2E_PICTURES === "all";

/**
 * The tallest screenshot a browser takes, in device pixels (32767), less a
 * margin. A longer page (a busy data screen on a phone) is cut to it: only
 * data screens get that long, and their height isn't compared.
 */
const MAX_SCREENSHOT_PX = 32_000;

/** Cuts a page taller than MAX_SCREENSHOT_PX to it, for a full-page screenshot. */
export async function cutToScreenshotLimit(page: Page) {
  await page.evaluate((limit) => {
    const max = Math.floor(limit / window.devicePixelRatio);
    if (document.documentElement.scrollHeight <= max) return;
    // Clipped in a wrapper: a screenshot is as tall as <body>'s scrollHeight,
    // which counts what <body> itself hides. Relative, so it clips the
    // absolute .visually-hidden spans too.
    const clip = document.createElement("div");
    Object.assign(clip.style, {
      maxHeight: `${max}px`,
      overflow: "clip",
      position: "relative",
    });
    while (document.body.firstChild) clip.appendChild(document.body.firstChild);
    document.body.appendChild(clip);
  }, MAX_SCREENSHOT_PX);
}

/** The outline style's number: change OUTLINE_CSS, add one. */
const OUTLINES = 1;

/**
 * Outlines inside each element's edge (offset -1px, so a parent that clips
 * doesn't hide them, and neighbours' don't overlap).
 */
const OUTLINE_CSS = `
  body * {
    outline: 1px solid rgb(37 99 235 / 75%) !important;
    outline-offset: -1px !important;
  }
  :is(a, button, input, select, textarea, summary, [role="button"], [role="tab"], [role="link"]) {
    outline-color: rgb(234 88 12 / 90%) !important;
  }
  :is(span, strong, em, b, i, small, abbr, code, kbd, mark, s, u, sup, sub, time, br, wbr, q, cite, var, svg, svg *, canvas, .visually-hidden, .visually-hidden-focusable) {
    outline: none !important;
  }
  .badge {
    outline: 1px solid rgb(37 99 235 / 75%) !important;
  }
`;

/**
 * Draws the outlines, as a constructed style sheet: a page's Content Security
 * Policy doesn't block one, as it can a <style> tag.
 */
export async function drawOutlines(page: Page) {
  await page.evaluate((css) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }, OUTLINE_CSS);
}

const layoutFile = (png: string) => png.replace(/\.png$/, ".layout.json");

const readLayout = (file: string): Layout | null => {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Layout;
  } catch {
    return null;
  }
};

const writeLayout = (file: string, layout: Layout) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(layout, null, 2)}\n`);
};

/**
 * Keeps a page's measurements (and with E2E_PICTURES=all its picture), and
 * notes on the test what changed since the last layout change.
 */
export async function keepPage(
  page: Page,
  info: TestInfo,
  name: string,
  layout: Layout,
  { fullPage = false, data = false } = {},
) {
  const file = join(info.project.name, `${name}.png`);
  const root = join(info.project.testDir, "..");
  const latest = join(root, "e2e-screenshots-latest", file);
  const kept = join(info.project.testDir, "screenshots", file);
  const previous = join(root, "e2e-screenshots-previous", file);
  const diff = join(root, "e2e-screenshots-diff", file);
  const note = (type: string, description: string) =>
    info.annotations.push({ type, description });

  const alignment = layout.alignment ?? [];
  if (alignment.length)
    note(
      "alignment",
      `${alignment.length} note(s) in ${file.replace(/\.png$/, ".layout.json")}: ${alignment.slice(0, 2).join("; ")}`,
    );
  const now: Layout = ALL ? { ...layout, outlines: OUTLINES } : layout;
  writeLayout(layoutFile(latest), now);
  if (ALL) {
    await drawOutlines(page);
    if (fullPage) await cutToScreenshotLimit(page);
    await page.screenshot({ path: latest, fullPage });
  }

  const before = readLayout(layoutFile(kept));
  if (!before || (ALL && !existsSync(kept))) {
    writeLayout(layoutFile(kept), now);
    if (ALL) copyFileSync(latest, kept);
    note("new", ALL ? "first screenshot" : "first run");
    return;
  }

  const boxes = compareLayouts(before, now);
  const image: Change | null = ALL
    ? compareScreenshots(kept, latest, data)
    : null;
  // Taken with another outline style, or not with these measurements: a new
  // look, not a new layout.
  const restyled = ALL && before.outlines !== OUTLINES;
  if (restyled)
    boxes.differences.unshift(
      "outlines: the screenshot style changed (not the layout); compare from the next run",
    );
  if (boxes.changed || image?.changed || restyled) {
    writeLayout(layoutFile(previous), before);
    mkdirSync(dirname(diff), { recursive: true });
    writeFileSync(
      layoutFile(diff),
      `${JSON.stringify({ data, differences: boxes.differences }, null, 2)}\n`,
    );
    if (image) {
      image.writeDiff(diff);
      rmSync(previous, { force: true });
      renameSync(kept, previous);
      copyFileSync(latest, kept);
    }
    writeLayout(layoutFile(kept), now);
    note(
      "changed",
      [
        image?.changed ? image.summary : "",
        boxes.changed
          ? `${boxes.differences.length} box change(s): ${boxes.differences.slice(0, 3).join("; ")}`
          : "",
        restyled ? "new outline style" : "",
      ]
        .filter(Boolean)
        .join("; "),
    );
  } else if (info.retry === 0) {
    // Data only: keep the kept one. A retry leaves the folders as the first
    // try left them (it may have just replaced this one).
    for (const path of [previous, diff])
      for (const old of [path, layoutFile(path)]) rmSync(old, { force: true });
  }
}
