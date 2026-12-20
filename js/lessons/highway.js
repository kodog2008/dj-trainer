// highway.js
// The move highway: the main thing to watch during a lesson. Each deck gets a lane with
// its waveform, and the moves coming up are coloured blocks on it ("LOW ↓ Deck 1",
// "PLAY Deck 2") that scroll towards the hit line in time with the music. When a block's
// front edge reaches the line, that's the moment to do it. Long moves (fades) are long
// blocks. The hit line flashes on every beat, brighter on the "1" of each bar.
//
// Time on the highway is counted in the main deck's beats (see plan.js). A deck that
// isn't the main one has an `offset`: its beat + offset = the main deck's beat at the
// same moment. So deck 2's waveform and moves sit exactly where they'll be heard.

import { RATINGS } from './score.js';

export const DECK_COLOURS = { 1: '#36c5f0', 2: '#f05fa6' };
const AHEAD = 16; // beats shown ahead of the hit line (4 bars)
const BEHIND = 4; // beats shown after it

export function createHighway(canvas, engine) {
  const g = canvas.getContext('2d');

  function fit() {
    const w = Math.round(canvas.clientWidth * devicePixelRatio);
    const h = Math.round(canvas.clientHeight * devicePixelRatio);
    if (w && h && (canvas.width !== w || canvas.height !== h)) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  // model: { mainNow, mainPlaying, lanes: [{ deck, offset }], blocks: [{ deck, b0, b1, label, state, rating }] }
  function draw(model) {
    fit();
    const W = canvas.width;
    const H = canvas.height;
    const px = devicePixelRatio;
    g.clearRect(0, 0, W, H);
    if (!model) return;
    const hitX = Math.round(W * (BEHIND / (AHEAD + BEHIND)));
    const perBeat = (W - hitX) / AHEAD;
    const xOf = (mainBeat) => hitX + (mainBeat - model.mainNow) * perBeat;
    const laneH = H / model.lanes.length;

    model.lanes.forEach((lane, li) => {
      const top = li * laneH;
      const deck = engine.deck(lane.deck);
      const colour = DECK_COLOURS[lane.deck];
      g.fillStyle = li % 2 ? '#0d1017' : '#0b0d13';
      g.fillRect(0, top, W, laneH);

      // The waveform, dim, so the move blocks stand out.
      if (deck.loaded && deck.analysis) {
        const { peaks, lows, slice } = deck.analysis;
        const mid = top + laneH / 2;
        const amp = laneH * 0.42;
        for (let x = 0; x < W; x += 2) {
          const beat = model.mainNow + (x - hitX) / perBeat - lane.offset;
          const t = deck.timeOfBeat(beat);
          if (t < 0 || t > deck.duration) continue;
          const i = Math.floor(t / slice);
          const p = peaks[i] || 0;
          const l = lows[i] || 0;
          g.fillStyle = 'rgba(140, 150, 175, 0.22)';
          g.fillRect(x, mid - p * amp, 2, p * amp * 2);
          g.fillStyle = colour + '55';
          g.fillRect(x, mid - l * amp, 2, l * amp * 2);
        }
      }

      // Bar lines in this deck's own bars, with the bar number; phrase starts (every 16 bars) brighter.
      const first = Math.ceil((model.mainNow - BEHIND - lane.offset) / 4) * 4;
      for (let b = first; b <= model.mainNow + AHEAD - lane.offset; b += 4) {
        const x = xOf(b + lane.offset);
        const phrase = b % 64 === 0;
        g.fillStyle = phrase ? 'rgba(255, 255, 255, 0.35)' : 'rgba(255, 255, 255, 0.12)';
        g.fillRect(Math.round(x), top, phrase ? 2 * px : px, laneH);
        if (b >= 0 && x > hitX - 4 * px) { // (numbers only from the hit line on: the counter sits on the left)
          g.fillStyle = phrase ? '#ffffff' : '#7d859a';
          g.font = `${phrase ? 700 : 500} ${11 * px}px system-ui, sans-serif`;
          g.textAlign = 'left';
          g.fillText(String(b / 4 + 1), x + 4 * px, top + 13 * px);
        }
      }

      // The deck's name, in its colour, at the left of the lane.
      g.fillStyle = colour;
      g.font = `800 ${12 * px}px system-ui, sans-serif`;
      g.textAlign = 'left';
      g.fillText(`DECK ${lane.deck}`, 8 * px, top + laneH - 9 * px);
      if (li > 0) {
        g.fillStyle = '#232838';
        g.fillRect(0, top, W, px);
      }
    });

    // The part already played: a little darker.
    g.fillStyle = 'rgba(5, 6, 10, 0.45)';
    g.fillRect(0, 0, hitX, H);

    // The move blocks.
    const now = performance.now() / 1000;
    for (const b of model.blocks) {
      const li = model.lanes.findIndex((l) => l.deck === b.deck);
      if (li < 0) continue;
      const x0 = xOf(b.b0);
      const x1 = Math.max(xOf(b.b1), x0 + perBeat * 0.8);
      if (x1 < -10 || x0 > W + 10) continue;
      const top = li * laneH + laneH * 0.24;
      const h = laneH * 0.52;
      const colour = b.state === 'done' ? (b.rating ? RATINGS[b.rating].colour : '#ffffff') : DECK_COLOURS[b.deck];
      g.save();
      g.globalAlpha = b.state === 'later' ? 0.55 : b.state === 'done' ? 0.5 : 1;
      if (b.state === 'next') {
        g.shadowColor = colour;
        g.shadowBlur = (14 + 8 * Math.sin(now * 8)) * px;
      }
      roundRect(g, x0, top, x1 - x0, h, 7 * px);
      g.fillStyle = colour + (b.state === 'next' ? 'ee' : 'aa');
      g.fill();
      g.shadowBlur = 0;
      if (b.state === 'next') {
        g.lineWidth = 2 * px;
        g.strokeStyle = '#ffffff';
        g.stroke();
      }
      // The label, inside the block (it runs on to the right if the block is short).
      g.globalAlpha = b.state === 'later' ? 0.8 : 1;
      g.fillStyle = '#ffffff';
      g.font = `800 ${(b.state === 'next' ? 15 : 13) * px}px system-ui, sans-serif`;
      g.textAlign = 'left';
      g.shadowColor = 'rgba(0, 0, 0, 0.8)';
      g.shadowBlur = 4 * px;
      g.fillText(b.state === 'done' && b.rating ? `✓ ${b.label}` : b.label, Math.max(x0, hitX - 2 * px) + 8 * px, top + h / 2 + 5 * px);
      g.restore();
    }

    // The hit line: flashes on every beat while the music plays, brighter on the "1".
    const frac = model.mainNow - Math.floor(model.mainNow);
    const downbeat = ((Math.floor(model.mainNow) % 4) + 4) % 4 === 0;
    const flash = model.mainPlaying ? Math.pow(1 - frac, 3) * (downbeat ? 1 : 0.6) : 0;
    g.save();
    g.shadowColor = '#ffffff';
    g.shadowBlur = (8 + 26 * flash) * px;
    g.fillStyle = `rgba(255, 255, 255, ${0.65 + 0.35 * flash})`;
    const lw = (3 + 4 * flash) * px;
    g.fillRect(hitX - lw / 2, 0, lw, H);
    g.restore();
  }

  return { draw };
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
