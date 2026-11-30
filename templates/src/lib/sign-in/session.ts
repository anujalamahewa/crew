// Signed sessions and cookies for Google sign-in. Server only (Pages
// Functions). A session is a cookie holding the email and an expiry, signed
// (HMAC-SHA256) with SESSION_SECRET, so checking it needs no database read.
// It says who's calling; what they may open is the project's own check (its
// admin list, or its page access), on every request.
// Shared baseline from crew's templates: don't edit per project.

/** The secret the session cookies are signed with. */
export type SessionEnv = {
  /** Random string that signs session cookies. Changing it signs everyone out. */
  SESSION_SECRET: string;
};

const SESSION_COOKIE = "session";
const SESSION_SECONDS = 30 * 24 * 60 * 60;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function base64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Throws on malformed input. */
function fromBase64url(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export const encodeText = (s: string) => base64url(encoder.encode(s));
/** Throws on malformed input. */
export const decodeText = (s: string) => decoder.decode(fromBase64url(s));

/** 32 random bytes, base64url: an OAuth state, a token in a link. */
export function randomToken(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

/** A Set-Cookie value. maxAge 0 deletes the cookie. */
export function cookie(
  name: string,
  value: string,
  maxAge: number,
  path = "/",
): string {
  return `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

export function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) {
      return part.slice(i + 1).trim();
    }
  }
  return null;
}

async function hmacKey(env: SessionEnv): Promise<CryptoKey> {
  if (!env.SESSION_SECRET) throw new Error("SESSION_SECRET is not set");
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(env.SESSION_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

/** `text`'s signature with SESSION_SECRET (base64url). */
export async function signText(env: SessionEnv, text: string): Promise<string> {
  const sig = await crypto.subtle.sign(
    "HMAC",
    await hmacKey(env),
    encoder.encode(text),
  );
  return base64url(new Uint8Array(sig));
}

/**
 * Whether `sig` is `text`'s signature (compared in constant time). Throws on
 * a malformed signature, or when SESSION_SECRET isn't set.
 */
export async function verifyText(
  env: SessionEnv,
  text: string,
  sig: string,
): Promise<boolean> {
  return crypto.subtle.verify(
    "HMAC",
    await hmacKey(env),
    fromBase64url(sig),
    encoder.encode(text),
  );
}

/** Set-Cookie for a new session for `email` (30 days). */
export async function sessionCookie(
  env: SessionEnv,
  email: string,
): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const payload = encodeText(JSON.stringify({ email, exp }));
  return cookie(
    SESSION_COOKIE,
    `${payload}.${await signText(env, payload)}`,
    SESSION_SECONDS,
  );
}

/** Set-Cookie that ends the session. */
export const clearSessionCookie = () => cookie(SESSION_COOKIE, "", 0);

/**
 * The email in a valid, unexpired session cookie, else null. Only checks the
 * signature and expiry: who's calling, not what they may open. Throws when
 * SESSION_SECRET isn't set.
 */
export async function sessionEmail(
  request: Request,
  env: SessionEnv,
): Promise<string | null> {
  const [payload, sig, extra] = (
    readCookie(request, SESSION_COOKIE) ?? ""
  ).split(".");
  if (!payload || !sig || extra !== undefined) return null;
  try {
    if (!(await verifyText(env, payload, sig))) return null;
    const { email, exp } = JSON.parse(decodeText(payload)) as {
      email?: unknown;
      exp?: unknown;
    };
    if (typeof email !== "string" || typeof exp !== "number") return null;
    return exp > Date.now() / 1000 ? email : null;
  } catch (err) {
    if (err instanceof Error && err.message.includes("SESSION_SECRET")) {
      throw err;
    }
    return null; // malformed cookie
  }
}
