// SEO template from crew's seo skill: the escaping JSON-LD helper and the
// site's @graph. Copy to src/app/json-ld.tsx (or the project's ui folder) and
// replace every <placeholder>. Use a personal site's Person; a business site
// swaps it for an Organization or LocalBusiness (address, phone, hours, geo).
// Not compiled here: the project's copy is the source of truth.

import { site } from "./site";

/**
 * One JSON-LD block. `JSON.stringify` alone can end the script tag early:
 * escaping `<` keeps a string in the data from becoming markup.
 */
export function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}

export const personId = `${site.url}/#person`;
export const websiteId = `${site.url}/#website`;

/** The root layout's graph. Each page adds its own node by @id. */
export const siteGraph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Person",
      "@id": personId,
      name: site.author.name,
      jobTitle: site.author.jobTitle,
      url: site.author.url,
      sameAs: site.sameAs,
    },
    {
      "@type": "WebSite",
      "@id": websiteId,
      url: site.url,
      name: site.name,
      inLanguage: site.language,
      publisher: { "@id": personId },
    },
  ],
};

/** A page's breadcrumbs, deepest last. Home is added by the caller. */
export function breadcrumbs(items: { name: string; path: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${site.url}${item.path}`,
    })),
  };
}

/*
Example page (a server component):

  import { JsonLd, breadcrumbs, personId, siteGraph } from "@/app/json-ld";
  import { site } from "@/app/site";

  export const metadata = {
    title: "Projects",
    description: "<the page's own description>",
    alternates: { canonical: "/projects" },
    openGraph: {
      type: "website",
      url: `${site.url}/projects`,
      title: "Projects | <Site name>",
      description: "<the same description>",
      images: [{ url: "/projects/opengraph-image.png", width: 1200, height: 630, alt: "<alt>" }],
    },
  };

  export default function Page() {
    const data = {
      "@context": "https://schema.org",
      "@graph": [
        ...siteGraph["@graph"],
        {
          "@type": "CollectionPage",
          "@id": `${site.url}/projects/#page`,
          url: `${site.url}/projects`,
          name: "Projects",
          isPartOf: { "@id": `${site.url}/#website` },
          about: { "@id": personId },
          breadcrumb: breadcrumbs([{ name: "Projects", path: "/projects" }]),
        },
      ],
    };
    return (<><JsonLd data={data} /><h1>Projects</h1>...</>);
  }
*/
