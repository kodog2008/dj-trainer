// art.js: album covers from Apple's iTunes Search API (free, no key, works straight from the browser).
//
// Why Apple (checked Dec 22, see CLAUDE.md, Milestone 6): its rules let album art be shown only to promote the song
// in Apple's store, next to an official Apple Music badge that links to the song's page. So every cover in the
// Playground sits next to a "Listen on Apple Music" badge linking to that song. (Deezer was the other option: its
// terms allow approved developers only, forbid local copies, and its API can't be called from a web page.)
//
// Rules we keep:
//   - only small thumbnails (100 x 100), loaded from Apple's own servers (never downloaded or re-hosted by us)
//   - only the address of the picture and the song's Apple Music page are kept (in this browser, and for the
//     built-in list in covers.js, made by tools/build_covers.mjs)
//   - at most about 20 searches a minute (Apple's limit): searches here wait their turn, 3 seconds apart
//   - no song previews are played
// No cover found → the initials cover (app.js) stays.

import { norm } from './lookup.js';

export const BADGE = 'https://toolbox.marketingtools.apple.com/api/badges/listen-on-apple-music/badge/en-us';
const SEARCH = 'https://itunes.apple.com/search';
const SIZE = '100x100bb'; // small thumbnails only

// Picks the result that is this song: same artist (or the artist is in the credits) and same title,
// ignoring "(Radio Edit)", "feat." and punctuation. Prefers the original over remixes.
export function pickResult(results, title, artist) {
  const t = norm(title);
  const a = norm(artist);
  const fits = (r) => r.kind === 'song' && r.artworkUrl100 && norm(r.trackName) === t
    && (norm(r.artistName) === a || norm(r.artistName).includes(a) || a.includes(norm(r.artistName)));
  const ok = (results || []).filter(fits);
  const plain = ok.find((r) => !/remix|live|acoustic|instrumental|karaoke|extended|club mix|dub|vip|sped up|slowed/i.test(`${r.trackName} ${r.collectionName}`));
  const r = plain || ok[0];
  if (!r) return null;
  return {
    art: r.artworkUrl100.replace(/\d+x\d+bb/, SIZE),
    url: r.trackViewUrl || r.collectionViewUrl,
    ms: r.trackTimeMillis || null, // the song's length (to work out when to mix)
  };
}

export const searchUrl = (title, artist) =>
  `${SEARCH}?${new URLSearchParams({ term: `${artist} ${title}`.replace(/\s*[([].*?[)\]]/g, ''), media: 'music', entity: 'song', limit: '10' })}`;

// ---------- In the browser: a small queue + memory ----------

const CACHE_KEY = 'djtrainer.playground.covers.v1'; // "title|artist" → { art, url, ms } or { none: true }
const GAP_MS = 3100; // 20 a minute at most
const keyOf = (s) => `${norm(s.title)}|${norm(s.artist)}`;

let built = {}; // the built-in list's covers (covers.js), by "title|artist"
let saved = null;
const queue = [];
let busy = false;

function load() {
  if (!saved) { try { saved = JSON.parse(localStorage.getItem(CACHE_KEY)) || {}; } catch { saved = {}; } }
  return saved;
}

export function useBuiltIn(map) { built = map; }

// The cover we already know for a song (built-in, or found earlier in this browser), or undefined if not asked yet.
// null = asked, none found.
export function known(song) {
  const k = keyOf(song);
  if (built[k]) return built[k];
  const s = load()[k];
  return s ? (s.none ? null : s) : undefined;
}

// Finds a song's cover (asks Apple if we don't know it yet). Resolves to { art, url, ms } or null.
export function coverFor(song) {
  const have = known(song);
  if (have !== undefined) return Promise.resolve(have);
  return new Promise((resolve) => {
    queue.push({ song, resolve });
    if (queue.length > 12) queue.shift().resolve(null); // typed on past it: forget the oldest
    next();
  });
}

async function next() {
  if (busy || !queue.length) return;
  busy = true;
  const { song, resolve } = queue.shift();
  let found = known(song); // (it may have been found while waiting)
  if (found === undefined) {
    try {
      const r = await fetch(searchUrl(song.title, song.artist));
      const data = await r.json();
      found = pickResult(data.results, song.title, song.artist);
      const all = load();
      all[keyOf(song)] = found || { none: true };
      const keys = Object.keys(all);
      if (keys.length > 800) delete all[keys[0]]; // keep it small
      localStorage.setItem(CACHE_KEY, JSON.stringify(all));
    } catch {
      found = null; // offline or refused: keep the initials (not saved, so it's tried again next visit)
    }
    setTimeout(() => { busy = false; next(); }, GAP_MS);
  } else {
    busy = false;
    next();
  }
  resolve(found);
}
