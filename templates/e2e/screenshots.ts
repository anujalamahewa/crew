// Keeps a screenshot the e2e tests just took (pages.spec.mts, popups.spec.mts),
// and the page's element boxes beside it (e2e/layout.ts). Each run's image goes
// to e2e-screenshots-latest/<device>/<name>.png first. It replaces the kept
// e2e/screenshots/<device>/<name>.png (gitignored: the look of the last layout
// change on this machine) when the layout changed: a new size, over 1% of
// pixels (a data screenshot: over 10%, height ignored), or an element box that
// moved by more than 2px, so small misalignments aren't hidden by the pixel
// threshold. The kept pair it replaces moves to e2e-screenshots-previous/;
// e2e-screenshots-diff/ shows the changed pixels in red and the box changes in
// <name>.layout.json; both hold only what changed this run. The screenshots
// agent compares them.
// Every screenshot has its elements outlined, so misalignment shows: blue
// around boxes, orange around controls (links, buttons, fields, tabs); text
// and hidden elements have none. The outlines take no space, so the layout is
// the page's own. OUTLINES numbers their style: a kept screenshot taken with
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
import { compareScreenshots } from "./diff";
import { compareLayouts, layoutOf, type Layout } from "./layout";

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
async function drawOutlines(page: Page) {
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

export async function keepScreenshot(
  page: Page,
  info: TestInfo,
  name: string,
  { fullPage = false, data = false } = {},
) {
  const file = join(info.project.name, `${name}.png`);
  const root = join(info.project.testDir, "..");
  const latest = join(root, "e2e-screenshots-latest", file);
  const kept = join(info.project.testDir, "screenshots", file);
  const previous = join(root, "e2e-screenshots-previous", file);
  const diff = join(root, "e2e-screenshots-diff", file);

  mkdirSync(dirname(latest), { recursive: true });
  // Before clipping the page for a too-tall screenshot: the boxes are of the
  // page as it is, not of the clipping wrapper.
  const layout: Layout = {
    ...(await layoutOf(page, data)),
    outlines: OUTLINES,
  };
  const alignment = layout.alignment ?? [];
  if (alignment.length)
    info.annotations.push({
      type: "alignment",
      description: `${alignment.length} note(s) in ${file.replace(/\.png$/, ".layout.json")}: ${alignment.slice(0, 2).join("; ")}`,
    });
  const latestLayout = layoutFile(latest);
  const keptLayout = layoutFile(kept);
  const previousLayout = layoutFile(previous);
  const diffLayout = layoutFile(diff);
  writeLayout(latestLayout, layout);

  await drawOutlines(page);
  if (fullPage) await cutToScreenshotLimit(page);
  await page.screenshot({ path: latest, fullPage });

  if (!existsSync(kept)) {
    mkdirSync(dirname(kept), { recursive: true });
    copyFileSync(latest, kept);
    writeLayout(keptLayout, layout);
    info.annotations.push({ type: "new", description: "first screenshot" });
    return;
  }

  const image = compareScreenshots(kept, latest, data);
  const before = readLayout(keptLayout);
  const boxes = before
    ? compareLayouts(before, layout)
    : { changed: false, differences: [] as string[] };
  // Taken with another outline style (or none): a new look, not a new layout.
  const restyled = before?.outlines !== OUTLINES;
  if (restyled)
    boxes.differences.unshift(
      "outlines: the screenshot style changed (not the layout); compare from the next run",
    );
  const changed = image.changed || boxes.changed || restyled;
  if (changed) {
    for (const path of [previous, diff])
      mkdirSync(dirname(path), { recursive: true });
    image.writeDiff(diff);
    writeLayout(previousLayout, before ?? layout);
    mkdirSync(dirname(diffLayout), { recursive: true });
    writeFileSync(
      diffLayout,
      `${JSON.stringify({ data, differences: boxes.differences }, null, 2)}\n`,
    );
    rmSync(previous, { force: true });
    renameSync(kept, previous);
    copyFileSync(latest, kept);
    writeLayout(keptLayout, layout);
    const why = [
      image.changed ? image.summary : "",
      boxes.changed
        ? `${boxes.differences.length} box change(s): ${boxes.differences.slice(0, 3).join("; ")}`
        : "",
      restyled ? "new outline style" : "",
    ]
      .filter(Boolean)
      .join("; ");
    info.annotations.push({ type: "changed", description: why });
  } else if (info.retry === 0) {
    // Data only: keep the kept pair. A retry leaves the folders as the first
    // try left them (it may have just replaced this one).
    rmSync(previous, { force: true });
    rmSync(diff, { force: true });
    rmSync(previousLayout, { force: true });
    rmSync(diffLayout, { force: true });
  }
}
