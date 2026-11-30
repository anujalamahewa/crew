// Compares a page's new screenshot with the committed one. A page counts as
// changed (its layout did) when it's taller, shorter or wider, or when more
// than 1% of its pixels differ; smaller changes (a date, a count, a rate) are
// data, and the committed image is kept so git only changes with the layout.
// Data pages (live data that differs every run: logs, forecasts) only change
// when their width does or more than 10% of pixels do; their height follows
// the data, so it's ignored.
// The picture of a change is the new screenshot faded to grey with every
// changed pixel in red.
// Shared baseline from crew's templates/e2e: don't edit per project.

import { readFileSync, writeFileSync } from "node:fs";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

/** More than this share of pixels differing is a layout change. */
const CHANGED_SHARE = 0.01;
/** The same for a data page. */
const DATA_PAGE_CHANGED_SHARE = 0.1;

/** The image's pixels at width × height, padded with white. */
function padded(png: PNG, width: number, height: number): Uint8Array {
  if (png.width === width && png.height === height) return png.data;
  const out = new PNG({ width, height, fill: true });
  out.data.fill(255);
  PNG.bitblt(png, out, 0, 0, png.width, png.height, 0, 0);
  return out.data;
}

const size = (png: PNG) => `${png.width}×${png.height}`;

export interface Change {
  /** Whether the layout changed: a new size, or over 1% of pixels (data pages: a new width, or over 10%). */
  changed: boolean;
  /** "390×2400 → 390×2550, 3.2% of pixels". */
  summary: string;
  /** Writes the red-on-grey picture of the change. */
  writeDiff: (path: string) => void;
}

/** How the screenshot at latestPath differs from the one at committedPath. */
export function compareScreenshots(
  committedPath: string,
  latestPath: string,
  dataPage = false,
): Change {
  const committed = PNG.sync.read(readFileSync(committedPath));
  const latest = PNG.sync.read(readFileSync(latestPath));
  const width = Math.max(committed.width, latest.width);
  const height = Math.max(committed.height, latest.height);
  const diff = new PNG({ width, height });
  const pixels = pixelmatch(
    padded(latest, width, height),
    padded(committed, width, height),
    diff.data,
    width,
    height,
    {
      threshold: 0.1,
      alpha: 0.2,
      diffColor: [255, 0, 0],
      diffColorAlt: [255, 0, 0],
    },
  );
  const resized =
    committed.width !== latest.width || committed.height !== latest.height;
  const share = pixels / (width * height);
  return {
    changed: dataPage
      ? committed.width !== latest.width || share > DATA_PAGE_CHANGED_SHARE
      : resized || share > CHANGED_SHARE,
    summary: `${resized ? `${size(committed)} → ${size(latest)}, ` : ""}${(share * 100).toFixed(1)}% of pixels`,
    writeDiff: (path) => writeFileSync(path, PNG.sync.write(diff)),
  };
}
