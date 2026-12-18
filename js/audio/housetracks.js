// housetracks.js
// The built-in practice tracks: four house tracks the app makes in code, in the browser,
// each in a different style of house (deep, disco, tech and piano house).
// No downloads and no samples: every sound is built from simple maths (sine and saw
// waves, random noise, filters, a plucked-string trick), so the tracks are original and free to use.
//
// Why they exist: most beginners mix Spotify songs inside rekordbox, and this app can't
// play Spotify (its rules ban mixing, and its audio is locked). So the app makes its own.
//
// Built to TEACH:
//   - Real house structure, so you learn phrasing: a drums-only intro to mix over, the
//     main groove, a breakdown with no kick, the drop, and a drums-only outro to mix out of.
//     Every section starts on an 8-bar phrase, and the app knows exactly where.
//   - Each part sits in one EQ band, so turning a knob down obviously removes it:
//       LOW = kick and bass line,  MID = chords and melodies,  HI = hats, claps, cymbals.
//   - The beat grid comes from the track itself: bar 1 starts at exactly BAR1 seconds,
//     and every beat is placed on the exact sample, so no BPM detection is needed.
//
// How a track is made:
//   1. A track is a list of sections (Intro, Groove, Breakdown, Drop, Outro), and each
//      section says which LAYERS play (kick, clap, hats, bass, chords...).
//   2. Each layer has a pattern of 16 steps per bar (one step = a 16th note), like a drum machine.
//   3. Each track has its own SOUNDS (its "kit"): its own kick, bass, chord instrument and so on.
//      That, plus its own patterns, swing and arrangement, is what makes it a different style.
//   4. Each note is drawn once into a short piece of sound, then copied into the track
//      wherever the pattern says. Copying is fast, so a whole track takes about a second.

import { randomGenerator } from './testbeats.js';

export const BAR1 = 0.1; // seconds of silence before bar 1, so the first kick isn't cut off
const TAIL = 2; // seconds after the last bar, so the final hit can ring out

// ---------- The four tracks ----------
// Keys are on the Camelot wheel: neighbours (8A next to 7A and 9A, and 8A with 8B) mix well.
// Chord progressions change every 2 bars. Chord notes are semitones above the key's root note.
// Patterns: one character per 16th step. 'x' = hit, 'o' = soft hit, 'h' = high drum, '.' = rest.
// Bass and melody patterns are lists of [step, length in steps, semitones above the chord's root].

