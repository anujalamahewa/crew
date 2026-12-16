# SEO templates

Only anuja-lamahewa-app is in search (the skill says why): a new site takes
`site.ts`, `metadata.ts` (with `robots: { index: false, follow: false }`) and
`robots-private.ts`, and no sitemap or JSON-LD.

Starting points for a new Next.js static-export site. Copy a file into the
project, replace every `<placeholder>`, and keep the real values in one place
(`site.ts`). They are not compiled here: the copies in the project are the
source of truth.

- `site.ts` — URL, name, description, author and social profiles.
- `metadata.ts` — the root layout's `metadata` and `viewport`.
- `json-ld.tsx` — the escaping `<JsonLd>` helper and the site's `@graph`.
- `sitemap.ts` — `src/app/sitemap.ts`, with last-commit dates.
- `robots-private.ts` — `src/app/robots.ts` for every site except
  anuja-lamahewa-app: kept out of search.
- `robots.ts` — `src/app/robots.ts` for a site in search (anuja-lamahewa-app
  only), naming the sitemap.
- `opengraph-image.tsx` — a generated 1200 × 630 share card. A static
  `opengraph-image.png` + `opengraph-image.alt.txt` is simpler when the card
  doesn't change per page.

Read the `crew:seo` skill's rules before adding a page. The static `_headers`
and `_redirects` starting points are in `${CLAUDE_PLUGIN_ROOT}/templates/public/`.
