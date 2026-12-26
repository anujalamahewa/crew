// The springs, exits and stagger every site shares, for what Motion animates
// (CSS transitions use the --motion-* and --ease-* values in
// _crew-rules.scss). A site's own presets and components go in motion.tsx
// beside this file.
// Shared baseline from crew's templates: don't edit per project.

import type { Transition } from "motion/react";

/** Snappy, almost no overshoot: things that move (menus, chips, underlines). */
export const spring: Transition = {
  type: "spring",
  stiffness: 500,
  damping: 38,
  mass: 0.8,
};

/** Softer, with a little overshoot: things arriving. */
export const bouncy: Transition = {
  type: "spring",
  stiffness: 320,
  damping: 24,
  mass: 0.9,
};

/**
 * Things leaving: quick, with a small pull back first, so the eye sees them
 * go. For an `exit`, always faster than the way in.
 */
export const leave: Transition = {
  duration: 0.18,
  ease: [0.36, 0, 0.66, -0.3],
  opacity: { duration: 0.18, ease: "easeIn" },
};

/**
 * A menu under its button, for the `m.div`: it grows out of the corner by the
 * button (set that corner as the menu's `transform-origin` in CSS).
 */
export const menuMotion = {
  initial: { opacity: 0, scale: 0.92, y: -6 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.95, y: -6, transition: { duration: 0.12 } },
  transition: spring,
} as const;

/** How many items of a list wait their turn; the rest come with the last. */
const STAGGER_MAX = 8;

/**
 * The delay (seconds) of a list's item: 0.04s after the one before, after
 * `start`. A long list still arrives within a third of a second.
 */
export const stagger = (index: number, start = 0) =>
  start + Math.min(index, STAGGER_MAX) * 0.04;

/** How far (px) a swipe has to be heading to count. */
const SWIPE_DISTANCE = 80;

/**
 * Which way a drag was let go: -1 left, 1 right, 0 to fall back. It goes by
 * where the finger was heading, not where it stopped: a short flick counts,
 * and one flicked back at the last moment doesn't. `offset` in px, `velocity`
 * in px/s (an `onDragEnd`'s `info.offset.x` and `info.velocity.x`).
 */
export function swiped(offset: number, velocity: number): -1 | 0 | 1 {
  const landing = offset + velocity * 0.15;
  if (Math.abs(landing) < SWIPE_DISTANCE) return 0;
  return landing < 0 ? -1 : 1;
}

/** A finger's speed (px/s) for a spring to carry on at, within reason. */
export const handoff = (velocity: number) =>
  Math.max(-1500, Math.min(1500, velocity));

/** How far (px) something thrown travels as it fades, and comes in from. */
export const THROW = 240;

/**
 * The `exit` of something swiped away: it carries on the way (`swiped`) and
 * at the speed it was thrown.
 */
export const thrown = (way: number, velocity: number) => ({
  opacity: 0,
  x: way * THROW,
  transition: {
    x: {
      type: "spring" as const,
      stiffness: 400,
      damping: 40,
      velocity: handoff(velocity),
      // It has faded by then: don't wait for the last few pixels.
      restDelta: 20,
      restSpeed: 200,
    },
    opacity: { duration: 0.18, ease: "easeIn" as const },
  },
});
