// diagram.js
// Draws the on-screen controller (an original diagram, "FLX4 layout") as SVG,
// and moves/lights its parts when the real controller is used.
// SVG is a way of drawing shapes (rectangles, circles, lines) inside a web page.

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

function label(parent, x, y, text, cls = 'lbl') {
  const t = el('text', { x, y, class: cls, 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, parent);
  t.textContent = text;
  return t;
}

export function drawController(svg, controls, onControlClick) {
  svg.innerHTML = '';
  svg.setAttribute('viewBox', '0 0 1200 640');

  // The three panels: deck 1, mixer, deck 2.
  el('rect', { x: 10, y: 10, width: 440, height: 620, rx: 18, class: 'panel' }, svg);
  el('rect', { x: 455, y: 10, width: 290, height: 620, rx: 18, class: 'panel mixer' }, svg);
  el('rect', { x: 750, y: 10, width: 440, height: 620, rx: 18, class: 'panel' }, svg);
  label(svg, 230, 25, 'DECK 1', 'title');
  label(svg, 970, 25, 'DECK 2', 'title');
  label(svg, 600, 25, 'FLX4 layout', 'title');
  label(svg, 600, 40, 'BEAT FX', 'small');

  for (const c of controls) drawOne(svg, c, onControlClick);
}

function drawOne(svg, c, onControlClick) {
  const g = el('g', { class: `control ${c.type}`, 'data-id': c.id }, svg);
  el('title', {}, g).textContent = c.name;
  g.addEventListener('click', () => onControlClick(c.id));
  const part = { g, c, angle: 0 };

  if (c.type === 'button' || c.type === 'pad') {
    el('rect', { x: c.x, y: c.y, width: c.w, height: c.h, rx: c.round ? c.w / 2 : 6, class: 'face' }, g);
    label(g, c.x + c.w / 2, c.y + c.h / 2, c.label, c.w < 40 ? 'small' : 'lbl');
  } else if (c.type === 'knob') {
    el('circle', { cx: c.x, cy: c.y, r: c.r, class: 'face' }, g);
    // The pointer line shows which way the knob is turned.
    part.pointer = el('line', { x1: c.x, y1: c.y, x2: c.x, y2: c.y - c.r + 3, class: 'pointer' }, g);
    // Knob names go beside the knob (or under it), so neighbouring knobs don't overlap.
    if (c.labelSide === 'below') {
      label(g, c.x, c.y + c.r + 10, c.label, 'small');
    } else {
      const right = c.labelSide === 'right';
      const t = label(g, right ? c.x + c.r + 5 : c.x - c.r - 5, c.y, c.label, 'small');
      t.setAttribute('text-anchor', right ? 'start' : 'end');
    }
  } else if (c.type === 'fader') {
    el('rect', { x: c.x + c.w / 2 - 3, y: c.y, width: 6, height: c.h, rx: 3, class: 'track' }, g);
    part.cap = el('rect', { x: c.x, y: c.y, width: c.w, height: 16, rx: 3, class: 'face cap' }, g);
    label(g, c.x + c.w / 2, c.y + c.h + 12, c.label, 'small');
  } else if (c.type === 'crossfader') {
    el('rect', { x: c.x, y: c.y + c.h / 2 - 3, width: c.w, height: 6, rx: 3, class: 'track' }, g);
    part.cap = el('rect', { x: c.x, y: c.y, width: 16, height: c.h, rx: 3, class: 'face cap' }, g);
    label(g, c.x + c.w / 2, c.y + c.h + 12, c.label, 'small');
  } else if (c.type === 'jog') {
    el('circle', { cx: c.x, cy: c.y, r: c.r, class: 'face jog-ring' }, g);
    el('circle', { cx: c.x, cy: c.y, r: c.r * 0.72, class: 'platter' }, g);
    // A marker on the platter spins as the jog wheel turns.
    part.pointer = el('line', { x1: c.x, y1: c.y - c.r * 0.72, x2: c.x, y2: c.y - c.r * 0.3, class: 'pointer jog-marker' }, g);
    label(g, c.x, c.y, c.label, 'lbl');
  }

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
    p.pointer.setAttribute('transform', `rotate(${angle} ${c.x} ${c.y})`);
  } else if (c.type === 'fader') {
    p.cap.setAttribute('y', c.y + (1 - v) * (c.h - 16)); // 0 = bottom, 1 = top
  } else if (c.type === 'crossfader') {
    p.cap.setAttribute('x', c.x + v * (c.w - 16)); // 0 = left, 1 = right
  }
}

// Spin the jog wheel marker by some number of degrees.
export function turnJog(id, degrees) {
  const p = parts.get(id);
  if (!p || !p.pointer) return;
  p.angle = (p.angle + degrees) % 360;
  p.pointer.setAttribute('transform', `rotate(${p.angle} ${p.c.x} ${p.c.y})`);
}

// Put a control back to how it looks at the start: not pressed, not glowing,
// knobs centred, faders at the bottom, jog marker at the top.
// Used when a control is learned again, so an old "stuck" look doesn't stay.
export function resetControl(id) {
  const p = parts.get(id);
  if (!p) return;
  p.g.classList.remove('pressed', 'moved');
  clearTimeout(flashTimers.get(id));
  if (p.c.type === 'jog') {
    p.angle = 0;
    p.pointer.removeAttribute('transform');
  } else {
    setValue(id, p.c.type === 'fader' ? 0 : 0.5);
  }
}

// The control is being held down (button pressed, jog wheel touched).
export function setPressed(id, on) {
  parts.get(id)?.g.classList.toggle('pressed', on);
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

// Pulse the control that Learn mode is asking about (or none).
export function setPrompt(id) {
  for (const p of parts.values()) p.g.classList.toggle('prompt', p.c.id === id);
}
