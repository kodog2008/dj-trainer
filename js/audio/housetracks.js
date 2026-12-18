// housetracks.js
// The built-in practice tracks: full house tracks the app makes in code, in the browser.
// No downloads and no samples: every sound is built from simple maths (sine and saw
// waves, random noise, and filters), so the tracks are original and free to use.
//
// Why they exist: most beginners mix Spotify songs inside rekordbox, and this app can't
// play Spotify (its rules ban mixing, and its audio is locked). So the app makes its own.
//
// Built to TEACH:
//   - Real house structure, so you learn phrasing: a drums-only intro to mix over, the
//     main groove, a breakdown with no kick, the drop, and a drums-only outro to mix out of.
//     Every section starts on an 8-bar phrase, and the app knows exactly where.
//   - Each part sits in one EQ band, so turning a knob down obviously removes it:
//       LOW = kick and bass line,  MID = chords, stabs and melodies,  HI = hats, claps, cymbals.
//   - The beat grid comes from the track itself: bar 1 starts at exactly BAR1 seconds,
//     and every beat is placed on the exact sample, so no BPM detection is needed.
//
// How a track is made:
//   1. A track is a list of sections (Intro, Groove, Breakdown, Drop, Outro), and each
//      section says which LAYERS play (kick, clap, hats, bass, chords...).
//   2. Each layer has a pattern of 16 steps per bar (one step = a 16th note), like a drum machine.
//   3. Each note is drawn once into a short piece of sound, then copied into the track
//      wherever the pattern says. Copying is fast, so a whole track takes well under a second.

import { randomGenerator } from './testbeats.js';

export const BAR1 = 0.1; // seconds of silence before bar 1, so the first kick isn't cut off
const TAIL = 2; // seconds after the last bar, so the final hit can ring out

// ---------- The four tracks ----------
// Keys are on the Camelot wheel: neighbours (8A next to 7A and 9A, and 8A with 8B) mix well.
// Chord progressions change every 2 bars, so the 4 chords take 8 bars: one phrase.
// Chord notes are semitones above the key's root note; bass = the chord's root note.

