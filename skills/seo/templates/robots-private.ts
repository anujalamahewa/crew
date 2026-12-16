// SEO template from crew's seo skill: src/app/robots.ts for every site except
// anuja-lamahewa-app. The site stays out of search: people type its URL.
// Not compiled here: the project's copy is the source of truth.
//
// Every page is noindex (public/_headers and the root layout). Search engines
// may read the pages only to see that: one that's shut out can still list the
// bare URL. Link-preview bots may read them to draw a shared link's card.
// Every other crawler is refused. No sitemap, on purpose.

import type { MetadataRoute } from "next";

export const dynamic = "force-static";

const MAY_READ = [
  // Search engines: they see the noindex and leave the site out.
  "Googlebot",
  "Googlebot-Image",
  "Bingbot",
  "DuckDuckBot",
  "Applebot",
  "YandexBot",
  // Link previews.
  "facebookexternalhit",
  "Twitterbot",
  "Slackbot",
  "TelegramBot",
  "LinkedInBot",
  "WhatsApp",
  "Discordbot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: MAY_READ, allow: "/" },
      { userAgent: "*", disallow: "/" },
    ],
  };
}
