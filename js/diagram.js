// diagram.js
// Draws the on-screen controller (an original diagram, "FLX4 layout") as SVG,
// and moves/lights its parts when the real controller is used.
// SVG is a way of drawing shapes (rectangles, circles, lines) inside a web page.
//
// Every control's position is its CENTRE (cx, cy), measured from a photo of the
// real FLX4. Round things have a radius (r); rectangles have a width and height (w, h).

import { DRAWING, SECTIONS, TEXT_LABELS } from './controls.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const parts = new Map(); // control id -> the drawn pieces we need to move later
const flashTimers = new Map();

// Small helper: make an SVG shape with some attributes and add it to a parent.
function el(tag, attrs, parent) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (parent) parent.appendChild(node);
  return node;
}

function text(parent, x, y, words, cls = 'lbl', anchor = 'middle') {
  const t = el('text', { x, y, class: cls, 'text-anchor': anchor, 'dominant-baseline': 'middle' }, parent);
  t.textContent = words;
  return t;
}

// How far a control reaches above and below its centre (for placing labels).
const halfHeight = (c) => c.r ?? c.h / 2;
const halfWidth = (c) => c.r ?? c.w / 2;

export function drawController(svg, controls, onControlClick) {
  svg.innerHTML = '';
  parts.clear();
  svg.setAttribute('viewBox', `0 0 ${DRAWING.width} ${DRAWING.height}`);

  // One body, split into deck 1 | mixer | deck 2 by two lines.
  const { top, bottom, deck1, mixer, deck2 } = SECTIONS;
  el('rect', { x: deck1.x, y: top, width: deck2.x + deck2.width - deck1.x, height: bottom - top, rx: 16, class: 'panel' }, svg);
  el('rect', { x: mixer.x, y: top, width: mixer.width, height: bottom - top, class: 'panel mixer' }, svg);
  text(svg, deck1.x + deck1.width / 2, 17, 'DECK 1', 'title');
  text(svg, mixer.x + mixer.width / 2, 17, 'FLX4 layout', 'title');
  text(svg, deck2.x + deck2.width / 2, 17, 'DECK 2', 'title');
  for (const t of TEXT_LABELS) text(svg, t.x, t.y, t.text, t.cls || 'small');

  for (const c of controls) drawOne(svg, c, onControlClick);
}

function drawOne(svg, c, onControlClick) {
  const g = el('g', { class: `control ${c.type}`, 'data-id': c.id }, svg);
  el('title', {}, g).textContent = c.name;
  g.addEventListener('click', () => onControlClick(c.id));
  const part = { g, c, angle: 0 };
  const { cx, cy } = c;

  if (c.type === 'button' || c.type === 'pad') {
    if (c.r) {
      el('circle', { cx, cy, r: c.r, class: 'face' }, g);
    } else {
      el('rect', { x: cx - c.w / 2, y: cy - c.h / 2, width: c.w, height: c.h, rx: c.type === 'pad' ? 5 : 3, class: 'face' }, g);
    }
  } else if (c.type === 'knob') {
    el('circle', { cx, cy, r: c.r, class: 'face' }, g);
    // The pointer line shows which way the knob is turned.
    part.pointer = el('line', { x1: cx, y1: cy, x2: cx, y2: cy - c.r + 3, class: 'pointer' }, g);
  } else if (c.type === 'encoder') {
    // The browse knob turns forever, so it gets a spinning dot instead of a pointer.
    el('circle', { cx, cy, r: c.r, class: 'face' }, g);
    part.pointer = el('circle', { cx, cy: cy - c.r + 6, r: 3, class: 'dot' }, g);
  } else if (c.type === 'fader') {
    el('rect', { x: cx - 3, y: cy - c.h / 2, width: 6, height: c.h, rx: 3, class: 'track' }, g);
    part.cap = el('rect', { x: cx - c.w / 2, y: cy - c.h / 2, width: c.w, height: 14, rx: 3, class: 'face cap' }, g);
    if (c.ends) {
      text(g, cx + c.w / 2 + 8, cy - c.h / 2 + 4, c.ends[0], 'small');
      text(g, cx + c.w / 2 + 8, cy + c.h / 2 - 4, c.ends[1], 'small');
    }
  } else if (c.type === 'crossfader') {
    el('rect', { x: cx - c.w / 2, y: cy - 3, width: c.w, height: 6, rx: 3, class: 'track' }, g);
    part.cap = el('rect', { x: cx - c.w / 2, y: cy - c.h / 2, width: 14, height: c.h, rx: 3, class: 'face cap' }, g);
  } else if (c.type === 'jog') {
    el('circle', { cx, cy, r: c.r, class: 'face jog-ring' }, g);
    el('circle', { cx, cy, r: c.r * 0.72, class: 'platter' }, g);
    // A marker on the platter spins as the jog wheel turns.
    part.pointer = el('line', { x1: cx, y1: cy - c.r * 0.72, x2: cx, y2: cy - c.r * 0.3, class: 'pointer jog-marker' }, g);
  } else if (c.type === 'switch3') {
    // A three-position slide switch: three boxes side by side, the chosen one lit.
    el('rect', { x: cx - c.w / 2, y: cy - c.h / 2, width: c.w, height: c.h, rx: 3, class: 'track' }, g);
    const third = c.w / 3;
    part.segments = [0, 1, 2].map((i) =>
      el('rect', { x: cx - c.w / 2 + i * third + 1, y: cy - c.h / 2 + 1, width: third - 2, height: c.h - 2, rx: 2, class: 'face segment' }, g));
  }

  // The label
  const where = c.labelAt || (c.type === 'jog' ? 'inside' : 'below');
  const small = c.type === 'pad' || where === 'inside' ? (c.w && c.w < 50 && c.label.length > 2 ? 'tiny' : 'lbl') : 'small';
  if (where === 'inside') text(g, cx, cy, c.label, small);
  else if (where === 'above') text(g, cx, c.labelY ?? cy - halfHeight(c) - 9, c.label, 'small');
  else if (where === 'below') text(g, cx, cy + halfHeight(c) + 10, c.label, 'small');
  else if (where === 'right') text(g, cx + halfWidth(c) + 5, cy, c.label, 'small', 'start');

  parts.set(c.id, part);
  resetControl(c.id);
}

