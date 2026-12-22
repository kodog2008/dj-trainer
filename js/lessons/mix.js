// mix.js: "Learn this transition" from the Playground.
//
// The Playground picks a technique for two songs (bass swap, filter fade or echo out). This turns that pair
// into a lesson the lesson engine runs like any other (watch → step by step → full run), by taking the lesson
// that teaches the technique (Lesson 3, 5 or 7) and changing its music:
//   - On practice tracks (the default): the same practice tracks, re-made at the two songs' tempos and keys,
//     so it sounds like the real pair (practice tracks are made in code, so any tempo and key works).
//     The tracks are minor-key tracks; for a major-key song (a "B" key) they're made in its relative minor,
//     which uses the same notes (8B → 8A).
//   - On your own files (if you have both songs as files): your two songs, read in the browser only. The
//     timings move with song 1's length: the mix happens over its last bars, just like on the practice track.
//     Song 2 starts from its first beat.
//
// The Playground sends the pair in the address: index.html#mix?tech=bassSwap&t1=..&a1=..&b1=124&k1=8A&t2=..

import { PRACTICE_TRACKS, trackLayout } from '../audio/housetracks.js';
import { camelotToKey } from '../playground/match.js';
import lesson3 from './lesson3.js';
import lesson5 from './lesson5.js';
import lesson7 from './lesson7.js';

export const TEMPLATES = { bassSwap: lesson3, filterFade: lesson5, echoOut: lesson7 };
const NAMES = { bassSwap: 'Bass swap', filterFade: 'Filter fade', echoOut: 'Echo out' };

// The address → { tech, s1: { title, artist, bpm, key }, s2, own } (or null if something is missing).
export function parseMix(hash) {
  const m = /^#mix\?(.*)$/.exec(hash || '');
  if (!m) return null;
  const q = new URLSearchParams(m[1]);
  const song = (n) => ({ title: q.get(`t${n}`) || `Song ${n}`, artist: q.get(`a${n}`) || '', bpm: Number(q.get(`b${n}`)), key: q.get(`k${n}`) || '' });
  const out = { tech: q.get('tech'), s1: song(1), s2: song(2), own: q.get('own') === '1' };
  const ok = (s) => s.bpm > 40 && s.bpm < 250 && /^(1[0-2]|[1-9])[AB]$/.test(s.key);
  return TEMPLATES[out.tech] && ok(out.s1) && ok(out.s2) ? out : null;
}

// The other way round (the Playground uses it to make the link).
export function mixHash(tech, s1, s2, own = false) {
  const q = new URLSearchParams({ tech });
  [s1, s2].forEach((s, i) => {
    q.set(`t${i + 1}`, s.title);
    q.set(`a${i + 1}`, s.artist);
    q.set(`b${i + 1}`, String(Math.round(s.bpm * 10) / 10));
    q.set(`k${i + 1}`, s.key);
  });
  if (own) q.set('own', '1');
  return `#mix?${q}`;
}

// A practice track re-made at a song's tempo and key. The root note moves by the smallest step
// (at most 6 semitones), so the track stays in the same range.
export function trackFor(base, song) {
  const minor = { n: Number.parseInt(song.key, 10), ab: 'A' }; // B (major) → its relative minor, same notes
  const target = camelotToKey(minor);
  let shift = (target.keyOf - (base.root % 12) + 12) % 12;
  if (shift > 6) shift -= 12;
  return {
    ...base,
    id: `${base.id}@${song.bpm}@${minor.n}A`,
    name: `${base.name} (like ${short(song.title)})`,
    bpm: song.bpm,
    root: base.root + shift,
    key: `${minor.n}A`,
    keyName: target.name,
  };
}

const short = (t) => String(t).replace(/\s*[([].*$/, '').slice(0, 28);
const clone = (x) => JSON.parse(JSON.stringify(x));

// The lesson for a pair, on practice tracks.
export function mixLesson({ tech, s1, s2 }) {
  const t = TEMPLATES[tech];
  const l = clone(t);
  const base = (n) => PRACTICE_TRACKS.find((p) => p.id === t.decks[n].track);
  l.id = 'mix';
  l.mix = { tech, s1, s2, own: false };
  l.narration = t.id; // the steps are the same as the template lesson's, so its recordings fit
  l.label = 'Your mix';
  l.title = `${short(s1.title)} → ${short(s2.title)}`;
  l.goal = `A ${NAMES[tech].toLowerCase()} from song 1 into song 2.`;
  l.whyShort = `Practice tracks at your songs' tempos (${Math.round(s1.bpm)} and ${Math.round(s2.bpm)} BPM) and keys.`;
  l.decks[1].track = trackFor(base(1), s1);
  l.decks[2].track = trackFor(base(2), s2);
  return l;
}

// The same lesson on the user's own two files, once they're on the decks. `bars1` = how many whole bars
// song 1 has (from its beat grid). Every bar counted on deck 1 moves so the mix ends where song 1 ends;
// deck 2 starts on its own bar 1. Bar numbers in the texts move too.
export function ownLesson(mix, bars1) {
  const t = TEMPLATES[mix.tech];
  const l = mixLesson(mix);
  l.mix.own = true;
  l.narration = null; // (the recordings name the practice track's bars)
  l.whyShort = 'On your own two songs. Check their beat grids on the decks first.';
  const end1 = trackLayout(PRACTICE_TRACKS.find((p) => p.id === t.decks[1].track)).bars;
  const shift1 = Math.max(1 - t.decks[1].bar, bars1 - end1); // e.g. song 1 has 150 bars, the practice track 112: +38
  const shift2 = 1 - t.decks[2].bar; // deck 2 always starts on its bar 1
  const shift = { 1: shift1, 2: shift2 };
  l.decks[1] = { own: true, bar: t.decks[1].bar + shift1 };
  l.decks[2] = { own: true, bar: 1 };

  // Moves "bar 81" to "bar 119" in a text, only for the given (old) bar numbers.
  const move = (text, bars, by) => (by && text ? text.replace(/\bbars? (\d+)/g, (all, n) => (bars.has(Number(n)) ? all.replace(n, String(Number(n) + by)) : all)) : text);
  l.watchStart = `The starting position. Deck 1 waits at bar ${l.decks[1].bar}, deck 2 at its first beat.`;
  for (const s of l.steps) {
    const ref = s.with || s.deck || (s.by && s.by.deck) || 1; // which deck's bars this step counts
    const old = new Set([s.bar, ...(s.bars || []), s.by?.bar, t.decks[1].bar].filter(Boolean));
    if (s.bar) s.bar += shift[s.deck || ref];
    if (s.bars) s.bars = s.bars.map((b) => b + shift[s.with]);
    if (s.by) s.by = { ...s.by, bar: s.by.bar + shift[s.by.deck] };
    for (const k of ['do', 'watch', 'how']) s[k] = move(s[k], old, shift[ref]);
  }
  return l;
}
