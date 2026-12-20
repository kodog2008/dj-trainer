// lookup.js: turns a song name someone typed or pasted into one GetSongBPM song (BPM and key).
// Used by the Playground's "My songs" (in the browser) and by tools/build_catalog.mjs (which builds the
// built-in song list). `ask(params)` is how to call /api/songbpm; it returns GetSongBPM's answer.

import { openKeyToCamelot, keyToCamelot } from './match.js';

// Lower case, no accents, no "(feat. ...)" or "[...]", no punctuation: "Feel So Close (Radio Edit)" → "feel so close".
export function norm(text) {
  return String(text ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s*[([].*?[)\]]/g, ' ')
    .replace(/\b(feat|ft|featuring|with)\b.*$/, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9$ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// The words that mean "not the original version".
// ("Radio edit", "original mix" and "single version" ARE the original, so they don't count.)
const VERSION_WORDS = /\b(remix|mix|edit|live|acoustic|instrumental|karaoke|cover|version|tribute|rework|bootleg|vip|sped up|slowed|remaster)/i;
const VERSION = { test: (t) => VERSION_WORDS.test(String(t).replace(/radio edit|original mix|single version|album version/gi, '')) };

// One line of a pasted list → what to search for. Accepts:
//   "Artist - Title" (or "Title - Artist": both are tried), "Title by Artist", or just "Title".
export function parseLine(line) {
  const text = String(line).replace(/^\s*\d+[.)]\s*/, '').trim(); // "12. Song" → "Song"
  if (!text) return null;
  const dash = text.split(/\s+[-–—]\s+/);
  if (dash.length >= 2) return { a: dash[0].trim(), b: dash.slice(1).join(' - ').trim(), text };
  const by = /^(.*)\s+by\s+(.*)$/i.exec(text);
  if (by) return { a: by[2].trim(), b: by[1].trim(), text }; // "Title by Artist" → artist first
  return { a: null, b: text, text };
}

// A pasted rekordbox playlist (tab-separated, with a header row naming "Track Title" and "Artist")
// becomes "Artist - Title" lines. Anything else is returned line by line, as it is.
export function splitPaste(text) {
  // (A line starting with # is a note, unless it has tabs: then it's rekordbox's header row, "#  Track Title ...".)
  const lines = String(text).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !(l.startsWith('#') && !l.includes('\t')));
  const head = lines[0] ? lines[0].split('\t').map((h) => h.trim().toLowerCase()) : [];
  const ti = head.findIndex((h) => h === 'track title' || h === 'title');
  const ar = head.findIndex((h) => h === 'artist');
  const bp = head.findIndex((h) => h === 'bpm');
  const ky = head.findIndex((h) => h === 'key');
  if (ti >= 0 && ar >= 0) {
    return lines.slice(1).map((l) => l.split('\t')).filter((c) => c[ti]).map((c) => {
      const name = `${(c[ar] || '').trim()} - ${c[ti].trim()}`.replace(/^ - /, '');
      // rekordbox's own BPM and key, if those columns are there: " | 125.00 | 8A" (used instead of a lookup)
      return bp >= 0 && ky >= 0 && c[bp] && c[ky] ? `${name} | ${c[bp].trim()} | ${c[ky].trim()}` : name;
    });
  }
  return lines;
}

// Picks the best of GetSongBPM's answers for a song: the title must match, and the artist too (if given);
// the original version wins over remixes/live/karaoke, and one with a BPM and key wins over one without.
export function bestMatch(results, title, artist = null) {
  const t = norm(title);
  const a = artist ? norm(artist) : null;
  const wantsVersion = VERSION.test(title);
  let best = null;
  let bestScore = -1;
  for (const r of results || []) {
    const rt = norm(r.title);
    const ra = norm(r.artist && r.artist.name);
    if (!rt || !(rt === t || rt.startsWith(t + ' ') || t.startsWith(rt + ' '))) continue;
    if (a && !(ra === a || ra.includes(a) || a.includes(ra))) continue;
    if (!wantsVersion && VERSION.test(r.title)) continue; // a remix can have another BPM and key: never swap one in
    const camelot = openKeyToCamelot(r.open_key);
    const score = (rt === t ? 4 : 0) + (r.tempo ? 2 : 0) + (camelot ? 2 : 0) + (!wantsVersion && VERSION.test(r.title) ? 0 : 3);
    if (score > bestScore) { best = r; bestScore = score; }
  }
  if (!best || !best.tempo || !openKeyToCamelot(best.open_key)) return null;
  return toSong(best);
}

