// Google sign-in (OAuth 2.0 authorization code flow), and the site's origin
// for redirects and write checks. Server only (Pages Functions).
// A project's functions/api/auth/login.ts returns startSignIn(); its
// callback.ts calls finishSignIn(), decides whether that email may have a
// session (its own access rules), and redirects.
// Shared baseline from crew's templates: don't edit per project.

import {
  cookie,
  decodeText,
  encodeText,
  randomToken,
  readCookie,
} from "./session";

/** The Google OAuth client (wrangler.toml [vars], and a secret). */
export type GoogleEnv = {
  PUBLIC_GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
};

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);

/** Holds the OAuth state and the page to return to, during sign-in. */
const STATE_COOKIE = "oauth_state";
const STATE_COOKIE_PATH = "/api/auth";
const CALLBACK_PATH = "/api/auth/callback";

/**
 * The site's origin. Locally, `next dev` proxies /api to wrangler on :8788,
 * so the browser's host comes from x-forwarded-host. Production ignores it.
 */
export function siteOrigin(request: Request): string {
  const url = new URL(request.url);
  const forwarded = request.headers.get("x-forwarded-host");
  if (forwarded && url.hostname === "localhost") {
    const proto = request.headers.get("x-forwarded-proto") ?? "http";
    return `${proto}://${forwarded}`;
  }
  return url.origin;
}

/**
 * Whether a write comes from this site. The SameSite=Lax cookie already keeps
 * other sites' writes signed out; this refuses them outright.
 */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // same-origin GETs and non-browser clients
  try {
    return new URL(origin).host === new URL(siteOrigin(request)).host;
  } catch {
    return false; // "null" or another malformed Origin
  }
}

/** A same-site path to return to after sign-in; anything else becomes `home`. */
export function safeNext(next: string | null, home = "/"): string {
  if (
    !next ||
    !next.startsWith("/") ||
    /^\/[/\\]/.test(next) ||
    // oxlint-disable-next-line no-control-regex -- rejecting them is the point
    /[\u0000-\u001f\u007f]/.test(next)
  ) {
    return home;
  }
  return next.slice(0, 500);
}

/** `path` with ?key=value added (e.g. ?auth_error=1). */
export function withParam(path: string, key: string, value: string): string {
  const url = new URL(path, "http://x");
  url.searchParams.set(key, value);
  return url.pathname + url.search;
}

/** A 302 to `location`, never cached, setting each of `cookies`. */
export function redirect(location: string, cookies: string[] = []): Response {
  const headers = new Headers({ location, "cache-control": "no-store" });
  for (const c of cookies) headers.append("set-cookie", c);
  return new Response(null, { status: 302, headers });
}

function googleAuthUrl(
  env: GoogleEnv,
  redirectUri: string,
  state: string,
): string {
  if (!env.PUBLIC_GOOGLE_CLIENT_ID) {
    throw new Error("PUBLIC_GOOGLE_CLIENT_ID is not set");
  }
  const p = new URLSearchParams({
    client_id: env.PUBLIC_GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email",
    state,
    prompt: "select_account",
  });
  return `${AUTH_URL}?${p}`;
}

/**
 * Swaps the code from Google's redirect for the account's verified email,
 * lower-cased. Throws if Google refuses or the email isn't verified.
 */
async function googleEmail(
  env: GoogleEnv,
  redirectUri: string,
  code: string,
): Promise<string> {
  if (!env.GOOGLE_CLIENT_SECRET) {
    throw new Error("GOOGLE_CLIENT_SECRET is not set");
  }
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.PUBLIC_GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
    // Don't leave the sign-in callback hanging on a slow Google.
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(
      `Google token exchange: HTTP ${res.status} ${await res.text()}`,
    );
  }
  const { id_token } = (await res.json()) as { id_token?: string };
  if (!id_token) throw new Error("Google returned no id_token");

  // The token came straight from Google over TLS, so its signature needn't be
  // checked; the claims still are.
  const claims = JSON.parse(decodeText(id_token.split(".")[1] ?? "")) as {
    iss?: string;
    aud?: string;
    exp?: number;
    email?: string;
    email_verified?: boolean;
  };
  if (!claims.iss || !ISSUERS.has(claims.iss)) {
    throw new Error("Bad id_token issuer");
  }
  if (claims.aud !== env.PUBLIC_GOOGLE_CLIENT_ID) {
    throw new Error("Bad id_token audience");
  }
  if (!claims.exp || claims.exp < Date.now() / 1000) {
    throw new Error("Expired id_token");
  }
  if (!claims.email || claims.email_verified !== true) {
    throw new Error("Google account email isn't verified");
  }
  return claims.email.trim().toLowerCase();
}

/**
 * GET /api/auth/login?next=/path: the redirect to Google. The state (against
 * forged callbacks) and the page to return to (`home` when `next` isn't a
 * same-site path) wait in a short-lived cookie until the callback.
 */
export function startSignIn(
  request: Request,
  env: GoogleEnv,
  home = "/",
): Response {
  const next = safeNext(new URL(request.url).searchParams.get("next"), home);
  const state = randomToken();
  const redirectUri = `${siteOrigin(request)}${CALLBACK_PATH}`;
  return redirect(googleAuthUrl(env, redirectUri, state), [
    cookie(
      STATE_COOKIE,
      `${state}.${encodeText(next)}`,
      600,
      STATE_COOKIE_PATH,
    ),
  ]);
}

/** What the callback learned: who signed in, and where they go next. */
export type SignIn = {
  /** The Google account's verified email, or null (refused, forged, failed). */
  email: string | null;
  /** The site's origin, for the redirect. */
  origin: string;
  /** The same-site path to return to. */
  next: string;
  /** Set-Cookie that deletes the state cookie: send it on every outcome. */
  clearState: string;
};

/**
 * GET /api/auth/callback?code=&state=: checks the state against its cookie
 * and swaps the code for the verified email. Failures are logged and give
 * email null; the project decides who gets a session.
 */
export async function finishSignIn(
  request: Request,
  env: GoogleEnv,
  home = "/",
): Promise<SignIn> {
  const url = new URL(request.url);
  const origin = siteOrigin(request);
  const [state, nextEncoded] = (readCookie(request, STATE_COOKIE) ?? "").split(
    ".",
  );
  let next = home;
  try {
    next = safeNext(nextEncoded ? decodeText(nextEncoded) : null, home);
  } catch {
    // Malformed cookie: go home.
  }
  const clearState = cookie(STATE_COOKIE, "", 0, STATE_COOKIE_PATH);

  const code = url.searchParams.get("code");
  let email: string | null = null;
  if (state && code && url.searchParams.get("state") === state) {
    try {
      email = await googleEmail(env, `${origin}${CALLBACK_PATH}`, code);
    } catch (err) {
      console.error("Google sign-in failed", err);
    }
  }
  return { email, origin, next, clearState };
}
