// SEO template from crew's seo skill: the root layout's metadata and
// viewport. Copy to src/app/layout.tsx and replace every <placeholder>.
// Not compiled here: the project's copy is the source of truth.
//
// Don't set `alternates.canonical` here: a root canonical is inherited by
// every page, so each page would claim to be the home page. Set it per page,
// with its own `openGraph` (a child's openGraph replaces the whole parent
// object, so repeat title, description, url, type and images).

import type { Metadata, Viewport } from "next";
import { site } from "./site";

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "<#f7fafc>" },
    { media: "(prefers-color-scheme: dark)", color: "<#12161f>" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: site.title,
    template: `%s | ${site.name}`,
  },
  description: site.description,
  applicationName: site.name,
  authors: [{ name: site.author.name, url: site.url }],
  creator: site.author.name,
  publisher: site.author.name,
  // The home page's default share card. Every other page sets its own.
  // If the app uses the `opengraph-image.png` special file, remove `images`
  // here: Next adds it, with its `opengraph-image.alt.txt`.
  openGraph: {
    type: "website",
    siteName: site.name,
    locale: site.locale,
    url: site.url,
    title: site.title,
    description: site.description,
    images: [
      {
        url: "/opengraph-image.png",
        width: 1200,
        height: 630,
        alt: "<What the card shows>",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    ...(site.twitter && { site: site.twitter }),
    title: site.title,
    description: site.description,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: "/icon.svg",
    apple: "/apple-icon.png",
  },
};
