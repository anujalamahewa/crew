---
name: seo
description: Only anuja-lamahewa-app (anujalamahewa.com) is open to search engines; every other project is kept out of search, and this skill says how. Search, sharing and AI-search rules for Next.js static-export sites on Cloudflare Pages - page metadata (title, description, canonical, robots), one h1, Open Graph share cards, JSON-LD structured data, sitemap and robots.txt, images, internal links, Core Web Vitals, AI crawlers and llms.txt. Use when adding or changing a page, its metadata, its content or images, sitemap.ts, robots.ts, _headers or _redirects, or when asked about SEO, rankings, rich results, link previews or AI search visibility.
---

# SEO, sharing and AI search

Shared rules for small Next.js sites built with `output: 'export'` and served by Cloudflare Pages. Each page should be easy for people to find, preview well when shared, and be understood correctly by search engines and AI assistants. Everything below has to be true **in the built HTML in `out/`**: that's what crawlers read, and the AI ones don't run JavaScript.

**The project comes first.** `CLAUDE.md` holds the project's own SEO decisions (site URL, where metadata and JSON-LD live, share images, which pages are private), and it wins over this skill. The user's brief wins over both. When a decision here is the site owner's (blocking AI training bots, a new host name), ask; don't decide.

## Only anujalamahewa.com is in search

**Decided by the owner (December 2026): `anuja-lamahewa-app` is the only site open to search engines. Every other project, and every new one, stays out of search: people reach it by typing or sharing its URL.** Rules 1 to 14 are for anuja-lamahewa-app. For any other project this section is the whole SEO job. Never add SEO to one, or suggest it, unless the user names that site and asks for it to be in search.

Every other project has:

