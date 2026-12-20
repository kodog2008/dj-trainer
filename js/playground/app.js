// app.js: the Playground's three screens.
//   1. Search: "What song are you playing?" → GetSongBPM search → pick your song.
//   2. Matches: songs that mix well, from "My songs" (songs you pasted in) first, then the built-in list of
//      well-known dance songs (catalog.js, BPM and key looked up on GetSongBPM in advance), filtered by energy.
//   3. Plan: when, how, rekordbox steps, YouTube clips, 1001Tracklists.
// The rules themselves are in match.js. All GetSongBPM calls go through our server function /api/songbpm,
// which holds the key. Everything is shown with textContent, so song names can never inject HTML.

import {
  camelotText,
  ENERGY, reasonFor, pickMatches, techniqueFor, TECHNIQUES, rekordboxSteps,
  mixPoint, parseTime, formatTime, relationTo,
} from './match.js';
import { CLIPS } from './clips.js';
import { CATALOG } from './catalog.js';
import { toSong, splitPaste, lookupLine, norm } from './lookup.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

// What the page knows so far (also read by the test, as window.playground).
const state = { screen: 'search', results: [], seed: null, candidates: [], energy: 'keep', matches: [], pick: null, planSeed: null, technique: null, lengthSec: null, requests: 0 };
window.playground = state;

// "My songs": songs you pasted in (e.g. your rekordbox playlist), with their BPM and key, saved in this browser
// only. They're suggested first whenever they fit.
const MINE_KEY = 'djtrainer.playground.mine.v1';
const MAX_MINE = 500;
const loadMine = () => { try { return JSON.parse(localStorage.getItem(MINE_KEY)) || []; } catch { return []; } };
const saveMine = (list) => localStorage.setItem(MINE_KEY, JSON.stringify(list.slice(0, MAX_MINE)));

// ---------- Talking to our server function ----------

async function api(params) {
  state.requests++;
  const r = await fetch('/api/songbpm?' + new URLSearchParams(params));
  const data = await r.json().catch(() => ({ error: 'The server sent something unexpected.' }));
  if (!r.ok || data.error) throw new Error(data.error || `Error ${r.status}`);
  return data;
}

// Runs jobs a few at a time (not 19 at once), calling onDone after each.
async function fewAtATime(jobs, many, onDone) {
  const out = new Array(jobs.length);
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const i = next++;
      try { out[i] = await jobs[i](); } catch (e) { out[i] = { failed: e.message }; }
      onDone();
    }
  }
  await Promise.all(Array.from({ length: many }, worker));
  return out;
}

// A song from a GetSongBPM search answer, in our own shape (lookup.js; BPMs under 80 are doubled).
function songFrom(s) {
  const song = toSong(s);
  if (!(Number(s.tempo) > 0)) { song.bpm = null; delete song.doubled; } // no BPM known
  return song;
}

// ---------- Screens ----------

function show(screen) {
  state.screen = screen;
  for (const s of ['search', 'matches', 'plan']) $(`pg-${s}`).hidden = s !== screen;
  const n = { search: 1, matches: 2, plan: 3 }[screen];
  document.querySelectorAll('.pg-steps span').forEach((sp) => sp.classList.toggle('here', +sp.dataset.step === n));
  window.scrollTo(0, 0);
}

document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => show(b.dataset.back)));

const songLine = (s) => `${s.bpm != null ? `≈${Math.round(s.bpm)} BPM` : 'BPM unknown'} · ${s.camelot ? `key ${camelotText(s.camelot)}` : 'key unknown'}`;

// ---------- Screen 1: search ----------

$('pg-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('pg-q').value.trim();
  if (text.length < 2) { $('pg-search-status').textContent = 'Type at least 2 letters.'; return; }
  // "Song - Artist" searches for both.
  const [song, artist] = text.split(/\s+-\s+/);
  $('pg-search-status').textContent = 'Searching…';
  $('pg-results').textContent = '';
  try {
    const data = await api(artist ? { mode: 'search', q: song, artist } : { mode: 'search', q: song });
    const list = Object.values(data).find(Array.isArray) || [];
    // Same song + artist + BPM + key listed twice? Show it once.
    const seen = new Set();
    state.results = list.map(songFrom).filter((s) => {
      const k = `${s.title}|${s.artist}|${s.bpm}|${camelotText(s.camelot)}`.toLowerCase();
      return seen.has(k) ? false : seen.add(k);
    });
    renderResults();
  } catch (err) {
    $('pg-search-status').textContent = /no results|not found/i.test(err.message) ? 'No songs found. Try the artist after a dash.' : err.message;
  }
});

