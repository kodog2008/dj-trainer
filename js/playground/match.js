// match.js: the Playground's rules, in plain functions (no screen code, so the test can check them).
//
//  - the Camelot wheel (keys DJs can mix together)
//  - picking songs that mix well: BPM within about 6% and a compatible key
//  - the energy of a pair (keep / build up / bring down) and a one-line reason
//  - the technique, when to mix (assuming a 32-bar outro), and the steps in rekordbox
//
// The Camelot wheel numbers the 24 keys 1-12, with A for minor and B for major. Neighbours on the wheel
// sound good together: the same key, one step either way (8A → 7A or 9A), or the A/B swap (8A ↔ 8B,
// the relative major/minor). One step = a fifth apart (7 semitones). 8B is C major, 8A is A minor.

export const BPM_RANGE = 0.06; // "BPM within about 6%"

const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

// GetSongBPM gives keys in "Open Key" notation (1d = C major, 1m = A minor). Camelot = Open Key + 7.
export function openKeyToCamelot(openKey) {
  const m = /^(\d{1,2})\s*([dm])$/i.exec(String(openKey ?? '').trim());
  if (!m || +m[1] < 1 || +m[1] > 12) return null;
  return { n: ((+m[1] + 6) % 12) + 1, ab: m[2].toLowerCase() === 'd' ? 'B' : 'A' };
}

export const camelotText = (c) => (c ? `${c.n}${c.ab}` : '?');

// Camelot → the musical key, as GetSongBPM's "songs in this key" list wants it:
// key_of = the note (C = 0 ... B = 11), mode = 1 for major, 0 for minor.
export function camelotToKey(c) {
  const start = c.ab === 'B' ? 0 : 9; // 8B = C, 8A = A
  const keyOf = (((start + 7 * (c.n - 8)) % 12) + 12) % 12;
  return { keyOf, mode: c.ab === 'B' ? 1 : 0, name: NOTE_NAMES[keyOf] + (c.ab === 'B' ? ' major' : ' minor') };
}

// Turns the musical key back into Camelot (for songs from the "songs in this key" list).
export function keyToCamelot(keyOf, mode) {
  const start = mode === 1 ? 0 : 9;
  // Which step of the wheel lands on this note? (7 × 7 = 49 = 1 mod 12, so "÷7" is "×7".)
  const steps = (((keyOf - start) * 7) % 12 + 12) % 12;
  return { n: ((8 + steps - 1) % 12) + 1, ab: mode === 1 ? 'B' : 'A' };
}

const wrap = (n) => ((n - 1 + 12) % 12) + 1; // keeps 1..12 (12 + 1 = 1, 1 - 1 = 12)

// The four keys that mix well with c, and how each relates to it.
export function compatibleKeys(c) {
  return [
    { c, rel: 'same' },
    { c: { n: wrap(c.n + 1), ab: c.ab }, rel: 'up' },
    { c: { n: wrap(c.n - 1), ab: c.ab }, rel: 'down' },
    { c: { n: c.n, ab: c.ab === 'A' ? 'B' : 'A' }, rel: 'swap' },
  ];
}

// The whole-number BPMs within about 6% of a song's BPM (one "songs at this BPM" list each).
export function bpmRange(bpm) {
  const out = [];
  for (let b = Math.ceil(bpm * (1 - BPM_RANGE)); b <= Math.floor(bpm * (1 + BPM_RANGE)); b++) out.push(b);
  return out;
}

// Energy of going from song 1 to song 2: one point for a faster song (more than 2%) or a step up the wheel,
// minus one for slower or a step down. Above 0 = build up, below 0 = bring down, 0 = keep.
export function energyOf(bpm1, bpm2, rel) {
  const d = (bpm2 - bpm1) / bpm1;
  const score = (d > 0.02 ? 1 : d < -0.02 ? -1 : 0) + (rel === 'up' ? 1 : rel === 'down' ? -1 : 0);
  return score > 0 ? 'build' : score < 0 ? 'down' : 'keep';
}

export const ENERGY = { keep: 'Keep the energy', build: 'Build it up', down: 'Bring it down' };

// The technique, from three simple rules (see CLAUDE.md, Milestone 6):
//  1. Tempos within 3% → Bass swap (a long blend; the tempo change is too small to hear).
//  2. Otherwise, if the new song is slower → Echo out (a quick, clean change: no long overlap).
//  3. Otherwise (the new song is 3-6% faster) → Filter fade (a short blend; the filter hides the clash).
export function techniqueFor(bpm1, bpm2) {
  const d = (bpm2 - bpm1) / bpm1;
  if (Math.abs(d) <= 0.03) return 'bassSwap';
  return d < 0 ? 'echoOut' : 'filterFade';
}

