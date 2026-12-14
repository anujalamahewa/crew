"use client";

// Snow over the whole page (a canvas fixed to the screen, which taps pass
// through). Snowflakes (six-armed crystals, each turning slowly) drift down
// and pile up on the ground: the bottom edge of
// the element with id `groundId` (the footer), only while that edge is on
// screen. The pile is a height map, a column every few pixels, and slides into
// soft mounds. Once any part of it reaches `meltAt` pixels, the whole pile
// melts away (and flakes landing meanwhile melt at once), then it starts
// piling up again. Give the footer at least `meltAt` of bottom padding so the
// pile stays under its text. Off for reduced motion.
// Colours come from CSS variables in snow.module.css (light and dark), read
// again whenever the theme changes.
// data-snow="off" on <html> stops it (the canvas clears) and taking it away
// starts it again: crew's <Snowman> sets it, so a visitor can turn snow off.
// It snows in December only: from 1 Dec 00:00 to 31 Dec 24:00, the visitor's
// local time, every year, with nothing to change. It stops at midnight on
// New Year's Eve even if the page stays open.
// Shared baseline from crew's templates: don't edit per project.

import { useEffect, useRef } from "react";
import styles from "./snow.module.css";

/** Width of a column of the pile, in pixels. */
const COLUMN = 4;
/** How fast the pile melts, in pixels a second. */
const MELT_SPEED = 7;
/** Steepest step between neighbouring columns before snow slides down. */
const MAX_STEP = 1.2;

/** December, the visitor's local time (getMonth() counts from 0). */
const isSnowSeason = (date = new Date()) => date.getMonth() === 11;

type Flake = {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
  sway: number;
  alpha: number;
  /** Rotation (radians) and how fast it turns (radians a second). */
  angle: number;
  spin: number;
};

/** Size of the pre-drawn snowflake image, in pixels. */
const SPRITE = 48;

/** A six-armed snowflake in `colour`, drawn once and stamped for every flake. */
function snowflakeSprite(colour: string) {
  const sprite = document.createElement("canvas");
  sprite.width = SPRITE;
  sprite.height = SPRITE;
  const g = sprite.getContext("2d");
  if (!g) return sprite;
  const arm = SPRITE / 2 - 3;
  g.translate(SPRITE / 2, SPRITE / 2);
  g.strokeStyle = colour;
  g.lineCap = "round";
  g.lineWidth = 4;
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    g.rotate(Math.PI / 3);
    g.moveTo(0, 0);
    g.lineTo(0, -arm);
    // Two pairs of branches along each arm, shorter towards the tip.
    for (const [at, len] of [
      [0.42, 0.3],
      [0.7, 0.22],
    ] as const) {
      g.moveTo(0, -arm * at);
      g.lineTo(-arm * len, -arm * (at + len));
      g.moveTo(0, -arm * at);
      g.lineTo(arm * len, -arm * (at + len));
    }
  }
  g.stroke();
  return sprite;
}