export const PRACTICE_TRACKS = [
  {
    id: 'night-shift',
    name: 'Night Shift',
    bpm: 122,
    key: '8A',
    keyName: 'A minor',
    root: 57, // A (MIDI note number)
    seed: 11,
    swing: 0.55, // 0.5 = straight 16ths, higher = a lazier, swung groove
    style: 'Deep: warm chord stabs, rolling bass',
    chords: [
      { bass: 0, notes: [0, 3, 7, 10, 14] }, // Am9
      { bass: -4, notes: [-4, 0, 3, 7] }, // Fmaj7
      { bass: 5, notes: [5, 8, 12, 15] }, // Dm7
      { bass: 7, notes: [7, 10, 14, 17] }, // Em7
    ],
    kick: { pitch: 48, decay: 7 },
    patterns: {
      hat: 'x.x.x.x.x.x.x.x.', // closed hat on every 8th note
      bass: [[2, 2, 0], [6, 1, 0], [7, 1, 12], [10, 2, 0], [14, 2, 7]], // [step, length, semitones]
      chords: [[3, 2], [10, 3]], // [step, length]
      lead: [[0, 2, 12], [3, 2, 15], [6, 2, 19], [10, 4, 17]],
      perc: 'x.....x...x.....', // rim shot
    },
    chordSound: 'stab',
    sections: [
      { name: 'Intro', bars: 32, layers: ['kick', 'hat', 'clap'], later: { at: 16, layers: ['openHat', 'perc'] } },
      { name: 'Groove', bars: 16, layers: ['kick', 'hat', 'clap', 'openHat', 'perc', 'bass', 'chords'] },
      { name: 'Breakdown', bars: 16, layers: ['pad', 'hat', 'riser'] },
      { name: 'Drop', bars: 32, layers: ['kick', 'hat', 'clap', 'openHat', 'perc', 'bass', 'chords'], later: { at: 16, layers: ['lead'] } },
      { name: 'Outro', bars: 16, layers: ['kick', 'hat', 'clap', 'openHat'], later: { at: 8, layers: [], remove: ['clap'] } },
    ],
  },
  {
    id: 'copper-lines',
    name: 'Copper Lines',
    bpm: 124,
    key: '9A',
    keyName: 'E minor',
    root: 64, // E
    seed: 22,
    swing: 0.56,
    style: 'Bouncy: offbeat organ stabs, jumping bass',
    chords: [
      { bass: 0, notes: [0, 3, 7, 10] }, // Em7
      { bass: -4, notes: [-4, 0, 3, 7] }, // Cmaj7
      { bass: -2, notes: [-2, 2, 5, 9] }, // D6
      { bass: -5, notes: [-5, -2, 2, 5] }, // Bm7
    ],
    kick: { pitch: 50, decay: 8 },
    patterns: {
      hat: 'xxxxxxxxxxxxxxxx', // 16ths, accented on the offbeat
      bass: [[2, 1, 0], [3, 1, 12], [6, 2, 0], [10, 1, 0], [11, 1, 12], [14, 2, 0]],
      chords: [[2, 1], [6, 1], [10, 1], [13, 2]],
      lead: [[0, 1, 24], [2, 1, 19], [4, 1, 22], [6, 1, 19], [8, 1, 24], [10, 1, 19], [12, 1, 26], [14, 1, 22]],
      perc: '...x......x..x..', // conga
    },
    chordSound: 'organ',
    sections: [
      { name: 'Intro', bars: 16, layers: ['kick', 'hat', 'clap', 'openHat'], later: { at: 8, layers: ['perc'] } },
      { name: 'Groove', bars: 32, layers: ['kick', 'hat', 'clap', 'openHat', 'perc', 'bass'], later: { at: 8, layers: ['chords'] } },
      { name: 'Breakdown', bars: 16, layers: ['pad', 'perc', 'riser'] },
      { name: 'Drop', bars: 32, layers: ['kick', 'hat', 'clap', 'openHat', 'perc', 'bass', 'chords'], later: { at: 16, layers: ['lead'] } },
      { name: 'Outro', bars: 16, layers: ['kick', 'hat', 'clap', 'openHat', 'perc'], later: { at: 8, layers: [], remove: ['perc', 'openHat'] } },
    ],
  },
  {
    id: 'low-tide',
    name: 'Low Tide',
    bpm: 126,
    key: '7A',
    keyName: 'D minor',
    root: 62, // D
    seed: 33,
    swing: 0.5,
    style: 'Driving: busy bass, short stabs, shaker',
    chords: [
      { bass: 0, notes: [0, 3, 7, 10] }, // Dm7
      { bass: 5, notes: [5, 8, 12, 15] }, // Gm7
      { bass: -4, notes: [-4, 0, 3, 7] }, // Bbmaj7
      { bass: 7, notes: [7, 10, 14, 17] }, // Am7
    ],
    kick: { pitch: 46, decay: 6 },
    patterns: {
      hat: '..x...x...x...x.', // closed hat between the kicks (the open hat takes the offbeat later)
      bass: [[1, 1, 0], [2, 1, 0], [3, 1, 12], [5, 1, 0], [6, 1, 0], [7, 1, 10], [9, 1, 0], [10, 1, 0], [11, 1, 12], [13, 1, 0], [14, 1, 7], [15, 1, 0]],
      chords: [[3, 1], [11, 1], [14, 1]],
      lead: [[0, 3, 12], [4, 3, 10], [8, 2, 7], [12, 4, 15]],
      perc: 'x.x.x.x.x.x.x.x.', // shaker
    },
    chordSound: 'stab',
    sections: [
      { name: 'Intro', bars: 16, layers: ['kick', 'hat', 'perc'], later: { at: 8, layers: ['clap'] } },
      { name: 'Groove', bars: 32, layers: ['kick', 'hat', 'clap', 'perc', 'bass', 'openHat'], later: { at: 16, layers: ['chords'] } },
      { name: 'Breakdown', bars: 16, layers: ['pad', 'perc', 'riser'] },
      { name: 'Drop', bars: 32, layers: ['kick', 'hat', 'clap', 'perc', 'bass', 'openHat', 'chords', 'lead'], later: { at: 16, layers: ['ride'] } },
      { name: 'Outro', bars: 16, layers: ['kick', 'hat', 'clap', 'perc', 'openHat'], later: { at: 8, layers: [], remove: ['openHat', 'clap'] } },
    ],
  },
  {
    id: 'open-window',
    name: 'Open Window',
    bpm: 128,
    key: '8B',
    keyName: 'C major',
    root: 60, // C
    seed: 44,
    swing: 0.52,
    style: 'Bright: piano chords, ride cymbal',
    chords: [
      { bass: 0, notes: [0, 4, 7, 14] }, // Cadd9
      { bass: -3, notes: [-3, 0, 4, 7] }, // Am7
      { bass: 5, notes: [5, 9, 12, 16] }, // Fmaj7
      { bass: 7, notes: [7, 11, 14, 17] }, // G7
    ],
    kick: { pitch: 52, decay: 8 },
    patterns: {
      hat: 'x.x.x.x.x.x.x.x.',
      bass: [[2, 2, 0], [6, 2, 0], [10, 2, 0], [13, 1, 12], [14, 2, 0]],
      chords: [[0, 3], [3, 3], [6, 2], [10, 2], [12, 3]], // piano-house rhythm
      lead: [[0, 2, 24], [2, 2, 19], [4, 2, 16], [6, 2, 19], [8, 2, 24], [10, 2, 26], [12, 4, 19]],
      perc: '....x.......x..x', // rim shot
    },
    chordSound: 'piano',
    sections: [
      { name: 'Intro', bars: 32, layers: ['kick', 'hat', 'clap'], later: { at: 16, layers: ['openHat', 'ride'] } },
      { name: 'Groove', bars: 32, layers: ['kick', 'hat', 'clap', 'openHat', 'bass', 'chords'], later: { at: 16, layers: ['perc'] } },
      { name: 'Breakdown', bars: 16, layers: ['pad', 'riser'] },
      { name: 'Drop', bars: 32, layers: ['kick', 'hat', 'clap', 'openHat', 'bass', 'chords', 'ride', 'lead'] },
      { name: 'Outro', bars: 16, layers: ['kick', 'hat', 'clap', 'openHat', 'ride'], later: { at: 8, layers: [], remove: ['ride', 'clap'] } },
    ],
  },
];

