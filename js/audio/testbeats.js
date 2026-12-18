// testbeats.js
// Makes practice music in code, so the app never needs (or ships) copyrighted songs.
// Every sound is built from simple maths: a falling sine wave is a kick drum,
// a burst of random noise is a hi-hat or a clap.
//
//   "house": kick on every beat, clap on beats 2 and 4, hi-hat between beats,
//            a bass note between beats, and a crash at the start of every 8-bar
//            phrase, so you can hear where phrases begin.
//   "click": one short click per beat, louder on the first beat of each bar.
//            Used by the tests to measure timing exactly.

// A random-number maker that always gives the same numbers, so the beat sounds
// the same every time (and tests are repeatable).
export function randomGenerator(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5;
  };
}

// Bass notes (in Hz) for the two practice beats, changing every 4 bars.
const BASS_NOTES = [
  [55.0, 55.0, 65.41, 49.0], // beat A: A, A, C, G
  [73.42, 73.42, 87.31, 65.41], // beat B: D, D, F, C
];

/**
 * Build a practice beat and return it as an AudioBuffer (the browser's format for sound).
 * startAt = seconds of silence before the first beat (so "bar 1" isn't at the very start).
 */
export function makeTestBeat({ bpm = 124, bars = 64, sampleRate = 44100, style = 'house', variant = 0, startAt = 0.25 } = {}) {
  const beat = 60 / bpm;
  const beats = bars * 4;
  const length = Math.ceil((startAt + beats * beat + 1) * sampleRate);
  const out = new Float32Array(length);
  const noise = randomGenerator(42 + variant);

  // Add one sound into the track, starting at time t (seconds).
  // `voice` gives the sample value at time s (seconds after the sound starts).
  const add = (t, seconds, voice) => {
    const start = Math.round(t * sampleRate);
    const count = Math.round(seconds * sampleRate);
    for (let i = 0; i < count && start + i < length; i++) out[start + i] += voice(i / sampleRate, i);
  };

  for (let b = 0; b < beats; b++) {
    const t = startAt + b * beat;
    const bar = Math.floor(b / 4);
    const beatInBar = b % 4;

    if (style === 'click') {
      const loud = beatInBar === 0 ? 0.9 : 0.5;
      const pitch = beatInBar === 0 ? 2000 : 1500;
      add(t, 0.01, (s) => loud * Math.sin(2 * Math.PI * pitch * s) * Math.exp(-s * 600));
      continue;
    }

    // Kick drum: a sine wave whose pitch drops fast from ~135 Hz to 45 Hz.
    let phase = 0;
    add(t, 0.32, (s) => {
      phase += (2 * Math.PI * (45 + 90 * Math.exp(-s * 30))) / sampleRate;
      return 0.9 * Math.sin(phase) * Math.exp(-s * 9);
    });
    // Clap on beats 2 and 4: a short burst of noise.
    if (beatInBar === 1 || beatInBar === 3) add(t, 0.18, (s) => 0.35 * noise() * Math.exp(-s * 22));
    // Hi-hat halfway between beats: very short, bright noise.
    let last = 0;
    add(t + beat / 2, 0.05, (s) => {
      const n = noise();
      const bright = n - last; // subtracting neighbours keeps only the high frequencies
      last = n;
      return 0.3 * bright * Math.exp(-s * 70);
    });
    // Bass note between beats.
    const freq = BASS_NOTES[variant % 2][Math.floor(bar / 4) % 4];
    add(t + beat / 2, beat * 0.45, (s) => {
      const fade = Math.min(1, s / 0.005) * Math.min(1, (beat * 0.45 - s) / 0.02);
      return 0.35 * Math.sin(2 * Math.PI * freq * s) * fade;
    });
    // Crash at the start of every 8-bar phrase.
    if (beatInBar === 0 && bar % 8 === 0) {
      let prev = 0;
      add(t, 1.6, (s) => {
        const n = noise();
        const bright = n - prev;
        prev = n;
        return 0.22 * bright * Math.exp(-s * 2.2);
      });
    }
  }

  // Turn the volume down if anything got too loud (so nothing distorts).
  let peak = 0;
  for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(out[i]));
  if (peak > 0.8) for (let i = 0; i < length; i++) out[i] *= 0.8 / peak;

  const buffer = new AudioBuffer({ length, sampleRate, numberOfChannels: 2 });
  buffer.copyToChannel(out, 0);
  buffer.copyToChannel(out, 1);
  return buffer;
}

// The two practice beats offered on the decks.
export const PRACTICE_BEATS = [
  { name: 'Practice beat A (made by the app)', bpm: 124, variant: 0 },
  { name: 'Practice beat B (made by the app)', bpm: 120, variant: 1 },
];
