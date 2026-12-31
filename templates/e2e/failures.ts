// Pictures of what failed, and only of that. A page or popup with a problem is
// drawn beside one with nothing wrong, both at real size (one pixel is one CSS
// pixel, so 3px off is 3px here) with their elements outlined, in
// e2e-failures/<device>/<name>.png:
// - green lines where crew's frame puts the page's edges, the header's bottom
//   and the first thing under it (e2e/frame.ts), across both;
// - red boxes round what's wrong, and what it is in words above.
// <name>-plain.png is the same part of the page with nothing drawn on it: an
// outline sits on a 1px border and hides it. Wide screens go one above the
// other, so both stay at real size. A page too long to read in one image shows
// the part where its first problem is.
// A page that passes takes its old pictures away, so what's in e2e-failures/
// (gitignored: signed-in pages) is what's still wrong. Every page's picture:
// E2E_PICTURES=all (e2e/screenshots.ts).
// Shared baseline from crew's templates: don't edit per project.

import {
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { chromium, type Page, type TestInfo } from "@playwright/test";
import { type Frame, frameLines } from "./frame";
import type { Box, Layout } from "./layout";
import { cutToScreenshotLimit, drawOutlines } from "./screenshots";

/** The most of a page in a picture, in CSS pixels: taller is shrunk to read. */
const TALLEST = 2400;
/** Above a problem further down than that, so it's seen with what's round it. */
const ABOVE = 200;
/** Screens wider than this go one above the other. */
const SIDE_BY_SIDE = 900;
/** How many others to look at for one with nothing wrong. */
const TRIES = 3;

/** A page or popup that could stand beside a failing one. */
export type Other = {
  name: string;
  /** Opens it in this tab, and returns what's wrong with it. */
  open: (page: Page) => Promise<string[]>;
};

type Failure = {
  /** The picture's file name. */
  name: string;
  /** What it's headed, when "<name> on <device>" isn't what it shows. */
  title?: string;
  problems: string[];
  marks?: Box[];
  /** The page's frame, for its lines; a popup has none. */
  frame?: Frame | null;
  popup?: boolean;
  others: Other[];
};

type Shot = { name: string; png: Buffer; width: number; height: number };

const folderOf = (info: TestInfo) =>
  join(info.project.testDir, "..", "e2e-failures", info.project.name);

/** Takes a page's old pictures away: it passed, or is about to be redrawn. */
export function clearFailure(info: TestInfo, name: string) {
  for (const file of [`${name}.png`, `${name}-plain.png`])
    rmSync(join(folderOf(info), file), { force: true });
}

/** Whether this run measured it on this device: nothing wrong, or something. */
function result(info: TestInfo, name: string): "good" | "bad" | "unknown" {
  const file = join(
    info.project.testDir,
    "..",
    "e2e-screenshots-latest",
    info.project.name,
    `${name}.layout.json`,
  );
  try {
    const started = Number(process.env.E2E_STARTED ?? 0);
    if (statSync(file).mtimeMs < started) return "unknown";
    const { problems } = JSON.parse(readFileSync(file, "utf8")) as Layout;
    return problems?.length ? "bad" : "good";
  } catch {
    return "unknown";
  }
}

/** Which part of a page to show: from its top, else round its first problem. */
async function partOf(page: Page, marks: Box[], popup: boolean) {
  const size = await page.evaluate(() => ({
    screen: { w: window.innerWidth, h: window.innerHeight },
    page: {
      w: document.documentElement.scrollWidth,
      h: document.documentElement.scrollHeight,
    },
  }));
  if (popup) return { y: 0, width: size.screen.w, height: size.screen.h };
  const height = Math.min(size.page.h, TALLEST);
  const [first] = marks.map(({ y }) => y).toSorted((a, b) => a - b);
  const y =
    first === undefined || first < height
      ? 0
      : Math.min(Math.round(first) - ABOVE, size.page.h - height);
  // A page that scrolls sideways shows some of what sticks out.
  return { y, width: Math.min(size.page.w, size.screen.w + 300), height };
}

/** That part of the page, one image pixel to a CSS pixel. */
const shoot = (
  page: Page,
  part: { y: number; width: number; height: number },
  popup: boolean,
) =>
  page.screenshot(
    popup
      ? { scale: "css" }
      : {
          scale: "css",
          fullPage: true,
          clip: { x: 0, y: part.y, width: part.width, height: part.height },
        },
  );

/** One with nothing wrong, from the same part of it, or null. */
async function goodOne(
  page: Page,
  info: TestInfo,
  { others, popup = false }: Failure,
  part: { y: number; height: number; end: boolean },
): Promise<Shot | null> {
  // What this run already found good comes first, and what it found bad never.
  const known = others.map((other) => ({
    other,
    found: result(info, other.name),
  }));
  const order = [
    ...known.filter(({ found }) => found === "good"),
    ...known.filter(({ found }) => found === "unknown"),
  ].slice(0, TRIES);
  for (const { other } of order) {
    // oxlint-disable-next-line no-await-in-loop -- one at a time, until one is good
    const tab = await page.context().newPage();
    try {
      // oxlint-disable-next-line no-await-in-loop -- as above
      if ((await other.open(tab)).length) continue;
      // oxlint-disable-next-line no-await-in-loop -- as above
      const whole = await partOf(tab, [], popup);
      if (!popup) {
        // oxlint-disable-next-line no-await-in-loop -- as above
        const tall = await tab.evaluate(
          () => document.documentElement.scrollHeight,
        );
        whole.height = Math.min(tall, part.height);
        whole.y = part.end
          ? tall - whole.height
          : Math.min(part.y, tall - whole.height);
        // oxlint-disable-next-line no-await-in-loop -- as above
        await cutToScreenshotLimit(tab);
      }
      // oxlint-disable-next-line no-await-in-loop -- as above
      await drawOutlines(tab);
      return {
        name: other.name,
        // oxlint-disable-next-line no-await-in-loop -- as above
        png: await shoot(tab, whole, popup),
        width: whole.width,
        height: whole.height,
      };
    } catch {
      // It didn't open: try the next.
    } finally {
      // oxlint-disable-next-line no-await-in-loop -- as above
      await tab.close();
    }
  }
  return null;
}

/** As HTML text, without a terminal's colours (in Playwright's messages). */
const escape = (text: string) =>
  stripVTControlCharacters(text).replace(
    /[&<>"]/g,
    (c) => `&#${c.charCodeAt(0)};`,
  );

/** The sheet: what's wrong in words, then the two pictures with their lines. */
function sheetHtml(
  bad: Shot,
  good: Shot | null,
  { title = "", problems, marks = [], frame }: Failure,
  y: number,
) {
  const lines = frame ? frameLines(frame) : { vertical: [], horizontal: [] };
  const drawn = [
    // Its number sits inside the page: left of the right-hand line.
    ...lines.vertical.map(
      (x) =>
        `<i class="v" style="left:${x}px"><b${x > bad.width / 2 ? ' class="before"' : ""}>${Math.round(x)}</b></i>`,
    ),
    ...lines.horizontal
      .filter((at) => at > y)
      .map((at) => `<i class="h" style="top:${at - y}px"><b>${at}</b></i>`),
  ].join("");
  // Just outside what's wrong, but never past the picture's own edges.
  const boxes = marks
    .map((box) => {
      const left = Math.max(box.x - 3, 0);
      const top = Math.max(box.y - y - 3, 0);
      const right = Math.min(box.x + box.w + 3, bad.width);
      const bottom = Math.min(box.y + box.h - y + 3, bad.height);
      return right > left && bottom > top
        ? `<i class="mark" style="left:${left}px;top:${top}px;width:${right - left}px;height:${bottom - top}px"></i>`
        : "";
    })
    .join("");
  const figure = (shot: Shot, caption: string, extra: string) =>
    `<figure style="width:${shot.width}px"><figcaption>${caption}</figcaption>` +
    `<div class="shot" style="height:${shot.height}px">` +
    `<img src="data:image/png;base64,${shot.png.toString("base64")}" alt="">` +
    `${drawn}${extra}</div></figure>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    html, body { margin: 0; background: #e9ecef; }
    body { padding: 24px; width: max-content; font: 14px/1.5 system-ui, sans-serif; color: #212529; }
    header { max-width: ${Math.max(bad.width, 800)}px; margin-bottom: 16px; }
    h1 { margin: 0 0 4px; font-size: 18px; }
    ul { margin: 0; padding-left: 20px; }
    .pair { display: flex; flex-direction: ${bad.width > SIDE_BY_SIDE ? "column" : "row"}; align-items: flex-start; gap: 24px; }
    figure { margin: 0; }
    figcaption { height: 24px; font-weight: 600; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    .bad { color: #c81e1e; }
    .good { color: #14713a; }
    .shot { position: relative; overflow: hidden; box-shadow: 0 0 0 1px #adb5bd; }
    img { display: block; }
    i { position: absolute; }
    .v { top: 0; bottom: 0; width: 0; border-left: 1px solid #0a9f4b; }
    .h { left: 0; right: 0; height: 0; border-top: 1px solid #0a9f4b; }
    b { position: absolute; top: 2px; left: 2px; padding: 0 3px; font: 600 10px/14px system-ui, sans-serif; color: #fff; background: #0a9f4b; }
    .before { right: 2px; left: auto; }
    .mark { box-sizing: border-box; border: 2px solid #e11d48; }
  </style></head><body>
    <header><h1>${escape(title)}</h1><ul>${problems.map((problem) => `<li>${escape(problem)}</li>`).join("")}</ul></header>
    <div class="pair">
      ${figure(bad, `<span class="bad">Wrong:</span> ${escape(bad.name)}${y ? `, from ${y}px down` : ""}`, boxes)}
      ${good ? figure(good, `<span class="good">Nothing wrong:</span> ${escape(good.name)}`, "") : "<p>None of the others tried on this device had nothing wrong, so there's no good one to show.</p>"}
    </div>
  </body></html>`;
}

/** Draws the failure. If that fails too, the test still says what was wrong. */
export async function pictureFailure(
  page: Page,
  info: TestInfo,
  failure: Failure,
) {
  const { name, marks = [], popup = false } = failure;
  const title = failure.title ?? `${name} on ${info.project.name}`;
  clearFailure(info, name);
  try {
    // Another page or two to open, and a sheet to draw.
    info.setTimeout(info.timeout + 60_000);
    const folder = folderOf(info);
    mkdirSync(folder, { recursive: true });
    const part = await partOf(page, marks, popup);
    const tall = await page.evaluate(
      () => document.documentElement.scrollHeight,
    );
    if (!popup) await cutToScreenshotLimit(page);
    writeFileSync(
      join(folder, `${name}-plain.png`),
      await shoot(page, part, popup),
    );
    await drawOutlines(page);
    const bad: Shot = { name, png: await shoot(page, part, popup), ...part };
    const good = await goodOne(page, info, failure, {
      ...part,
      end: part.y > 0 && part.y + part.height >= tall,
    });

    // One pixel to a CSS pixel, whatever the device's own screen.
    const browser = await chromium.launch();
    try {
      const sheet = await browser.newPage({ deviceScaleFactor: 1 });
      await sheet.setContent(
        sheetHtml(bad, good, { ...failure, title }, part.y),
      );
      const path = join(folder, `${name}.png`);
      await sheet.locator("body").screenshot({ path });
      info.annotations.push({
        type: "picture",
        description: `e2e-failures/${info.project.name}/${name}.png`,
      });
    } finally {
      await browser.close();
    }
  } catch (err) {
    info.annotations.push({
      type: "picture",
      description: `couldn't draw it: ${err instanceof Error ? err.message : String(err)}`,
    });
  }
}