// Which layers belong to which EQ band (the tests use this to check each band separately).
export const BANDS = {
  kick: ['kick'],
  bass: ['bass'],
  music: ['chords', 'pad', 'lead'], // the mids (perc is also mid, but it's a drum)
  highs: ['hat', 'openHat', 'clap', 'ride', 'crash', 'riser', 'fill'],
};

// Where each section starts (in bars, counted from 0) and how long the whole track is.
export function trackLayout(track) {
  let bar = 0;
  const sections = track.sections.map((s) => {
    const out = { name: s.name, startBar: bar, bars: s.bars };
    bar += s.bars;
    return out;
  });
  return { sections, bars: bar, beat: 60 / track.bpm, seconds: BAR1 + (bar * 4 * 60) / track.bpm + TAIL };
}

// Which layers play in a given bar (0 = bar 1).
function layersInBar(track, bar) {
  let start = 0;
  for (const s of track.sections) {
    if (bar < start + s.bars) {
      const inSection = bar - start;
      const layers = new Set(s.layers);
      if (s.later && inSection >= s.later.at) {
        for (const l of s.later.layers) layers.add(l);
        for (const l of s.later.remove || []) layers.delete(l);
      }
      return { section: s, inSection, layers };
    }
    start += s.bars;
  }
  return null;
}

