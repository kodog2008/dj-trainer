// actions.js
// What each FLX4 control DOES in the practice decks.
// main.js turns MIDI messages into simple events and hands them here:
//   { pressed: true / false }  a button or pad went down / up
//   { value: 0..1 }            a knob or fader moved (0 = fully left / down)
// This file decides which deck or mixer function to call. It's the place to look
// when you want to know "what happens when I press X?"

export function createActions(engine) {
  const { mixer } = engine;
  const shiftHeld = { 1: false, 2: false };

  return function handle(id, event) {
    const [part, name] = id.split('.'); // e.g. "d1.play" -> "d1", "play"

    // ---------- Decks (d1 = deck 1, d2 = deck 2) ----------
    if (part === 'd1' || part === 'd2') {
      const n = Number(part[1]);
      const deck = engine.deck(n);
      switch (name) {
        case 'shift':
          shiftHeld[n] = event.pressed;
          return;
        case 'play':
          if (event.pressed) deck.togglePlay();
          return;
        case 'cue':
          if (event.pressed) deck.cueDown();
          else deck.cueUp();
          return;
        case 'tempo':
          // The slider's back end (top of the drawing) is "−", the front end is "+",
          // with a small dead zone in the middle so 0% is easy to find.
          deck.setTempo(Math.abs(event.value - 0.5) < 0.01 ? 0 : (0.5 - event.value) * 2 * deck.tempoRange);
          return;
        default:
          return; // hot cues, loops, jog and SYNC come in the next stage
      }
    }

    // ---------- Mixer channels (m1 = channel 1, m2 = channel 2) ----------
    if (part === 'm1' || part === 'm2') {
      const ch = Number(part[1]);
      switch (name) {
        case 'trim': return mixer.setTrim(ch, event.value);
        case 'hi': return mixer.setEq(ch, 'hi', event.value);
        case 'mid': return mixer.setEq(ch, 'mid', event.value);
        case 'low': return mixer.setEq(ch, 'low', event.value);
        case 'cfx': return mixer.setCfx(ch, event.value);
        case 'fader': return mixer.setFader(ch, event.value);
        default: return; // headphone CUE: not yet
      }
    }

    if (id === 'mx.crossfader') mixer.setCrossfader(event.value);
  };
}
