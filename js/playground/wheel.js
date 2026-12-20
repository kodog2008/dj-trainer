// wheel.js: draws the Camelot wheel (an SVG) with the searched song's key and the keys that mix with it.
//
// The wheel has 12 numbers round the outside, like a clock (12 at the top). The outer ring is the major
// keys (B), the inner ring the minor keys (A). Keys that mix well are neighbours: the same number one ring
// in or out (the A/B swap), or one step round either way. Each number has its own colour (key badges on
// the song cards use the same colours).

import { compatibleKeys, camelotText } from './match.js';

const NS = 'http://www.w3.org/2000/svg';

// The colour of a Camelot number (1..12): round the colour wheel, like the Camelot wheel itself.
export const keyHue = (n) => (n * 30 + 140) % 360;
export const keyColour = (c, light = 62, sat = 70) => `hsl(${keyHue(c.n)} ${sat}% ${light}%)`;

// A ring slice from angle a0 to a1 (degrees, 0 = top, clockwise) between radius r0 and r1, centred on 0,0.
function slice(a0, a1, r0, r1) {
  const pt = (a, r) => {
    const t = ((a - 90) * Math.PI) / 180;
    return `${(r * Math.cos(t)).toFixed(2)} ${(r * Math.sin(t)).toFixed(2)}`;
  };
  return `M ${pt(a0, r1)} A ${r1} ${r1} 0 0 1 ${pt(a1, r1)} L ${pt(a1, r0)} A ${r0} ${r0} 0 0 0 ${pt(a0, r0)} Z`;
}

const make = (tag, attrs, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.append(e);
  return e;
};

// Draws the wheel into `svg` for the key `seed` ({ n, ab }). Returns { highlight(camelot or null) }, which
// outlines one more key (the song the mouse is over).
export function drawWheel(svg, seed) {
  svg.textContent = '';
  svg.setAttribute('viewBox', '-120 -120 240 240');
  const rel = new Map(compatibleKeys(seed).map((k) => [camelotText(k.c), k.rel]));
  const cells = new Map();
  for (const [ab, r0, r1] of [['B', 76, 116], ['A', 38, 76]]) {
    for (let n = 1; n <= 12; n++) {
      const c = { n, ab };
      const name = camelotText(c);
      const how = rel.get(name); // 'same' (the song's own key), 'up', 'down', 'swap', or nothing
      const a = (n % 12) * 30; // 12 at the top
      const g = make('g', { class: `wheel-key${how ? ` wheel-${how === 'same' ? 'seed' : 'match'}` : ''}`, 'data-key': name }, svg);
      make('path', { d: slice(a - 14.4, a + 14.4, r0 + 1, r1 - 1), fill: how ? keyColour(c, how === 'same' ? 66 : 52) : keyColour(c, 17, 25) }, g);
      const t = (a - 90) * (Math.PI / 180);
      const rm = (r0 + r1) / 2;
      make('text', { x: (rm * Math.cos(t)).toFixed(1), y: (rm * Math.sin(t)).toFixed(1) }, g).textContent = name;
      cells.set(name, g);
    }
  }
  // The middle: the song's key, big.
  make('circle', { r: 36, class: 'wheel-hub' }, svg);
  make('text', { y: -4, class: 'wheel-hub-key' }, svg).textContent = camelotText(seed);
  make('text', { y: 14, class: 'wheel-hub-label' }, svg).textContent = 'your key';

  let lit = null;
  return {
    highlight(c) {
      if (lit) lit.classList.remove('wheel-hover');
      lit = c ? cells.get(camelotText(c)) : null;
      if (lit) lit.classList.add('wheel-hover');
    },
  };
}
