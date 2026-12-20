// app.js: the Playground's three screens.
//   1. Search: "What song are you playing?" → GetSongBPM search → pick your song.
//   2. Matches: songs that mix well (from GetSongBPM's "songs at this BPM" and "songs in this key" lists,
//      kept only when a song is in both, so its BPM AND key are known), filtered by energy.
//   3. Plan: when, how, rekordbox steps, YouTube clips, 1001Tracklists.
// The rules themselves are in match.js. All GetSongBPM calls go through our server function /api/songbpm,
// which holds the key. Everything is shown with textContent, so song names can never inject HTML.

import {
  openKeyToCamelot, camelotText, camelotToKey, keyToCamelot, compatibleKeys, bpmRange,
  ENERGY, reasonFor, pickMatches, techniqueFor, TECHNIQUES, rekordboxSteps,
  mixPoint, parseTime, formatTime, relationTo,
} from './match.js';
import { CLIPS } from './clips.js';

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

// Songs you picked before ("your songs"), saved in this browser only. GetSongBPM's lists hold only 250 songs
// per BPM, mostly rock and pop, so your own songs are checked first: if one fits, it's suggested first.
const MINE_KEY = 'djtrainer.playground.mine.v1';
const loadMine = () => { try { return JSON.parse(localStorage.getItem(MINE_KEY)) || []; } catch { return []; } };
function remember(song) {
  const keep = ({ id, title, artist, genres, bpm, camelot }) => ({ id, title, artist, genres, bpm, camelot });
  const list = [keep(song), ...loadMine().filter((s) => s.id !== song.id)].slice(0, 50);
  localStorage.setItem(MINE_KEY, JSON.stringify(list));
}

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

// A song from a GetSongBPM search answer, in our own shape.
function songFrom(s) {
  return {
    id: s.id ?? s.song_id,
    title: s.title ?? s.song_title ?? '?',
    artist: (s.artist && s.artist.name) || '?',
    genres: (s.artist && s.artist.genres) || [],
    bpm: s.tempo != null && s.tempo !== '' ? Number(s.tempo) : null,
    camelot: openKeyToCamelot(s.open_key),
  };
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

// ---------- Screen 2: songs that mix well ----------

async function pickSeed(seed) {
  remember(seed);
  state.seed = seed;
  // Your own songs that fit (BPM within 6%, compatible key) go in first, marked as yours.
  state.candidates = loadMine()
    .map((s) => ({ ...s, rel: s.id === seed.id ? null : relationTo(seed, s), mine: true }))
    .filter((s) => s.rel);
  show('matches');
  const seedBox = $('pg-seed');
  seedBox.textContent = '';
  seedBox.append(el('small', null, 'YOUR SONG'), el('b', null, `${seed.title}`), el('span', 'pg-artist', seed.artist),
    el('span', 'pg-num', `${songLine(seed)} (approximate)`));
  $('pg-match-list').textContent = '';

  // 4 "songs in this key" lists (the compatible keys) + one "songs at this BPM" list per BPM within 6%.
  const keys = compatibleKeys(seed.camelot);
  const bpms = bpmRange(seed.bpm);
  const total = keys.length + bpms.length;
  let done = 0;
  const progress = () => { $('pg-match-status').textContent = `Looking through GetSongBPM's lists… ${++done} of ${total}`; };
  $('pg-match-status').textContent = `Looking through GetSongBPM's lists… 0 of ${total}`;

  const keyJobs = keys.map((k) => () => {
    const { keyOf, mode } = camelotToKey(k.c);
    return api({ mode: 'key', key_of: keyOf, key_mode: mode });
  });
  const bpmJobs = bpms.map((b) => () => api({ mode: 'tempo', bpm: b }));
  const answers = await fewAtATime([...keyJobs, ...bpmJobs], 4, progress);
  if (state.seed !== seed) return; // picked another song meanwhile

  // Every song in a key list: its key, and how that key relates to the seed's.
  const keyOfSong = new Map();
  answers.slice(0, keys.length).forEach((a, i) => {
    for (const s of (a && a.key_of) || []) {
      const raw = s.music_key && s.music_key.raw ? String(s.music_key.raw).split(',').map(Number) : null;
      const c = raw ? keyToCamelot(raw[0], raw[1]) : keys[i].c;
      keyOfSong.set(s.song_id, { c, rel: keys[i].rel });
    }
  });
  // Songs in a BPM list too: now both are known.
  const seen = new Set(state.candidates.map((s) => s.id));
  for (const a of answers.slice(keys.length)) {
    for (const s of (a && a.tempo) || []) {
      const k = keyOfSong.get(s.song_id);
      if (!k || seen.has(s.song_id)) continue;
      seen.add(s.song_id);
      state.candidates.push({
        id: s.song_id, title: s.song_title, artist: (s.artist && s.artist.name) || '?',
        genres: (s.artist && s.artist.genres) || [], bpm: Number(s.tempo), camelot: k.c, rel: k.rel,
      });
    }
  }
  const failed = answers.filter((a) => a && a.failed).length;
  // Start on the first energy that has songs (usually "keep").
  state.energy = ['keep', 'build', 'down'].find((e) => pickMatches(seed, state.candidates, e).length) || 'keep';
  renderMatches(failed);
}

document.querySelectorAll('[data-energy]').forEach((b) => b.addEventListener('click', () => {
  state.energy = b.dataset.energy;
  renderMatches();
}));

function renderMatches(failed = 0) {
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
    : 'No matching songs found in GetSongBPM\'s lists.';
  if (failed) $('pg-match-status').textContent += ` (${failed} list${failed > 1 ? 's' : ''} didn't load, so some songs may be missing.)`;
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
$('pg-q').focus();
