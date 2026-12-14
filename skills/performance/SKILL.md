---
name: performance
description: Performance and image rules for these static Next.js sites - Core Web Vitals (LCP, INP, CLS), client bundle and Server/Client boundaries, `next/dynamic`, fonts, `next/image` under a static export, the browser-resize/R2 photo pipeline, responsive images and caching, CSS/Motion cost, third-party scripts, measuring before and after, and the a11y traps in lazy loading. Use when a page feels slow, an image is huge or shifts the layout, the bundle grows, a font or third-party script is added, or a performance review is asked for.
---

# Performance and images

Shared rules for the static Next.js sites in this workspace. Performance is a budget, not a cleanup: the page is mostly HTML, CSS and a little JavaScript, and every kilobyte and every image is a choice. Measure before changing, and measure the same way after.

**The project comes first.** `CLAUDE.md` names the stack, the image pipeline and any exception; it wins over this skill. A visual or accessibility fix is not a performance win if it breaks the page.

## The targets

- **Core Web Vitals, 75th percentile on a phone:** LCP under 2.5 s, INP under 200 ms, CLS under 0.1. A local desktop Lighthouse score is a first pass, not proof; a mid-range phone on a slow connection is the real test.
- **The LCP element** is usually the hero heading, a hero image, a map or a large card. Find it in the trace; optimising a below-the-fold image doesn't move LCP.
- **CLS** comes from an image without dimensions, a font swap with different metrics, an ad/embed inserted late, a banner that pushes content down. Reserve the space.
- **INP** comes from long tasks on tap: a large client component hydrating, a synchronous sort of a big list, a heavy chart/map/editor initialising, a third-party script. Break up or defer the work; show a pending state at once.

## JavaScript and the client bundle

