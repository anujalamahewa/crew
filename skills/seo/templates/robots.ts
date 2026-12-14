// SEO template from crew's seo skill: src/app/robots.ts. Copy it and replace
// every <placeholder>. Private pages use `robots: { index: false }`, not
// Disallow: a crawler that can't read the page never sees its noindex.
// Not compiled here: the project's copy is the source of truth.

import type { MetadataRoute } from "next";
import { site } from "./site";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Don't Disallow a private page here. Mark the page noindex and keep
        // it out of the sitemap and the links.
      },
      // Optional, the owner's decision: name the AI search bots explicitly
      // (OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User,
      // PerplexityBot, Perplexity-User). Search engines don't need it.
    ],
    sitemap: `${site.url}/sitemap.xml`,
    host: site.url,
  };
}
