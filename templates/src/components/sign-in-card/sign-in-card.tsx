"use client";

// Google sign-in prompt for /admin. Only the project's admins (its
// src/lib/server/auth.ts) can sign in. Shows why the last sign-in failed
// (?auth_error=, set by the sign-in callback) and removes that from the URL so
// it shows once.
// Shared baseline from crew's templates: don't edit per project.

import { useEffect, useState } from "react";

const NOT_ADMIN =
  "That Google account isn't an admin. Sign in with an admin account.";
const FAILED = "Google sign-in didn't finish. Try again.";

/** The message for ?auth_error=, or null. */
function readAuthError(notAdmin: string): string | null {
  if (typeof window === "undefined") return null;
  const code = new URL(window.location.href).searchParams.get("auth_error");
  if (!code) return null;
  return code === "not_admin" ? notAdmin : FAILED;
}

/** Takes ?auth_error= out of the URL, so a reload doesn't show it again. */
function clearAuthError() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("auth_error")) return;
  url.searchParams.delete("auth_error");
  window.history.replaceState(null, "", url.pathname + url.search);
}

export function SignInCard({
  next,
  notAdminMessage = NOT_ADMIN,
  children,
}: {
  /** The page to return to after sign-in. */
  next: string;
  /** Shown when the account that signed in isn't an admin. */
  notAdminMessage?: string;
  /** Why to sign in, one or two sentences. */
  children: React.ReactNode;
}) {
  // Only mounts in the browser, once /api/auth/me says signed out.
  const [error] = useState(() => readAuthError(notAdminMessage));
  useEffect(clearAuthError, []);

  return (
    <div className="card">
      <div className="card-body">
        <h2 className="h3">Sign in</h2>
        <p className="text-body-secondary">{children}</p>
        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}
        {/* oxlint-disable-next-line nextjs/no-html-link-for-pages -- an API route, not a page */}
        <a
          className="btn btn-primary w-100"
          href={`/api/auth/login?next=${encodeURIComponent(next)}`}
        >
          Sign in with Google
        </a>
      </div>
    </div>
  );
}
