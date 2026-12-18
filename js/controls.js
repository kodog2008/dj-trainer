// controls.js
// The list of every control the app knows about, and where each one is drawn
// on the screen. Nothing here talks to the controller: it is just a map.
//
// The positions were measured from a photo of the real FLX4 (seen from above,
// back edge at the top), so the drawing matches what a beginner sees on their desk.
// It is still an original drawing: simple shapes, no logos.
//
// Each control has:
//   id        a short unique name the code uses, e.g. "d1.play" (deck 1 play).
//             These never change, so a saved setup keeps working when we add controls.
//   label     the short text printed on the drawing
//   name      the full name shown to the user, e.g. "Deck 1 · Play/Pause"
//   type      button | pad | knob | fader | crossfader | jog | encoder | switch3
//   cx, cy    the CENTRE of the control on the drawing (the drawing is 1236 x 714)
//   r         radius, for round things (knobs, round buttons, jog wheel)
//   w, h      width and height, for rectangular things (pads, faders, small buttons)
//   labelAt   where the label goes: inside | above | below | right | none
//   labelY    (optional) exact height for the label, to line up a row of labels
//   optional  true for controls that may send no MIDI at all (like the master
//             volume knob, which only changes the sound inside the controller).
//             If Learn hears nothing from one, it is drawn as a label only.

export const DRAWING = { width: 1236, height: 714 };

// Where the three sections are on the drawing.
export const SECTIONS = {
  deck1: { x: 10, width: 407 },
  mixer: { x: 417, width: 402 },
  deck2: { x: 819, width: 407 },
  top: 32,
  bottom: 704,
};

// Builds the controls for one deck. Both decks have exactly the same layout
// (not mirrored), so deck 2 is just deck 1 moved to the right by ox.
function deckControls(deck, ox) {
  const d = `d${deck}`;
  const section = `Deck ${deck}`;
  const x = (n) => ox + n;

  const list = [
    // Top row, left to right
    { id: `${d}.loopIn`, label: 'IN', name: 'Loop In', type: 'button', cx: x(60), cy: 99, r: 18, labelAt: 'above' },
    { id: `${d}.loopOut`, label: 'OUT', name: 'Loop Out', type: 'button', cx: x(121), cy: 99, r: 18, labelAt: 'above' },
    { id: `${d}.loop4`, label: '4 BEAT/EXIT', name: '4 Beat Loop / Exit', type: 'button', cx: x(187), cy: 99, r: 12, labelAt: 'above', labelY: 72 },
    { id: `${d}.callLeft`, label: '◀', name: 'Cue/Loop Call ◀', type: 'button', cx: x(250), cy: 99, r: 11, labelAt: 'inside' },
    { id: `${d}.callRight`, label: '▶', name: 'Cue/Loop Call ▶', type: 'button', cx: x(301), cy: 99, r: 11, labelAt: 'inside' },
    { id: `${d}.sync`, label: 'BEAT SYNC', name: 'Beat Sync', type: 'button', cx: x(370), cy: 101, r: 15, labelAt: 'above', labelY: 72 },

    // The jog wheel fills the middle
    { id: `${d}.jog`, label: 'JOG', name: 'Jog Wheel', type: 'jog', cx: x(192), cy: 310, r: 166 },

    // Bottom-left corner, top to bottom
    { id: `${d}.shift`, label: 'SHIFT', name: 'Shift', type: 'button', cx: x(42), cy: 489, w: 20, h: 15, labelAt: 'right' },
    { id: `${d}.cue`, label: 'CUE', name: 'Cue', type: 'button', cx: x(38), cy: 558, r: 26, labelAt: 'inside' },
    { id: `${d}.play`, label: '▶/❚❚', name: 'Play/Pause', type: 'button', cx: x(38), cy: 630, r: 26, labelAt: 'inside' },

    // Pad mode buttons, in a row above the pads
    { id: `${d}.modeHotCue`, label: 'HOT CUE', name: 'Pad Mode: Hot Cue', type: 'button', cx: x(113), cy: 531, w: 46, h: 17, labelAt: 'inside' },
    { id: `${d}.modePadFx`, label: 'PAD FX1', name: 'Pad Mode: Pad FX1', type: 'button', cx: x(168), cy: 531, w: 46, h: 17, labelAt: 'inside' },
    { id: `${d}.modeBeatJump`, label: 'BEAT JUMP', name: 'Pad Mode: Beat Jump', type: 'button', cx: x(225), cy: 531, w: 46, h: 17, labelAt: 'inside' },
    { id: `${d}.modeSampler`, label: 'SAMPLER', name: 'Pad Mode: Sampler', type: 'button', cx: x(281), cy: 531, w: 46, h: 17, labelAt: 'inside' },

    // Tempo slider: right edge, lower half, under Beat Sync. "−" is at the back (top).
    { id: `${d}.tempo`, label: 'TEMPO', name: 'Tempo Slider', type: 'fader', cx: x(370), cy: 566, w: 24, h: 170, labelAt: 'below', ends: ['−', '+'] },
  ];

  // The 8 performance pads: two rows of four. Pad 1 is top-left, pad 5 is bottom-left.
  const padX = [113, 168, 225, 281];
  for (let i = 0; i < 8; i++) {
    list.push({
      id: `${d}.pad${i + 1}`,
      label: String(i + 1),
      name: `Pad ${i + 1}`,
      type: 'pad',
      cx: x(padX[i % 4]),
      cy: i < 4 ? 588 : 646,
      w: 49,
      h: 49,
      labelAt: 'inside',
    });
  }

  return list.map((c) => ({ ...c, section, name: `${section} · ${c.name}` }));
}