/**
 * Make a practice track and return it as an AudioBuffer, plus its beat grid and sections.
 * `only` (for the tests) = a list of layers to include; leave it out for the full track.
 */
export function makePracticeTrack(track, { sampleRate = 44100, only = null } = {}) {
  const { sections, bars, beat, seconds } = trackLayout(track);
  const length = Math.ceil(seconds * sampleRate);
  const buffer = new AudioBuffer({ length, sampleRate, numberOfChannels: 2 });
  const L = buffer.getChannelData(0); // we draw straight into the buffer (no copy needed)
  const R = buffer.getChannelData(1);
  const random = randomGenerator(track.seed);
  const sr = sampleRate;
  const step = beat / 4; // one 16th note, in seconds
  const wanted = (layer) => !only || only.includes(layer);

  // When a 16th-note step happens. Odd steps are pushed later by the swing.
  const stepTime = (bar, s) => BAR1 + bar * 4 * beat + s * step + (s % 2 ? (track.swing - 0.5) * 2 * step : 0);

  // "Sidechain": the bass and chords duck for a moment on every kick, which gives house its
  // pumping feel and keeps the kick clear. Only in bars where the kick plays.
  const kickBars = new Uint8Array(bars);
  for (let b = 0; b < bars; b++) kickBars[b] = layersInBar(track, b).layers.has('kick') ? 1 : 0;
  const beatSamples = beat * sr;
  const bar1Sample = BAR1 * sr;
  function duck(i) {
    const sinceBar1 = i - bar1Sample;
    if (sinceBar1 < 0) return 1;
    const beatNumber = Math.floor(sinceBar1 / beatSamples);
    if (!kickBars[Math.floor(beatNumber / 4)]) return 1;
    return duckCurve[Math.floor(sinceBar1 - beatNumber * beatSamples)] ?? 1;
  }
  // The duck's shape for one beat, worked out once: down 60% right after the kick,
  // back up over about a quarter of a second.
  const duckCurve = new Float32Array(Math.ceil(beatSamples) + 1);
  for (let i = 0; i < duckCurve.length; i++) {
    const since = i / sr; // seconds since the kick
    duckCurve[i] = 1 - 0.6 * Math.exp(-since / 0.07) * Math.min(1, since / 0.004);
  }

  // Copy a sound into the track at time t (seconds), with a left/right volume.
  // A sound is one Float32Array (the same in both ears) or a pair [left, right].
  function place(t, sound, gainL, gainR = gainL, ducked = false) {
    const start = Math.round(t * sr);
    const left = sound.left || sound;
    const right = sound.right || sound;
    const n = Math.min(left.length, length - start);
    if (ducked) {
      for (let i = 0; i < n; i++) {
        const d = duck(start + i);
        L[start + i] += left[i] * gainL * d;
        R[start + i] += right[i] * gainR * d;
      }
    } else {
      for (let i = 0; i < n; i++) {
        L[start + i] += left[i] * gainL;
        R[start + i] += right[i] * gainR;
      }
    }
  }

  // ---------- The sounds, each made once ----------
  const sounds = makeDrumSounds(track, sr, random);
  const noteCache = new Map();
  const cached = (key, make) => {
    if (!noteCache.has(key)) noteCache.set(key, make());
    return noteCache.get(key);
  };
  const chordAt = (bar) => track.chords[Math.floor(bar / 2) % track.chords.length];
  const bassMidi = (semis) => 33 + ((((track.root + semis - 33) % 12) + 12) % 12); // A1..G#2 (55 to 104 Hz)

  // ---------- Bar by bar ----------
  for (let bar = 0; bar < bars; bar++) {
    const { section, inSection, layers } = layersInBar(track, bar);
    const has = (l) => layers.has(l) && wanted(l);
    const lastBarOf8 = inSection % 8 === 7;
    const lastBarOf16 = inSection % 16 === 15;
    const nextIsNewSection = inSection === section.bars - 1;
    // A fill at the end of a 16-bar phrase (in the main parts): the kick drops out on beat 4.
    const kickFill = lastBarOf16 && (section.name === 'Groove' || section.name === 'Drop') && !nextIsNewSection;
    const chord = chordAt(bar);

    for (let s = 0; s < 16; s++) {
      const t = stepTime(bar, s);
      const vel = 0.85 + 0.15 * (random() + 0.5); // small changes in loudness, like a real drummer

      if (has('kick') && s % 4 === 0 && !(kickFill && s >= 12)) place(t, sounds.kick, 0.95);
      if (has('clap') && (s === 4 || s === 12)) place(t, sounds.clap, 0.5, 0.46);
      if (has('hat') && track.patterns.hat[s] === 'x') {
        const accent = s % 4 === 2 ? 1 : 0.55; // the offbeat is loudest
        place(t, sounds.hat, 0.2 * accent * vel, 0.24 * accent * vel);
      }
      if (has('openHat') && s % 4 === 2) place(t, sounds.openHat, 0.2 * vel, 0.17 * vel);
      if (has('ride') && s % 4 === 0) place(t, sounds.ride, 0.07 * vel, 0.1 * vel);
      if (has('perc') && track.patterns.perc[s] === 'x') {
        const p = sounds.perc;
        place(t, p.sound, p.gain * vel * (s % 4 === 0 ? 1 : 0.8), p.gain * vel * 0.75);
      }

      // Fills in the highs: clap 16ths over the last beat of every 8th bar.
      if (wanted('fill') && lastBarOf8 && s >= 12 && (layers.has('clap') || layers.has('riser'))) {
        place(t, sounds.clap, 0.18 + 0.06 * (s - 12), 0.18 + 0.06 * (s - 12));
      }
    }

    // A crash at the start of every 16 bars (and every section), so you can HEAR phrases begin.
    if (wanted('crash') && inSection % 16 === 0 && bar > 0) place(stepTime(bar, 0), sounds.crash, 0.32, 0.32);

    // Bass line.
    if (has('bass')) {
      for (const [s, len, semis] of track.patterns.bass) {
        const midi = bassMidi(chord.bass) + (semis >= 12 ? 12 : 0) + (semis % 12);
        const note = cached(`bass${midi}:${len}`, () => bassNote(midi, len * step, sr));
        place(stepTime(bar, s), note, 0.55, 0.55, true);
      }
    }

    // Chords: short stabs, with two softer echoes (a "delay" effect) bouncing left and right.
    if (has('chords')) {
      for (const [s, len] of track.patterns.chords) {
        const notes = chord.notes.map((n) => voice(track.root + n));
        const sound = cached(`chord${notes}:${len}`, () => chordNote(track.chordSound, notes, len * step, sr));
        const t = stepTime(bar, s);
        const g = track.chordSound === 'piano' ? 0.2 : 0.17;
        place(t, sound, g, g, true);
        place(t + 3 * step, sound, g * 0.35, g * 0.15, true); // echo 1 (left)
        place(t + 6 * step, sound, g * 0.08, g * 0.18, true); // echo 2 (right)
      }
    }

    // Lead melody (the "new sound" in the second half of the drop).
    if (has('lead')) {
      for (const [s, len, semis] of track.patterns.lead) {
        const midi = track.root + chord.bass + semis - 12;
        const note = cached(`lead${midi}:${len}`, () => leadNote(midi, len * step, sr));
        const t = stepTime(bar, s);
        place(t, note, 0.08, 0.11, true);
        place(t + 3 * step, note, 0.045, 0.02, true);
      }
    }

    // Pad (breakdown): long chords that slowly open up, like a filter being turned.
    if (has('pad') && bar % 2 === 0) {
      const notes = chord.notes.map((n) => voice(track.root + n));
      const open = inSection / section.bars; // 0 at the start of the breakdown, 1 at the end
      place(stepTime(bar, 0), padChord(notes, 2 * 4 * beat, 700 + 2600 * open, sr), 0.16, 0.16);
    }

    // Riser (last 8 bars of the breakdown): noise that rises in pitch and volume.
    if (has('riser') && inSection === section.bars - 8) place(stepTime(bar, 0), riser(8 * 4 * beat, sr, random), 0.22, 0.22);
  }

  // ---------- Finish: soft limiting, so it's loud and punchy but never distorts ----------
  let peak = 0;
  for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  if (peak > 0 && !only) {
    const drive = 1.3 / peak; // push the loudest point to "1.3", then round it off smoothly
    const norm = 0.92 / Math.tanh(1.3);
    for (let i = 0; i < length; i++) {
      L[i] = Math.tanh(L[i] * drive) * norm;
      R[i] = Math.tanh(R[i] * drive) * norm;
    }
  }

  return {
    buffer,
    bpm: track.bpm,
    bar1: BAR1,
    // Sections with their start time, for the waveform labels and the tests.
    sections: sections.map((s) => ({ ...s, time: BAR1 + s.startBar * 4 * beat })),
  };
}

