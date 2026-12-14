// controls.js
// The list of every control the app knows about, and where each one is drawn
// on the screen. Nothing here talks to the controller: it is just a map.
//
// Each control has:
//   id       a short unique name the code uses, e.g. "d1.play" (deck 1 play)
//   label    the short text printed on the drawing
//   name     the full name shown to the user, e.g. "Deck 1 · Play/Pause"
//   type     button | pad | knob | fader | crossfader | jog
//   section  which part of the controller it belongs to (for the checklist)
//   x, y ... where it sits on the drawing. The drawing is 1200 wide and 640 tall.
//            Buttons, pads and faders use x, y, w, h (top-left corner + size).
//            Knobs and the jog wheel use x, y as their centre, and r as radius.

const DECK_WIDTH = 420;

// Builds the controls for one deck. ox = where the deck starts on the drawing.
// The right-hand deck is "mirrored" so its tempo slider sits on the outside edge,
// like on the real controller.
function deckControls(deck, ox, mirrored) {
  const d = `d${deck}`;
  const section = `Deck ${deck}`;
  // flip a position for the mirrored deck (w = width of the thing being placed)
  const flip = (x, w = 0) => ox + (mirrored ? DECK_WIDTH - x - w : x);
  const at = (x) => ox + x;

  const list = [
    { id: `${d}.loopIn`, label: 'LOOP IN', name: 'Loop In', type: 'button', x: at(100), y: 40, w: 80, h: 34 },
    { id: `${d}.loopOut`, label: 'LOOP OUT', name: 'Loop Out', type: 'button', x: at(190), y: 40, w: 80, h: 34 },
    { id: `${d}.loop4`, label: '4 BEAT', name: '4-Beat Loop', type: 'button', x: at(280), y: 40, w: 80, h: 34 },
    { id: `${d}.tempo`, label: 'TEMPO', name: 'Tempo Slider', type: 'fader', x: flip(18, 36), y: 90, w: 36, h: 230 },
    { id: `${d}.sync`, label: 'SYNC', name: 'Beat Sync', type: 'button', x: flip(10, 52), y: 345, w: 52, h: 30 },
    { id: `${d}.jog`, label: 'JOG', name: 'Jog Wheel', type: 'jog', x: flip(240), y: 210, r: 112 },
    { id: `${d}.cue`, label: 'CUE', name: 'Cue', type: 'button', round: true, x: at(72), y: 520, w: 56, h: 56 },
    { id: `${d}.play`, label: '▶/❚❚', name: 'Play/Pause', type: 'button', round: true, x: at(152), y: 520, w: 56, h: 56 },
  ];

  // The 8 performance pads: two rows of four, numbered 1-8 left to right.
  for (let i = 0; i < 8; i++) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    list.push({
      id: `${d}.pad${i + 1}`,
      label: String(i + 1),
      name: `Pad ${i + 1}`,
      type: 'pad',
      x: at(70 + col * 75),
      y: 385 + row * 58,
      w: 65,
      h: 48,
    });
  }

  return list.map((c) => ({ ...c, section, name: `${section} · ${c.name}` }));
}

// The mixer in the middle: one column of controls per channel.
function mixerControls() {
  const list = [];
  const columns = [
    { ch: 1, cx: 530 },
    { ch: 2, cx: 670 },
  ];
  for (const { ch, cx } of columns) {
    const c = `m${ch}`;
    const knob = (key, label, name, y) => ({
      id: `${c}.${key}`, label, name: `Channel ${ch} ${name}`, type: 'knob', x: cx, y, r: 19,
      labelSide: ch === 1 ? 'left' : 'right', // print the name on the outside edge
    });
    list.push(
      knob('trim', 'TRIM', 'Trim', 62),
      knob('hi', 'HI', 'High EQ', 120),
      knob('mid', 'MID', 'Mid EQ', 178),
      knob('low', 'LOW', 'Low EQ', 236),
      knob('cfx', 'CFX', 'CFX (filter)', 300),
      { id: `${c}.headCue`, label: 'CUE 🎧', name: `Channel ${ch} Headphone Cue`, type: 'button', x: cx - 28, y: 345, w: 56, h: 28 },
      { id: `${c}.fader`, label: `CH ${ch}`, name: `Channel ${ch} Fader`, type: 'fader', x: cx - 16, y: 392, w: 32, h: 140 },
    );
  }
  list.push({ id: 'mx.crossfader', label: 'CROSSFADER', name: 'Crossfader', type: 'crossfader', x: 520, y: 572, w: 160, h: 26 });
  return list.map((c) => ({ ...c, section: 'Mixer', name: `Mixer · ${c.name}` }));
}

// Beat FX sits in the gap between the two mixer channels on this drawing.
function fxControls() {
  const list = [
    { id: 'fx.beatLeft', label: '◀', name: 'Beat Select Left', type: 'button', x: 574, y: 52, w: 24, h: 24 },
    { id: 'fx.beatRight', label: '▶', name: 'Beat Select Right', type: 'button', x: 602, y: 52, w: 24, h: 24 },
    { id: 'fx.level', label: 'LEVEL', name: 'Level/Depth', type: 'knob', x: 600, y: 120, r: 19, labelSide: 'below' },
    { id: 'fx.on', label: 'ON/OFF', name: 'On/Off', type: 'button', x: 572, y: 168, w: 56, h: 28 },
  ];
  return list.map((c) => ({ ...c, section: 'Beat FX', name: `Beat FX · ${c.name}` }));
}

export const CONTROLS = [
  ...deckControls(1, 20, false),
  ...mixerControls(),
  ...fxControls(),
  ...deckControls(2, 760, true),
];

// Quick lookup: id -> control
export const CONTROLS_BY_ID = Object.fromEntries(CONTROLS.map((c) => [c.id, c]));

// What to tell the user to do with each kind of control during setup ("Learn").
export const LEARN_HINTS = {
  button: 'Press it once.',
  pad: 'Check the pad mode is HOT CUE, then press the pad once.',
  knob: 'Turn it a little.',
  fader: 'Slide it up and down a little.',
  crossfader: 'Slide it left and right a little.',
  jog: 'Turn it by the top surface, then by the outer edge (two steps).',
};