// A GetSongBPM song in the Playground's own shape. A dance song under 80 BPM was almost certainly counted at
// half speed (64 instead of 128), so it's doubled; one over 190 was counted at double speed, so it's halved.
export function toSong(r) {
  let bpm = Number(r.tempo);
  const doubled = bpm < 80;
  if (doubled) bpm *= 2;
  if (bpm > 190) bpm /= 2;
  return {
    id: r.id ?? r.song_id,
    title: r.title,
    artist: (r.artist && r.artist.name) || '?',
    genres: (r.artist && r.artist.genres) || [],
    bpm,
    camelot: openKeyToCamelot(r.open_key),
    ...(doubled ? { doubled: true } : {}),
  };
}

// Turns a key as rekordbox shows it into Camelot: "8A" (Camelot), "Am", "F#m", "Bbm", "C", "Eb maj"...
const NOTES = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
export function keyTextToCamelot(text) {
  const t = String(text ?? '').trim();
  let m = /^(\d{1,2})\s*([AB])$/i.exec(t);
  if (m && +m[1] >= 1 && +m[1] <= 12) return { n: +m[1], ab: m[2].toUpperCase() };
  m = /^([A-G])\s*([#♯b♭]?)\s*(m|min|minor|maj|major)?$/i.exec(t);
  if (!m) return null;
  const pitch = (NOTES[m[1].toLowerCase()] + (/[#♯]/.test(m[2]) ? 1 : /[b♭]/.test(m[2]) ? -1 : 0) + 12) % 12;
  const minor = !!m[3] && /^m(in|inor)?$/i.test(m[3]);
  return keyToCamelot(pitch, minor ? 0 : 1);
}

// "Prospa - Prayer 125 8A" or "Prospa - Prayer | 125 | Am": the BPM and key you typed (or rekordbox's columns)
// are used as they are, with no lookup. Returns { name, bpm, camelot } or null if the line doesn't end that way.
export function givenBpmKey(line) {
  const m = /^(.*?)[\s,|]+(\d{2,3}(?:\.\d+)?)\s*(?:bpm)?[\s,|]+([0-9]{1,2}\s*[AB]|[A-G]\s*[#♯b♭]?\s*(?:m|min|minor|maj|major)?)\s*$/i.exec(String(line).trim());
  if (!m) return null;
  const bpm = Number(m[2]);
  const camelot = keyTextToCamelot(m[3]);
  if (!camelot || bpm < 60 || bpm > 200) return null;
  return { name: m[1].replace(/[\s,|]+$/, ''), bpm, camelot };
}

const listOf = (data) => (data && Object.values(data).find(Array.isArray)) || [];

// Looks one pasted line up: "A - B" is tried as artist A + title B, then as title A + artist B,
// then the whole line as a title. Returns the song, or null if GetSongBPM doesn't know it.
export async function lookupLine(ask, line) {
  const given = givenBpmKey(line);
  if (given) { // you gave the BPM and key: use them (no GetSongBPM lookup)
    const g = parseLine(given.name); // "Artist - Title" (or just a title)
    const title = g.b;
    const artist = g.a || '?';
    return { id: `you:${norm(artist)}|${norm(title)}`, title, artist, genres: [], bpm: given.bpm, camelot: given.camelot, given: true };
  }
  const p = parseLine(line);
  if (!p) return null;
  const tries = p.a
    ? [{ title: p.b, artist: p.a }, { title: p.a, artist: p.b }]
    : [{ title: p.b, artist: null }];
  for (const t of tries) {
    let data;
    try {
      data = await ask(t.artist ? { mode: 'search', q: t.title, artist: t.artist } : { mode: 'search', q: t.title });
    } catch { data = null; } // "no result" comes back as an error: try the next way round
    const song = bestMatch(listOf(data), t.title, t.artist);
    if (song) return song;
  }
  return null;
}
