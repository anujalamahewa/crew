"use client";

// A small snowman in the bottom-left corner, with Christmas music, for sites
// that have <Snow>. Tapping the snowman stops the snow and the music (it sets
// data-snow="off" on <html>, which <Snow> follows); tapping him again brings
// them back. The round button beside him plays or pauses the music alone.
// Both choices are remembered (localStorage), for every page of the site.
// The music (jingle.ts) starts after the visitor's first tap or key press,
// since browsers don't let a page make sound before one, and pauses while
// the tab is hidden. A welcome popup, once per visit (sessionStorage), asks
// for that tap: closing it, either way, starts the music. It isn't shown
// while the snow is off.
// December only, like <Snow>, and never under reduced motion, so screenshots
// don't change. Nothing is in the static HTML: he appears after hydration.
// Shared baseline from crew's templates: don't edit per project.

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { startJingle, type Jingle } from "./jingle";
import styles from "./snowman.module.css";

const SNOW_OFF = "crew-snow-off";
const MUSIC_OFF = "crew-music-off";
/** Set (sessionStorage) once the welcome popup has been closed this visit. */
const WELCOMED = "crew-snow-welcomed";

const welcomedThisVisit = () => {
  try {
    return sessionStorage.getItem(WELCOMED) === "1";
  } catch {
    return false;
  }
};

const read = (key: string) => {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
};

