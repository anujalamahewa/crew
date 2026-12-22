// Merges each device's screenshots from the run that just ended into one
// image, side by side in the order a visitor goes through the site:
// e2e-screenshots-latest/<device>.png (e.g. mobile.png), the page's name above
// each one. A run too wide for one image (16,000px) goes on in another row
// below, read left to right, then top to bottom. The order is FLOW in e2e/project.ts, then any other page A to Z,
// then the popups. Only screenshots this run took count (not a page deleted
// since, nor a device that didn't run). e2e/global-setup.mts builds them after
// the run, passed or failed. The images are scaled to the device's CSS size
// (a phone's 1206px screenshot is 402px wide here), and the whole strip is
// scaled down further when it would be too large for one image.
// Shared baseline from crew's templates: don't edit per project.

import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { type Browser, chromium, type FullConfig } from "@playwright/test";
import * as project from "./project";
import { SCREENS } from "./routes";

/** The longest side of a strip, in pixels (a browser screenshot's safe size). */
const MAX_SIDE = 16_000;
/** The most pixels in a strip (a busy desktop run is scaled to fit). */
const MAX_PIXELS = 100_000_000;
/** Space around the strip, between screens and between rows, and the name's line, in px. */
const PAD = 24;
const GAP = 24;
const ROW_GAP = 64;
const LABEL = 28;

/**
 * FLOW from e2e/project.ts: screen names in the order to show them, e.g.
 * ["home", "map", "popup-add-user", "updates"]. Optional, so a project
 * without it gets pages A to Z.
 */
function flowOrder(): string[] {
  // Read as project.FLOW behind an `in` check: knip counts it as used, and a
  // project.ts without FLOW still type-checks.
  const flow: unknown = "FLOW" in project ? project.FLOW : [];
  return Array.isArray(flow)
    ? flow.filter((name): name is string => typeof name === "string")
    : [];
}

/** Every screen's name in strip order: FLOW, other pages A to Z, popups. */
function screenOrder(): string[] {
  const pages = SCREENS.map((s) => s.name);
  const popups = project.POPUPS.map((p) => `popup-${p.name}`);
  const known = new Set([...pages, ...popups]);
  const flow = flowOrder();
  const unknown = flow.filter((name) => !known.has(name));
  if (unknown.length)
    console.warn(
      `FLOW in e2e/project.ts names screens the tests don't take: ${unknown.join(", ")}`,
    );
  const listed = flow.filter((name) => known.has(name));
  const rest = [...pages, ...popups].filter((name) => !listed.includes(name));
  return [...new Set([...listed, ...rest])];
}

/** A PNG's width and height, from its header. */
function pngSize(file: string): { width: number; height: number } {
  const header = Buffer.alloc(24);
  const fd = openSync(file, "r");
  try {
    readSync(fd, header, 0, 24, 0);
  } finally {
    closeSync(fd);
  }
  return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
}

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

type Shot = { name: string; width: number; height: number };

/** The screenshots in rows at a scale, and the strip's size in pixels. */
type Layout = { rows: Shot[][]; width: number; height: number };

/** Fills rows left to right, each up to MAX_SIDE wide, at this scale. */
function layoutAt(shots: Shot[], scale: number): Layout {
  const sized = shots.map((s) => ({
    ...s,
    width: Math.round(s.width * scale),
    height: Math.round(s.height * scale),
  }));
  const rows: Shot[][] = [];
  let row: Shot[] = [];
  let rowWidth = 2 * PAD;
  for (const shot of sized) {
    const added = (row.length ? GAP : 0) + shot.width;
    if (row.length && rowWidth + added > MAX_SIDE) {
      rows.push(row);
      row = [];
      rowWidth = 2 * PAD;
    }
    rowWidth += row.length ? GAP + shot.width : shot.width;
    row.push(shot);
  }
  rows.push(row);
  const rowWidths = rows.map(
    (r) => r.reduce((sum, s) => sum + s.width, 0) + GAP * (r.length - 1),
  );
  const rowHeights = rows.map(
    (r) => LABEL + Math.max(...r.map((s) => s.height)),
  );
  return {
    rows,
    width: 2 * PAD + Math.max(...rowWidths),
    height:
      2 * PAD +
      rowHeights.reduce((sum, h) => sum + h, 0) +
      ROW_GAP * (rows.length - 1),
  };
}

