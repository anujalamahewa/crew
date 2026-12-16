// Runs for every /api/* request, before the route. A starting point for a
// project with crew's sign-in (src/lib/sign-in/) and its server auth
// (src/lib/server/auth.ts); copy it to functions/api/_middleware.ts and fill in
// PUBLIC for the project. It is a starter, not a shared copy: each project's
// public paths and auth rules differ.
//
// - Deny by default: a path and method not listed in PUBLIC needs a signed-in
//   admin (requireAdmin), so a new endpoint is protected the moment it exists,
//   whether or not its own code remembers to check.
// - A write from another site's page is refused (the SameSite=Lax cookie still
//   allows sibling subdomains).
// - A thrown error becomes JSON 500. The Pages 404 page, an empty 405 and any
//   other non-JSON error become JSON too, never cached, so callers never get
//   HTML or a bare "error code: 1101".
// - Every response is noindex: only anuja-lamahewa-app is in search (the seo
//   skill), and _headers doesn't reach Functions.
// - Every response is nosniff; JSON and errors are no-store. _headers doesn't
//   apply to Pages Functions responses, so this is where the API's headers go.
// - Responses that aren't JSON keep their own cache headers: R2 images want a
//   long cache, not no-store.

import { sameOrigin } from "../../src/lib/sign-in/google";
import { requireAdmin, type Env } from "../../src/lib/server/auth";
import { json } from "../../src/lib/server/http";

/**
 * Every path and method that must work signed out, listed one method at a
 * time. A GET here is public; a POST on the same path still needs an admin.
 * A path matches only its exact entry, so an admin route under a public one
 * stays protected. For a route with a parameter, end the entry with /*
 * ("/api/images/*"): that opens everything under it.
 *
 * List sign-in first, or nobody can sign in. Then the public reads the pages
 * actually make. Anything absent is admin-only: a forgotten entry locks the
 * endpoint (403), it doesn't open it.
 */
const PUBLIC: Record<string, readonly string[]> = {
  "/api/auth/login": ["GET"],
  "/api/auth/callback": ["GET"],
  "/api/auth/logout": ["POST"],
  "/api/auth/me": ["GET"],
  // "/api/settings": ["GET"],
  // "/api/images/*": ["GET"],
};

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);
const JSON_TYPE = "application/json";

/** HEAD is a GET without a body; treat it as one for the public list. */
const methodOf = (method: string) => (method === "HEAD" ? "GET" : method);

function isPublic(pathname: string, method: string): boolean {
  const wanted = methodOf(method);
  return Object.entries(PUBLIC).some(
    ([path, methods]) =>
      methods.includes(wanted) &&
      (path.endsWith("/*")
        ? pathname.startsWith(path.slice(0, -1))
        : pathname === path),
  );
}

function withHeaders(res: Response): Response {
  const out = new Response(res.body, res);
  out.headers.set("x-content-type-options", "nosniff");
  out.headers.set("x-robots-tag", "noindex, nofollow, noarchive");
  if (
    out.status >= 400 ||
    out.headers.get("content-type")?.includes(JSON_TYPE)
  ) {
    out.headers.set("cache-control", "no-store");
  }
  return out;
}

export const onRequest: PagesFunction<Env> = async ({ request, env, next }) => {
  const { pathname } = new URL(request.url);

  // Browsers send Origin with every write; non-browser clients send none.
  if (!SAFE.has(request.method) && !sameOrigin(request)) {
    return withHeaders(json({ error: "Cross-site request refused" }, 403));
  }

  let res: Response;
  try {
    if (!isPublic(pathname, request.method)) {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return withHeaders(admin);
    }
    res = await next();
  } catch (err) {
    console.error(`${request.method} ${pathname}`, err);
    return withHeaders(json({ error: "Internal error" }, 500));
  }

  // A route's own JSON error keeps its message.
  if (
    res.status < 400 ||
    res.headers.get("content-type")?.includes(JSON_TYPE)
  ) {
    return withHeaders(res);
  }
  const error =
    { 404: "Not found", 405: "Method not allowed" }[res.status] ??
    (res.statusText || "Error");
  return withHeaders(json({ error }, res.status));
};