// Put a chord note between G4 and F#5 (392 to 740 Hz), the middle of the MID knob's range.
function voice(midi) {
  while (midi < 67) midi += 12;
  while (midi >= 79) midi -= 12;
  return midi;
}

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// ---------- Filters ----------
// A "biquad" filter (the same kind as the mixer's EQ, from the Audio EQ Cookbook).
// lowpass keeps sounds below `freq`, highpass keeps sounds above, bandpass keeps around it.
function biquad(type, freq, q, sr) {
  const w = (2 * Math.PI * Math.min(freq, sr * 0.45)) / sr;
  const alpha = Math.sin(w) / (2 * q);
  const cos = Math.cos(w);
  let b0, b1, b2;
  if (type === 'lowpass') [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
  else if (type === 'highpass') [b0, b1, b2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
  else [b0, b1, b2] = [alpha, 0, -alpha]; // bandpass
  const a0 = 1 + alpha, a1 = -2 * cos, a2 = 1 - alpha;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => {
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
}
function filter(samples, type, freq, q, sr) {
  const f = biquad(type, freq, q, sr);
  for (let i = 0; i < samples.length; i++) samples[i] = f(samples[i]);
  return samples;
}

// ---------- Drums ----------
function makeDrumSounds(track, sr, random) {
  const make = (seconds, fn) => {
    const out = new Float32Array(Math.round(seconds * sr));
    for (let i = 0; i < out.length; i++) out[i] = fn(i / sr);
    return out;
  };
  // Kick: a sine wave whose pitch falls fast (the "punch"), then a low boom.
  let phase = 0;
  const { pitch, decay } = track.kick;
  const kick = make(0.45, (t) => {
    phase += (2 * Math.PI * (pitch + 120 * Math.exp(-t * 32))) / sr;
    const body = Math.sin(phase) * Math.exp(-t * decay) * Math.min(1, t / 0.0005);
    return Math.tanh(1.8 * body) / Math.tanh(1.8); // a little saturation makes it punchier
  });
  // A short click at the start so the kick cuts through (it's tiny, so LOW still removes the kick).
  const click = filter(make(0.004, () => random()), 'bandpass', 3000, 1, sr);
  for (let i = 0; i < click.length; i++) kick[i] += click[i] * 0.25 * (1 - i / click.length);

  // Clap: three quick bursts of noise, then a short tail, all above 1.5 kHz (the HI knob's range).
  const clapRaw = make(0.25, (t) => {
    const bursts = [0, 0.009, 0.018].reduce((sum, at) => sum + (t >= at ? Math.exp(-(t - at) * 300) : 0), 0);
    return random() * 2 * (t < 0.03 ? bursts : 0) + random() * 1.2 * Math.exp(-t * 18) * (t >= 0.018 ? 1 : 0);
  });
  const clap = filter(filter(clapRaw, 'bandpass', 2600, 0.8, sr), 'highpass', 1600, 0.7, sr);

  // Hats and cymbals: noise with only the high frequencies kept.
  const hat = filter(make(0.06, (t) => random() * 2 * Math.exp(-t * 70)), 'highpass', 7500, 0.7, sr);
  const openHat = filter(make(0.3, (t) => random() * 2 * Math.exp(-t * 14) * Math.min(1, t / 0.002)), 'highpass', 7000, 0.7, sr);
  // Ride: a metallic ring (a few high, out-of-tune square waves) plus noise.
  const ride = filter(make(0.8, (t) => {
    let metal = 0;
    for (const f of [3150, 4230, 5370, 6890]) metal += Math.sign(Math.sin(2 * Math.PI * f * t));
    return (metal * 0.25 + random()) * Math.exp(-t * 5);
  }), 'highpass', 5000, 0.7, sr);
  // Crash: long noise, different in each ear so it sounds wide.
  const crashL = filter(make(2.4, (t) => random() * 2 * Math.exp(-t * 2)), 'highpass', 5000, 0.7, sr);
  const crashR = filter(make(2.4, (t) => random() * 2 * Math.exp(-t * 2)), 'highpass', 5000, 0.7, sr);

  // Percussion: a different sound for each track.
  let perc;
  if (track.id === 'copper-lines') {
    // Conga: a pitched drum that drops slightly in pitch.
    let p = 0;
    perc = { gain: 0.3, sound: make(0.2, (t) => { p += (2 * Math.PI * (380 + 80 * Math.exp(-t * 40))) / sr; return Math.sin(p) * Math.exp(-t * 22); }) };
  } else if (track.id === 'low-tide') {
    // Shaker: soft noise with a gentle attack.
    perc = { gain: 0.16, sound: filter(make(0.08, (t) => random() * 2 * Math.min(1, t / 0.012) * Math.exp(-t * 45)), 'bandpass', 6500, 1.2, sr) };
  } else {
    // Rim shot: a short knock with a bright crack.
    perc = { gain: 0.22, sound: filter(make(0.06, (t) => (Math.sin(2 * Math.PI * 1700 * t) + random()) * Math.exp(-t * 90)), 'bandpass', 1900, 1.5, sr) };
  }
  return { kick, clap, hat, openHat, ride, crash: { left: crashL, right: crashR }, perc };
}

// ---------- Bass, chords, lead, pad ----------
// A smooth start and end for every note, so notes never click.
function envelope(i, n, sr, attack = 0.004, release = 0.012) {
  return Math.min(1, i / (attack * sr)) * Math.min(1, (n - i) / (release * sr));
}

// Bass: a sine wave (the deep part) plus a saw wave (the growl) that is filtered so
// almost nothing is left above 300 Hz. That keeps the whole bass line under the LOW knob.
function bassNote(midi, seconds, sr) {
  const f = hz(midi);
  const n = Math.round(seconds * sr * 0.92);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    ph = (ph + f / sr) % 1;
    const saw = 2 * ph - 1;
    out[i] = (Math.sin(2 * Math.PI * ph) * 0.8 + saw * 0.45) * envelope(i, n, sr, 0.003, 0.015) * (0.75 + 0.25 * Math.exp(-i / sr / 0.12));
  }
  filter(out, 'lowpass', 260, 0.9, sr);
  return filter(out, 'lowpass', 300, 0.6, sr);
}

// A chord. 'stab' = bright detuned saws (a classic house stab), 'organ' = a few pure
// harmonics (an organ), 'piano' = harmonics that fade quickly (a simple electric piano).
// Kept between ~450 Hz and ~3 kHz, the MID knob's range.
function chordNote(sound, notes, seconds, sr) {
  const length = sound === 'piano' ? seconds + 0.35 : seconds; // a piano rings on a little
  const n = Math.round(length * sr);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  for (const midi of notes) {
    const f = hz(midi);
    const detune = 2 ** (7 / 1200); // 7 cents: two saws slightly apart sound wide and rich
    let a = (midi * 0.37) % 1, b = (midi * 0.61) % 1; // start each wave at a different point
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let l, r;
      if (sound === 'stab') {
        a = (a + (f * detune) / sr) % 1;
        b = (b + f / detune / sr) % 1;
        l = 2 * a - 1;
        r = 2 * b - 1;
      } else {
        let v = 0;
        const harmonics = sound === 'organ' ? [1, 0.5, 0.35, 0.2] : [1, 0.35, 0.18, 0.08, 0.05];
        harmonics.forEach((amp, h) => {
          const fade = sound === 'piano' ? Math.exp(-t * (2 + 3 * h)) : 1;
          v += amp * fade * Math.sin(2 * Math.PI * f * (h + 1) * t);
        });
        l = r = v;
      }
      const env = sound === 'piano' ? envelope(i, n, sr, 0.002, 0.05) : envelope(i, n, sr, 0.003, 0.03);
      left[i] += (l * env) / notes.length;
      right[i] += (r * env) / notes.length;
    }
  }
  const cutoff = sound === 'stab' ? 2400 : 3000;
  for (const ch of [left, right]) {
    filter(ch, 'lowpass', cutoff, 0.9, sr);
    filter(ch, 'highpass', 450, 0.7, sr);
  }
  return { left, right };
}

// Lead: a soft square-ish pluck that fades fast.
function leadNote(midi, seconds, sr) {
  const f = hz(midi);
  const n = Math.round((seconds + 0.1) * sr);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const v = Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(2 * Math.PI * 3 * f * t) + 0.12 * Math.sin(2 * Math.PI * 5 * f * t);
    out[i] = v * Math.exp(-t * 9) * envelope(i, n, sr, 0.002, 0.04);
  }
  return filter(out, 'highpass', 450, 0.7, sr);
}

