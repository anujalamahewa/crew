// SEO template from crew's seo skill: a generated 1200 × 630 share card.
// Copy to src/app/opengraph-image.tsx. It is generated at build time, so it
// works with `output: "export"`. For a card that never changes, a static
// opengraph-image.png + opengraph-image.alt.txt is simpler and smaller.
// Not compiled here: the project's copy is the source of truth.

import { ImageResponse } from "next/og";
import { site } from "./site";

export const alt = site.title;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 64,
          background: "<#f7fafc>",
          color: "<#12161f>",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ fontSize: 28 }}>{site.name}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.1 }}>
            {site.title}
          </div>
          <div style={{ fontSize: 28, color: "<#52606d>" }}>
            {site.shortDescription}
          </div>
        </div>
        <div style={{ fontSize: 24 }}>{new URL(site.url).host}</div>
      </div>
    ),
    { ...size },
  );
}