export function Snow({
  groundId,
  meltAt = 28,
}: {
  /** Id of the element whose bottom edge the snow piles up on. */
  groundId: string;
  /** Pile height (px) that starts the melt. */
  meltAt?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!isSnowSeason()) return;

    let width = 0;
    let height = 0;
    let pile = new Float32Array(0);
    let flakes: Flake[] = [];
    let melting = false;
    let sprite: HTMLCanvasElement | null = null;

    const colours = { flake: "", pile: "", edge: "", melt: "" };
    const readColours = () => {
      const style = getComputedStyle(canvas);
      for (const key of Object.keys(colours) as (keyof typeof colours)[])
        colours[key] = style.getPropertyValue(`--snow-${key}`).trim();
      sprite = snowflakeSprite(colours.flake || "#fff");
    };

    const flake = (anywhere: boolean): Flake => ({
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : -6,
      r: 1 + Math.random() * 2.2,
      speed: 30 + Math.random() * 45,
      phase: Math.random() * Math.PI * 2,
      sway: 8 + Math.random() * 22,
      alpha: 0.45 + Math.random() * 0.45,
      angle: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 1.6,
    });

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const widthChanged = window.innerWidth !== width;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Phones change height as the address bar slides: keep the pile then.
      if (widthChanged) {
        pile = new Float32Array(Math.ceil(width / COLUMN) + 1);
        // One flake per 37.5px of width, at most 22 (60% fewer than 1 per
        // 15px, 54, which was too busy).
        const count = Math.min(22, Math.round(width / 37.5));
        flakes = Array.from({ length: count }, () => flake(true));
        melting = false;
      }
    };

    /** Adds snow around column `c`, more in the middle. */
    const deposit = (c: number, r: number) => {
      for (let d = -2; d <= 2; d++) {
        const i = c + d;
        if (i >= 0 && i < pile.length)
          pile[i] = (pile[i] ?? 0) + r * (d === 0 ? 1.6 : d % 2 ? 1 : 0.5);
      }
    };

    /** Snow on a step steeper than MAX_STEP slides to the lower side. */
    const settle = () => {
      for (let i = 0; i < pile.length - 1; i++) {
        const a = pile[i] ?? 0;
        const b = pile[i + 1] ?? 0;
        const step = a - b;
        if (Math.abs(step) > MAX_STEP) {
          const move = (Math.abs(step) - MAX_STEP) / 2;
          pile[i] = a - Math.sign(step) * move;
          pile[i + 1] = b + Math.sign(step) * move;
        }
      }
    };

    const drawPile = (ground: number) => {
      ctx.beginPath();
      ctx.moveTo(0, ground);
      for (let i = 0; i < pile.length; i++)
        ctx.lineTo(i * COLUMN, ground - (pile[i] ?? 0));
      ctx.lineTo(width, ground);
      ctx.closePath();
      // Melting snow turns icy blue and see-through.
      ctx.fillStyle = melting ? colours.melt : colours.pile;
      ctx.fill();
      // An edge along the top, so a pale pile shows on a pale page.
      if (!melting && colours.edge) {
        ctx.strokeStyle = colours.edge;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    };

    let ground: HTMLElement | null = null;
    let last = performance.now();
    let frame = 0;
    let checkedSeason = last;
    let stopped = false;

    const tick = (now: number) => {
      // Once a minute: past midnight on 31 Dec, clear the canvas and stop.
      if (now - checkedSeason > 60_000) {
        checkedSeason = now;
        if (!isSnowSeason()) {
          ctx.clearRect(0, 0, width, height);
          stopped = true;
          return;
        }
      }
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      if (!ground?.isConnected) ground = document.getElementById(groundId);
      const bottom = ground?.getBoundingClientRect().bottom ?? Infinity;
      // Only while the ground's own bottom edge is on screen: a footer below
      // the screen mustn't pile snow along the screen's bottom.
      const groundVisible = bottom > 0 && bottom <= height;

      ctx.clearRect(0, 0, width, height);

      for (const f of flakes) {
        f.phase += dt * 0.9;
        f.y += f.speed * dt;
        f.x += Math.sin(f.phase) * f.sway * dt;
        if (f.x < 0) f.x += width;
        if (f.x > width) f.x -= width;

        const c = Math.min(pile.length - 1, Math.floor(f.x / COLUMN));
        const surface = bottom - (pile[c] ?? 0);
        if (groundVisible && f.y + f.r >= surface) {
          if (!melting) deposit(c, f.r);
          Object.assign(f, flake(false));
          continue;
        }
        if (f.y - f.r > height) {
          Object.assign(f, flake(false));
          continue;
        }
        f.angle += f.spin * dt;
        if (sprite) {
          // 6 to 13px across: the smaller ones read as distant flakes.
          const size = 3 + f.r * 3;
          ctx.globalAlpha = f.alpha;
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.rotate(f.angle);
          ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;

      settle();
      let top = 0;
      for (const h of pile) top = Math.max(top, h);
      if (!melting && top >= meltAt) melting = true;
      if (melting) {
        for (let i = 0; i < pile.length; i++)
          pile[i] = Math.max(0, (pile[i] ?? 0) - MELT_SPEED * dt);
        if (top < 0.5) melting = false;
      }

      if (groundVisible && top > 0) drawPile(bottom);
      frame = requestAnimationFrame(tick);
    };

    const html = document.documentElement;
    let paused = false;
    /** data-snow="off" on <html> stops the snow; it starts again, from the top, when it goes. */
    const followSwitch = () => {
      const off = html.dataset.snow === "off";
      if (off === paused || stopped) return;
      paused = off;
      if (off) {
        cancelAnimationFrame(frame);
        ctx.clearRect(0, 0, width, height);
        pile.fill(0);
        melting = false;
      } else {
        for (const f of flakes)
          Object.assign(f, flake(false), { y: -Math.random() * height * 0.6 });
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };

    // The theme can change while the page is open: a toggle sets
    // data-bs-theme on <html>, or the system switches light and dark.
    const themeObserver = new MutationObserver(() => {
      readColours();
      followSwitch();
    });
    themeObserver.observe(html, {
      attributes: true,
      attributeFilter: ["data-bs-theme", "class", "data-snow"],
    });
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    scheme.addEventListener("change", readColours);

    readColours();
    resize();
    window.addEventListener("resize", resize);
    paused = html.dataset.snow === "off";
    if (!paused) frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      themeObserver.disconnect();
      scheme.removeEventListener("change", readColours);
    };
  }, [groundId, meltAt]);

  return <canvas ref={ref} className={styles.snow} aria-hidden="true" />;
}
