// Christmas music for <Snowman>, made in the browser with the Web Audio API
// (no audio file to download): the chorus of "Jingle Bells" (James Lord
// Pierpont, 1857, public domain) on a music box, over a soft bass and sleigh
// bells, then a few seconds' rest, again and again.
// Shared baseline from crew's templates: don't edit per project.

/** Beats a minute. */
const TEMPO = 128;
/** Seconds of rest between one chorus and the next. */
const REST = 7;
/** How loud it all is (0 to 1): background music, so quiet. */
const VOLUME = 0.22;

const NOTE: Record<string, number> = {
  G3: 196,
  A3: 220,
  C4: 261.63,
  D4: 293.66,
  F4: 349.23,
  G4: 392,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
};

/** The tune: [note, beats] ("-" is a rest). */
const MELODY: [string, number][] = [
  ["E5", 1],
  ["E5", 1],
  ["E5", 2],
  ["E5", 1],
  ["E5", 1],
  ["E5", 2],
  ["E5", 1],
  ["G5", 1],
  ["C5", 1.5],
  ["D5", 0.5],
  ["E5", 4],
  ["F5", 1],
  ["F5", 1],
  ["F5", 1.5],
  ["F5", 0.5],
  ["F5", 1],
  ["E5", 1],
  ["E5", 1],
  ["E5", 0.5],
  ["E5", 0.5],
  ["E5", 1],
  ["D5", 1],
  ["D5", 1],
  ["E5", 1],
  ["D5", 2],
  ["G5", 2],
  ["E5", 1],
  ["E5", 1],
  ["E5", 2],
  ["E5", 1],
  ["E5", 1],
  ["E5", 2],
  ["E5", 1],
  ["G5", 1],
  ["C5", 1.5],
  ["D5", 0.5],
  ["E5", 4],
  ["F5", 1],
  ["F5", 1],
  ["F5", 1.5],
  ["F5", 0.5],
  ["F5", 1],
  ["E5", 1],
  ["E5", 1],
  ["E5", 0.5],
  ["E5", 0.5],
  ["G5", 1],
  ["G5", 1],
  ["F5", 1],
  ["D5", 1],
  ["C5", 4],
];

/** The bass, one note every two beats (a bar is four). */
const BASS = [
  "C4",
  "G3",
  "C4",
  "G3",
  "C4",
  "G3",
  "C4",
  "G3",
  "F4",
  "C4",
  "C4",
  "G3",
  "D4",
  "A3",
  "G3",
  "D4",
  "C4",
  "G3",
  "C4",
  "G3",
  "C4",
  "G3",
  "C4",
  "G3",
  "F4",
  "C4",
  "C4",
  "G3",
  "G3",
  "D4",
  "C4",
  "C4",
];

const BEAT = 60 / TEMPO;
const BEATS = MELODY.reduce((sum, [, beats]) => sum + beats, 0);
/** Seconds from one chorus to the next. */
const LOOP = BEATS * BEAT + REST;

/** One tone: a sine that fades out over `decay` seconds. */
function tone(
  ctx: AudioContext,
  out: AudioNode,
  at: number,
  freq: number,
  gain: number,
  decay: number,
  type: OscillatorType = "sine",
) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  osc.connect(env).connect(out);
  osc.start(at);
  osc.stop(at + decay + 0.05);
}

/** A shake of sleigh bells: a short burst of very high noise. */
function bells(
  ctx: AudioContext,
  out: AudioNode,
  at: number,
  noise: AudioBuffer,
  gain: number,
) {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = 6500;
  const env = ctx.createGain();
  env.gain.setValueAtTime(gain, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
  src.connect(filter).connect(env).connect(out);
  src.start(at, Math.random() * 0.5, 0.14);
}

/** Schedules one chorus starting at `at` (the context's time). */
function chorus(
  ctx: AudioContext,
  out: AudioNode,
  at: number,
  noise: AudioBuffer,
) {
  let t = at;
  for (const [note, beats] of MELODY) {
    const freq = NOTE[note];
    if (freq) {
      // A music box: the note, its octave and a bright partial, ringing on.
      tone(ctx, out, t, freq, 0.32, 1.1);
      tone(ctx, out, t, freq * 2, 0.1, 0.5);
      tone(ctx, out, t, freq * 3.01, 0.035, 0.25);
    }
    t += beats * BEAT;
  }
  BASS.forEach((note, i) => {
    const freq = NOTE[note];
    if (freq)
      tone(ctx, out, at + i * 2 * BEAT, freq / 2, 0.16, 2 * BEAT, "triangle");
  });
  for (let beat = 0; beat < BEATS; beat++)
    bells(ctx, out, at + beat * BEAT, noise, beat % 2 ? 0.05 : 0.09);
}

/**
 * Starts the music; call it from a tap or a key press (browsers only let a
 * page make sound after one). Returns controls to pause, resume and stop it.
 */
export function startJingle() {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = VOLUME;
  master.connect(ctx.destination);

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  // Choruses are scheduled a little ahead. While the context is suspended
  // its clock stops, so the music picks up where it paused.
  let next = ctx.currentTime + 0.3;
  const plan = () => {
    if (ctx.state !== "running") return;
    if (next < ctx.currentTime) next = ctx.currentTime + 0.3;
    if (next - ctx.currentTime < 2) {
      chorus(ctx, master, next, noise);
      next += LOOP;
    }
  };
  plan();
  const timer = window.setInterval(plan, 1000);

  return {
    pause: () => void ctx.suspend().catch(() => {}),
    resume: () =>
      void ctx
        .resume()
        .then(plan)
        .catch(() => {}),
    stop: () => {
      window.clearInterval(timer);
      void ctx.close().catch(() => {});
    },
  };
}

export type Jingle = ReturnType<typeof startJingle>;