export const TECHNIQUES = {
  bassSwap: {
    name: 'Bass swap',
    why: 'The tempos are close, so both songs can play together for a long blend. Swapping the bass (LOW) on a phrase keeps the two bass lines from clashing.',
    youtube: 'bass swap transition DJ',
  },
  filterFade: {
    name: 'Filter fade',
    why: 'The new song is a bit faster, so keep the overlap short. The filter thins out the old song while the new one comes in, which hides the tempo change.',
    youtube: 'filter fade transition DJ',
  },
  echoOut: {
    name: 'Echo out',
    why: 'The new song is slower, so a long blend would drag. An echo lets the old song fade away on the beat, then the new one starts clean.',
    youtube: 'echo out transition DJ',
  },
};

// One line saying why a song mixes well, e.g. "Same tempo, same key: easy blend."
export function reasonFor(bpm1, bpm2, rel) {
  const diff = Math.round(bpm2) - Math.round(bpm1);
  const tempo = Math.abs(diff) <= 1 ? 'Same tempo'
    : `${Math.abs(diff)} BPM ${diff > 0 ? 'faster' : 'slower'}`;
  const key = { same: 'same key', up: 'one step up the key wheel', down: 'one step down the key wheel', swap: 'its relative major/minor (A/B swap)' }[rel];
  const energy = energyOf(bpm1, bpm2, rel);
  const close = Math.abs(bpm2 - bpm1) / bpm1 <= 0.02;
  const end = energy === 'build' ? 'lifts the energy' : energy === 'down' ? 'brings the energy down'
    : rel === 'swap' ? 'changes the mood, not the energy'
    : close && rel === 'same' ? 'easy blend' : 'about the same energy';
  return `${tempo}, ${key}: ${end}.`;
}

// Dance genres count three times when the two songs share them (GetSongBPM's lists are mostly rock and pop).
const DANCE = new Set(['electronic', 'dance', 'house', 'edm', 'techno', 'trance', 'disco']);