// Move a knob, fader or crossfader to a position between 0 and 1.
export function setValue(id, v) {
  const p = parts.get(id);
  if (!p) return;
  const { c } = p;
  if (c.type === 'knob') {
    const angle = -135 + 270 * v; // knobs turn from -135° (left) to +135° (right)
    p.pointer.setAttribute('transform', `rotate(${angle} ${c.cx} ${c.cy})`);
  } else if (c.type === 'fader') {
    p.cap.setAttribute('y', c.cy - c.h / 2 + (1 - v) * (c.h - 14)); // 0 = front (bottom), 1 = back (top)
  } else if (c.type === 'crossfader') {
    p.cap.setAttribute('x', c.cx - c.w / 2 + v * (c.w - 14)); // 0 = left, 1 = right
  }
}

// A lesson's goal for a knob or fader: a faint "goal" needle (knobs) or line (faders)
// showing where it should be. null takes it away. (The control's own needle is the real one.)
export function setGoal(id, v) {
  const p = parts.get(id);
  if (!p) return;
  if (p.goal) p.goal.remove();
  p.goal = null;
  if (v === null || v === undefined) return;
  const { c } = p;
  if (c.type === 'knob') {
    p.goal = el('line', { x1: c.cx, y1: c.cy, x2: c.cx, y2: c.cy - c.r - 6, class: 'goal',
      transform: `rotate(${-135 + 270 * v} ${c.cx} ${c.cy})` }, p.g);
  } else if (c.type === 'fader') {
    const y = c.cy - c.h / 2 + 7 + (1 - v) * (c.h - 14);
    p.goal = el('line', { x1: c.cx - c.w / 2 - 6, y1: y, x2: c.cx + c.w / 2 + 6, y2: y, class: 'goal' }, p.g);
  } else if (c.type === 'crossfader') {
    const x = c.cx - c.w / 2 + 7 + v * (c.w - 14);
    p.goal = el('line', { x1: x, y1: c.cy - c.h / 2 - 6, x2: x, y2: c.cy + c.h / 2 + 6, class: 'goal' }, p.g);
  }
}

// "Do it with me": a faint ghost needle (knobs) or line (faders) showing where the
// demo's hands would have the control right now. null takes it away.
export function setGhost(id, v) {
  const p = parts.get(id);
  if (!p) return;
  if (v === null || v === undefined) {
    p.ghost?.remove();
    p.ghost = null;
    return;
  }
  const { c } = p;
  if (!p.ghost) {
    if (c.type === 'knob') p.ghost = el('line', { x1: c.cx, y1: c.cy, x2: c.cx, y2: c.cy - c.r + 2, class: 'ghost' }, p.g);
    else if (c.type === 'fader') p.ghost = el('rect', { x: c.cx - c.w / 2, y: 0, width: c.w, height: 14, rx: 3, class: 'ghost' }, p.g);
    else if (c.type === 'crossfader') p.ghost = el('rect', { x: 0, y: c.cy - c.h / 2, width: 14, height: c.h, rx: 3, class: 'ghost' }, p.g);
    else return;
  }
  if (c.type === 'knob') p.ghost.setAttribute('transform', `rotate(${-135 + 270 * v} ${c.cx} ${c.cy})`);
  else if (c.type === 'fader') p.ghost.setAttribute('y', c.cy - c.h / 2 + (1 - v) * (c.h - 14));
  else if (c.type === 'crossfader') p.ghost.setAttribute('x', c.cx - c.w / 2 + v * (c.w - 14));
}

