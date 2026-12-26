"use client";

// One of a row of views (a photo, a year's months), stepped by a sideways
// swipe or mouse drag. The view follows the finger, and let go it carries on
// at the finger's speed: to the next view when that's where it was heading,
// else back. At either end it stretches a little and comes back. A step made
// any other way (a button, a key) slides the same way: those are the page's
// own, and it needs them, as a swipe can't be the only way.
// An <img> inside needs draggable={false}, or a mouse drags the picture.
// Shared baseline from crew's templates: don't edit per project.

import { AnimatePresence, m, type PanInfo } from "motion/react";
import { useState, type ReactNode } from "react";
import { bouncy, handoff, swiped, THROW, thrown } from "../motion/presets";
import styles from "./swipe.module.css";

type Step = {
  /** 1 to a later view, -1 to an earlier one, 0 to one at the same place. */
  dir: number;
  /** The finger's speed (px/s) as it let go; 0 for a button or a key. */
  speed: number;
};

const slide = {
  enter: ({ dir }: Step) =>
    dir === 0 ? { opacity: 0, y: 32 } : { opacity: 0, x: dir * THROW },
  center: ({ speed }: Step) => ({
    opacity: 1,
    x: 0,
    y: 0,
    transition: { ...bouncy, x: { ...bouncy, velocity: handoff(speed) } },
  }),
  exit: ({ dir, speed }: Step) =>
    dir === 0
      ? { opacity: 0, transition: { duration: 0.18 } }
      : thrown(-dir, speed),
};

export function Swipe({
  view,
  position,
  onPrevious,
  onNext,
  children,
}: {
  /** Which view shows: a new one slides in when it changes. */
  view: string | number;
  /** Its place in the row, for which side it comes from. */
  position: number;
  /** Swiped right. None: there's nothing before this one. */
  onPrevious?: (() => void) | undefined;
  /** Swiped left. None: there's nothing after this one. */
  onNext?: (() => void) | undefined;
  children: ReactNode;
}) {
  // The speed of a swipe that asked for a step, until the step happens.
  const [release, setRelease] = useState(0);
  const [moved, setMoved] = useState({ view, position, dir: 0, speed: 0 });
  // React's "state from the previous render" pattern.
  if (moved.view !== view) {
    setMoved({
      view,
      position,
      dir: Math.sign(position - moved.position),
      speed: release,
    });
    setRelease(0);
  }

  function onDragEnd(_: unknown, { offset, velocity }: PanInfo) {
    const way = swiped(offset.x, velocity.x);
    const step = way < 0 ? onNext : way > 0 ? onPrevious : undefined;
    if (!step) return;
    setRelease(velocity.x);
    step();
  }

  return (
    <div className={styles.swipe}>
      <AnimatePresence mode="popLayout" initial={false} custom={moved}>
        <m.div
          key={view}
          className={styles.view}
          custom={moved}
          variants={slide}
          initial="enter"
          animate="center"
          exit="exit"
          drag="x"
          dragDirectionLock
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={{
            left: onNext ? 0.5 : 0.1,
            right: onPrevious ? 0.5 : 0.1,
          }}
          onDragEnd={onDragEnd}
        >
          {children}
        </m.div>
      </AnimatePresence>
    </div>
  );
}
