// SEO template from crew's seo skill. Copy to src/app/site.ts and replace
// every <placeholder>. One host, one spelling of the name, everywhere.
// Not compiled here: the project's copy is the source of truth.

export const site = {
  /** The one canonical origin: https, no www, no trailing slash. */
  url: "https://<site>",
  name: "<Site name>",
  /** The home page's title, under about 60 characters. */
  title: "<What the site is> | <Site name>",
  /** One or two sentences, 70-160 characters. */
  description: "<What a visitor gets, in plain words.>",
  shortDescription: "<The same idea in under 100 characters.>",
  /** `en_GB` for Open Graph, `en` for <html lang>. */
  locale: "en_GB",
  language: "en",
  author: {
    name: "<Owner name>",
    jobTitle: "<Role>",
    url: "https://<site>",
  },
  /** Profiles that name the same person, for `sameAs` and the footer. */
  sameAs: ["https://www.linkedin.com/in/<handle>", "https://github.com/<handle>"],
  /** Optional: the X/Twitter handle, with the @. */
  twitter: "@<handle>",
} as const;
