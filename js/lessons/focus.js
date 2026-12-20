// focus.js
// The zoom-in focus view: instead of the whole controller, a big close-up of only the
// controls needed right now (for a bass swap: the two LOW knobs and the channel faders),
// with their arrows and goal needles. A small map of the whole controller sits in the
// corner, with a box showing where the close-up is. Moving to new controls glides there.
//
// How it zooms: the controller drawing is SVG, and an SVG's "viewBox" says which part of
// the drawing fills the box. Zooming in = a smaller viewBox around the controls. Because
// it's the same drawing, everything on it (pulsing, needles, arrows) still works.

import { CONTROLS, DRAWING } from '../controls.js';

const BY_ID = Object.fromEntries(CONTROLS.map((c) => [c.id, c]));
const FULL = { x: 0, y: 0, w: DRAWING.width, h: DRAWING.height };
const MIN_W = 420; // never zoom in closer than this much of the drawing (it's 1236 wide)
const GLIDE_MS = 450;

// The controls to show along with a control: a mixer knob is shown with its channel fader.
function withNeighbours(ids) {
  const out = new Set(ids);
  for (const id of ids) {
    const m = /^m([12])\.(trim|hi|mid|low|cfx)$/.exec(id);
    if (m) out.add(`m${m[1]}.fader`);
  }
  return [...out].filter((id) => BY_ID[id]);
}

export function createFocus({ box, svg, map }) {
  let current = { ...FULL };
  let target = { ...FULL };
  let from = { ...FULL };
  let startedAt = 0;
  let key = '';
  let frame = null;
  let mapBox = null;

  // The part of the drawing to show for these controls: around them, with some room,
  // at least MIN_W wide, shaped like the box on screen, and inside the drawing.
  function viewFor(ids) {
    const list = withNeighbours(ids);
    if (!list.length) return { ...FULL }; // (nothing in particular: the whole controller)
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const id of list) {
      const c = BY_ID[id];
      const hw = (c.r ?? c.w / 2) + 30; // room for the label and arrow
      const hh = (c.r ?? c.h / 2) + 34;
      x0 = Math.min(x0, c.cx - hw); x1 = Math.max(x1, c.cx + hw);
      y0 = Math.min(y0, c.cy - hh); y1 = Math.max(y1, c.cy + hh);
    }
    const aspect = box.clientWidth / Math.max(1, box.clientHeight) || 1.6;
    // The small map covers the top-right corner, so leave a strip at the top free for it
    // (`f` is how much of the box's height the map takes).
    const f = Math.min(0.35, (map.offsetHeight + 16) / Math.max(1, box.clientHeight));
    let w = Math.max(x1 - x0, MIN_W);
    let h = Math.max((y1 - y0) / (1 - f), w / aspect);
    w = Math.max(w, h * aspect);
    if (w > FULL.w) { w = FULL.w; h = Math.max(h, w / aspect); }
    if (h > FULL.h) { h = FULL.h; w = Math.min(FULL.w, Math.max(w, h * aspect)); }
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const x = Math.min(Math.max(cx - w / 2, 0), FULL.w - w);
    // The controls sit in the part below the map's strip (the view may start above the drawing).
    const y = Math.min(Math.max(cy - h / 2 - (h * f) / 2, -h * f), FULL.h - h);
    return { x, y, w, h };
  }

  function apply(v) {
    svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
    if (mapBox) {
      mapBox.setAttribute('x', v.x);
      mapBox.setAttribute('y', v.y);
      mapBox.setAttribute('width', v.w);
      mapBox.setAttribute('height', v.h);
    }
  }

  function tick() {
    const t = Math.min(1, (performance.now() - startedAt) / GLIDE_MS);
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // ease in and out
    current = Object.fromEntries(['x', 'y', 'w', 'h'].map((k) => [k, from[k] + (target[k] - from[k]) * e]));
    apply(current);
    frame = t < 1 ? requestAnimationFrame(tick) : null;
  }

  // Zoom to these controls (an empty list shows the whole controller).
  function show(ids) {
    const k = JSON.stringify(ids) + box.clientWidth + 'x' + box.clientHeight;
    if (k === key) return;
    key = k;
    from = { ...current };
    target = viewFor(ids);
    startedAt = performance.now();
    if (!frame) frame = requestAnimationFrame(tick);
    drawMap(ids);
    map.hidden = !ids.length; // the whole controller is showing: no need for the map
  }

  // The small map: a copy of the whole drawing, with the controls in use lit and a box
  // around the close-up.
  function drawMap(ids) {
    map.innerHTML = '';
    const copy = svg.cloneNode(true);
    copy.removeAttribute('id');
    copy.setAttribute('viewBox', `0 0 ${FULL.w} ${FULL.h}`);
    copy.querySelectorAll('.arrow, .goal, .ghost, text').forEach((n) => n.remove());
    for (const id of ids) copy.querySelector(`[data-id="${id}"]`)?.classList.add('map-on');
    mapBox = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    mapBox.setAttribute('class', 'map-box');
    mapBox.setAttribute('rx', 8);
    copy.appendChild(mapBox);
    map.appendChild(copy);
    apply(current);
  }

  // Back to the whole drawing, straight away (when the lesson closes).
  function reset() {
    if (frame) cancelAnimationFrame(frame);
    frame = null;
    key = '';
    current = { ...FULL };
    target = { ...FULL };
    apply(current);
    map.innerHTML = '';
    mapBox = null;
  }

  return { show, reset, get view() { return { ...target }; } };
}
