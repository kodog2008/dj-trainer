// app.js: the Playground's three screens.
//   1. Search: "What song are you playing?" Suggestions appear instantly as you type (fuzzy.js, from the
//      built-in list and My songs, typos allowed). GetSongBPM is only asked when you press Enter or stop typing.
//   2. Matches: songs that mix well, from My songs first, then the built-in list (catalog.js), with the
//      energy tabs, Filters (genre, artist, tempo range, key) and a Camelot wheel (wheel.js).
//   3. Plan: when, how, rekordbox steps, YouTube clips, 1001Tracklists.
// The rules are in match.js. GetSongBPM calls go through our server function /api/songbpm (it holds the key).
// Everything is shown with textContent, so song names can never inject HTML.

import {
  camelotText, ENERGY, reasonFor, pickMatches, techniqueFor, TECHNIQUES,
  parseTime, formatTime, keyRelation, tempoRange,
} from './match.js';
import { CLIPS } from './clips.js';
import { CATALOG } from './catalog.js';
import { toSong, splitPaste, lookupLine, norm } from './lookup.js';
import { searchSongs } from './fuzzy.js';
import { drawWheel, keyColour } from './wheel.js';
import { coverFor, known, useBuiltIn, BADGE } from './art.js';
import { mixHash } from '../lessons/mix.js';
import { cuePoint } from './coach.js';
import { openCoach, connectMidi } from './coachwin.js';
import { COVERS } from './covers.js';

useBuiltIn(COVERS); // the built-in list's covers were looked up in advance (tools/build_covers.mjs)

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

// What the page knows so far (also read by the test, as window.playground).
const state = {
  screen: 'search', results: [], local: [], seed: null, candidates: [], energy: 'keep', matches: [],
  filters: null, pick: null, planSeed: null, technique: null, lengthSec: null, requests: 0,
};
window.playground = state;

// ---------- My songs (saved in this browser only) ----------

const MINE_KEY = 'djtrainer.playground.mine.v1';
const MAX_MINE = 500;
const loadMine = () => { try { return JSON.parse(localStorage.getItem(MINE_KEY)) || []; } catch { return []; } };
const saveMine = (list) => localStorage.setItem(MINE_KEY, JSON.stringify(list.slice(0, MAX_MINE)));

// The built-in list's genre for a song, if it's in the list (My songs from GetSongBPM have no genre of their own).
const nameKey = (s) => `${norm(s.title)}|${norm(s.artist)}`;
const CATALOG_GENRE = new Map(CATALOG.map((s) => [nameKey(s), s.genre]));
const genreOf = (s) => s.genre || CATALOG_GENRE.get(nameKey(s)) || null;

// Every song the app knows without asking anyone: My songs (marked mine) + the built-in list.
const knownSongs = () => [...loadMine().map((s) => ({ ...s, mine: true })), ...CATALOG];

// ---------- Talking to our server function ----------

async function api(params) {
  state.requests++;
  const r = await fetch('/api/songbpm?' + new URLSearchParams(params));
  const data = await r.json().catch(() => ({ error: 'The server sent something unexpected.' }));
  if (!r.ok || data.error) throw new Error(data.error || `Error ${r.status}`);
  return data;
}

// Runs jobs a few at a time, calling onDone after each.
async function fewAtATime(jobs, many, onDone) {
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const i = next++;
      try { await jobs[i](); } catch { /* one failed: carry on */ }
      onDone();
    }
  }
  await Promise.all(Array.from({ length: many }, worker));
}

// A song from a GetSongBPM search answer, in our own shape (lookup.js fixes half/double BPMs).
function songFrom(s) {
  const song = toSong(s);
  if (!(Number(s.tempo) > 0)) { song.bpm = null; delete song.doubled; } // no BPM known
  return song;
}

// ---------- Song cards: cover, title, artist, badges ----------