// Picks up to `count` songs for one energy. `candidates` are songs whose BPM and key are both known:
// { id, title, artist, genres, bpm, camelot, rel, mine }. Songs you looked up yourself before (`mine`) come
// first, then songs whose artist shares genres with the searched song, then the closest tempo, then the
// same key. One song per artist, and never the searched song itself.
export function pickMatches(seed, candidates, energy, count = 5, { onePerArtist = true } = {}) {
  const seedGenres = new Set(seed.genres || []);
  const norm = (t) => String(t).toLowerCase().replace(/\s*[([].*$/, '').trim(); // "Song (Remix)" → "song"
  const scored = candidates
    .filter((s) => s.id !== seed.id && norm(s.title) !== norm(seed.title))
    .filter((s) => energyOf(seed.bpm, s.bpm, s.rel) === energy)
    .map((s) => ({
      s,
      mine: s.mine ? 1 : 0,
      // Points: shared genres (dance ones count 3) + how well the pair fits (tempo within 2%: 3, same key: 2,
      // A/B swap: 1), so a perfect fit isn't pushed down by a song that only shares a genre.
      score: Math.min(4, (s.genres || []).filter((g) => seedGenres.has(g)).reduce((n, g) => n + (DANCE.has(g) ? 3 : 1), 0))
        + (Math.abs(s.bpm - seed.bpm) / seed.bpm <= 0.02 ? 3 : 0) + (s.rel === 'same' ? 2 : s.rel === 'swap' ? 1 : 0),
      tempo: Math.abs(s.bpm - seed.bpm),
      key: s.rel === 'same' ? 0 : 1,
    }))
    .sort((a, b) => b.mine - a.mine || b.score - a.score || a.tempo - b.tempo || a.key - b.key || String(a.s.title).localeCompare(b.s.title));
  const artists = new Set([String(seed.artist).toLowerCase()]);
  const out = [];
  for (const { s } of scored) {
    const a = String(s.artist).toLowerCase();
    if (onePerArtist && artists.has(a)) continue;
    artists.add(a);
    out.push(s);
    if (out.length === count) break;
  }
  return out;
}

// "3:29" ↔ seconds.
export function parseTime(text) {
  const m = /^\s*(\d{1,2}):([0-5]\d)\s*$/.exec(String(text ?? ''));
  return m ? +m[1] * 60 + +m[2] : null;
}
export function formatTime(sec) {
  const s = Math.round(sec); // round first, so 59.5 s is "1:00", not "0:60"
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// Is `song` a match for `seed` (BPM within about 6%, a compatible key)? Returns how its key relates, or null.
export function relationTo(seed, song) {
  if (song.bpm == null || Math.abs(song.bpm - seed.bpm) / seed.bpm > BPM_RANGE) return null;
  return keyRelation(seed, song);
}

// How song's key relates to seed's ('same', 'up', 'down', 'swap'), or null if they don't mix. Key only.
export function keyRelation(seed, song) {
  if (!song.camelot || !seed.camelot) return null;
  const k = compatibleKeys(seed.camelot).find((x) => x.c.n === song.camelot.n && x.c.ab === song.camelot.ab);
  return k ? k.rel : null;
}

// The default tempo range for a song: whole BPMs within about 6%.
export const tempoRange = (bpm) => ({ min: Math.ceil(bpm * (1 - BPM_RANGE)), max: Math.floor(bpm * (1 + BPM_RANGE)) });

// When to start mixing: the outro is assumed to be the last 32 bars (4 beats each) of song 1.
// Returns the outro's length in seconds, and (if the song's length is known) the time it starts.
export function mixPoint(bpm1, lengthSec = null) {
  const outroSec = (32 * 4 * 60) / bpm1;
  const startSec = lengthSec != null && lengthSec > outroSec ? lengthSec - outroSec : null;
  return { outroSec, startSec, barSec: (4 * 60) / bpm1 };
}

// The numbered steps for doing the transition in rekordbox with an FLX4 (song 1 on deck 1, song 2 on deck 2).
export function rekordboxSteps(technique, song1, song2, lengthSec = null) {
  const { outroSec, startSec } = mixPoint(song1.bpm, lengthSec);
  const when = startSec != null
    ? `when deck 1 reaches about ${formatTime(startSec)} (${formatTime(outroSec)} before the end)`
    : `when deck 1 has about ${formatTime(outroSec)} left (rekordbox can show the time left: click the time)`;
  const setup = [
    `Load "${song2.title}" on deck 2: find it with the BROWSE knob and press LOAD 2. It waits at its first beat.`,
    'Press BEAT SYNC on deck 2, so it plays at deck 1\'s tempo and in time with its beats.',
    'Pull channel 2\'s fader all the way down.',
  ];
  if (technique === 'bassSwap') {
    return [
      ...setup,
      'Turn deck 2\'s LOW knob fully left (no bass yet).',
      `Press PLAY on deck 2 ${when}, on the first beat of a phrase (count 1-2-3-4 with the kick).`,
      'Over the next 8 bars, slowly push channel 2\'s fader up.',
      'On the first beat of the next 8-bar phrase, swap the bass in one move: deck 1\'s LOW fully left, deck 2\'s LOW to the middle.',
      'Over the next 8 bars, slowly pull channel 1\'s fader down. Deck 2 is now playing on its own.',
    ];
  }
  if (technique === 'filterFade') {
    return [
      ...setup,
      'Turn deck 2\'s CFX (filter) knob about halfway right, so only its highs come through.',
      `Press PLAY on deck 2 ${when}, on the first beat of a phrase.`,
      'Push channel 2\'s fader up over 4 bars.',
      'Over the next 8 bars, at the same time: turn deck 1\'s CFX slowly right (its bass disappears) and bring deck 2\'s CFX back to the middle.',
      'On the first beat of the next phrase, pull channel 1\'s fader down and set deck 1\'s CFX back to the middle.',
    ];
  }
  return [ // echo out
    `Load "${song2.title}" on deck 2: find it with the BROWSE knob and press LOAD 2. It waits at its first beat.`,
    'Leave BEAT SYNC off on deck 2: the new song keeps its own, slower tempo.',
    'Push channel 2\'s fader all the way up (deck 2 is paused, so nothing plays yet).',
    'Set Beat FX to Echo (FX SELECT), 1 beat (BEAT ◀ ▶), on channel 1 (the 1 / 2 switch), LEVEL/DEPTH about halfway.',
    `Let deck 1 play into its outro. ${when.charAt(0).toUpperCase() + when.slice(1)}, wait for the first beat of a phrase.`,
    'One beat before that phrase starts, press ON/OFF to turn the echo on.',
    'On the "1": pull channel 1\'s fader down and press PLAY on deck 2 at the same moment. The echo fades out over the new song.',
    'Turn the echo off (ON/OFF) once it has faded.',
  ];
}
