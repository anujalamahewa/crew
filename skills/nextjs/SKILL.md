---
name: nextjs
description: Next.js 16 App Router rules for a statically exported site - Server and Client Component boundaries, routing and layouts, dynamic routes and generateStaticParams, metadata, static-export limits (no server code, middleware/proxy, route handlers, rewrites or server actions), `next/image` and `next/link`, `next/font`, Turbopack and Sass, build errors and hydration, and using Pages Functions for anything dynamic. Use when adding or changing a page, layout, component, route, metadata, image, font, Next config or build, or when a Next.js error or a dev/production difference needs diagnosing.
---

# Next.js 16, App Router, static export

Shared rules for the Next.js sites in this workspace: App Router, React 19, `output: 'export'` in production, deployed to Cloudflare Pages behind Pages Functions. The site is HTML, CSS and JavaScript in `out/`; there is no Next.js server at runtime. The goal is that the static build is complete, the client bundle is small, and nothing in the code assumes a request-time server it won't have.

**The project comes first.** `CLAUDE.md` wins over this skill. Before writing code, read the relevant guide in the project's `node_modules/next/dist/docs/` (the version installed, not memory) and the project's `next.config.ts`, `src/app/layout.tsx`, an existing page and its components. If the Next.js version differs, its docs win.

## The static-export limits

`output: 'export'` has no server at request time, so these don't work (they fail at `next dev` or build):

- Dynamic routes without `generateStaticParams()`, and `dynamicParams: true`.
- Route handlers that read the request (`Request`, `cookies()`, `headers()`, `draftMode()`). A `force-static` route handler that only produces a file at build time (`app/og.png/route.tsx`) is fine.
- `middleware.ts` / `proxy.ts`, `next.config` `rewrites`, `redirects`, `headers`, ISR, Draft Mode, Server Actions and intercepting routes.
- The default `next/image` loader. Set `images.unoptimized: true` or a custom `loader`/`loaderFile`.

Everything that needs a request, a secret or a write is a Pages Function in `functions/api/` called from the browser. Static pages are public HTML: hiding a button in the UI is not access control.

## Version 16 facts

- Turbopack is the default for `next dev` and `next build`. A custom `webpack` config fails the build; migrate it or pass `--webpack` only as a deliberate exception. Turbopack does not support the legacy `~` Sass import prefix.
- `params`, `searchParams`, `cookies()`, `headers()` and `draftMode()` are async only: `const { slug } = await params`. The generated `PageProps<'/route/[slug]'>` helper (from `next typegen`) types them.
- The `middleware` convention is renamed to `proxy` and runs on Node.js; neither exists under a static export, so don't add one.
- `next lint` is removed and the build no longer lints. Run the project's own lint (oxlint, knip, `lint:repo`).
- `next/image`: a local image with a query string needs `images.localPatterns.search`; `images.domains` is deprecated in favour of `remotePatterns`; the default `minimumCacheTTL` and `imageSizes` changed.
- React 19.2 is the baseline.

## Server and Client Components