// The cover: album art from Apple (art.js) when there is one, else a cover made from the artist's name
// (two colours picked from the name, always the same for the same artist, and their initials).
function cover(song, size = '') {
  let h = 0;
  for (const ch of String(song.artist)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const c = el('div', `pg-cover ${size}`);
  c.style.setProperty('--h1', h % 360);
  c.style.setProperty('--h2', (h >> 9) % 360);
  const initials = String(song.artist).replace(/^the\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('');
  c.textContent = initials.toUpperCase();
  c.setAttribute('aria-hidden', 'true');
  whenArt(song, (a) => {
    const img = new Image();
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => c.classList.add('has-art');
    img.onerror = () => img.remove(); // the initials stay
    img.src = a.art;
    c.append(img);
  });
  return c;
}

// Calls fn(art) once the song's cover is known (straight away if it already is). Nothing if there's none.
function whenArt(song, fn) {
  const k = known(song);
  if (k !== undefined) { if (k) fn(k); return; }
  coverFor(song).then((a) => a && fn(a));
}

// Apple's rule: its album art is shown next to its official "Listen on Apple Music" badge, linking to the song.
// The badge appears only once there's a cover (it's a link, so it sits beside the card's button, not inside it).
function appleBadge(song) {
  const a = el('a', 'pg-am');
  a.hidden = true;
  a.target = '_blank';
  a.rel = 'noopener';
  a.title = `${showTitle(song.title)} on Apple Music`;
  const img = new Image();
  img.alt = 'Listen on Apple Music';
  img.src = BADGE;
  a.append(img);
  whenArt(song, (art) => { a.href = art.url; a.hidden = false; });
  return a;
}

// The BPM and key badges (key in its Camelot colour) and the genre.
function badges(song) {
  const b = el('div', 'pg-badges');
  b.append(el('span', 'pg-bpm', song.bpm != null ? `${Math.round(song.bpm)} BPM` : '? BPM'));
  const k = el('span', 'pg-key', song.camelot ? camelotText(song.camelot) : '?');
  if (song.camelot) k.style.setProperty('--key', keyColour(song.camelot));
  b.append(k);
  const g = genreOf(song);
  if (g) b.append(el('span', 'pg-genre', g));
  return b;
}

// The title to show: "(radio edit)", "(original mix)" and the like are dropped (they're just the normal version).
const showTitle = (t) => String(t).replace(/\s*[([](radio edit|radio mix|original mix|single version|album version|edit)[)\]]/gi, '') || t;

// A whole card (a button). `extra` is an optional line under the artist (the reason).
function card(song, extra = null, cls = 'pg-song-btn') {
  const b = el('button', cls);
  const info = el('div', 'pg-info');
  info.append(el('b', null, showTitle(song.title)), el('span', 'pg-artist', song.artist + (song.mine ? ' · My songs' : '')));
  if (extra) info.append(el('span', 'pg-reason', extra));
  b.append(cover(song), info, badges(song));
  return b;
}

// ---------- Screens ----------

function show(screen) {
  state.screen = screen;
  for (const s of ['search', 'matches', 'plan', 'rekordbox']) $(s === 'rekordbox' ? 'pg-rb' : `pg-${s}`).hidden = s !== screen;
  const n = { search: 1, matches: 2, plan: 3, rekordbox: 4 }[screen];
  // The address names the plan screens, so the Back button and the lesson can come back to them.
  history.replaceState(null, '', screen === 'plan' || screen === 'rekordbox' ? `#${screen}` : location.pathname);
  document.querySelectorAll('.pg-steps span').forEach((sp) => sp.classList.toggle('here', +sp.dataset.step === n));
  window.scrollTo(0, 0);
  if (screen === 'search') openSuggest(); // back on screen 1: the last suggestions are still there
}

document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => show(b.dataset.back)));

// ---------- Screen 1: the smart search bar ----------

const PAUSE_MS = 800; // stop typing this long and GetSongBPM is asked
const remoteCache = new Map(); // search → songs (so the same search never asks twice)
let pauseTimer = null;
let active = -1; // which suggestion the arrow keys are on

function options() { return [...document.querySelectorAll('#pg-suggest button.pg-option')]; }

function setActive(i) {
  const opts = options();
  active = opts.length ? (i + opts.length) % opts.length : -1;
  opts.forEach((o, j) => o.setAttribute('aria-selected', String(j === active)));
  if (opts[active]) opts[active].scrollIntoView({ block: 'nearest' });
}

