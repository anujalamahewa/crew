"use client";

// Loads JSON from the API when a component mounts, and optionally keeps it
// fresh while the tab is open.
// Needs getJson() and errorText() from the project's src/lib/client.ts.
// Shared baseline from crew's templates: don't edit per project.

import { useCallback, useEffect, useRef, useState } from "react";
import { errorText, getJson } from "./client";

export type Load<T> =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; data: T };

/**
 * GETs `url` (again whenever it changes). With `refreshMs`, GETs it again on
 * that interval and when the tab comes back, but only while the tab is
 * visible. A failed refresh keeps the data already shown (offline, API down).
 * An answer asked for before a change on this page may not have it yet, so it's
 * thrown away and asked for again.
 *
 * Returns the load state, and a function that changes the loaded data in
 * place (after a save or delete).
 */
export function useJson<T>(
  url: string,
  { refreshMs }: { refreshMs?: number } = {},
) {
  const [load, setLoad] = useState<Load<T>>({ state: "loading" });
  // How many times change() ran, to tell an answer from before one.
  const changes = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const fetchNow = async (): Promise<void> => {
      const before = changes.current;
      try {
        const data = await getJson<T>(url);
        if (cancelled) return;
        if (before !== changes.current) return await fetchNow();
        setLoad({ state: "ready", data });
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

  const change = useCallback((fn: (data: T) => T) => {
    changes.current++;
    setLoad((l) => (l.state === "ready" ? { ...l, data: fn(l.data) } : l));
  }, []);

  return [load, change] as const;
}
