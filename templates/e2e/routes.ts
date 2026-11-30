// Every page on the site, read from src/app (a folder with a page.tsx is a
// route), so a new page is tested without adding it to a list; each query in
// QUERIES and each tab in TABS (e2e/project.ts) is a screen of its own.
// Paths are relative to the repo root, where npm runs the tests.
// Shared baseline from crew's templates/e2e: don't edit per project.

import { readdirSync } from "node:fs";
import { QUERIES, TABS } from "./project";

/** Every route, e.g. "/", "/updates", A to Z. */
const ROUTES = readdirSync("src/app", { recursive: true, encoding: "utf8" })
  .map((f) => f.replace(/\\/g, "/"))
  .filter((f) => f === "page.tsx" || f.endsWith("/page.tsx"))
  .map((f) => `/${f.replace(/\/?page\.tsx$/, "")}`)
  .toSorted();

const dynamic = ROUTES.filter((r) => r.includes("["));
if (dynamic.length)
  throw new Error(
    `e2e/routes.ts: dynamic routes need example paths in QUERIES: ${dynamic.join(", ")}`,
  );

/** A route as a file name: "/" → "home", "/family/people" → "family-people". */
const routeName = (route: string) =>
  route === "/" ? "home" : route.slice(1).replaceAll("/", "-");

/** One screen to take: a URL, the tab to open on it, and its file name. */
export type Screen = { route: string; url: string; tab?: string; name: string };

/** Every screen: each route, once per query, once per tab. */
export const SCREENS: Screen[] = ROUTES.flatMap((route) =>
  Object.entries(QUERIES[route] ?? { "": "" }).flatMap(
    ([suffix, query]): Screen[] => {
      const name = routeName(route) + (suffix && `-${suffix}`);
      const url = route + query;
      const tabs = TABS[route];
      if (!tabs) return [{ route, url, name }];
      return tabs.map((tab) => ({
        route,
        url,
        tab,
        name: `${name}-${tab.toLowerCase().replace(/\s+/g, "-")}`,
      }));
    },
  ),
);