function openSuggest() {
  const any = state.local.length || state.results.length || $('pg-search-status').textContent;
  $('pg-suggest').hidden = !any;
  $('pg-q').setAttribute('aria-expanded', String(!!any));
}

function renderLocal() {
  const ol = $('pg-local');
  ol.textContent = '';
  for (const s of state.local) {
    const li = el('li');
    const b = card(s, null, 'pg-song-btn pg-option');
    b.addEventListener('click', () => pickSeed(s));
    li.append(b, appleBadge(s));
    ol.append(li);
  }
  $('pg-local-group').hidden = !state.local.length;
  active = -1;
  openSuggest();
}

function renderResults() {
  const ol = $('pg-results');
  ol.textContent = '';
  for (const s of state.results) {
    const li = el('li');
    const usable = s.bpm != null && s.camelot;
    const b = card(s, usable ? null : 'No BPM or key for this one', 'pg-song-btn pg-option');
    b.disabled = !usable;
    b.addEventListener('click', () => pickSeed(s));
    li.append(b, appleBadge(s));
    ol.append(li);
  }
  $('pg-remote-group').hidden = !state.results.length;
  $('pg-search-status').textContent = state.results.length
    ? 'BPM and key are approximate (from GetSongBPM): check them in rekordbox.'
    : state.local.length ? '' : 'No songs found. Try the artist after a dash.';
  openSuggest();
}

// Asks GetSongBPM (only on Enter or a pause in typing). "Song - Artist" searches for both.
async function searchRemote(text) {
  text = text.trim();
  if (text.length < 3) return;
  clearTimeout(pauseTimer);
  if (remoteCache.has(text.toLowerCase())) { state.results = remoteCache.get(text.toLowerCase()); renderResults(); return; }
  const [song, artist] = text.split(/\s+-\s+/);
  $('pg-search-status').textContent = 'Searching GetSongBPM…';
  openSuggest();
  try {
    const data = await api(artist ? { mode: 'search', q: song, artist } : { mode: 'search', q: song });
    const list = Object.values(data).find(Array.isArray) || [];
    const seen = new Set(); // the same song listed twice: show it once
    const songs = list.map(songFrom).filter((s) => {
      const k = `${s.title}|${s.artist}|${s.bpm}|${camelotText(s.camelot)}`.toLowerCase();
      return seen.has(k) ? false : seen.add(k);
    }).slice(0, 8);
    remoteCache.set(text.toLowerCase(), songs);
    if ($('pg-q').value.trim() !== text) return; // typed on meanwhile
    state.results = songs;
    renderResults();
  } catch (err) {
    $('pg-search-status').textContent = err.message;
    openSuggest();
  }
}

$('pg-q').addEventListener('input', () => {
  const text = $('pg-q').value;
  state.local = searchSongs(text, knownSongs(), 6); // instant: no network
  state.results = [];
  $('pg-results').textContent = '';
  $('pg-remote-group').hidden = true;
  $('pg-search-status').textContent = '';
  renderLocal();
  clearTimeout(pauseTimer);
  pauseTimer = setTimeout(() => searchRemote(text), PAUSE_MS);
});

$('pg-q').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
  else if (e.key === 'Escape') { $('pg-suggest').hidden = true; }
});

$('pg-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const opt = options()[active];
  if (opt) { opt.click(); return; } // Enter on a highlighted suggestion picks it
  const text = $('pg-q').value.trim();
  if (text.length < 2) { $('pg-search-status').textContent = 'Type at least 2 letters.'; openSuggest(); return; }
  searchRemote(text.length < 3 ? text + ' ' : text);
});

// ---------- My songs (on screen 1) ----------

function renderMine(notFound = null) {
  const mine = loadMine();
  $('pg-mine-count').textContent = mine.length ? `(${mine.length})` : '';
  const ol = $('pg-mine-list');
  ol.textContent = '';
  for (const s of mine) {
    const li = el('li', 'pg-mine-song');
    const pick = card(s, null, 'pg-mine-pick');
    pick.title = 'Mix from this song';
    pick.addEventListener('click', () => pickSeed(s));
    const del = el('button', 'pg-mine-del', '✕');
    del.title = 'Remove from My songs';
    del.setAttribute('aria-label', `Remove ${s.title}`);
    del.addEventListener('click', () => { saveMine(loadMine().filter((x) => x.id !== s.id)); renderMine(); });
    li.append(pick, appleBadge(s), del);
    ol.append(li);
  }
  $('pg-mine-clear').hidden = !mine.length;
  if (notFound) {
    $('pg-mine-missing').hidden = !notFound.length;
    $('pg-mine-missing-list').textContent = notFound.join('\n');
  }
}

