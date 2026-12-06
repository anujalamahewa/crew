// Request and response helpers for the Pages Functions. Server only.
// Cookies, redirects and the site origin are in src/lib/sign-in/ (crew's).
// Shared baseline from crew's templates: don't edit per project.

/** A JSON response, never cached. */
export function json(body: unknown, status = 200, headers?: HeadersInit) {
  const h = new Headers(headers);
  h.set("cache-control", "no-store");
  return Response.json(body, { status, headers: h });
}

/** The JSON body as an object, or null when it isn't one. */
export async function readBody(
  request: Request,
): Promise<Record<string, unknown> | null> {
  const body = (await request.json().catch(() => null)) as unknown;
  return body && typeof body === "object" && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : null;
}
