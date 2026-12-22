// deckstrip.js
// The deck strips at the top of the page: one per deck, with
//   - the track name, BPM, tempo change and where you are (bar and beat),
//   - a menu of built-in practice tracks, a button to load your own file, and tools to fix
//     the BPM and bar 1,
//   - a scrolling waveform (the playhead stays in the middle, the music moves past it)
//     with beat lines, bar lines and 8- and 16-bar phrase markers,
//   - an overview of the whole track. Click it to jump.
//   - hot cues (numbered green flags), the loop (shaded yellow), and SYNC / LOOP badges.
//
// The drawing uses <canvas>: a box on the page you can draw pixels into with code.
// It is redrawn about 60 times a second, so the waveform scrolls smoothly.

import { snapToHit } from '../audio/analyze.js';
import { PRACTICE_TRACKS } from '../audio/housetracks.js';
import { PRACTICE_BEATS } from '../audio/testbeats.js';

const BEATS_ON_SCREEN = 16; // the scrolling waveform shows 4 bars
const COLOURS = { 1: '#36c5f0', 2: '#f05fa6' };

export function createDeckStrips(container, engine, { onError }) {
  const strips = engine.decks.map((deck) => buildStrip(container, engine, deck, onError));
  function frame() {
    for (const strip of strips) strip.draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return strips;
}

function buildStrip(container, engine, deck, onError) {
  const n = deck.number;
  const el = document.createElement('section');
  el.className = 'deck-strip';
  el.dataset.deck = n;
  el.innerHTML = `
    <div class="strip-head">
      <span class="deck-badge" style="background:${COLOURS[n]}">${n}</span>
      <span class="track-name">No track loaded</span>
      <span class="where"></span>
      <span class="spacer"></span>
      <span class="state-badge loop" hidden></span>
      <span class="state-badge sync" hidden>SYNC</span>
      <span class="key" title="Key on the Camelot wheel: neighbours (like 8A, 7A, 9A and 8B) mix well"></span>
      <span class="tempo"></span>
      <span class="bpm">—</span><span class="bpm-unit">BPM</span>
    </div>
    <div class="strip-tools">
      <select class="track-pick" title="Practice tracks made by the app">
        <option value="">Choose a practice track…</option>
        <optgroup label="Practice tracks (made by the app)">
          ${PRACTICE_TRACKS.map((t) => `<option value="${t.id}" title="${t.about}">${t.name} · ${t.style} · ${t.bpm} BPM · ${t.key}</option>`).join('')}
        </optgroup>
        <optgroup label="Simple beats (a plain loop)">
          ${PRACTICE_BEATS.map((b, i) => `<option value="beat-${i}">${b.name.replace(' (made by the app)', '')} · ${b.bpm} BPM</option>`).join('')}
        </optgroup>
      </select>
      <label class="file-btn small-btn">Your own file…<input type="file" accept="audio/*" hidden></label>
      <span class="sep"></span>
      <label class="bpm-edit">Track BPM <input type="number" step="0.01" min="40" max="250" disabled></label>
      <button class="small-btn double" disabled title="Double the BPM">×2</button>
      <button class="small-btn half" disabled title="Halve the BPM">÷2</button>
      <button class="small-btn tap" disabled title="Tap along with the beat (4 taps or more)">Tap</button>
      <span class="sep"></span>
      <button class="small-btn set-bar1" disabled>Set bar 1</button>
      <span class="strip-msg"></span>
    </div>
    <canvas class="wave"></canvas>
    <canvas class="overview"></canvas>`;
  container.appendChild(el);

  const $ = (sel) => el.querySelector(sel);
  const wave = $('.wave');
  const overview = $('.overview');
  const message = (text) => ($('.strip-msg').textContent = text);
  let settingBar1 = false;
  let overviewImage = null; // the whole-track picture, drawn once per track
  let taps = [];

  // ---------- Loading ----------
  async function loadFile(file) {
    if (!file) return;
    message(`Reading ${file.name}… (it stays on your computer)`);
    try {
      await engine.loadFile(n, file);
      $('.track-pick').value = '';
      message('');
    } catch (err) {
      message('');
      onError(`Couldn't read "${file.name}". Try an MP3, WAV, AAC or FLAC file. (${err.message})`);
    }
  }
  $('input[type=file]').addEventListener('change', (e) => loadFile(e.target.files[0]));
  // Practice tracks are made on the spot. Show a message first, so the page doesn't
  // look frozen for the half second it takes.
  // (`id` can also be a whole track object, from a Playground lesson: it isn't in the menu.)
  let wanted = null; // the last track asked for (if another is asked for while one is being made, the last one wins)
  async function loadPractice(id) {
    if (!id) return;
    wanted = id;
    $('.track-pick').value = typeof id === 'object' ? '' : id;
    if (typeof id === 'string' && id.startsWith('beat-')) {
      engine.loadPracticeBeat(n, Number(id.slice(5)));
      return;
    }
    message('Making the track…');
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
    if (wanted !== id) return; // something else was chosen meanwhile
    engine.loadPracticeTrack(n, id);
    message('');
  }
  $('.track-pick').addEventListener('change', (e) => loadPractice(e.target.value));
  // Drag and drop a file onto the strip.
  el.addEventListener('dragover', (e) => {
    e.preventDefault();
    el.classList.add('drop-here');
  });
  el.addEventListener('dragleave', () => el.classList.remove('drop-here'));
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    el.classList.remove('drop-here');
    loadFile(e.dataTransfer.files[0]);
  });

  // ---------- Fixing the BPM and bar 1 ----------
  $('.bpm-edit input').addEventListener('change', (e) => deck.setBpm(parseFloat(e.target.value)));
  $('.double').addEventListener('click', () => deck.setBpm(deck.bpm * 2));
  $('.half').addEventListener('click', () => deck.setBpm(deck.bpm / 2));
  $('.tap').addEventListener('click', () => {
    // Tap tempo: the average time between your taps is one beat.
    const now = performance.now();
    if (taps.length && now - taps[taps.length - 1] > 2000) taps = []; // a long pause starts again
    taps = [...taps, now].slice(-9);
    if (taps.length < 4) {
      message(`Keep tapping… (${taps.length})`);
      return;
    }
    const gap = (taps[taps.length - 1] - taps[0]) / (taps.length - 1);
    // Taps are at the speed you HEAR, so take the tempo slider back out.
    deck.setBpm(Math.round((60000 / gap / (1 + deck.tempoPct / 100)) * 10) / 10);
    message(`Tapped ${deck.bpm} BPM`);
  });
  $('.set-bar1').addEventListener('click', () => {
    settingBar1 = !settingBar1;
    el.classList.toggle('setting-bar1', settingBar1);
    message(settingBar1 ? 'Click the waveform where bar 1 starts (the "1" of the first bar).' : '');
  });
  wave.addEventListener('click', (e) => {
    if (!settingBar1 || !deck.loaded) return;
    const t = timeAtX(e.offsetX * devicePixelRatio);
    deck.setBar1(snapToHit(deck.analysis, deck.buffer, t));
    settingBar1 = false;
    el.classList.remove('setting-bar1');
    message(`Bar 1 set at ${formatTime(deck.bar1, true)}`);
  });
  overview.addEventListener('click', (e) => {
    if (deck.loaded) deck.seek((e.offsetX / overview.clientWidth) * deck.duration);
  });

  // When the deck changes (new track, new BPM...), update the text and buttons.
  deck.onChange(() => {
    const loaded = deck.loaded;
    $('.track-name').textContent = !loaded ? 'No track loaded' : deck.analysis.style ? `${deck.name} · ${deck.analysis.style}` : deck.name;
    $('.key').textContent = loaded && deck.analysis.key ? deck.analysis.key : '';
    $('.key').hidden = !(loaded && deck.analysis.key);
    for (const b of el.querySelectorAll('.bpm-edit input, .double, .half, .tap, .set-bar1')) b.disabled = !loaded;
    const input = $('.bpm-edit input');
    if (document.activeElement !== input) input.value = loaded ? deck.bpm.toFixed(2) : '';
    overviewImage = null; // redraw the overview
  });

  // ---------- Drawing ----------
  // How the waveform is laid out: the playhead in the middle, BEATS_ON_SCREEN beats across.
  function view() {
    const width = wave.width;
    const secondsAcross = BEATS_ON_SCREEN * (deck.bpm ? deck.beatLength() : 0.5);
    // What you SEE should match what you HEAR, and speakers play a few milliseconds
    // behind the audio clock, so the picture is held back by that delay.
    const delay = deck.playing ? (engine.ctx.outputLatency || 0) + (engine.ctx.baseLatency || 0) : 0;
    const pos = Math.max(0, deck.position() - delay * deck.rate());
    return { width, pos, perPixel: secondsAcross / width };
  }
  function timeAtX(x) {
    const { width, pos, perPixel } = view();
    return pos + (x - width / 2) * perPixel;
  }

  function fitCanvas(canvas) {
    const w = Math.round(canvas.clientWidth * devicePixelRatio);
    const h = Math.round(canvas.clientHeight * devicePixelRatio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      return true;
    }
    return false;
  }

  function draw() {
    if (!wave.clientWidth) return; // hidden (during a lesson the stage covers the page): nothing to draw
    if (fitCanvas(overview)) overviewImage = null;
    fitCanvas(wave);
    updateText();
    drawWave();
    drawOverview();
  }

  function updateText() {
    if (!deck.loaded) {
      $('.where').textContent = '';
      $('.bpm').textContent = '—';
      $('.tempo').textContent = '';
      return;
    }
    const pos = deck.position();
    const beat = deck.beatAt(pos);
    const bar = Math.floor(beat / 4) + 1;
    const beatInBar = (((Math.floor(beat) % 4) + 4) % 4) + 1;
    $('.where').textContent = `${formatTime(pos)} / ${formatTime(deck.duration)} · ${beat < 0 ? 'before bar 1' : `bar ${bar}.${beatInBar}`}`;
    $('.bpm').textContent = deck.effectiveBpm().toFixed(2);
    $('.sync').hidden = !deck.synced;
    const loopBadge = $('.state-badge.loop');
    loopBadge.hidden = !deck.loop?.on;
    if (deck.loop?.on) loopBadge.textContent = `LOOP ${formatBeats(deck.loopBeats())}`;
    const pct = deck.tempoPct;
    $('.tempo').textContent = `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
  }

  function drawWave() {
    const g = wave.getContext('2d');
    const { width: W, height: H } = wave;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#0b0d11';
    g.fillRect(0, 0, W, H);
    const px = devicePixelRatio;
    if (!deck.loaded) {
      g.fillStyle = '#8b93a7';
      g.font = `${13 * px}px system-ui`;
      g.textAlign = 'center';
      g.fillText('Choose a practice track above, or drop a music file here', W / 2, H / 2 + 4 * px);
      return;
    }
    const { pos, perPixel } = view();
    const { peaks, lows, slice } = deck.analysis;
    const mid = H / 2;

    // The waveform: one thin bar per pixel column. Dim = all sound, bright = bass.
    const step = Math.max(1, Math.ceil(perPixel / slice));
    for (let x = 0; x < W; x++) {
      const t = pos + (x - W / 2) * perPixel;
      if (t < 0 || t > deck.duration) continue;
      const i = Math.floor(t / slice);
      let p = 0, l = 0;
      for (let j = i; j < i + step && j < peaks.length; j++) {
        if (peaks[j] > p) p = peaks[j];
        if (lows[j] > l) l = lows[j];
      }
      g.fillStyle = x < W / 2 ? '#3a4457' : '#56627a'; // played part slightly darker
      g.fillRect(x, mid - p * mid * 0.95, 1, p * H * 0.95);
      g.fillStyle = COLOURS[deck.number];
      g.fillRect(x, mid - l * mid * 0.95, 1, l * H * 0.95);
    }

    const xOf = (t) => W / 2 + (t - pos) / perPixel;

    // The loop: a yellow shaded area between IN and OUT (just a line at IN while waiting for OUT).
    if (deck.loop) {
      const a = xOf(deck.loop.in);
      g.fillStyle = deck.loop.on ? 'rgba(255,210,63,0.22)' : 'rgba(255,210,63,0.12)';
      if (deck.loop.out !== null) g.fillRect(a, 0, xOf(deck.loop.out) - a, H);
      g.fillStyle = '#ffd23f';
      g.fillRect(a - px, 0, 2 * px, H);
      if (deck.loop.out !== null) g.fillRect(xOf(deck.loop.out) - px, 0, 2 * px, H);
    }

    // The beat grid. Built-in tracks also name their sections (Intro, Breakdown...).
    const sectionAt = new Map((deck.analysis.sections || []).map((s) => [s.startBar * 4, s.name]));
    const first = Math.ceil(deck.beatAt(pos - (W / 2) * perPixel));
    const last = Math.floor(deck.beatAt(pos + (W / 2) * perPixel));
    g.font = `${10 * px}px system-ui`;
    g.textAlign = 'left';
    for (let k = first; k <= last; k++) {
      const x = Math.round(W / 2 + (deck.timeOfBeat(k) - pos) / perPixel);
      let colour = 'rgba(255,255,255,0.18)', lineWidth = 1, text = null;
      if (k >= 0 && k % 64 === 0) {
        colour = '#ff7a45'; lineWidth = 3; text = `16 bars · bar ${k / 4 + 1}`; // 16-bar phrase
      } else if (k >= 0 && k % 32 === 0) {
        colour = '#ffd23f'; lineWidth = 2; text = `8 bars · bar ${k / 4 + 1}`; // 8-bar phrase
      } else if (k % 4 === 0) {
        colour = 'rgba(255,255,255,0.55)'; text = k >= 0 ? `${k / 4 + 1}` : null; // bar line
      }
      if (sectionAt.has(k)) text = `${sectionAt.get(k).toUpperCase()} · bar ${k / 4 + 1}`;
      g.fillStyle = colour;
      g.fillRect(x - Math.floor((lineWidth * px) / 2), 0, lineWidth * px, H);
      if (text) {
        g.fillStyle = colour;
        g.fillText(text, x + 3 * px, 11 * px);
      }
    }

    // Lesson guides: a purple dashed line where the lesson wants you to do something,
    // and the bar it's in shaded purple (guide.until = where the shading ends).
    g.font = `bold ${10 * px}px system-ui`;
    g.textAlign = 'left';
    for (const guide of deck.guides) {
      const x = xOf(guide.time);
      if (guide.until) {
        g.fillStyle = 'rgba(157, 140, 255, 0.22)';
        g.fillRect(x, 0, xOf(guide.until) - x, H);
      }
      if (x < -200 * px || x > W + 20 * px) continue;
      g.fillStyle = '#9d8cff';
      for (let y = 0; y < H; y += 8 * px) g.fillRect(x - px, y, 2 * px, 5 * px);
      const w = g.measureText(guide.label).width;
      g.fillStyle = 'rgba(11,13,17,0.85)'; // a dark box behind the label, so it's readable
      g.fillRect(x + 2 * px, H - 31 * px, w + 6 * px, 15 * px);
      g.fillStyle = '#c9c0ff';
      g.fillText(guide.label, x + 5 * px, H - 20 * px);
    }

    // Cue point: an orange triangle at the bottom.
    const cueX = W / 2 + (deck.cuePoint - pos) / perPixel;
    if (cueX >= 0 && cueX <= W) {
      g.fillStyle = '#ffb020';
      g.beginPath();
      g.moveTo(cueX, H - 10 * px);
      g.lineTo(cueX - 6 * px, H);
      g.lineTo(cueX + 6 * px, H);
      g.fill();
    }

    // Hot cues: a green line with its pad number in a little flag at the bottom.
    g.font = `bold ${10 * px}px system-ui`;
    g.textAlign = 'center';
    deck.hotCues.forEach((t, i) => {
      if (t === null) return;
      const x = xOf(t);
      if (x < -20 * px || x > W + 20 * px) return;
      g.fillStyle = '#3ecf8e';
      g.fillRect(x - px / 2, 0, px, H);
      g.fillRect(x, H - 14 * px, 14 * px, 14 * px);
      g.fillStyle = '#06140d';
      g.fillText(String(i + 1), x + 7 * px, H - 3.5 * px);
    });

    // The playhead: the line in the middle is "now".
    g.fillStyle = '#ffffff';
    g.fillRect(W / 2 - px, 0, 2 * px, H);
  }

  function drawOverview() {
    const g = overview.getContext('2d');
    const { width: W, height: H } = overview;
    if (!deck.loaded) {
      g.fillStyle = '#0b0d11';
      g.fillRect(0, 0, W, H);
      return;
    }
    if (!overviewImage) overviewImage = makeOverviewImage(W, H);
    g.drawImage(overviewImage, 0, 0);
    // Darken what has already played.
    const x = (deck.position() / deck.duration) * W;
    g.fillStyle = 'rgba(15,17,21,0.55)';
    g.fillRect(0, 0, x, H);
    // Loop, hot cues, cue point and playhead.
    if (deck.loop?.out) {
      g.fillStyle = 'rgba(255,210,63,0.5)';
      const a = (deck.loop.in / deck.duration) * W;
      g.fillRect(a, 0, Math.max(2, ((deck.loop.out - deck.loop.in) / deck.duration) * W), H);
    }
    g.fillStyle = '#3ecf8e';
    for (const t of deck.hotCues) if (t !== null) g.fillRect((t / deck.duration) * W, 0, devicePixelRatio, H);
    g.fillStyle = '#9d8cff';
    for (const guide of deck.guides) g.fillRect((guide.time / deck.duration) * W - devicePixelRatio, 0, 2 * devicePixelRatio, H);
    g.fillStyle = '#ffb020';
    g.fillRect((deck.cuePoint / deck.duration) * W - devicePixelRatio, 0, 2 * devicePixelRatio, H);
    g.fillStyle = '#ffffff';
    g.fillRect(x - devicePixelRatio, 0, 2 * devicePixelRatio, H);
  }

  // The whole track squeezed into the overview, with a tick every 16 bars.
  function makeOverviewImage(W, H) {
    const image = document.createElement('canvas');
    image.width = W;
    image.height = H;
    const g = image.getContext('2d');
    g.fillStyle = '#0b0d11';
    g.fillRect(0, 0, W, H);
    const { peaks } = deck.analysis;
    const perColumn = peaks.length / W;
    g.fillStyle = COLOURS[deck.number];
    for (let x = 0; x < W; x++) {
      let p = 0;
      for (let j = Math.floor(x * perColumn); j < (x + 1) * perColumn; j++) p = Math.max(p, peaks[j] || 0);
      g.fillRect(x, H / 2 - p * H * 0.45, 1, p * H * 0.9);
    }
    g.fillStyle = 'rgba(255,122,69,0.8)';
    for (let k = 0; deck.timeOfBeat(k) < deck.duration; k += 64) {
      g.fillRect((deck.timeOfBeat(k) / deck.duration) * W, H - 4 * devicePixelRatio, devicePixelRatio, 4 * devicePixelRatio);
    }
    // Built-in tracks: a line and a name where each section starts.
    g.font = `${10 * devicePixelRatio}px system-ui`;
    g.textAlign = 'left';
    for (const s of deck.analysis.sections || []) {
      const x = (deck.timeOfBeat(s.startBar * 4) / deck.duration) * W;
      g.fillStyle = 'rgba(255,255,255,0.7)';
      g.fillRect(x, 0, devicePixelRatio, H);
      g.fillText(s.name, x + 3 * devicePixelRatio, 10 * devicePixelRatio);
    }
    return image;
  }

  return { el, draw, loadPractice };
}

// Loop lengths the way DJs say them: 4, 1/2, 1/8 ...
function formatBeats(b) {
  if (b >= 1) return String(Math.round(b * 100) / 100);
  return `1/${Math.round(1 / b)}`;
}

function formatTime(t, precise = false) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return precise ? `${m}:${s.toFixed(3).padStart(6, '0')}` : `${m}:${Math.floor(s).toString().padStart(2, '0')}`;
}