// Pad: long, soft chord (slow fade in and out), filtered to `cutoff` Hz.
function padChord(notes, seconds, cutoff, sr) {
  const n = Math.round(seconds * sr);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  for (const midi of notes) {
    const f = hz(midi);
    let a = (midi * 0.37) % 1, b = (midi * 0.61) % 1;
    for (let i = 0; i < n; i++) {
      a = (a + (f * 1.004) / sr) % 1;
      b = (b + (f / 1.004) / sr) % 1;
      const env = envelope(i, n, sr, 0.4, 0.4) / notes.length;
      left[i] += (2 * a - 1) * env;
      right[i] += (2 * b - 1) * env;
    }
  }
  for (const ch of [left, right]) {
    filter(ch, 'lowpass', cutoff, 0.8, sr);
    filter(ch, 'highpass', 450, 0.7, sr);
  }
  return { left, right };
}

// Riser: noise whose pitch climbs and gets louder over `seconds`, building up to the drop.
function riser(seconds, sr, random) {
  const n = Math.round(seconds * sr);
  const out = new Float32Array(n);
  // A "state variable" filter: unlike the biquad, its frequency can change smoothly
  // on every sample. `low` and `band` are its memory.
  let low = 0, band = 0;
  for (let i = 0; i < n; i++) {
    const p = i / n; // 0 to 1 through the riser
    const g = 2 * Math.sin((Math.PI * 2000 * 2 ** (2.2 * p)) / sr); // 2 kHz rising to ~9 kHz
    const high = random() * 2 - low - 0.5 * band;
    band += g * high;
    low += g * band;
    out[i] = band * p * p;
  }
  return filter(out, 'highpass', 2000, 0.7, sr);
}
