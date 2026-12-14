---
name: security
description: Security rules for Next.js static sites on Cloudflare Pages with Pages Functions, Google sign-in, D1 and R2 - authentication and sessions, authorization and access maps, OAuth state and redirects, CSRF and Origin checks, input validation and SQL binding, uploads, security headers and CSP, secrets and personal data, dependency and abuse hygiene. Use when adding or changing sign-in, sessions, an API endpoint, an upload, headers, a secret or an access rule, or when reviewing a project's security.
---

# Security

Shared rules for small Next.js sites built with `output: 'export'`, served by Cloudflare Pages, with Pages Functions, Google sign-in, D1 and R2. The goal is that the public pages stay public, the private data stays private, and a bug in one endpoint doesn't open the rest.

**The project comes first.** `CLAUDE.md` holds its access model, public routes, secrets and exceptions, and it wins over this skill. The user's brief wins over both. When a decision is the owner's (who may sign in, a new public route, a third-party script in the CSP, how long a session lasts), ask; don't decide.

## The rules

1. **Deny by default.** Every request passes an access check before it does any work. A route missing from the access map is admin-only (or 404), never public. Public routes are listed explicitly. Enforce in the Pages Functions middleware, not only in the page: the static HTML is public even when the UI hides it.
2. **Sign-in is Google OAuth, done properly.** Generate a random `state`, keep it in a short-lived `HttpOnly; Secure; SameSite=Lax` cookie, and compare it before exchanging the code. The redirect URI is exact (no wildcards) and matches the Google client. `next` is a local path (`/...`, never `//` or a full URL) or absent. The callback only creates a session for an allowed account. Exchange the code once, with a timeout.
3. **Sessions are signed and bounded.** The cookie holds only what's needed (`email`, `exp`), signed with HMAC-SHA256 under a strong `SESSION_SECRET`. Verify signature and expiry on every request; changing the secret signs everyone out. Use `HttpOnly; Secure; SameSite=Lax`, `Path=/`, and a `__Host-` prefix where the project can. Keep sessions to days, not months, and re-check the account on privileged actions. Never put a session token in a URL, a log or a page.
4. **Authorization is per object, not just per route.** An admin check on the route isn't enough: a user may only read or write rows that belong to them. Put the ownership condition in the SQL (`WHERE user_email = ?`), not in a check after the fetch. Never trust a `user` object sent by the client; rebuild it from the session. Check `isAdmin` on the server for every admin action.
5. **Writes are CSRF-safe.** State changes are POST/PUT/PATCH/DELETE, never GET. Refuse a write whose `Origin` is another site (and reject a missing Origin on a write when the browser should send one). SameSite=Lax helps but isn't the only defence. Require `Content-Type: application/json` for JSON APIs, don't reflect CORS with credentials, and don't add `Access-Control-Allow-Origin: *` to authenticated routes.
6. **Every input is validated and bounded.** Trim strings, cap lengths, parse numbers and reject `NaN`/infinity, clamp pagination, check enums and dates, validate path and query parameters. Use one pure `readX(body): Input | string` per body in the project's validation module. Unknown query parameters are ignored so old links keep working. Return 400 with `{ "error": "..." }`, never a stack trace.
7. **SQL uses bindings, always.** Prepared statements with `.bind()`, including `LIMIT`/`OFFSET` (bounds are values, not SQL). Never interpolate input into SQL, and whitelist column names used for sorting. D1 rejects `LIKE`/`GLOB` patterns over 50 bytes: use `instr()` for search. Prefer `DB.batch()` for multi-statement writes.
8. **Uploads and outbound fetches are constrained.** Generate R2 keys on the server, never from the client's file name. Cap the size, allow only the types the page needs, check the magic bytes as well as the header, and strip EXIF from photos. Serve downloads with `X-Content-Type-Options: nosniff` and `Content-Disposition: attachment`; never serve user SVG as HTML. For outbound calls, allowlist the scheme and host, set a timeout, and never fetch a URL the user supplied without those checks (SSRF).
9. **Headers and CSP on every response.** `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` (with CSP `frame-ancestors 'none'`), `Referrer-Policy: strict-origin-when-cross-origin`, and a `Permissions-Policy` that denies what the site doesn't use. A CSP starts at `default-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'none'`, then adds only the origins the site really uses (Google sign-in, Maps, R2). Next's static export emits inline bootstrap scripts: either allow `'unsafe-inline'` for `script-src` and record why, or compute hashes at build time. Never add `'unsafe-eval'`. Roll a new CSP out in report-only first.
10. **Secrets stay server-side.** `.dev.vars` and Wrangler secrets only; `.env*` and `.dev.vars` are gitignored. A `NEXT_PUBLIC_*` value is public forever: only put the Google client id there. Check that no secret is read in client components or shipped in `out/`. Never log a secret, token, cookie, email or full request body. If a secret leaks, rotate it, then remove it from git history.
11. **Personal data is data with a cost.** Collect the minimum, keep it in D1/R2 (not in logs), redact emails and identifiers in `/logs`, and keep backups and `database/downloads/` gitignored. Never copy production data into a test fixture or commit screenshot folders that show it. Delete what the site no longer needs, with the owner's approval.
12. **Dependencies and abuse are part of it.** The audit step is `npm audit` plus `npm audit --omit=dev` (the `build` agent owns it): fix in range, override narrowly, never `npm audit fix --force`. Keep Dependabot on. Rate-limit sign-in, the OAuth callback and expensive endpoints at Cloudflare, cap request body sizes, and set timeouts on every external call. Return generic 401/403/500 messages; log enough (path, status, user, request id) to investigate.

## Owner tasks

Some security work happens outside the code. List these, never claim they're done:

- Add the exact redirect URIs to the Google OAuth client (production and each local port).
- Turn on Cloudflare WAF/rate limiting for `/api/auth/*` and any expensive endpoint.
- Rotate `SESSION_SECRET` and any leaked secret; update the Worker/Pages secret in the dashboard.
- Review Dependabot alerts and the Cloudflare audit log.
- Decide who may sign in, which routes are public, and how long sessions last.
- Add a CSP reporting endpoint if the project wants reports.

## Severity

- **Blocking:** an auth bypass, a missing access check on a write, an IDOR, a forged or never-expiring session, an OAuth flow without state or with an open redirect, SQL injection, arbitrary file upload/serve, a secret in git or the client bundle, an admin route reachable signed out.
- **Should fix:** a weak or missing CSP, missing security headers, verbose errors or logs with personal data, no rate limit on sign-in, an over-long session, a permissive CORS rule, an unvalidated input that reaches a query (even if bound), an outdated dependency with a known advisory that ships.
- **Needs a decision:** who may sign in, a new public route, a third-party script or origin in the CSP, session length, deleting personal data, a stricter CSP that needs build changes.

## Report format

**Result:** ✅ no findings / ❌ N finding(s) (B blocking)

| #   | File:line | Area | Found | Fix | Severity |
| --- | --------- | ---- | ----- | --- | -------- |

Then **Needs a decision**, **Owner tasks** (only the ones this change touches), and **Also in this project** (older findings on the same files or flows).