export const PRACTICE_TRACKS = [
  {
    id: 'night-shift',
    name: 'Night Shift',
    style: 'Deep house',
    about: 'Soft kick, lazy swing, electric piano chords with long echoes, a smooth sub bass and a breathy flute.',
    bpm: 122,
    key: '8A',
    keyName: 'A minor',
    root: 57, // A (MIDI note number)
    seed: 11,
    swing: 0.58, // 0.5 = straight 16ths; higher = a lazier, swung groove
    pump: 0.3, // how much the bass and chords duck on each kick (the "sidechain")
    chords: [
      { bass: 0, notes: [0, 3, 7, 10, 14] }, // Am9
      { bass: -4, notes: [-4, 0, 3, 7] }, // Fmaj7
      { bass: 5, notes: [5, 8, 12, 15] }, // Dm7
      { bass: 7, notes: [7, 10, 14, 17] }, // Em7
    ],
    kit: {
      kick: { pitch: 46, sweep: 70, decay: 6, drive: 1.2, click: 0.06, length: 0.45 },
      clap: { kind: 'snap', gain: 0.3 },
      hat: { hp: 6000, decay: 55, gain: 0.15 },
      openHat: { hp: 6000, decay: 10, gain: 0.12 },
      perc: { kind: 'rim', gain: 0.2 },
      bass: 'sub',
      chords: 'epiano',
      lead: 'flute',
      pad: 'warm',
      fill: 'rim',
    },
    patterns: {
      hat: 'o.xoo.x.o.xoo.xo',
      openHat: '..............x.',
      perc: '...x..x....x..x.',
      bass: [[0, 6, 0], [7, 3, 12], [11, 2, 7], [14, 2, 10]],
      chords: [[2, 5], [9, 3]],
      chordEcho: [0.4, 0.25, 0.12], // a long echo trail (one repeat every 3 steps)
      lead: [[0, 6, 12], [8, 3, 15], [12, 4, 19]],
    },
    sections: [
      { name: 'Intro', bars: 32, layers: ['kick', 'hat', 'clap'], later: { at: 16, layers: ['perc', 'openHat'] } },
      { name: 'Groove', bars: 16, layers: ['kick', 'hat', 'clap', 'perc', 'openHat', 'bass', 'chords'] },
      { name: 'Breakdown', bars: 16, layers: ['pad', 'perc', 'riser'] },
      { name: 'Drop', bars: 32, layers: ['kick', 'hat', 'clap', 'perc', 'openHat', 'bass', 'chords'], later: { at: 16, layers: ['lead'] } },
      { name: 'Outro', bars: 16, layers: ['kick', 'hat', 'clap', 'perc'], later: { at: 8, layers: [], remove: ['perc'] } },
    ],
  },
  {
    id: 'copper-lines',
    name: 'Copper Lines',
    style: 'Disco house',
    about: 'Octave-jumping disco bass, pumping strings, funky muted guitar, tambourine and congas.',
    bpm: 124,
    key: '9A',
    keyName: 'E minor',
    root: 64, // E
    seed: 22,
    swing: 0.54,
    pump: 0.55,
    chords: [
      { bass: 0, notes: [0, 3, 7, 10] }, // Em7
      { bass: 5, notes: [5, 9, 12, 15] }, // A7
      { bass: -4, notes: [-4, 0, 3, 7] }, // Cmaj7
      { bass: -2, notes: [-2, 2, 5, 9] }, // D6
    ],
    kit: {
      kick: { pitch: 52, sweep: 110, decay: 10, drive: 1.6, click: 0.2, length: 0.35 },
      clap: { kind: 'clap', gain: 0.45 },
      hat: { hp: 8000, decay: 80, gain: 0.12 },
      openHat: { hp: 7000, decay: 9, gain: 0.24 },
      tamb: { gain: 0.11 },
      perc: { kind: 'conga', gain: 0.3 },
      bass: 'octave',
      chords: 'strings',
      lead: 'guitar',
      pad: 'strings',
      fill: 'conga',
    },
    patterns: {
      hat: 'x.x.x.x.x.x.x.x.',
      openHat: '..x...x...x...x.',
      tamb: 'oxoxoxoxoxoxoxox',
      perc: 'x..h..x.h.x..h..',
      bass: [[0, 1, 0], [2, 1, 12], [4, 1, 0], [6, 1, 12], [8, 1, 0], [10, 1, 12], [12, 1, 0], [13, 1, 12], [14, 1, 10]],
      chords: [[0, 7], [8, 7]],
      chordEcho: [],
      lead: [[1, 1], [3, 1], [6, 1], [9, 1], [11, 1], [14, 1]], // guitar chops (the chord's notes)
    },
    sections: [
      { name: 'Intro', bars: 16, layers: ['kick', 'hat', 'clap', 'openHat'], later: { at: 8, layers: ['tamb', 'perc'] } },
      { name: 'Groove', bars: 32, layers: ['kick', 'hat', 'clap', 'openHat', 'tamb', 'perc', 'bass'], later: { at: 8, layers: ['lead'] } },
      { name: 'Breakdown', bars: 16, layers: ['pad', 'perc', 'tamb', 'riser'] },
      { name: 'Drop', bars: 32, layers: ['kick', 'hat', 'clap', 'openHat', 'tamb', 'perc', 'bass', 'chords'], later: { at: 16, layers: ['lead'] } },
      { name: 'Outro', bars: 16, layers: ['kick', 'hat', 'clap', 'openHat', 'tamb', 'perc'], later: { at: 8, layers: [], remove: ['tamb', 'perc'] } },
    ],
  },
  {
    id: 'low-tide',
    name: 'Low Tide',
    style: 'Tech house',
    about: 'Heavy kick, a rolling bass between the kicks, one dark echoing stab, chopped vocal sounds, a shaker.',
    bpm: 126,
    key: '7A',
    keyName: 'D minor',
    root: 62, // D
    seed: 33,
    swing: 0.5,
    pump: 0.7,
    chords: [
      { bass: 0, notes: [0, 3, 7, 10] }, // Dm7
      { bass: 0, notes: [0, 3, 7, 10] },
      { bass: 0, notes: [0, 3, 7, 10] },
      { bass: -2, notes: [-2, 2, 5, 9] }, // C6 (a lift every 8 bars)
    ],
    kit: {
      kick: { pitch: 43, sweep: 150, decay: 4.5, drive: 2.6, click: 0.3, length: 0.46 },
      clap: { kind: 'tight', gain: 0.42 },
      hat: { hp: 9000, decay: 110, gain: 0.16 },
      openHat: { hp: 8000, decay: 16, gain: 0.16 },
      perc: { kind: 'shaker', gain: 0.18 },
      bass: 'rolling',
      chords: 'dub',
      lead: 'vox',
      pad: 'drone',
      fill: 'snare',
    },
    patterns: {
      hat: 'oxoooxoooxoooxoo',
      openHat: '..x...x...x...x.',
      perc: 'xoxoxoxoxoxoxoxo',
      bass: [[1, 1, 0], [2, 1, 0], [3, 1, 0], [5, 1, 0], [6, 1, 12], [7, 1, 0], [9, 1, 0], [10, 1, 0], [11, 1, 0], [13, 1, 0], [14, 1, 10], [15, 1, 12]],
      chords: [[3, 1]],
      chordEcho: [0.55, 0.4, 0.28, 0.18, 0.1], // dub delay: lots of repeats
      lead: [[6, 2, 12, 'a'], [11, 1, 15, 'o'], [14, 2, 12, 'a']],
    },
    sections: [
      { name: 'Intro', bars: 32, layers: ['kick', 'hat', 'perc'], later: { at: 16, layers: ['clap', 'openHat'] } },
      { name: 'Groove', bars: 32, layers: ['kick', 'hat', 'perc', 'clap', 'openHat', 'bass'], later: { at: 8, layers: ['chords'] } },
      { name: 'Breakdown', bars: 16, layers: ['pad', 'hat', 'riser'] },
      { name: 'Drop', bars: 16, layers: ['kick', 'hat', 'perc', 'clap', 'openHat', 'bass', 'chords'], later: { at: 8, layers: ['lead'] } },
      { name: 'Outro', bars: 16, layers: ['kick', 'hat', 'perc', 'clap', 'openHat'], later: { at: 8, layers: [], remove: ['clap', 'openHat'] } },
    ],
  },
  {
    id: 'open-window',
    name: 'Open Window',
    style: 'Piano house',
    about: 'A bright 90s piano riff, organ bass, a big clap, ride cymbal and a piano melody in the drop.',
    bpm: 128,
    key: '8B',
    keyName: 'C major',
    root: 60, // C
    seed: 44,
    swing: 0.52,
    pump: 0.4,
    chords: [
      { bass: 0, notes: [0, 4, 7, 14] }, // Cadd9
      { bass: -3, notes: [-3, 0, 4, 7] }, // Am7
      { bass: 5, notes: [5, 9, 12, 16] }, // Fmaj7
      { bass: 7, notes: [7, 11, 14, 17] }, // G7
    ],
    kit: {
      kick: { pitch: 50, sweep: 120, decay: 8, drive: 1.8, click: 0.18, length: 0.4 },
      clap: { kind: 'big', gain: 0.5 },
      hat: { hp: 7500, decay: 70, gain: 0.14 },
      openHat: { hp: 7000, decay: 14, gain: 0.13 },
      ride: { gain: 0.09 },
      tamb: { gain: 0.09 },
      bass: 'organ',
      chords: 'piano',
      lead: 'pianoLead',
      pad: 'bright',
      fill: 'clap',
    },
    patterns: {
      hat: 'x.x.x.x.x.x.x.x.',
      openHat: '..x...x...x...x.',
      tamb: '....x.......x...',
      ride: 'x...x...x...x...',
      bass: [[0, 2, 0], [3, 1, 0], [6, 2, 12], [10, 2, 0], [13, 1, 12], [14, 2, 7]],
      chords: [[0, 3], [3, 3], [6, 2], [10, 2], [12, 3]],
      chordEcho: [0.18],
      lead: [[0, 2, 24], [2, 2, 19], [4, 2, 16], [6, 2, 19], [8, 2, 24], [10, 2, 26], [12, 4, 19]],
    },
    sections: [
      { name: 'Intro', bars: 32, layers: ['kick', 'hat', 'clap'], later: { at: 16, layers: ['openHat', 'ride'] } },
      { name: 'Groove', bars: 32, layers: ['kick', 'hat', 'clap', 'openHat', 'bass', 'chords'], later: { at: 16, layers: ['tamb', 'ride'] } },
      { name: 'Breakdown', bars: 16, layers: ['pad', 'chords', 'riser'] },
      { name: 'Drop', bars: 32, layers: ['kick', 'hat', 'clap', 'openHat', 'tamb', 'ride', 'bass', 'chords', 'lead'] },
      { name: 'Outro', bars: 16, layers: ['kick', 'hat', 'clap', 'openHat', 'ride'], later: { at: 8, layers: [], remove: ['ride', 'clap'] } },
    ],
  },
];

