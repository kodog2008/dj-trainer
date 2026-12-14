// learn.js
// Setup mode ("Learn"). The app asks you to touch one control at a time and
// records which MIDI messages it sends. That way we never need Pioneer's spec
// sheet, and other controllers can be added later the same way.
//
// How one control is learned:
//   1. The app shows "Touch: Deck 1 · Play/Pause".
//   2. The first new message that arrives starts a short listening window.
//   3. Everything new that arrives in that window belongs to that control.
//      (A button sends "pressed" and "released"; a fader can send two messages.)
//   4. Messages that already belong to a different control are ignored,
//      so bumping something you already learned doesn't spoil anything.
//
// Two special rules, both found by testing on the real FLX4:
//   - The jog wheel sends different messages for its TOP and its EDGE. It is learned
//     in two steps (top, then edge) and keeps the messages from both.
//   - Buttons and pads only send "on/off" values: 127 or 0. A message with an
//     in-between value (like the jog's 63 or 65) can't be a button, so Learn
//     refuses it for a button, and takes it back from a button that got it by mistake.

import { CONTROLS_BY_ID } from './controls.js';
import { buildLookup } from './profile.js';

// How long to keep listening after the first message, in milliseconds.
const LISTEN_MS = { button: 700, pad: 700, knob: 1200, fader: 1200, crossfader: 1200, jog: 3000 };

const isButtonLike = (control) => control.type === 'button' || control.type === 'pad';

// A knob-or-jog-style message: a CC with a value that isn't simply "on" (127) or "off" (0).
export function isInBetweenValue(msg) {
  return msg.kind === 'cc' && msg.value !== 0 && msg.value !== 127;
}

// Turn a list of control ids into learning steps. Most controls are one step;
// the jog wheel is two (its top, then its edge).
function makeSteps(ids) {
  const steps = [];
  for (const id of ids) {
    if (CONTROLS_BY_ID[id].type === 'jog') {
      steps.push({ id, part: 'top', hint: 'Turn it by the TOP surface (touch the top and spin it).' });
      steps.push({ id, part: 'edge', hint: 'Now turn it by the OUTER EDGE only, without touching the top. (Nothing happening? Press Skip.)' });
    } else {
      steps.push({ id, part: null, hint: null });
    }
  }
  return steps;
}

export function createLearner({ getProfile, onPrompt, onLearned, onIgnored, onFinished }) {
  let steps = []; // what is still to learn, in order
  let index = 0;
  let capture = null; // { keys: Set, timer } while listening

  const currentStep = () => steps[index];
  const currentControl = () => CONTROLS_BY_ID[steps[index].id];

  function prompt() {
    if (index >= steps.length) {
      steps = [];
      onFinished();
      return;
    }
    onPrompt(currentControl(), index, steps.length, currentStep().hint);
  }

  function cancelCapture() {
    if (capture) clearTimeout(capture.timer);
    capture = null;
  }

  function finishCapture() {
    const step = currentStep();
    const control = currentControl();
    const newKeys = Array.from(capture.keys);
    capture = null;
    const controls = getProfile().controls;

    // The jog's edge step ADDS to what the top step learned; everything else replaces.
    const keep = step.part === 'edge' ? controls[control.id] || [] : [];
    controls[control.id] = [...new Set([...keep, ...newKeys])];

    // If a new key was stuck on another control by mistake, take it off that control.
    const changed = [control.id];
    for (const [otherId, keys] of Object.entries(controls)) {
      if (otherId === control.id) continue;
      const left = keys.filter((k) => !newKeys.includes(k));
      if (left.length !== keys.length) {
        controls[otherId] = left;
        changed.push(otherId);
      }
    }

    onLearned(control, controls[control.id], changed);
    index += 1;
    prompt();
  }

  return {
    isActive: () => steps.length > 0,

    // Start learning a list of control ids.
    start(ids) {
      cancelCapture();
      steps = makeSteps(ids);
      index = 0;
      prompt();
    },

    // Called for every MIDI message while Learn is running.
    handle(msg) {
      if (msg.kind === 'other') return;
      const step = currentStep();
      const control = currentControl();

      // Rule: a button never sends in-between values.
      if (isButtonLike(control) && isInBetweenValue(msg)) {
        onIgnored(msg, `value ${msg.value} is not on/off, so it can't be this button (a jog wheel or knob still moving?)`);
        return;
      }

      const ownerId = buildLookup(getProfile()).get(msg.key);
      const owner = ownerId && CONTROLS_BY_ID[ownerId];
      if (ownerId === control.id && step.part === 'edge') {
        return; // the jog's own top messages: already learned, wait for the edge
      }
      // A message owned by a button but with an in-between value was learned by
      // mistake, so it is free to take. Anything else owned by another control is ignored.
      const wronglyOnButton = owner && isButtonLike(owner) && isInBetweenValue(msg);
      if (owner && ownerId !== control.id && !wronglyOnButton) {
        onIgnored(msg, `that is already ${owner.name}`);
        return;
      }

      if (!capture) {
        capture = { keys: new Set(), timer: setTimeout(finishCapture, LISTEN_MS[control.type]) };
      }
      capture.keys.add(msg.key);
    },

    skip() {
      cancelCapture();
      index += 1;
      prompt();
    },

    back() {
      cancelCapture();
      index = Math.max(0, index - 1);
      prompt();
    },

    stop() {
      cancelCapture();
      steps = [];
      onFinished();
    },
  };
}