/** The largest scale, up to 1, whose layout fits MAX_SIDE and MAX_PIXELS. */
function fitLayout(shots: Shot[]): Layout & { scale: number } {
  for (let scale = 1; ; scale *= 0.95) {
    const layout = layoutAt(shots, scale);
    const fits =
      layout.height <= MAX_SIDE && layout.width * layout.height <= MAX_PIXELS;
    if (fits || scale < 0.05) return { ...layout, scale };
  }
}

/** The strip's page: the screenshots in rows, each under its name. */
function stripHtml(device: string, rows: Shot[][]) {
  const figure = (s: Shot) =>
    `<figure><figcaption>${escape(s.name)}</figcaption>` +
    `<img src="${encodeURIComponent(device)}/${encodeURIComponent(s.name)}.png" ` +
    `width="${s.width}" height="${s.height}" alt=""></figure>`;
  const body = rows
    .map((r) => `<div class="row">${r.map(figure).join("")}</div>`)
    .join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    html, body { margin: 0; background: #e9ecef; }
    body { display: flex; flex-direction: column; gap: ${ROW_GAP}px; padding: ${PAD}px; width: max-content; }
    .row { display: flex; align-items: flex-start; gap: ${GAP}px; }
    figure { margin: 0; }
    figcaption { width: 0; min-width: 100%; height: ${LABEL}px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 600 16px/1 system-ui, sans-serif; color: #212529; }
    img { display: block; background: #fff; box-shadow: 0 0 0 1px #adb5bd; }
  </style></head><body>${body}</body></html>`;
}

/** Takes one device's strip in the browser and writes it to `out`. */
async function takeStrip(
  browser: Browser,
  latest: string,
  device: string,
  shots: Shot[],
) {
  const { rows, width, height, scale } = fitLayout(shots);
  const html = join(latest, `.${device}-flow.html`);
  const out = join(latest, `${device}.png`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(html, stripHtml(device, rows));
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 1,
  });
  try {
    await page.goto(pathToFileURL(html).href, { waitUntil: "load" });
    const broken = await page.$$eval(
      "img",
      (imgs) => imgs.filter((img) => !img.naturalWidth).length,
    );
    if (broken) throw new Error(`${broken} screenshot(s) didn't load`);
    await page.screenshot({ path: out, fullPage: true });
  } finally {
    await page.close();
    rmSync(html, { force: true });
  }
  const scaled = scale < 1 ? `, scaled to ${Math.round(scale * 100)}%` : "";
  const lines = rows.length > 1 ? ` in ${rows.length} rows` : "";
  process.stdout.write(
    `Flow: e2e-screenshots-latest/${device}.png (${shots.length} screens${lines}${scaled})\n`,
  );
}

/**
 * Builds e2e-screenshots-latest/<device>.png for every device that took
 * screenshots since `since` (the run's start, from Date.now()).
 */
export async function buildFlowStrips(config: FullConfig, since: number) {
  const root = config.configFile ? dirname(config.configFile) : process.cwd();
  const latest = join(root, "e2e-screenshots-latest");
  const order = screenOrder();
  // A second's slack for file systems that round modification times.
  const fresh = (file: string) =>
    existsSync(file) && statSync(file).mtimeMs >= since - 1000;

  const strips = config.projects
    .map((p) => {
      const device = p.name;
      const ratio = p.use.deviceScaleFactor ?? 1;
      const shots = order
        .map((name) => ({ name, file: join(latest, device, `${name}.png`) }))
        .filter(({ file }) => fresh(file))
        .map(({ name, file }) => {
          const size = pngSize(file);
          return {
            name,
            width: size.width / ratio,
            height: size.height / ratio,
          };
        });
      return { device, shots };
    })
    .filter(({ device, shots }) => device && shots.length);
  if (!strips.length) return;

  const browser = await chromium.launch();
  try {
    for (const { device, shots } of strips)
      // oxlint-disable-next-line no-await-in-loop -- one strip at a time: each is a large image
      await takeStrip(browser, latest, device, shots);
  } finally {
    await browser.close();
  }
}