// Looks up each pasted line on GetSongBPM (two at a time) and adds what it finds to My songs.
$('pg-mine-add').addEventListener('click', async () => {
  const lines = splitPaste($('pg-mine-text').value).slice(0, 200);
  if (!lines.length) { $('pg-mine-status').textContent = 'Paste some song names first, one per line.'; return; }
  $('pg-mine-add').disabled = true;
  let done = 0;
  const found = [];
  const notFound = [];
  $('pg-mine-status').textContent = `Looking up ${lines.length} song${lines.length > 1 ? 's' : ''}…`;
  await fewAtATime(lines.map((line) => async () => {
    const song = await lookupLine(api, line);
    (song ? found : notFound).push(song || line);
  }), 2, () => { $('pg-mine-status').textContent = `Looking up songs… ${++done} of ${lines.length}`; });
  const ids = new Set(found.map((s) => s.id));
  saveMine([...found, ...loadMine().filter((s) => !ids.has(s.id))]);
  $('pg-mine-status').textContent = `Added ${found.length} song${found.length === 1 ? '' : 's'}.` + (notFound.length ? ` ${notFound.length} not found on GetSongBPM: add the BPM and key from rekordbox at the end of the line (like "Prospa - Prayer 125 8A") and press Add again.` : '');
  $('pg-mine-text').value = notFound.join('\n'); // leave the ones not found, to fix and try again
  $('pg-mine-add').disabled = false;
  renderMine(notFound);
});

$('pg-mine-clear').addEventListener('click', () => {
  if (confirm('Remove all of My songs from this browser?')) { saveMine([]); renderMine([]); }
});

// ---------- Screen 2: songs that mix well ----------

let wheel = null;

function pickSeed(seed) {
  state.seed = seed;
  $('pg-suggest').hidden = true;
  show('matches');

  const box = $('pg-seed');
  box.textContent = '';
  const info = el('div', 'pg-info');
  info.append(el('small', null, 'YOUR SONG'), el('b', null, showTitle(seed.title)), el('span', 'pg-artist', seed.artist));
  box.append(cover(seed, 'big'), info, badges(seed), appleBadge(seed));
  wheel = drawWheel($('pg-wheel'), seed.camelot);
  $('pg-wheel-note').textContent = `Bright keys mix with ${camelotText(seed.camelot)}: the same key, one step round either way, or the inner/outer ring (A/B swap).`;

  // Every known song whose key mixes (the tempo range is applied by the filters), each counted once.
  const seen = new Set([seed.id, nameKey(seed)]);
  state.candidates = [];
  for (const s of knownSongs()) {
    const key = nameKey(s);
    if (seen.has(s.id) || seen.has(key) || s.bpm == null || norm(s.title) === norm(seed.title)) continue; // (not a version of your song)
    const rel = keyRelation(seed, s);
    if (!rel) continue;
    seen.add(s.id);
    seen.add(key);
    state.candidates.push({ ...s, rel, genre: genreOf(s) });
  }
  resetFilters(); // the tempo range starts at this song's BPM ±6%
  state.energy = ['keep', 'build', 'down'].find((e) => filtered(e).length) || 'keep';
  renderMatches();
}

// ---- Filters ----

function resetFilters() {
  const { min, max } = tempoRange(state.seed.bpm);
  state.filters = { genre: '', artist: '', min, max, key: 'close' };
  $('pg-f-genre').value = '';
  $('pg-f-artist').value = '';
  $('pg-f-min').value = min;
  $('pg-f-max').value = max;
  document.querySelector('[name=pg-f-key][value=close]').checked = true;
  fillFilterLists();
}

