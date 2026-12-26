"use client";

// A number that rolls to its new value instead of jumping, so a change is
// seen: one further down the page waits until it scrolls into view. Screen
// readers get only the final text, at once; so does everyone with reduced
// motion, and the built HTML. Where the width matters, put `tabular-nums` on
// what holds it.
// Shared baseline from crew's templates: don't edit per project.

import { animate, inView, useReducedMotion } from "motion/react";
import { useEffectEvent, useLayoutEffect, useRef } from "react";

const whole = (n: number) => Math.round(n).toLocaleString("en-GB");

/** Whether any of it is on screen now. */
function onScreen(el: Element) {
  const box = el.getBoundingClientRect();
  return box.bottom > 0 && box.top < window.innerHeight;
}

export function CountUp({
  value,
  format = whole,
  suffix = "",
  duration = 0.9,
  initial = true,
}: {
  value: number;
  /** Writes the number, on the way too (n isn't whole then). */
  format?: (n: number) => string;
  /** After the number: the "+" of "5,000+". */
  suffix?: string;
  /** Seconds. */
  duration?: number;
  /**
   * True: counts up from 0 when it first shows, for a page's headline
   * figure. False: starts at `value` and only rolls when it changes, for a
   * table or anything seen often.
   */
  initial?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(initial ? 0 : value);
  const reduce = useReducedMotion();
  const write = useEffectEvent((n: number) => {
    shown.current = n;
    if (ref.current) ref.current.textContent = `${format(n)}${suffix}`;
  });

  useLayoutEffect(() => {
    if (reduce || !Number.isFinite(value) || shown.current === value) {
      write(value);
      return;
    }
    const el = ref.current;
    if (!el) return;
    let controls: ReturnType<typeof animate> | undefined;
    const roll = () => {
      // Before the first frame, or the final number would flash.
      write(shown.current);
      controls = animate(shown.current, value, {
        duration,
        ease: [0.16, 1, 0.3, 1],
        onUpdate: (n) => write(n),
      });
    };
    // Off screen, it shows the final number until it's seen.
    const unwatch = onScreen(el) ? roll() : inView(el, roll);
    return () => {
      unwatch?.();
      controls?.stop();
    };
  }, [value, duration, reduce]);

  const text = `${format(value)}${suffix}`;
  return (
    // Relative, so the hidden text stays inside a table that scrolls sideways.
    <span className="position-relative">
      <span ref={ref} aria-hidden="true">
        {text}
      </span>
      <span className="visually-hidden">{text}</span>
    </span>
  );
}