- `X-Robots-Tag: noindex, nofollow, noarchive` on `/*` in `public/_headers`, and the same header on API responses from `functions/api/_middleware.ts` (`_headers` doesn't reach Functions).
- `robots: { index: false, follow: false, nocache: true }` in the root layout's metadata, and no page that sets it back.
- `src/app/robots.ts` from [`templates/robots-private.ts`](templates/robots-private.ts): `Disallow: /` for every crawler except the main search engines and the link-preview bots. Those search engines are let in so they can read the noindex: one that's shut out can still list the bare URL when another site links to it.
- **No** `sitemap.ts`, JSON-LD, canonical, `seo:check` or Search Console set-up.
- A title, description, share card, one `<h1>` and alt text on every page. They're for people: browser tabs, WhatsApp previews and screen readers.

`noindex` is not access control: anyone with the URL can open the page. Private data still needs sign-in (`crew:security`). Search results already listed go as each engine visits again; the Removals tool in Search Console is faster, and an owner task.

A finding here is **blocking** when one of these sites can be indexed (a missing header or meta tag, a sitemap, a page that sets `index: true`), or when anuja-lamahewa-app can't be.

## Check the build

`npm run seo:check` (or `node scripts/seo/pages.mjs out`, after the project's build) lists every page's title, description, canonical, robots, h1, share image, JSON-LD types and images. It then checks them against the sitemap and robots.txt, and fails when `robots.txt` or `public/_headers` hides a page's canonical address, or a share image is missing. It exits 1 on a blocking problem. Add `--json` for the raw data. The script is copied from crew's templates (`scripts/seo/pages.mjs`); when the project doesn't have it, run `${CLAUDE_PLUGIN_ROOT}/templates/scripts/seo/pages.mjs out`. It is only for anuja-lamahewa-app: on a site kept out of search it fails by design. To add it there, copy the script and add `"seo:check": "node scripts/seo/pages.mjs out"` to `package.json` and to the gate after the build and before smoke. The project's smoke test already checks one `<h1>` and parsable JSON-LD per page. This checks the rest.

## Start a new site

A new site is kept out of search (above): copy `site.ts`, `metadata.ts` and `robots-private.ts` (as `src/app/robots.ts`), and stop there. Only when the user says the site should be in search, copy the templates in `${CLAUDE_PLUGIN_ROOT}/skills/seo/templates/`: `site.ts` (URL, name, description, social handles), `metadata.ts` (root layout metadata), `json-ld.tsx` (the escaping `<JsonLd>` helper and the site graph), `sitemap.ts`, `robots.ts` and `opengraph-image.tsx`. Replace every `<placeholder>`, keep `dynamic = "force-static"` on the routes, and check the result with `seo:check`. The `_headers` and `_redirects` starting points are in `${CLAUDE_PLUGIN_ROOT}/templates/public/`.

## The rules

1. **In the HTML, not added by script.** Set metadata with the Metadata API (`export const metadata` or `generateMetadata`) in server components, and render JSON-LD on the server. Never set a title, canonical, robots tag or JSON-LD from a client component or `useEffect`. Google may ignore it, and AI crawlers never see it. Content that matters for search (the intro, a talk's write-up) is in the HTML too, even when CSS hides it behind a toggle.
2. **Title and description, unique on every page.** A title says what's on the page first and the site name last (a `title.template` such as `%s | Name` in the root layout). Keep it within about 60 characters so it isn't cut off. A description is one or two plain sentences, about 70–160 characters, that say what the reader gets and would make them click. Never stuff keywords or reuse the same description. Google rewrites weak ones.
3. **One canonical URL per page.** Set `metadataBase` in the root layout, then give every page `alternates.canonical`. It must match the page's `openGraph.url` and its sitemap `<loc>` exactly: same host, https, same trailing slash (Next.js drops the slash on the home page). There's one host. The other one (`www.` or the apex) and every `*.pages.dev` copy either redirect to it or send `X-Robots-Tag: noindex` in `public/_headers`. A moved page gets a single 301 in `public/_redirects`, never a chain.
4. **Exactly one `<h1>`, then a heading outline.** The `<h1>` names the page, and on a talk or article page it matches the title. `<h2>` and `<h3>` follow without skipping a level. Pick the tag by structure and set the visual size with the theme's tokens (crew's bootstrap skill), not the other way round.
5. **Hide private pages with noindex.** Admin, signed-in, draft, preview and thank-you pages get `robots: { index: false }` and stay out of the sitemap and the internal links. Don't hide a page with `Disallow` in robots.txt: a crawler that can't read the page never sees its noindex, and the URL can still be listed. A page that doesn't exist returns a real 404 (Pages serves `404.html` with status 404). It isn't a 200 that says "not found".
6. **robots.txt and sitemap.xml come from code.** Use `src/app/robots.ts` and `src/app/sitemap.ts` with `export const dynamic = "force-static"`. robots.txt allows the site and names the sitemap. The sitemap lists every indexable page and nothing else, with absolute canonical URLs. `lastModified` is when the content last changed (e.g. the last commit date), never the build time. Google ignores `changeFrequency` and `priority`: they're harmless, so don't spend effort on them. A new page goes into the sitemap in the same change.
7. **Structured data that's true and visible.** Render JSON-LD with one helper that escapes `<`. Use a single `@graph` on each page. The root layout holds the site's `WebSite` and the owner (`Person` or `Organization`, with an `@id` like `https://site/#person`), and each page adds its own node pointing at them by `@id`. Mark up only what the page shows. URLs are absolute and dates are ISO 8601. Use these types:

   | Page                    | Type                                                                                        |
   | ----------------------- | ------------------------------------------------------------------------------------------- |
   | Home of a personal site | `ProfilePage` with `mainEntity` the `Person` (`sameAs`: LinkedIn, GitHub, ...)              |
   | Home of a business      | `WebPage`, with an `Organization` or `LocalBusiness` (address, phone, hours, `geo`)         |
   | List or hub page        | `CollectionPage` with an `ItemList`                                                         |
   | Talk, event             | `Event` (`startDate`, `location` or `VirtualLocation`, `eventAttendanceMode`, `image`)      |
   | Article, write-up       | `Article` or `BlogPosting` (`headline`, `author`, `datePublished`, `dateModified`, `image`) |
   | Contact page            | `ContactPage`                                                                               |
   | Deeper than one level   | `BreadcrumbList`                                                                            |

   Don't add markup that no longer earns a rich result: `HowTo`, `FAQPage` (only government and health sites get it), `SpecialAnnouncement`, `ClaimReview`, `Dataset`, `speakable`, `CourseInfo`, `EstimatedSalary`, `LearningVideo`, `VehicleListing`. Don't add the sitelinks search box (`WebSite` with `SearchAction`) either: Google dropped it in 2024. Never invent ratings or reviews. Check a changed type with Google's Rich Results Test or validator.schema.org.

8. **Every page has its own share card.** A page's `openGraph` replaces the parent's whole object. If it sets `openGraph` at all, it must set `title`, `description`, `url`, `type` and `images` again, or the share image disappears. Share images are 1200 × 630, under about 300 KB, with absolute URLs (Next.js resolves them through `metadataBase`) and an `alt`. Use a page's own image (a talk's cover, say) where there is one, otherwise the site default. Set `twitter: { card: "summary_large_image" }` once in the root layout.
9. **Images that load fast and describe themselves.** `alt` says what the picture shows, in a few words. A logo's alt is the company name. A decorative image has `alt=""`. Every `<img>` has `width` and `height` (or a CSS `aspect-ratio`), so the page doesn't jump. Load the largest image above the fold early (`fetchpriority="high"`, never `loading="lazy"`) and lazy-load the images below it. A static export can't optimise images, so ship them at the size they're shown: WebP or AVIF for photos (JPEG is fine), SVG for logos and icons. Photos are under about 200 KB, a hero under 300 KB. File names describe the content (`nwsdb-portal-home.webp`, not `IMG_1234.jpg`).
10. **Links search engines can follow.** Internal links are real `<a href>` elements (`next/link`), never `onClick` navigation. The link text says where it goes ("Read the write-up", not "here"). Every indexable page is linked from at least one other page, and nothing links to a redirect or a 404 (the smoke test checks local links). External links to sponsored or user-submitted content get `rel="sponsored"` or `rel="ugc"`. Ordinary external links need no `nofollow`.
11. **Content written for people.** Each page answers one need, and the answer comes in the first paragraph. Say who wrote it and when: a visible date on talks and articles, and an "updated" date when it changes. Use first-hand detail (what was built, for whom, with what result) instead of generic claims. Put real terms where people would search for them (job title, city, company names), written naturally. Don't publish thin pages or near-duplicates. Merge them or leave them unpublished. AI-written text is fine only when a person has checked every fact in it.
12. **Fast for real visitors (Core Web Vitals).** At the 75th percentile of visitors: LCP under 2.5 s, INP under 200 ms, CLS under 0.1. On these sites that mostly means fonts through `next/font` (no layout shift), sized images (rule 9), little client JavaScript, and no third-party scripts in `<head>`. Measure the live URL with PageSpeed Insights. You can't measure it from the code.
13. **Ready for AI search.** These rules already cover the essentials: the content is in the HTML (rule 1), the answer comes first (rule 11), and the structured data names the owner (rule 7). An assistant can only cite a page its bot may fetch. Allow the search and answer bots: Googlebot (which also feeds AI Overviews), Bingbot (which also feeds Copilot), `OAI-SearchBot`, `ChatGPT-User`, `Claude-SearchBot`, `Claude-User`, `PerplexityBot` and `Perplexity-User`. Blocking the training bots (`GPTBot`, `ClaudeBot`, `Google-Extended`, `Applebot-Extended`, `CCBot`) stops a site being used to train models without hiding it from search. It's the owner's choice, so never change it unasked. Name the owner the same way everywhere (site, LinkedIn, GitHub), linked through `sameAs`. A `/llms.txt` (a Markdown list of the main pages) is optional and cheap. Search engines don't use it, so it's never a blocking finding.
14. **Secure and healthy hosting.** HTTPS only, with `Strict-Transport-Security` in `_headers`. HTML isn't cached long, so a deploy shows at once. Hashed assets under `/_next/static/` are cached for a year. Use one language per site, set on `<html lang>`; there's no hreflang unless the site really has translated pages. Turning on Cloudflare's Crawler Hints (IndexNow) gets changes to Bing faster. That's a dashboard setting for the owner.

## Owner tasks

Some SEO work happens outside the code, and only the site owner can do it. List these steps, never claim they're done:

- Verify the domain in Google Search Console and Bing Webmaster Tools, and submit `/sitemap.xml` in both (Bing can import from Search Console).
- After a big change, use URL Inspection → Request indexing for the changed pages.
- Check Search Console's Pages report (why pages aren't indexed) and Core Web Vitals report once a month.
- Keep the LinkedIn, GitHub and other profiles consistent with the site, and linking back to it.

## Severity

- **Blocking:** the page can't be found, or it's found wrong. That covers noindex on a public page, a public page missing from the sitemap, a private page in it, a missing or wrong canonical, a title or description missing or copied from another page, zero or two `<h1>`, JSON-LD that doesn't parse or claims something the page doesn't show, a share card without an image, metadata set from the client, and robots.txt blocking the site.
- **Should fix:** a weak or cut-off title or description, missing alt text, images without dimensions or far too large, a lazy-loaded hero, structured data that's missing or the wrong type, link text like "here", a page no other page links to, and an og:url that doesn't match the canonical.
- **Needs a decision:** blocking or allowing AI bots, a new host name or URL scheme (needs redirects), removing or merging pages, and anything an owner task covers.