// A big arrow next to a control, showing what to do with it:
// 'cw' / 'ccw' turn a knob right / left, 'up' / 'down' slide a fader, 'left' / 'right'
// slide the crossfader, 'press' press a button or pad. null takes it away.
const ARROWS = { cw: '↻', ccw: '↺', up: '▲', down: '▼', left: '◀', right: '▶', press: '▼' };
export function setArrow(id, dir) {
  const p = parts.get(id);
  if (!p) return;
  if (p.arrowDir === dir) return;
  p.arrow?.remove();
  p.arrow = null;
  p.arrowDir = dir;
  if (!dir) return;
  const { c } = p;
  const half = c.r ?? c.h / 2;
  let x = c.cx;
  let y = c.cy - half - 14; // above the control
  if (c.type === 'knob') { x = c.cx + (dir === 'cw' ? c.r + 12 : -c.r - 12); y = c.cy - c.r; }
  if (c.type === 'fader') { x = c.cx + c.w / 2 + 16; y = c.cy + (dir === 'up' ? -c.h / 4 : c.h / 4); }
  p.arrow = el('text', { x, y, class: `arrow arrow-${dir}`, 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, p.g);
  p.arrow.textContent = ARROWS[dir];
}

// Spin the jog wheel marker (or the browse knob's dot) by some number of degrees.
export function turn(id, degrees) {
  const p = parts.get(id);
  if (!p || !p.pointer) return;
  p.angle = (p.angle + degrees) % 360;
  p.pointer.setAttribute('transform', `rotate(${p.angle} ${p.c.cx} ${p.c.cy})`);
}

// Light one position of a three-position switch (0, 1 or 2).
export function setPosition(id, position) {
  const p = parts.get(id);
  if (!p || !p.segments) return;
  p.segments.forEach((s, i) => s.classList.toggle('on', i === position));
}

// Put a control back to how it looks at the start: not pressed, not glowing,
// knobs centred, faders at the bottom, jog marker at the top.
// Used when a control is learned again, so an old "stuck" look doesn't stay.
export function resetControl(id) {
  const p = parts.get(id);
  if (!p) return;
  p.g.classList.remove('pressed', 'moved');
  clearTimeout(flashTimers.get(id));
  const { type } = p.c;
  if (type === 'jog' || type === 'encoder') {
    p.angle = 0;
    p.pointer.removeAttribute('transform');
  } else if (type === 'switch3') {
    setPosition(id, -1);
  } else {
    setValue(id, type === 'fader' ? 0 : 0.5);
  }
}

// The control is being held down (button pressed, jog wheel touched).
export function setPressed(id, on) {
  parts.get(id)?.g.classList.toggle('pressed', on);
}

// Lit, like a light on the FLX4 that stays on (SYNC on, looping, a hot cue saved on a pad).
// Add or remove a class on a control (the tour uses it to outline controls).
export function mark(id, cls, on) {
  parts.get(id)?.g.classList.toggle(cls, on);
}

export function setLit(id, on) {
  parts.get(id)?.g.classList.toggle('lit', on);
}

// A quick glow to show "this control just sent something".
export function flash(id) {
  const p = parts.get(id);
  if (!p) return;
  p.g.classList.add('moved');
  clearTimeout(flashTimers.get(id));
  flashTimers.set(id, setTimeout(() => p.g.classList.remove('moved'), 250));
}

// Dim a control that has not been learned yet.
export function setLearned(id, learned) {
  parts.get(id)?.g.classList.toggle('unlearned', !learned);
}

// A control that sends no MIDI is shown as its label only (no shape).
export function setNoMidi(id, noMidi) {
  parts.get(id)?.g.classList.toggle('nomidi', noMidi);
}

// Pulse the control that Learn mode is asking about (or none).
export function setPrompt(id) {
  for (const p of parts.values()) p.g.classList.toggle('prompt', p.c.id === id);
}
