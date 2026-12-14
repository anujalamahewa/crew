// SEO template from crew's seo skill: src/app/sitemap.ts. Copy it, replace
// every <placeholder> and list every indexable page. A private page is left
// out and gets `robots: { index: false }`; never list it only to Disallow it.
// CI needs the full git history (`fetch-depth: 0`) for last-modified dates.
// Not compiled here: the project's copy is the source of truth.

import { execSync } from "node:child_process";
import type { MetadataRoute } from "next";
import { site } from "./site";

export const dynamic = "force-static";

// A page's lastmod is its last commit (or the files that feed it). Outside a
// git checkout, fall back to CONTENT_UPDATED at build time.
function gitDate(paths: string[]): string | undefined {
  try {
    const date = execSync(`git log -1 --format=%cI -- ${paths.join(" ")}`, {
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
    return date || undefined;
  } catch {
    return undefined;
  }
}

const lastCommit = (...paths: string[]) =>
  gitDate(paths) ?? process.env.CONTENT_UPDATED;

/** Every static page: its path and the files that change its content. */
const pages: {
  path: string;
  files: string[];
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}[] = [
  {
    path: "",
    files: ["src/app/page.tsx", "src/app/site.ts"],
    changeFrequency: "monthly",
    priority: 1,
  },
  {
    path: "/<about>",
    files: ["src/app/<about>/page.tsx"],
    changeFrequency: "yearly",
    priority: 0.8,
  },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const staticPages = pages.map((page) => ({
    url: `${site.url}${page.path}`,
    lastModified: lastCommit(...page.files),
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));

  // Dynamic routes: one entry per generated path, from the same data
  // generateStaticParams() reads. Add the files that hold the entry's content.
  // Replace this empty list with the project's entries.
  const items: { slug: string }[] = [];
  const dynamicPages: MetadataRoute.Sitemap = items.map((item) => ({
    url: `${site.url}/<route>/${item.slug}`,
    lastModified: lastCommit("src/app/<route>/<data>.ts", `<public folder>`),
    changeFrequency: "yearly" as const,
    priority: 0.7,
  }));

  return [...staticPages, ...dynamicPages];
}