function renderResults() {
  const ol = $('pg-results');
  ol.textContent = '';
  for (const s of state.results) {
    const li = el('li', 'pg-song');
    const usable = s.bpm != null && s.camelot;
    const b = el('button', 'pg-song-btn');
    b.disabled = !usable;
    b.append(el('b', null, s.title), el('span', 'pg-artist', s.artist), el('span', 'pg-num', usable ? songLine(s) : 'No BPM or key for this one'));
    b.addEventListener('click', () => pickSeed(s));
    li.append(b);
    ol.append(li);
  }
  $('pg-search-status').textContent = state.results.length
    ? 'Pick your song. BPM and key are approximate (from GetSongBPM): check them in rekordbox.'
    : 'No songs found. Try the artist after a dash.';
}

// ---------- My songs (on screen 1) ----------

function renderMine(notFound = null) {
  const mine = loadMine();
  $('pg-mine-count').textContent = mine.length ? `(${mine.length})` : '';
  const ol = $('pg-mine-list');
  ol.textContent = '';
  for (const s of mine) {
    const li = el('li', 'pg-mine-song');
    const pick = el('button', 'pg-mine-pick');
    pick.title = 'Mix from this song';
    pick.append(el('b', null, s.title), el('span', 'pg-artist', ` ${s.artist}`), el('span', 'pg-num', ` ${songLine(s)}`));
    pick.addEventListener('click', () => pickSeed(s));
    const del = el('button', 'pg-mine-del', '✕');
    del.title = 'Remove from My songs';
    del.setAttribute('aria-label', `Remove ${s.title}`);
    del.addEventListener('click', () => { saveMine(loadMine().filter((x) => x.id !== s.id)); renderMine(); });
    li.append(pick, del);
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

function pickSeed(seed) {
  state.seed = seed;
  show('matches');
  const seedBox = $('pg-seed');
  seedBox.textContent = '';
  seedBox.append(el('small', null, 'YOUR SONG'), el('b', null, `${seed.title}`), el('span', 'pg-artist', seed.artist),
    el('span', 'pg-num', `${songLine(seed)} (approximate)`));

  // Everything that fits (BPM within 6%, a compatible key): My songs first, then the built-in list.
  // The same song is only counted once (by its id, or by its title and artist).
  const seen = new Set([seed.id, `${norm(seed.title)}|${norm(seed.artist)}`]);
  state.candidates = [];
  for (const [list, mine] of [[loadMine(), true], [CATALOG, false]]) {
    for (const s of list) {
      const key = `${norm(s.title)}|${norm(s.artist)}`;
      if (seen.has(s.id) || seen.has(key)) continue;
      const rel = relationTo(seed, s);
      if (!rel) continue;
      seen.add(s.id);
      seen.add(key);
      state.candidates.push({ ...s, rel, mine });
    }
  }
  // Start on the first energy that has songs (usually "keep").
  state.energy = ['keep', 'build', 'down'].find((e) => pickMatches(seed, state.candidates, e).length) || 'keep';
  renderMatches();
}

document.querySelectorAll('[data-energy]').forEach((b) => b.addEventListener('click', () => {
  state.energy = b.dataset.energy;
  renderMatches();
}));

function renderMatches() {
  const seed = state.seed;
  document.querySelectorAll('[data-energy]').forEach((b) => {
    const n = pickMatches(seed, state.candidates, b.dataset.energy).length;
    b.classList.toggle('on', b.dataset.energy === state.energy);
    b.disabled = n === 0;
    b.title = n ? '' : 'No songs found for this one';
  });
  state.matches = pickMatches(seed, state.candidates, state.energy);
  const ol = $('pg-match-list');
  ol.textContent = '';
  for (const s of state.matches) {
    const li = el('li', 'pg-song');
    const b = el('button', 'pg-song-btn');
    b.append(el('b', null, s.title), el('span', 'pg-artist', s.artist), el('span', 'pg-num', songLine(s)),
      el('span', 'pg-reason', reasonFor(seed.bpm, s.bpm, s.rel) + (s.mine ? ' (One of your songs.)' : '')));
    b.addEventListener('click', () => openPlan(s));
    li.append(b);
    ol.append(li);
  }
  $('pg-match-status').textContent = state.matches.length
    ? `${ENERGY[state.energy]}: ${state.matches.length} song${state.matches.length > 1 ? 's' : ''}. Pick one for the transition plan.`
    : 'No matching songs yet. Add your own songs under "My songs" on the first screen.';
}

// ---------- Screen 3: the plan ----------

function openPlan(song2) {
  const s1 = state.seed;
  state.pick = song2;
  if (state.planSeed !== s1) { // a new song 1: forget the length typed for the last one
    state.planSeed = s1;
    state.lengthSec = null;
    $('pg-length').value = '';
    $('pg-length').classList.remove('bad');
  }
  state.technique = techniqueFor(s1.bpm, song2.bpm);
  const t = TECHNIQUES[state.technique];
  show('plan');
  $('pg-s1-title').textContent = s1.title;
  $('pg-s1-info').textContent = `${s1.artist} · ${songLine(s1)}`;
  $('pg-s2-title').textContent = song2.title;
  $('pg-s2-info').textContent = `${song2.artist} · ${songLine(song2)}`;
  $('pg-tech-name').textContent = t.name;
  $('pg-tech-why').textContent = `${reasonFor(s1.bpm, song2.bpm, song2.rel)} ${t.why}`;
  document.querySelectorAll('.pg-tech-lower').forEach((x) => { x.textContent = t.name.toLowerCase(); });
  renderWhen();

  // 1001Tracklists: one search per song, plus a Google fallback.
  [[s1, 'pg-1001-1'], [song2, 'pg-1001-2']].forEach(([s, id]) => {
    const f = $(id);
    const title = s.title.replace(/\s*[([].*$/, '') || s.title; // "Song (radio Edit)" → "Song": finds every version
    f.querySelector('[name=main_search]').value = `${s.artist} ${title}`;
    f.querySelector('.pg-1001-name').textContent = s.title;
  });
  $('pg-1001-google').href = 'https://www.google.com/search?q=' + encodeURIComponent(`site:1001tracklists.com "${s1.title}" "${song2.title}"`);

  // Watch real DJs: hand-picked clips first (they start at the right moment); YouTube search only on request.
  $('pg-clips').textContent = '';
  $('pg-yt-status').textContent = '';
  const picked = CLIPS.filter((c) => c.technique === state.technique);
  picked.forEach(addClip);
  $('pg-yt-ask').hidden = false;
}

function renderWhen() {
  const s1 = state.seed;
  const { outroSec, startSec } = mixPoint(s1.bpm, state.lengthSec);
  $('pg-when').textContent = startSec != null
    ? `Start deck 2 at ${formatTime(startSec)} on deck 1 (the last 32 bars, ${formatTime(outroSec)} before the end).`
    : `Start deck 2 about ${formatTime(outroSec)} before deck 1 ends (its last 32 bars). Type song 1's length for the exact time.`;
  const ol = $('pg-steps');
  ol.textContent = '';
  for (const step of rekordboxSteps(state.technique, s1, state.pick, state.lengthSec)) ol.append(el('li', null, step));
}

$('pg-length').addEventListener('input', () => {
  state.lengthSec = parseTime($('pg-length').value);
  $('pg-length').classList.toggle('bad', !!$('pg-length').value && state.lengthSec == null);
  renderWhen();
});

// One clip: YouTube's own player (no autoplay, nothing on top of it), its title and channel as YouTube gives
// them, and a "start at" box to jump to a moment you found yourself.
function addClip(c) {
  const box = el('figure', 'pg-clip');
  const frame = document.createElement('iframe');
  const src = (start) => `https://www.youtube.com/embed/${encodeURIComponent(c.videoId)}${start ? `?start=${start}` : ''}`;
  frame.src = src(c.start || 0);
  frame.title = c.title;
  frame.allow = 'encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen = true;
  const cap = el('figcaption');
  const link = el('a', null, c.title);
  link.href = `https://www.youtube.com/watch?v=${encodeURIComponent(c.videoId)}`;
  link.target = '_blank';
  link.rel = 'noopener';
  cap.append(link, el('span', 'pg-artist', ` ${c.channel} · on YouTube`));
  const jump = el('label', 'pg-jump', 'Start at ');
  const input = el('input');
  input.placeholder = c.start ? formatTime(c.start) : '0:00';
  input.maxLength = 6;
  input.addEventListener('change', () => {
    const t = parseTime(input.value);
    if (t != null) frame.src = src(t);
  });
  jump.append(input);
  cap.append(jump);
  box.append(frame, cap);
  $('pg-clips').append(box);
}

// Decodes &amp; &#39; etc. in YouTube's titles (shown as written, just not as code).
const decode = (t) => new DOMParser().parseFromString(String(t), 'text/html').documentElement.textContent;

$('pg-yt-btn').addEventListener('click', async () => {
  const t = TECHNIQUES[state.technique];
  $('pg-yt-status').textContent = 'Asking YouTube…';
  try {
    const r = await fetch('/api/youtube?technique=' + state.technique);
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'error');
    const have = new Set([...document.querySelectorAll('#pg-clips iframe')].map((f) => f.src.split('/embed/')[1].split('?')[0]));
    data.videos.filter((v) => !have.has(v.videoId)).forEach((v) => addClip({ ...v, title: decode(v.title), channel: decode(v.channel), start: 0 }));
    $('pg-yt-ask').hidden = true;
    $('pg-yt-status').textContent = data.videos.length ? 'Tip: skip to the transition, then type its time in "Start at" to jump back to it.' : 'YouTube found nothing.';
  } catch {
    $('pg-yt-status').textContent = '';
    const a = el('a', null, `Search YouTube for "${t.youtube}"`);
    a.href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(t.youtube);
    a.target = '_blank';
    a.rel = 'noopener';
    $('pg-yt-status').append('Clips can\'t be shown here right now. ', a, ' instead.');
  }
});

show('search');
renderMine();
$('pg-q').focus();