// The mixer in the middle.
function mixerControls() {
  const list = [
    // Back row
    { id: 'mx.load1', label: 'LOAD 1', name: 'Load 1', type: 'button', cx: 535, cy: 74, w: 40, h: 20, labelAt: 'inside' },
    { id: 'mx.browse', label: 'BROWSE', name: 'Browse Knob (turn and press)', type: 'encoder', cx: 615, cy: 63, r: 20, labelAt: 'below' },
    { id: 'mx.load2', label: 'LOAD 2', name: 'Load 2', type: 'button', cx: 697, cy: 74, w: 40, h: 20, labelAt: 'inside' },
    { id: 'mx.micLevel', label: 'MIC LEVEL', name: 'Mic Level', type: 'knob', cx: 466, cy: 244, r: 18, labelAt: 'below', optional: true },
    { id: 'mx.masterLevel', label: 'MASTER', name: 'Master Level', type: 'knob', cx: 758, cy: 126, r: 18, labelAt: 'below', optional: true },
    { id: 'mx.masterCue', label: 'CUE', name: 'Master Cue', type: 'button', cx: 758, cy: 187, w: 32, h: 20, labelAt: 'inside', optional: true },

    // Left side
    { id: 'mx.smartCfx', label: 'SMART CFX', name: 'Smart CFX', type: 'button', cx: 466, cy: 371, r: 13, labelAt: 'below', optional: true },
    { id: 'mx.hpMix', label: '🎧 MIX', name: 'Headphone Mix', type: 'knob', cx: 466, cy: 445, r: 17, labelAt: 'below', optional: true },
    { id: 'mx.hpLevel', label: '🎧 LEVEL', name: 'Headphone Level', type: 'knob', cx: 466, cy: 514, r: 17, labelAt: 'below', optional: true },
    { id: 'mx.smartFader', label: 'SMART FADER', name: 'Smart Fader', type: 'button', cx: 466, cy: 588, r: 13, labelAt: 'below', optional: true },

    // Crossfader at the front centre
    { id: 'mx.crossfader', label: 'CROSSFADER', name: 'Crossfader', type: 'crossfader', cx: 615, cy: 668, w: 122, h: 22, labelAt: 'below' },
  ];

  // Each channel, back to front. The knob names are printed once, between the
  // two channels (see TEXT_LABELS), like on the real controller.
  for (const [ch, cx] of [[1, 566], [2, 667]]) {
    const c = `m${ch}`;
    const knob = (key, name, cy) => ({
      id: `${c}.${key}`, label: name, name: `Channel ${ch} ${name}`, type: 'knob', cx, cy, r: 20, labelAt: 'none',
    });
    list.push(
      knob('trim', 'Trim', 118),
      knob('hi', 'High EQ', 178),
      knob('mid', 'Mid EQ', 244),
      knob('low', 'Low EQ', 308),
      knob('cfx', 'CFX (filter)', 371),
      { id: `${c}.headCue`, label: 'CUE', name: `Channel ${ch} Headphone Cue`, type: 'button', cx, cy: 437, w: 32, h: 20, labelAt: 'inside' },
      { id: `${c}.fader`, label: String(ch), name: `Channel ${ch} Fader`, type: 'fader', cx, cy: 541, w: 22, h: 110, labelAt: 'below' },
    );
  }
  return list.map((c) => ({ ...c, section: 'Mixer', name: `Mixer · ${c.name}` }));
}