// The genre menu: each genre with how many songs fit the other filters (tempo, key, artist), any energy.
function fillGenres() {
  const f = state.filters;
  const artist = norm(f.artist);
  const counts = new Map();
  for (const s of state.candidates) {
    if (s.genre && s.bpm >= f.min && s.bpm <= f.max && (!artist || norm(s.artist).includes(artist)) && (f.key === 'close' || s.rel === 'same')) {
      counts.set(s.genre, (counts.get(s.genre) || 0) + 1);
    }
  }
  if (f.genre && !counts.has(f.genre)) counts.set(f.genre, 0); // keep the chosen one in the menu
  const sel = $('pg-f-genre');
  sel.length = 1;
  for (const [g, n] of [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) sel.append(new Option(`${g} (${n})`, g));
  sel.value = f.genre;
}

// The artist suggestions (every artist whose songs mix with this one).
function fillFilterLists() {
  fillGenres();
  const dl = $('pg-artists');
  dl.textContent = '';
  for (const a of [...new Set(state.candidates.map((s) => s.artist))].sort()) dl.append(new Option(a));
}

function readFilters() {
  const f = state.filters;
  f.genre = $('pg-f-genre').value;
  f.artist = $('pg-f-artist').value.trim();
  f.min = Number($('pg-f-min').value) || tempoRange(state.seed.bpm).min;
  f.max = Number($('pg-f-max').value) || tempoRange(state.seed.bpm).max;
  f.key = document.querySelector('[name=pg-f-key]:checked').value;
}

// The songs for one energy, after the filters.
function filtered(energy) {
  const f = state.filters;
  const artist = norm(f.artist);
  const list = state.candidates.filter((s) => s.bpm >= f.min && s.bpm <= f.max
    && (!f.genre || s.genre === f.genre)
    && (!artist || norm(s.artist).includes(artist))
    && (f.key === 'close' || s.rel === 'same'));
  return pickMatches(state.seed, list, energy, 5, { onePerArtist: !artist });
}

function activeFilters() {
  const f = state.filters;
  const d = tempoRange(state.seed.bpm);
  return [f.genre, f.artist, f.min !== d.min || f.max !== d.max, f.key === 'exact'].filter(Boolean).length;
}

$('pg-filters-btn').addEventListener('click', () => {
  const open = $('pg-filters').hidden;
  $('pg-filters').hidden = !open;
  $('pg-filters-btn').setAttribute('aria-expanded', String(open));
});
for (const id of ['pg-f-genre', 'pg-f-artist', 'pg-f-min', 'pg-f-max']) $(id).addEventListener('input', () => { readFilters(); renderMatches(); });
document.querySelectorAll('[name=pg-f-key]').forEach((r) => r.addEventListener('change', () => { readFilters(); renderMatches(); }));
$('pg-f-reset').addEventListener('click', () => { resetFilters(); renderMatches(); });

document.querySelectorAll('[data-energy]').forEach((b) => b.addEventListener('click', () => {
  state.energy = b.dataset.energy;
  renderMatches();
}));

function renderMatches() {
  const seed = state.seed;
  document.querySelectorAll('[data-energy]').forEach((b) => {
    const n = filtered(b.dataset.energy).length;
    b.classList.toggle('on', b.dataset.energy === state.energy);
    b.disabled = n === 0;
    b.title = n ? '' : 'No songs for this one (try the filters)';
  });
  fillGenres();
  const n = activeFilters();
  $('pg-filter-count').textContent = n ? `· ${n}` : '';
  $('pg-filters-btn').classList.toggle('on', n > 0);
  state.matches = filtered(state.energy);
  const ol = $('pg-match-list');
  ol.textContent = '';
  for (const s of state.matches) {
    const li = el('li');
    const b = card(s, reasonFor(seed.bpm, s.bpm, s.rel) + (s.mine ? ' (One of your songs.)' : ''));
    b.addEventListener('click', () => openPlan(s));
    // Point at the song's key on the wheel while the mouse is over it.
    b.addEventListener('mouseenter', () => wheel && wheel.highlight(s.camelot));
    b.addEventListener('mouseleave', () => wheel && wheel.highlight(null));
    b.addEventListener('focus', () => wheel && wheel.highlight(s.camelot));
    li.append(b, appleBadge(s));
    ol.append(li);
  }
  $('pg-match-status').textContent = state.matches.length
    ? `${ENERGY[state.energy]}: ${state.matches.length} song${state.matches.length > 1 ? 's' : ''}. Pick one for the transition plan.`
    : n ? noneMessage() : 'No matching songs yet. Add your own songs under "My songs" on the first screen.';
}

// With filters on and nothing for this energy: say which energy tabs do have songs.
function noneMessage() {
  const others = ['keep', 'build', 'down'].map((e) => [e, filtered(e).length]).filter(([, k]) => k);
  return others.length
    ? `No "${ENERGY[state.energy]}" songs with these filters. Try ${others.map(([e, k]) => `"${ENERGY[e]}" (${k})`).join(' or ')}.`
    : 'No songs match these filters. Try widening them.';
}

// ---------- Screen 3: the plan ----------

function deckCard(box, label, song) {
  box.textContent = '';
  const info = el('div', 'pg-info');
  info.append(el('small', null, label), el('b', null, showTitle(song.title)), el('span', 'pg-artist', song.artist));
  box.append(cover(song, 'big'), info, badges(song), appleBadge(song));
}

// The pair as the lesson engine wants it (lessons/mix.js reads this from the address).
const forLesson = (s) => ({ title: showTitle(s.title), artist: s.artist, bpm: s.bpm, key: camelotText(s.camelot) });
const lessonLink = (own) => 'index.html' + mixHash(state.technique, forLesson(state.seed), forLesson(state.pick), own);

// The pair is kept for this browser tab, so coming back from the lesson (or reloading) finds it again.
const PAIR_KEY = 'djtrainer.playground.pair.v1';

function openPlan(song2) {
  const s1 = state.seed;
  state.pick = song2;
  if (state.planSeed !== s1) { // a new song 1: forget the length typed for the last one
    state.planSeed = s1;
    state.lengthSec = null;
  }
  state.technique = techniqueFor(s1.bpm, song2.bpm);
  sessionStorage.setItem(PAIR_KEY, JSON.stringify({ seed: s1, pick: song2 }));
  const t = TECHNIQUES[state.technique];
  show('plan');
  deckCard($('pg-deck1'), 'DECK 1 · NOW', s1);
  deckCard($('pg-deck2'), 'DECK 2 · NEXT', song2);
  $('pg-tech-name').textContent = t.name;
  $('pg-tech-why').textContent = reasonFor(s1.bpm, song2.bpm, song2.rel ?? keyRelation(s1, song2));
  document.querySelectorAll('.pg-tech-lower').forEach((x) => { x.textContent = t.name.toLowerCase(); });
  $('pg-learn').href = lessonLink(false);
  $('pg-learn-own').href = lessonLink(true);

  // Find them in real mixes: YouTube's own search for both songs, 1001Tracklists (one search per song), Google.
  const plain = (s) => s.title.replace(/\s*[([].*$/, '') || s.title; // "Song (radio Edit)" → "Song": finds every version
  $('pg-yt-search').href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(`${plain(s1)} ${s1.artist} ${plain(song2)} ${song2.artist}`);
  [[s1, 'pg-1001-1'], [song2, 'pg-1001-2']].forEach(([s, id]) => {
    const f = $(id);
    f.querySelector('[name=main_search]').value = `${s.artist} ${plain(s)}`;
    f.querySelector('.pg-1001-name').textContent = plain(s);
  });
  $('pg-1001-google').href = 'https://www.google.com/search?q=' + encodeURIComponent(`site:1001tracklists.com "${s1.title}" "${song2.title}"`);

  // Watch real DJs: the hand-picked clips for this technique load only when asked (YouTube's player sets cookies).
  $('pg-clips').textContent = '';
  $('pg-yt-ask').hidden = false;
}

// One clip: YouTube's own player (no autoplay, nothing on top of it), starting at the move, with its title
// and channel as YouTube gives them.
function addClip(c) {
  const box = el('figure', 'pg-clip');
  const frame = document.createElement('iframe');
  frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(c.videoId)}?start=${c.start || 0}&rel=0`;
  frame.title = c.title;
  frame.allow = 'encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen = true;
  const cap = el('figcaption');
  const link = el('a', null, c.title);
  link.href = `https://www.youtube.com/watch?v=${encodeURIComponent(c.videoId)}&t=${c.start || 0}s`;
  link.target = '_blank';
  link.rel = 'noopener';
  cap.append(link, el('span', 'pg-artist', `${c.channel} · YouTube`));
  box.append(frame, cap);
  $('pg-clips').append(box);
}

$('pg-yt-btn').addEventListener('click', () => {
  CLIPS.filter((c) => c.technique === state.technique).slice(0, 2).forEach(addClip);
  $('pg-yt-ask').hidden = true;
});

// "Do it in rekordbox": screen 4.
$('pg-rb-btn').addEventListener('click', () => openRekordbox());

// ---------- Screen 4: do it in rekordbox ----------

function openRekordbox() {
  const s1 = state.seed;
  show('rekordbox');
  $('pg-rb-tech').textContent = TECHNIQUES[state.technique].name;
  $('pg-rb-name1').textContent = `${showTitle(s1.title)} · ${s1.artist}`;
  $('pg-rb-name2').textContent = `${showTitle(state.pick.title)} · ${state.pick.artist}`;
  $('pg-rb-bpm').value = Math.round(s1.bpm * 10) / 10;
  // Song 1's length: typed earlier, or from Apple Music (art.js), else typed by you.
  const art = known(s1);
  if (state.lengthSec == null && art && art.ms) state.lengthSec = Math.round(art.ms / 1000);
  $('pg-rb-len').value = state.lengthSec != null ? formatTime(state.lengthSec) : '';
  $('pg-rb-status').textContent = '';
  renderCue();
  connectMidi().then((err) => { $('pg-rb-midi').textContent = err || 'FLX4 connected ✓'; });
}

// Where hot cue A goes on song 1: 40 bars before the end (8 to count in, then the last 32).
function renderCue() {
  const bpm = Number($('pg-rb-bpm').value) || state.seed.bpm;
  const { fromEnd, at } = cuePoint(bpm, state.lengthSec);
  $('pg-rb-at1').textContent = at != null ? `At ${formatTime(at)}` : `${formatTime(fromEnd)} before the end`;
  $('pg-rb-mark1').style.left = at != null ? `${(at / state.lengthSec) * 100}%` : '75%';
  $('pg-rb-mark1').title = '40 bars before the end, on the first beat of a bar';
}

$('pg-rb-bpm').addEventListener('input', () => {
  const v = Number($('pg-rb-bpm').value);
  $('pg-rb-bpm').classList.toggle('bad', !(v >= 60 && v <= 200));
  renderCue();
});
$('pg-rb-len').addEventListener('input', () => {
  state.lengthSec = parseTime($('pg-rb-len').value);
  $('pg-rb-len').classList.toggle('bad', !!$('pg-rb-len').value && state.lengthSec == null);
  renderCue();
});

$('pg-rb-open').addEventListener('click', async () => {
  const bpm = Number($('pg-rb-bpm').value);
  if (!(bpm >= 60 && bpm <= 200)) { $('pg-rb-status').textContent = 'Type the BPM rekordbox shows for song 1.'; return; }
  const coach = await openCoach({ tech: state.technique, bpm });
  if (coach.error) { $('pg-rb-status').textContent = coach.error; return; }
  const err = await connectMidi();
  $('pg-rb-midi').textContent = err || 'FLX4 connected ✓';
  $('pg-rb-status').textContent = coach.mode === 'pip' ? 'Coach open. Switch to rekordbox.' : 'Coach open: put it beside rekordbox.';
});

// ---------- Start ----------

// Coming back from a lesson (playground.html#plan or #rekordbox): the last pair is still there.
function restore() {
  const want = location.hash.slice(1);
  if (want !== 'plan' && want !== 'rekordbox') return false;
  let pair = null;
  try { pair = JSON.parse(sessionStorage.getItem(PAIR_KEY)); } catch { /* none */ }
  if (!pair || !pair.seed || !pair.pick) return false;
  pickSeed(pair.seed);
  openPlan(pair.pick);
  if (want === 'rekordbox') openRekordbox();
  return true;
}

renderMine();
if (!restore()) {
  show('search');
  $('pg-q').focus();
}