- **Server by default.** A page, layout and data-shaping component is a Server Component: no `useState`, `useEffect`, `window`, `document`, event handlers or browser-only libraries. It runs at build time in a static export.
- **`"use client"` at the leaves.** Put it at the top of the file that owns the interaction (a form, a toggle, a map, a dialog), not on a whole page, and keep the props serializable (no functions, class instances or Dates you can't serialize). Everything a Client Component imports joins the client bundle.
- **Don't pass whole objects.** Pass only the fields the client uses; props are serialized into the HTML and the RSC payload.
- **Browser-only modules:** a component that reads `window` on import is loaded with `next/dynamic` and `ssr: false` from a Client Component (never from a Server Component), or rendered only after an interaction. A map, chart or editor belongs in a client leaf, not above the fold.
- **Hydration:** the first client render must equal the server HTML. Don't render `Date.now()`, `Math.random()`, `window` checks or a different locale on the first render; compute time-dependent values in an effect or pass them from the build. A `useReducedMotion()` branch in render is a mismatch; keep the markup the same and let CSS/MotionConfig stop the motion.

## Routing and layouts

- A folder is a URL segment; `page.tsx` makes it a route, `layout.tsx` wraps it and persists, `loading.tsx` is the Suspense fallback, `error.tsx` an error boundary (Client Component), `not-found.tsx` the 404, `template.tsx` re-mounts. A route group `(name)` organizes without changing the URL; `_folder` is private.
- Dynamic segments: `[slug]`, `[...slug]`, `[[...slug]]`. Under a static export, every path must be returned by `generateStaticParams()` (from the same data the page renders), and `dynamicParams` must stay false. A runtime-created item (a new exhibition) can't get a static page: use a query string and a client view, as `/exhibitions/gallery?slug=` does.
- `next/link` for internal navigation (prefetch, client transitions), a plain `<a>` for another site or a download. `usePathname()`/`useRouter()` only in Client Components. A hash link to a section is an `<a href="#id">`.
- Don't build a route that only redirects with `redirect()`; use `public/_redirects` for a permanent move, and a client-side guard only for UI, never access.
- `notFound()` works at build time for a missing generated path; keep `app/not-found.tsx` useful and in the site's layout. Every site has one: without it, a wrong address shows Next's own page, painted plain white or black.

## Metadata and SEO

- Use the Metadata API in `layout.tsx`/`page.tsx`: `metadataBase`, title template, description, `alternates.canonical` per page, `openGraph` and `twitter`. A child's `openGraph` replaces the parent's whole object, so repeat the fields it needs.
- Don't set a root-level canonical: every page would claim to be the home page.
- Only anuja-lamahewa is in search; every other site is noindex with no sitemap or JSON-LD (`crew:seo`).
- `sitemap.ts` and `robots.ts` are route handlers: give them `export const dynamic = "force-static"` and build them from the same data as the pages. `opengraph-image.tsx` (`ImageResponse` from `next/og`) is generated at build time; a static `opengraph-image.png` + `.alt.txt` is simpler when the card never changes.
- JSON-LD goes through a helper that escapes `<` in `JSON.stringify`; use one `@graph`, stable `@id`s and breadcrumbs. `crew:seo` owns the full review.

## Images, fonts and styles

- **`next/image` under export** with `images.unoptimized: true` still gives `width`/`height`, `sizes`, lazy loading and a placeholder; it does not resize or convert. Ship the file at the size it's shown, in WebP/AVIF where it helps, and give every image its real dimensions. A plain `<img>` is fine when the optimisation API is off, but it needs explicit `width`/`height` (or an aspect ratio), `alt`, `loading="lazy"` below the fold and `fetchPriority="high"` on the hero. A custom loader (Cloudinary, Cloudflare Images) is the other option.
- **Fonts:** `next/font/google` or `next/font/local` self-hosts the files, preloads and avoids layout shift. Load only the weights the design uses, keep the CSS family name in step with `globals.scss`, and never add a Google Fonts `<link>`. A font that must not preload (an emoji fallback) uses `preload: false`.
- **Styles:** Bootstrap 5.3 compiled from Sass in `src/app/globals.scss`; a component's own styles in a CSS Module next to it. No Tailwind. Sass options silence Bootstrap's deprecated `@import` and colour-function warnings; don't silence a new warning without reading it. `npm run lint:repo` fails raw font sizes and fields under 16px.
- **Motion:** `motion` through the project's `m.*` wrapper and `LazyMotion`; no `motion.div` imports and no animation of layout properties where a transform will do.

## Config and environment

- `next.config.ts` is often split by environment: production sets `output: "export"`, development adds the `/api` rewrite to `npm run dev:api`. Keep that split; a rewrite in the production config breaks the export.
- `images.unoptimized: true` is usual here; don't remove it without adding a loader.
- `env` values are inlined at build time, for both server and client code. `NEXT_PUBLIC_*` is public forever; a secret never goes in the Next config or a client import.
- `sassOptions.quietDeps`/`silenceDeprecations` only hide known Bootstrap 5.3 warnings; a new deprecation is a finding.
- The build writes `out/`; the smoke test and `_headers`/`_redirects` run against it, not against `next dev`.

## Common failures

- `Page ... is missing generateStaticParams()` or `dynamicParams` error: the route has a dynamic segment that isn't fully generated for the export.
- `useSearchParams() should be wrapped in a suspense boundary`: move the client view under `<Suspense>` (or the page's `loading.tsx`), so the static HTML has a fallback.
- `window is not defined` / `document is not defined`: a browser-only import reached the build. Move it into a Client Component and load it with `next/dynamic` `ssr: false`, or use an effect.
- A component works in `next dev` but not in `out/`: check the production config, an API proxy that only exists in dev, a `fetch` to a relative path at build time, and a CSP that blocks the resource.
- Hydration mismatch: a time, random value, locale, `matchMedia` branch or invalid HTML nesting differs between the build and the browser. Render the same markup, then update in an effect.
- Sass `@import`/`color` deprecation warnings: expected from Bootstrap 5.3, listed in `sassOptions`; a new one from project code is not.
- 404 on a deployed page that exists: check `trailingSlash` and the HTML file name in `out/`, and `_redirects` for a stale rule.

## Rules for you

- Read the installed Next docs before using an API you're unsure of; this is Next 16, not an older version.
- Don't add server code to `src/app` under a static export: no route handlers that read a request, no server actions, no middleware/proxy, no `next.config` headers/redirects/rewrites in production. Use `functions/api/`.
- Don't mark a large static subtree `"use client"` for one interaction; isolate the client leaf.
- Don't remove `images.unoptimized` or a loader, a font's `preload: false`, or a Sass deprecation allowance without checking why it's there.
- After a change, run the build and the project's checks (`crew:build` owns the gate); say what needs a browser or a device check.