// Which layers belong to which EQ band (the tests use this to check each band separately).
export const BANDS = {
  kick: ['kick'],
  bass: ['bass'],
  music: ['chords', 'pad', 'lead'], // the mids (perc is also mid, but it's a drum)
  highs: ['hat', 'openHat', 'clap', 'tamb', 'ride', 'crash', 'riser', 'fill'],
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
  const { kit, patterns } = track;

  // When a 16th-note step happens. Odd steps are pushed later by the swing.
  const stepTime = (bar, s) => BAR1 + bar * 4 * beat + s * step + (s % 2 ? (track.swing - 0.5) * 2 * step : 0);

  // "Sidechain": the bass and chords duck for a moment on every kick, which gives house its
  // pumping feel and keeps the kick clear. Only in bars where the kick plays.
  const kickBars = new Uint8Array(bars);
  for (let b = 0; b < bars; b++) kickBars[b] = layersInBar(track, b).layers.has('kick') ? 1 : 0;
  const beatSamples = beat * sr;
  const bar1Sample = BAR1 * sr;
  // The duck's shape for one beat, worked out once: down right after the kick,
  // back up over about a quarter of a second. `pump` sets how deep.
  const duckCurve = new Float32Array(Math.ceil(beatSamples) + 1);
  for (let i = 0; i < duckCurve.length; i++) {
    const since = i / sr; // seconds since the kick
    duckCurve[i] = 1 - track.pump * Math.exp(-since / 0.08) * Math.min(1, since / 0.004);
  }
  function duck(i) {
    const sinceBar1 = i - bar1Sample;
    if (sinceBar1 < 0) return 1;
    const beatNumber = Math.floor(sinceBar1 / beatSamples);
    if (!kickBars[Math.floor(beatNumber / 4)]) return 1;
    return duckCurve[Math.floor(sinceBar1 - beatNumber * beatSamples)] ?? 1;
  }

  // Copy a sound into the track at time t (seconds), with a left/right volume.
  // A sound is one Float32Array (the same in both ears) or a pair {left, right}.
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
  const drums = makeDrumSounds(kit, sr, random);
  const noteCache = new Map();
  const cached = (key, make) => {
    if (!noteCache.has(key)) noteCache.set(key, make());
    return noteCache.get(key);
  };
  const chordAt = (bar) => track.chords[Math.floor(bar / 2) % track.chords.length];
  const bassMidi = (semis) => 33 + ((((track.root + semis - 33) % 12) + 12) % 12); // A1..G#2 (55 to 104 Hz)
  const hit = (pattern, s) => (pattern ? pattern[s] : '.');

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

    // Drums.
    for (let s = 0; s < 16; s++) {
      const t = stepTime(bar, s);
      const vel = 0.85 + 0.15 * (random() + 0.5); // small changes in loudness, like a real drummer
      const level = (c) => (c === 'x' || c === 'h' ? 1 : c === 'o' ? 0.45 : 0);

      if (has('kick') && s % 4 === 0 && !(kickFill && s >= 12)) place(t, drums.kick, 0.95);
      if (has('clap') && (s === 4 || s === 12)) place(t, drums.clap, kit.clap.gain, kit.clap.gain * 0.92);
      if (has('hat') && level(patterns.hat[s])) {
        const g = kit.hat.gain * level(patterns.hat[s]) * vel;
        place(t, drums.hat, g * 0.85, g);
      }
      if (has('openHat') && level(hit(patterns.openHat, s))) place(t, drums.openHat, kit.openHat.gain * vel, kit.openHat.gain * 0.85 * vel);
      if (has('tamb') && level(hit(patterns.tamb, s))) {
        const g = kit.tamb.gain * level(patterns.tamb[s]) * vel;
        place(t, drums.tamb, g, g * 0.7);
      }
      if (has('ride') && level(hit(patterns.ride, s))) place(t, drums.ride, kit.ride.gain * 0.7 * vel, kit.ride.gain * vel);
      if (has('perc') && level(hit(patterns.perc, s))) {
        const sound = patterns.perc[s] === 'h' && drums.percHigh ? drums.percHigh : drums.perc;
        const g = kit.perc.gain * level(patterns.perc[s]) * vel;
        place(t, sound, g, g * 0.75);
      }
      // Fill over the last beat of every 8th bar: each style has its own.
      if (wanted('fill') && lastBarOf8 && s >= 12 && (layers.has('clap') || layers.has('riser') || layers.has('perc'))) {
        const g = 0.5 + 0.15 * (s - 12);
        place(t, drums.fill.sound, drums.fill.gain * g, drums.fill.gain * g);
      }
    }

    // A crash at the start of every 16 bars (and every section), so you can HEAR phrases begin.
    if (wanted('crash') && inSection % 16 === 0 && bar > 0) place(stepTime(bar, 0), drums.crash, 0.28, 0.28);

    // Bass line.
    if (has('bass')) {
      for (const [s, len, semis] of patterns.bass) {
        const midi = bassMidi(chord.bass) + (semis >= 12 ? 12 : 0) + (semis % 12);
        const note = cached(`bass${midi}:${len}`, () => bassNote(kit.bass, midi, len * step, sr));
        place(stepTime(bar, s), note, 0.55, 0.55, true);
      }
    }

    // Chords, with echoes (a "delay" effect) bouncing left and right.
    if (has('chords')) {
      for (const [s, len] of patterns.chords) {
        const notes = chord.notes.map((n) => voice(track.root + n));
        const sound = cached(`chord${notes}:${len}`, () => chordNote(kit.chords, notes, len * step, sr));
        const t = stepTime(bar, s);
        const g = CHORD_GAIN[kit.chords];
        place(t, sound, g, g, true);
        patterns.chordEcho.forEach((e, i) => {
          place(t + 3 * (i + 1) * step, sound, i % 2 ? g * e * 0.4 : g * e, i % 2 ? g * e : g * e * 0.4, true);
        });
      }
    }

    // Melody: the "new sound" partway through a section.
    if (has('lead')) {
      for (const [s, len, semis, vowel] of patterns.lead) {
        const t = stepTime(bar, s);
        if (kit.lead === 'guitar') {
          // Funky muted guitar: the chord's notes, strummed.
          const notes = chord.notes.map((n) => voice(track.root + n));
          const sound = cached(`guitar${notes}`, () => guitarChop(notes, sr, random));
          place(t, sound, 0.16, 0.24, true);
          continue;
        }
        const midi = track.root + chord.bass + semis - 12;
        const note = cached(`lead${midi}:${len}:${vowel}`, () => leadNote(kit.lead, midi, len * step, sr, random, vowel));
        const g = LEAD_GAIN[kit.lead];
        place(t, note, g * 0.8, g, true);
        if (kit.lead !== 'vox') place(t + 3 * step, note, g * 0.35, g * 0.15, true); // one echo
      }
    }

    // Pad (breakdown): long chords that slowly open up, like a filter being turned.
    if (has('pad') && bar % 2 === 0) {
      const notes = kit.pad === 'drone'
        ? [voice(track.root + chord.bass), voice(track.root + chord.bass + 7)] // just a root and a fifth
        : chord.notes.map((n) => voice(track.root + n));
      const open = inSection / section.bars; // 0 at the start of the breakdown, 1 at the end
      place(stepTime(bar, 0), padChord(kit.pad, notes, 2 * 4 * beat, open, sr), 0.17, 0.17);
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

// How loud each instrument sits in the mix.
const CHORD_GAIN = { epiano: 0.26, strings: 0.15, dub: 0.2, piano: 0.21 };
const LEAD_GAIN = { flute: 0.13, vox: 0.16, pianoLead: 0.1 };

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

// A smooth start and end for every note, so notes never click.
function envelope(i, n, sr, attack = 0.004, release = 0.012) {
  return Math.min(1, i / (attack * sr)) * Math.min(1, (n - i) / (release * sr));
}

// Make a sound by working out each sample from the time t (seconds).
function make(seconds, sr, fn) {
  const out = new Float32Array(Math.round(seconds * sr));
  for (let i = 0; i < out.length; i++) out[i] = fn(i / sr, i);
  return out;
}

// ---------- Drums ----------
function makeDrumSounds(kit, sr, random) {
  const noise = () => random() * 2;

  // Kick: a sine wave whose pitch falls fast (the "punch"), then a low boom.
  // Each style tunes it differently: soft and round (deep) to hard and long (tech).
  let phase = 0;
  const k = kit.kick;
  const kick = make(k.length, sr, (t, i) => {
    phase += (2 * Math.PI * (k.pitch + k.sweep * Math.exp(-t * 32))) / sr;
    const fadeOut = Math.min(1, (k.length - t) / 0.02);
    const body = Math.sin(phase) * Math.exp(-t * k.decay) * Math.min(1, t / 0.0005) * fadeOut;
    return Math.tanh(k.drive * body) / Math.tanh(k.drive); // saturation makes it punchier
  });
  // A short click at the start so the kick cuts through (tiny, so LOW still removes the kick).
  const click = filter(make(0.004, sr, () => noise()), 'bandpass', 3000, 1, sr);
  for (let i = 0; i < click.length; i++) kick[i] += click[i] * k.click * (1 - i / click.length);

  // Clap (or snap): kept above ~1.5 kHz, the HI knob's range.
  const claps = {
    // A finger snap: one short, bright burst.
    snap: () => filter(make(0.12, sr, (t) => noise() * Math.exp(-t * 60)), 'bandpass', 3200, 1.2, sr),
    // A classic clap: three quick bursts and a short tail.
    clap: () => clapSound(0.25, 18, sr, noise),
    // A tight clap with a little snare rattle.
    tight: () => clapSound(0.15, 35, sr, noise),
    // A big clap with a long "room" tail.
    big: () => clapSound(0.6, 7, sr, noise),
  };
  const clap = claps[kit.clap.kind]();
  if (kit.clap.kind !== 'snap') filter(clap, 'highpass', 1600, 0.7, sr);

  // Hats and cymbals: noise with only the high frequencies kept.
  const hat = filter(make(0.08, sr, (t) => noise() * Math.exp(-t * kit.hat.decay)), 'highpass', kit.hat.hp, 0.7, sr);
  const openHat = filter(make(0.35, sr, (t) => noise() * Math.exp(-t * kit.openHat.decay) * Math.min(1, t / 0.002)), 'highpass', kit.openHat.hp, 0.7, sr);
  // Ride: a metallic ring (a few high, out-of-tune square waves) plus noise.
  const ride = filter(make(0.9, sr, (t) => {
    let metal = 0;
    for (const f of [3150, 4230, 5370, 6890]) metal += Math.sign(Math.sin(2 * Math.PI * f * t));
    return (metal * 0.25 + noise() * 0.6) * Math.exp(-t * 4.5);
  }), 'highpass', 5000, 0.7, sr);
  // Tambourine: jingles = bursts of very high noise that shimmer.
  const tamb = filter(make(0.14, sr, (t) => noise() * (0.6 + 0.4 * Math.sin(2 * Math.PI * 70 * t)) * Math.exp(-t * 28) * Math.min(1, t / 0.003)), 'highpass', 8000, 1, sr);
  // Crash: long noise, different in each ear so it sounds wide.
  const crashL = filter(make(2.4, sr, (t) => noise() * Math.exp(-t * 2)), 'highpass', 5000, 0.7, sr);
  const crashR = filter(make(2.4, sr, (t) => noise() * Math.exp(-t * 2)), 'highpass', 5000, 0.7, sr);

  // Percussion: a different sound for each style.
  const pitched = (base, drop, decay, seconds) => {
    let p = 0;
    return make(seconds, sr, (t) => {
      p += (2 * Math.PI * (base + drop * Math.exp(-t * 40))) / sr;
      return Math.sin(p) * Math.exp(-t * decay) * Math.min(1, t / 0.001);
    });
  };
  const rim = () => filter(make(0.06, sr, (t) => (Math.sin(2 * Math.PI * 1700 * t) + noise() * 0.5) * Math.exp(-t * 90)), 'bandpass', 1900, 1.5, sr);
  const shaker = () => filter(make(0.08, sr, (t) => noise() * Math.min(1, t / 0.012) * Math.exp(-t * 45)), 'bandpass', 6500, 1.2, sr);
  let perc = null, percHigh = null;
  if (kit.perc?.kind === 'rim') perc = rim();
  if (kit.perc?.kind === 'conga') { perc = pitched(330, 60, 20, 0.22); percHigh = pitched(440, 70, 26, 0.18); }
  if (kit.perc?.kind === 'shaker') perc = shaker();

  // Fills: each style rolls on its own drum.
  const fills = {
    rim: { sound: rim(), gain: 0.16 },
    conga: { sound: pitched(400, 80, 24, 0.18), gain: 0.22 },
    snare: { sound: filter(clapSound(0.12, 40, sr, noise), 'highpass', 1600, 0.7, sr), gain: 0.22 },
    clap: { sound: clap, gain: 0.2 },
  };

  return { kick, clap, hat, openHat, ride, tamb, crash: { left: crashL, right: crashR }, perc, percHigh, fill: fills[kit.fill] };
}

// Three quick bursts of noise (hands hitting at slightly different times), then a tail.
function clapSound(seconds, tailDecay, sr, noise) {
  const out = make(seconds, sr, (t) => {
    const bursts = [0, 0.009, 0.018].reduce((sum, at) => sum + (t >= at ? Math.exp(-(t - at) * 300) : 0), 0);
    return noise() * (t < 0.03 ? bursts : 0) + noise() * 0.6 * Math.exp(-t * tailDecay) * (t >= 0.018 ? 1 : 0);
  });
  return filter(out, 'bandpass', 2600, 0.8, sr);
}

// ---------- Bass ----------
// Every bass is filtered so almost nothing is left above 300 Hz: the whole bass line
// stays under the LOW knob.
function bassNote(kind, midi, seconds, sr) {
  const f = hz(midi);
  const n = Math.round(seconds * sr * (kind === 'sub' ? 0.98 : 0.9));
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    ph = (ph + f / sr) % 1;
    const sine = Math.sin(2 * Math.PI * ph);
    const saw = 2 * ph - 1;
    let v;
    if (kind === 'sub') {
      // Deep house: a smooth, round sine with a hint of warmth, gliding in softly.
      v = (sine + 0.15 * Math.sin(4 * Math.PI * ph)) * envelope(i, n, sr, 0.012, 0.03);
    } else if (kind === 'octave') {
      // Disco: a plucked saw that's bright at the start and fades quickly.
      v = (sine * 0.6 + saw * 0.7 * Math.exp(-t * 12)) * Math.exp(-t * 4) * envelope(i, n, sr, 0.002, 0.012);
    } else if (kind === 'rolling') {
      // Tech house: short, punchy notes with a growl.
      v = (sine * 0.7 + saw * 0.6) * Math.exp(-t * 14) * envelope(i, n, sr, 0.002, 0.01);
    } else {
      // Piano house: an organ bass (a sine plus its first harmonics, like an old M1 organ).
      v = (sine + 0.5 * Math.sin(4 * Math.PI * ph) + 0.25 * Math.sin(6 * Math.PI * ph)) * Math.exp(-t * 5) * envelope(i, n, sr, 0.003, 0.015);
    }
    out[i] = v;
  }
  filter(out, 'lowpass', 260, kind === 'rolling' ? 2 : 0.9, sr);
  return filter(out, 'lowpass', 300, 0.6, sr);
}

// ---------- Chords ----------
// Kept between ~450 Hz and ~3 kHz, the MID knob's range.
function chordNote(kind, notes, seconds, sr) {
  const ring = { epiano: 0.6, strings: 0.25, dub: 0, piano: 0.35 }[kind]; // how long it rings on
  const n = Math.round((seconds + ring) * sr);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const held = seconds * sr; // samples the key is held down
  for (const midi of notes) {
    const f = hz(midi);
    let a = (midi * 0.37) % 1, b = (midi * 0.61) % 1, c = (midi * 0.83) % 1; // start each wave at a different point
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const release = i < held ? 1 : Math.exp(-((i - held) / sr) * 8);
      let l, r;
      if (kind === 'epiano') {
        // Electric piano (FM synthesis): one sine wave wobbles another. The wobble fades,
        // so the note starts bright and turns soft. A slow tremolo moves it between the ears.
        const bell = 2.2 * Math.exp(-t * 7);
        const v = Math.sin(2 * Math.PI * f * t + bell * Math.sin(2 * Math.PI * f * t)) * Math.exp(-t * 1.6);
        const trem = 0.25 * Math.sin(2 * Math.PI * 4.5 * t);
        l = v * (1 + trem);
        r = v * (1 - trem);
      } else if (kind === 'strings') {
        // Strings: three saw waves slightly out of tune with each other (an "ensemble").
        a = (a + (f * 1.005) / sr) % 1;
        b = (b + (f / 1.005) / sr) % 1;
        c = (c + f / sr) % 1;
        l = (2 * a - 1 + (2 * c - 1) * 0.6) * 0.7;
        r = (2 * b - 1 + (2 * c - 1) * 0.6) * 0.7;
      } else if (kind === 'dub') {
        // Dub stab: a dark, short chord of saws.
        a = (a + (f * 1.003) / sr) % 1;
        b = (b + (f / 1.003) / sr) % 1;
        l = (2 * a - 1) * Math.exp(-t * 9);
        r = (2 * b - 1) * Math.exp(-t * 9);
      } else {
        // Piano: a few harmonics that fade at different speeds, plus a tiny hammer knock.
        let v = 0;
        [1, 0.5, 0.3, 0.15, 0.08].forEach((amp, h) => {
          v += amp * Math.exp(-t * (1.5 + 2.5 * h)) * Math.sin(2 * Math.PI * f * (h + 1) * t);
        });
        l = r = v;
      }
      const attack = kind === 'strings' ? 0.05 : 0.002;
      const env = envelope(i, n, sr, attack, 0.03) * release / notes.length;
      left[i] += l * env;
      right[i] += r * env;
    }
  }
  const cutoff = { epiano: 3000, strings: 3200, dub: 1400, piano: 3500 }[kind];
  for (const ch of [left, right]) {
    filter(ch, 'lowpass', cutoff, kind === 'dub' ? 2 : 0.9, sr);
    filter(ch, 'highpass', 450, 0.7, sr);
  }
  return { left, right };
}