- **Server by default; `"use client"` at the leaves.** A page-level `"use client"` ships the whole subtree's JS. Keep interactive components small and pass only the fields they use.
- **Code-split what isn't on first paint:** a map, a chart, an editor, a heavy date/CSV/PDF library, a modal that opens on a click. `next/dynamic` with `ssr: false` from a Client Component; preload on hover/focus when it's likely to be opened. Don't dynamic-import the hero or anything above the fold.
- **Check what is in the bundle:** the build output, `npx knip`, and the browser's coverage tab. A library imported for one function (a full `lodash`, a moment locale, an icon set) is a candidate for a small local helper or a direct import.
- **Motion:** `LazyMotion` + `m.*` (the projects' `motion.tsx`), animate transforms/opacity, not layout; CSS for a simple loop; stop under reduced motion. A looping animation that never stops costs battery and can block INP.
- **Long lists:** paginate (the updates list loads 10 at a time) or virtualize; don't render 1,000 rows to hide them with CSS. `content-visibility: auto` on a long, off-screen section can help, but test it.
- **Third parties:** every script is a request, a parse and a privacy decision. Cloudflare Web Analytics is a small beacon; a chat widget, a Maps SDK or an A/B tool is not. Load it after the page is interactive, with `defer`/`async` or `next/dynamic`, never in the critical path. Its origin must be in the CSP.

## Fonts

- `next/font/google` or `next/font/local` self-hosts, preloads and generates a fallback; load only the weights the design uses (400/600/700 is common), and use a variable font when one file covers them.
- Keep the font's CSS family name in step with `globals.scss`; a mismatch silently falls back to Arial.
- An emoji or secondary font that isn't needed for first paint uses `preload: false`.
- Don't add a Google Fonts `<link>`; it is a render-blocking third-party request and self-hosting is free here.
- A font swap changes metrics: check the fallback's size-adjust or accept a small CLS, and don't render a heading in a custom font before the font is ready in a way that shifts the layout.

## Images

- **Every image has `width` and `height`** (or a CSS `aspect-ratio`), so the browser reserves the box. A percentage width without an intrinsic ratio is the most common CLS bug.
- **Responsive:** a `srcset`/`sizes` (or `next/image` `sizes`) that matches the layout: a phone doesn't download a 1600 px image for a 390 px card. Use WebP/AVIF, with a JPEG fallback only when the browser needs it. Don't upscale; don't ship a 2 MB PNG for a logo.
- **Loading:** the hero/LCP image is eager, `fetchPriority="high"`, and never lazy. Images below the fold are `loading="lazy"` with `decoding="async"`. A lazy-loaded LCP image delays LCP by a network round trip.
- **`next/image` under `output: "export"`** has no optimisation API: set `images.unoptimized: true` or a custom loader. Unoptimized still gives dimensions, `sizes`, lazy loading and `fetchPriority`; the bytes are the file's. A plain `<img>` is fine if it gets the same attributes.
- **The project's photo pipeline** (where-is-ashani): the browser reads EXIF GPS before resizing, draws the photo upright on a canvas (EXIF orientation applied), encodes WebP at quality 0.8 with a JPEG fallback, and uploads two sizes, `photo.webp` (`PHOTO_EDGE`, 1600) and `preview.webp` (`PHOTO_PREVIEW_EDGE`, 800). The server stores them in R2 under a generated key, serves them with the right `content-type`, `nosniff` and a long cache; deleting a record removes both objects. Don't upload the original, don't keep EXIF GPS in the stored copy, and don't resize on every request.
- **R2/static cache:** an object whose key changes with its content is `public, max-age=31536000, immutable`; one whose key is stable and can change gets a short cache or a version query. A personal photo is not public: its route must check access before serving, and the response should not be cached by a shared cache.
- **Alt and performance aren't alternatives:** the image still needs a true `alt`, and a decorative one `alt=""`; lazy loading must not hide the only content from a screen reader.

## CSS, layout and rendering

- Keep the critical CSS small; Bootstrap from Sass is the base, a component's extra CSS is a module next to it. A page that loads every Bootstrap component's CSS for one card is a candidate for trimming, if the build supports it.
- Avoid layout thrash: read then write, batch DOM changes, don't animate `width`/`height`/`top`; use transform/opacity.
- A fixed header/footer must not cover the focused control (accessibility) or add a scroll listener per frame. Use CSS sticky and `IntersectionObserver`.
- A canvas (the snow) is `aria-hidden`, sized to `devicePixelRatio` capped at 2, and stopped when off-screen/reduced motion.
- Avoid a full-page re-render on every keystroke; debounce a search, keep a list's rows stable, use `useTransition` for a heavy filter.

## Network and data

- **No request waterfalls:** fetch independent data in parallel (`Promise.all`), not one after another. Render the page shell first, then the data with a skeleton; don't block the whole page on a slow third party.
- **Cache correctly:** hashed static files immutable; HTML revalidated; public API data a short cache; user data `no-store`. A `no-store` on a shared, slow-changing list makes every visit pay for it; a cache on personal data leaks it.
- **`useJson` refresh:** the shared hook refreshes while the tab is visible, keeps the old data on a failed refresh and stops when hidden. Don't add a second poller for the same endpoint.
- **Images from another site:** a logo from a bank's site is a third-party request that can be slow or blocked; the page should show its own fallback quickly. Don't make it the LCP.
- **Build-time work:** reading files or git at build is free at runtime; a large JSON import ships to the client if it's imported into a Client Component. Keep data on the server/build side where possible.

## Measuring

1. Before: Lighthouse (mobile, simulated slow 4G) on the built `out/` served by `wrangler pages dev`, and the Performance panel for the LCP element, long tasks and layout shifts. Note the numbers.
2. Change one thing. Rebuild (a dev-server measurement is not the same page).
3. After: same page, same mode, same throttling. Compare LCP/CLS/INP and the bundle size; a visual check at 390px and 1360px, light/dark, reduced motion.
4. A real phone and PageSpeed Insights/WebPageTest are better than a local score; if you can't run one, say so and report the local numbers only.
5. A performance claim without a measurement is a guess. Don't say "faster" without the before and after.

## Rules for you

- Don't lazy-load the LCP image, hide content for a better score, or remove `width`/`height` to make a layout simpler.
- Don't add a heavy dependency for a small function; check the existing bundle and the platform first.
- Don't cache a personal response publicly or put a secret in a client bundle.
- Don't change the photo pipeline's sizes/quality without checking the visual result on a phone and the upload size; the owner may have chosen them.
- Don't trade accessibility (focus, contrast, reduced motion) for a metric. `crew:a11y` and `crew:seo` own their parts; `crew:cloudflare` owns caching and bindings.
