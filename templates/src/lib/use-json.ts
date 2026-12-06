"use client";

// Loads JSON from the API when a component mounts, and optionally keeps it
// fresh while the tab is open.
// Needs getJson() and errorText() from the project's src/lib/client.ts.
// Shared baseline from crew's templates: don't edit per project.

import { useCallback, useEffect, useState } from "react";
import { errorText, getJson } from "./client";

export type Load<T> =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; data: T };

/**
 * GETs `url` (again whenever it changes). With `refreshMs`, GETs it again on
 * that interval and when the tab comes back, but only while the tab is
 * visible. A failed refresh keeps the data already shown (offline, API down).
 *
 * Returns the load state, and a function that changes the loaded data in
 * place (after a save or delete).
 */
export function useJson<T>(
  url: string,
  { refreshMs }: { refreshMs?: number } = {},
) {
  const [load, setLoad] = useState<Load<T>>({ state: "loading" });

  useEffect(() => {
    let cancelled = false;
    const fetchNow = async () => {
      try {
        const data = await getJson<T>(url);
        if (!cancelled) setLoad({ state: "ready", data });
      } catch (err) {
        if (cancelled) return;
        setLoad((l) =>
          l.state === "ready" ? l : { state: "error", message: errorText(err) },
        );
      }
    };
    const fetchIfVisible = () => {
      if (document.visibilityState === "visible") void fetchNow();
    };

    void fetchNow();
    const id = refreshMs
      ? window.setInterval(fetchIfVisible, refreshMs)
      : undefined;
    if (refreshMs) {
      document.addEventListener("visibilitychange", fetchIfVisible);
    }
    return () => {
      cancelled = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", fetchIfVisible);
    };
  }, [url, refreshMs]);

  const change = useCallback(
    (fn: (data: T) => T) =>
      setLoad((l) => (l.state === "ready" ? { ...l, data: fn(l.data) } : l)),
    [],
  );

  return [load, change] as const;
}
