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
  const layout = await layoutOf(page, data);
  const latestLayout = layoutFile(latest);
  const keptLayout = layoutFile(kept);
  const previousLayout = layoutFile(previous);
  const diffLayout = layoutFile(diff);
  writeLayout(latestLayout, layout);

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
  const changed = image.changed || boxes.changed;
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