// Funky muted guitar: each string is "plucked" with the Karplus-Strong trick (a burst of
// noise that is fed round a short loop and averaged, so it rings at the loop's pitch).
// The strings are strummed a few milliseconds apart, and muted quickly.
function guitarChop(notes, sr, random) {
  const n = Math.round(0.16 * sr);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  notes.forEach((midi, k) => {
    const period = Math.round(sr / hz(midi));
    const loop = new Float32Array(period);
    for (let i = 0; i < period; i++) loop[i] = random() * 2;
    const delay = Math.round(k * 0.006 * sr); // the strum
    let prev = 0;
    for (let i = 0; i < n - delay; i++) {
      const j = i % period;
      const v = loop[j];
      loop[j] = 0.5 * (v + prev) * 0.996; // averaging = the string losing its brightness
      prev = v;
      const out = (v * Math.exp(-(i / sr) * 22)) / notes.length; // the palm mute
      left[i + delay] += out * (1 - k * 0.12);
      right[i + delay] += out * (0.6 + k * 0.12);
    }
  });
  for (const ch of [left, right]) {
    filter(ch, 'highpass', 500, 0.7, sr);
    filter(ch, 'lowpass', 3500, 0.7, sr);
  }
  return { left, right };
}

// ---------- Melodies ----------
function leadNote(kind, midi, seconds, sr, random, vowel = 'a') {
  const f = hz(midi);
  const n = Math.round((seconds + (kind === 'flute' ? 0.15 : 0.1)) * sr);
  const out = new Float32Array(n);
  if (kind === 'vox') {
    // A chopped vocal sound: a buzzy tone shaped by two "formants" (the resonances of
    // a mouth saying "ah" or "oh"). That's what makes it sound like a voice.
    const [f1, f2] = vowel === 'o' ? [550, 900] : [800, 1200];
    const a = biquad('bandpass', f1, 5, sr), b = biquad('bandpass', f2, 6, sr);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      ph = (ph + (f * (1 + 0.006 * Math.sin(2 * Math.PI * 5.5 * t))) / sr) % 1;
      const buzz = 2 * ph - 1;
      out[i] = (a(buzz) + 0.7 * b(buzz)) * 2.2 * envelope(i, n, sr, 0.01, 0.05);
    }
    return filter(out, 'highpass', 450, 0.7, sr);
  }
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let v;
    if (kind === 'flute') {
      // Flute: a pure tone with a little vibrato that comes in late, plus breath noise.
      const vib = 1 + 0.004 * Math.sin(2 * Math.PI * 5 * t) * Math.min(1, t / 0.3);
      v = Math.sin(2 * Math.PI * f * vib * t) + 0.1 * Math.sin(4 * Math.PI * f * t) + 0.06 * random();
      v *= envelope(i, n, sr, 0.05, 0.1);
    } else {
      // Piano melody: bright harmonics that fade.
      v = Math.sin(2 * Math.PI * f * t) + 0.4 * Math.exp(-t * 6) * Math.sin(4 * Math.PI * f * t) + 0.2 * Math.exp(-t * 9) * Math.sin(6 * Math.PI * f * t);
      v *= Math.exp(-t * 3.5) * envelope(i, n, sr, 0.002, 0.05);
    }
    out[i] = v;
  }
  return filter(out, 'highpass', 450, 0.7, sr);
}

// ---------- Breakdown sounds ----------
// Pad: a long, soft chord (slow fade in and out) whose filter opens as the breakdown goes on.
// `open` = 0 at the start of the breakdown, 1 at the end.
function padChord(kind, notes, seconds, open, sr) {
  const n = Math.round(seconds * sr);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const spread = { warm: 1.004, strings: 1.006, drone: 1.002, bright: 1.005 }[kind];
  for (const midi of notes) {
    const f = hz(midi);
    let a = (midi * 0.37) % 1, b = (midi * 0.61) % 1;
    for (let i = 0; i < n; i++) {
      a = (a + (f * spread) / sr) % 1;
      b = (b + f / spread / sr) % 1;
      const env = envelope(i, n, sr, kind === 'drone' ? 1 : 0.4, 0.4) / notes.length;
      left[i] += (2 * a - 1) * env;
      right[i] += (2 * b - 1) * env;
    }
  }
  const [from, to] = { warm: [600, 1800], strings: [900, 3200], drone: [500, 2600], bright: [1200, 3500] }[kind];
  for (const ch of [left, right]) {
    filter(ch, 'lowpass', from + (to - from) * open, kind === 'drone' ? 3 : 0.8, sr);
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
