// Keeps a screenshot the e2e tests just took (pages.spec.mts, popups.spec.mts).
// Each run's goes to e2e-screenshots-latest/<device>/<name>.png first. It
// replaces the kept e2e/screenshots/<device>/<name>.png (gitignored: the look
// of the last layout change on this machine) only when the layout changed (a
// new size, or over 1% of pixels, e2e/diff.ts), so dates and counts don't
// count (a data screenshot: over 10%, height ignored). Then the kept one it
// replaces moves to e2e-screenshots-previous/<device>/
// and e2e-screenshots-diff/<device>/ shows the change in red; both hold only
// what changed this run. The screenshots agent compares them.
// Shared baseline from crew's templates: don't edit per project.

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
} from "node:fs";
import { dirname, join } from "node:path";
import type { Page, TestInfo } from "@playwright/test";
import { compareScreenshots } from "./diff";

/**
 * The tallest screenshot a browser takes, in device pixels (32767), less a
 * margin. A longer page (a busy data screen on a phone) is cut to it: only
 * data screens get that long, and their height isn't compared.
 */
const MAX_SCREENSHOT_PX = 32_000;

/** Cuts a page taller than MAX_SCREENSHOT_PX to it, for a full-page screenshot. */
async function cutToScreenshotLimit(page: Page) {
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
  if (fullPage) await cutToScreenshotLimit(page);
  await page.screenshot({ path: latest, fullPage });

  if (!existsSync(kept)) {
    mkdirSync(dirname(kept), { recursive: true });
    copyFileSync(latest, kept);
    info.annotations.push({ type: "new", description: "first screenshot" });
    return;
  }
  const change = compareScreenshots(kept, latest, data);
  if (change.changed) {
    for (const path of [previous, diff])
      mkdirSync(dirname(path), { recursive: true });
    change.writeDiff(diff);
    renameSync(kept, previous);
    copyFileSync(latest, kept);
    info.annotations.push({ type: "changed", description: change.summary });
  } else if (info.retry === 0) {
    // Data only: keep the kept image. A retry leaves the folders as the
    // first try left them (it may have just replaced this one).
    rmSync(previous, { force: true });
    rmSync(diff, { force: true });
  }
}