// Beat FX runs down the right side of the mixer, back to front.
function fxControls() {
  const list = [
    { id: 'fx.channel', label: '1 · 2 · 1&2', name: 'Channel Switch (1 / 2 / 1&2)', type: 'switch3', cx: 761, cy: 308, w: 46, h: 18, labelAt: 'above' },
    { id: 'fx.select', label: 'FX SELECT', name: 'FX Select', type: 'button', cx: 761, cy: 383, w: 26, h: 26, labelAt: 'below' },
    { id: 'fx.beatLeft', label: '◀', name: 'Beat ◀', type: 'button', cx: 744, cy: 474, w: 19, h: 19, labelAt: 'inside' },
    { id: 'fx.beatRight', label: '▶', name: 'Beat ▶', type: 'button', cx: 782, cy: 474, w: 19, h: 19, labelAt: 'inside' },
    { id: 'fx.level', label: 'LEVEL/DEPTH', name: 'Level/Depth', type: 'knob', cx: 758, cy: 516, r: 18, labelAt: 'below' },
    { id: 'fx.on', label: 'ON/OFF', name: 'On/Off', type: 'button', cx: 758, cy: 588, r: 15, labelAt: 'below' },
  ];
  return list.map((c) => ({ ...c, section: 'Beat FX', name: `Beat FX · ${c.name}` }));
}

export const CONTROLS = [
  ...deckControls(1, SECTIONS.deck1.x),
  ...mixerControls(),
  ...fxControls(),
  ...deckControls(2, SECTIONS.deck2.x),
];

// Quick lookup: id -> control
export const CONTROLS_BY_ID = Object.fromEntries(CONTROLS.map((c) => [c.id, c]));

// Text printed on the drawing that isn't a control: the shared channel knob
// names, and a few group titles.
export const TEXT_LABELS = [
  { x: 616, y: 118, text: 'TRIM' },
  { x: 616, y: 178, text: 'HI' },
  { x: 616, y: 244, text: 'MID' },
  { x: 616, y: 308, text: 'LOW' },
  { x: 616, y: 371, text: 'CFX' },
  { x: SECTIONS.deck1.x + 275, y: 72, text: 'CUE/LOOP CALL' },
  { x: SECTIONS.deck2.x + 275, y: 72, text: 'CUE/LOOP CALL' },
  { x: 761, y: 268, text: 'BEAT FX', cls: 'title' },
  { x: 763, y: 455, text: 'BEAT' },
];

// What to tell the user to do with each kind of control during setup ("Learn").
export const LEARN_HINTS = {
  button: 'Press it once.',
  pad: 'First press HOT CUE above the pads on this deck (each deck has its own pad mode), then press the pad once.',
  knob: 'Turn it a little.',
  fader: 'Slide it up and down a little.',
  crossfader: 'Slide it left and right a little.',
  jog: 'Turn it by the top surface, then by the outer edge (two steps).',
  encoder: 'Turn it, then press it (two steps).',
  switch3: 'Move it to 1, then 2, then 1&2, in that order.',
};