const remember = (key: string, on: boolean) => {
  try {
    if (on) localStorage.setItem(key, "1");
    else localStorage.removeItem(key);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
};

export function Snowman() {
  const [shown, setShown] = useState(false);
  const [snowOff, setSnowOff] = useState(false);
  const [musicOff, setMusicOff] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const jingle = useRef<Jingle | null>(null);

  useEffect(() => {
    if (new Date().getMonth() !== 11) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // After hydration, so the static HTML never has him.
    queueMicrotask(() => {
      const off = read(SNOW_OFF);
      setSnowOff(off);
      setMusicOff(read(MUSIC_OFF));
      setShown(true);
      // The welcome popup, a moment later, once per visit.
      if (!off && !welcomedThisVisit())
        timer = setTimeout(setWelcome, 700, true);
    });
    return () => clearTimeout(timer);
  }, []);

  // <Snow> watches data-snow on <html>.
  useEffect(() => {
    if (!shown) return;
    const html = document.documentElement;
    if (snowOff) html.dataset.snow = "off";
    else delete html.dataset.snow;
    return () => {
      delete html.dataset.snow;
    };
  }, [shown, snowOff]);

  const playing = shown && !snowOff && !musicOff;

  useEffect(() => {
    if (!playing) {
      jingle.current?.pause();
      return;
    }
    const play = () => {
      if (document.hidden) return;
      if (jingle.current) jingle.current.resume();
      else jingle.current = startJingle();
    };
    const onVisibility = () =>
      document.hidden ? jingle.current?.pause() : play();
    // Browsers allow sound only from the events that count as a tap: a touch
    // counts when it ends (pointerdown doesn't, on phones). Every tap tries
    // again, in case the browser kept the music suspended the first time.
    const GESTURES = ["pointerup", "touchend", "click", "keydown"] as const;
    for (const type of GESTURES) window.addEventListener(type, play);
    if (navigator.userActivation?.hasBeenActive) play();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      for (const type of GESTURES) window.removeEventListener(type, play);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [playing]);

  // Closes the audio when the snowman goes (leaving the site's layout).
  useEffect(
    () => () => {
      jingle.current?.stop();
      jingle.current = null;
    },
    [],
  );

  if (!shown) return null;

  const toggleSnow = () => {
    remember(SNOW_OFF, !snowOff);
    setSnowOff(!snowOff);
  };
  const toggleMusic = () => {
    remember(MUSIC_OFF, !musicOff);
    setMusicOff(!musicOff);
  };

  const closeWelcome = () => {
    try {
      sessionStorage.setItem(WELCOMED, "1");
    } catch {
      // Private mode: it may show again on the next page load.
    }
    setWelcome(false);
  };

  return createPortal(
    <>
      {welcome && <Welcome onClose={closeWelcome} />}
      <div className={styles.dock}>
        <button
          type="button"
          className={`${styles.snowman} ${snowOff ? styles.resting : ""}`}
          onClick={toggleSnow}
          aria-label={
            snowOff
              ? "Bring back the snow and music"
              : "Stop the snow and music"
          }
        >
          <SnowmanArt />
          <span className={styles.bubble} aria-hidden="true">
            <span className={styles.greeting}>Merry Christmas! 🎄</span>
            <span className={styles.hint}>
              {snowOff
                ? "Tap me to bring the snow back"
                : "Tap me to stop the snow"}
            </span>
          </span>
        </button>
        {!snowOff && (
          <button
            type="button"
            className={styles.music}
            onClick={toggleMusic}
            aria-label={
              musicOff
                ? "Play the Christmas music"
                : "Pause the Christmas music"
            }
            title={musicOff ? "Play the music" : "Pause the music"}
          >
            <SpeakerIcon on={!musicOff} />
          </button>
        )}
      </div>
    </>,
    document.body,
  );
}

/**
 * The welcome popup (Bootstrap's modal look, without its JavaScript): title
 * on the left, X on the right, one action. Escape, the X, the button and a
 * tap outside all close it, and each of those taps starts the music.
 */
function Welcome({ onClose }: { onClose: () => void }) {
  const action = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    action.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      before?.focus?.();
    };
  }, [onClose]);

  return (
    <>
      <div
        className={`modal d-block ${styles.welcome}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="crew-welcome-title"
      >
        <div className="modal-dialog modal-dialog-centered modal-sm">
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="modal-title h5" id="crew-welcome-title">
                Merry Christmas! 🎄
              </h2>
              <button
                type="button"
                className="btn-close"
                aria-label="Close"
                onClick={onClose}
              />
            </div>
            <div className="modal-body">
              <p className="mb-2">
                It&rsquo;s snowing here for December, with a little music.
              </p>
              <p className="mb-0 text-body-secondary">
                Tap the snowman in the corner any time to stop the snow and the
                music.
              </p>
            </div>
            <div className="modal-footer">
              <button
                ref={action}
                type="button"
                className="btn btn-primary w-100"
                onClick={onClose}
              >
                Let it snow ❄️
              </button>
            </div>
          </div>
        </div>
      </div>
      {/* A tap outside the popup lands here and closes it. */}
      <button
        type="button"
        className={`modal-backdrop show ${styles.welcomeBackdrop}`}
        aria-label="Close"
        tabIndex={-1}
        onClick={onClose}
      />
    </>
  );
}

/** A snowman in a red bobble hat and green scarf, waving a stick arm. */
function SnowmanArt() {
  return (
    <svg viewBox="0 0 64 64" className={styles.art} aria-hidden="true">
      <path
        d="M16 40 6 33M8 35l-3 1M48 40l9-9M55 33l3-3"
        stroke="#7c4a24"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      <circle
        cx="32"
        cy="46"
        r="15"
        fill="#fbfdff"
        stroke="#9fb2c8"
        strokeWidth="1.5"
      />
      <circle
        cx="32"
        cy="24"
        r="11"
        fill="#fbfdff"
        stroke="#9fb2c8"
        strokeWidth="1.5"
      />
      <path d="M21 17c1-8 6-12 11-12s10 4 11 12Z" fill="#d92d3a" />
      <rect x="20" y="15" width="24" height="4.5" rx="2.2" fill="#f3f4f6" />
      <circle cx="32" cy="5" r="3" fill="#f3f4f6" />
      <circle cx="28" cy="23" r="1.6" fill="#1f2937" />
      <circle cx="36" cy="23" r="1.6" fill="#1f2937" />
      <path d="M31.5 26.5 40 28.5l-8.5 1.5Z" fill="#f97316" />
      <path
        d="M28 31.2c2.4 1.4 5.6 1.4 8 0"
        stroke="#1f2937"
        strokeWidth="1.3"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M21 34c7 3 15 3 22 0l1.5 3.5c-1.8.8-3 1.4-4 1.7l1.5 6.5-4.5.8-1-6.6c-4.4.6-8.6.4-13.5-.4Z"
        fill="#15803d"
      />
      <circle cx="32" cy="45" r="1.6" fill="#1f2937" />
      <circle cx="32" cy="51" r="1.6" fill="#1f2937" />
    </svg>
  );
}

/** A speaker with sound waves, or with a cross when the music is off. */
function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d="M4 9h4l5-4v14l-5-4H4Z" fill="currentColor" />
      <path
        d={
          on
            ? "M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"
            : "m16 9 5 6m0-6-5 6"
        }
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
