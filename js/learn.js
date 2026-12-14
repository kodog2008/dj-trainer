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
// Special rules, found by testing on the real FLX4:
//   - The jog wheel sends different messages for its TOP and its EDGE, and the
//     browse knob sends different messages for TURN and PRESS. Both are learned in
//     two steps, and keep the messages from both steps.
//   - Buttons and pads only send "on/off" values: 127 or 0. A message with an
//     in-between value (like the jog's 63 or 65) can't be a button, so Learn
//     refuses it for a button, and takes it back from a button that got it by mistake.
//   - Some controls (like the master volume) send no MIDI at all. For those
//     ("optional" in controls.js), if nothing arrives in a few seconds, or you
//     press "Sends nothing", they are saved as "no MIDI" and drawn as a label only.

import { CONTROLS_BY_ID } from './controls.js';
import { buildLookup } from './profile.js';

// How long to keep listening after the first message, in milliseconds.
const LISTEN_MS = { button: 700, pad: 700, knob: 1200, fader: 1200, crossfader: 1200, jog: 3000, encoder: 1500, switch3: 2500 };
// How long to wait for an optional control before deciding it sends nothing.
export const NOTHING_MS = 8000;

const isButtonLike = (control) => control.type === 'button' || control.type === 'pad';

// A knob-or-jog-style message: a CC with a value that isn't simply "on" (127) or "off" (0).
export function isInBetweenValue(msg) {
  return msg.kind === 'cc' && msg.value !== 0 && msg.value !== 127;
}

// Turn a list of control ids into learning steps. Most controls are one step;
// the jog wheel and the browse knob are two. "append" means: add to what the
// step before learned, instead of replacing it.
function makeSteps(ids) {
  const steps = [];
  for (const id of ids) {
    const type = CONTROLS_BY_ID[id].type;
    if (type === 'jog') {
      steps.push({ id, append: false, hint: 'Turn it by the TOP surface (touch the top and spin it).' });
      steps.push({ id, append: true, hint: 'Now turn it by the OUTER EDGE only, without touching the top. (Nothing happening? Press Skip.)' });
    } else if (type === 'encoder') {
      steps.push({ id, append: false, hint: 'TURN it a few clicks (don\'t press it yet).' });
      steps.push({ id, append: true, hint: 'Now PRESS it once. (Nothing happening? Press Skip.)' });
    } else {
      steps.push({ id, append: false, hint: null });
    }
  }
  return steps;
}

export function createLearner({ getProfile, onPrompt, onLearned, onNoMidi, onIgnored, onFinished }) {
  let steps = []; // what is still to learn, in order
  let index = 0;
  let capture = null; // { keys: Set, values: [], timer } while listening
  let nothingTimer = null; // for optional controls: "has anything arrived yet?"

  const currentStep = () => steps[index];
  const currentControl = () => CONTROLS_BY_ID[steps[index].id];

  function prompt() {
    clearTimeout(nothingTimer);
    if (index >= steps.length) {
      steps = [];
      onFinished();
      return;
    }
    const control = currentControl();
    onPrompt(control, index, steps.length, currentStep().hint);
    if (control.optional) nothingTimer = setTimeout(markNoMidi, NOTHING_MS);
  }

  function cancelCapture() {
    if (capture) clearTimeout(capture.timer);
    capture = null;
    clearTimeout(nothingTimer);
  }

  // Save "this control sends no MIDI" and move on.
  function markNoMidi() {
    cancelCapture();
    const control = currentControl();
    const profile = getProfile();
    delete profile.controls[control.id];
    profile.noMidi = [...new Set([...(profile.noMidi || []), control.id])];
    onNoMidi(control);
    index += 1;
    prompt();
  }

  function finishCapture() {
    const step = currentStep();
    const control = currentControl();
    const newKeys = Array.from(capture.keys);
    const values = capture.values;
    capture = null;
    const profile = getProfile();
    const controls = profile.controls;

    // Two-step controls ADD the second step to the first; everything else replaces.
    const keep = step.append ? controls[control.id] || [] : [];
    controls[control.id] = [...new Set([...keep, ...newKeys])];
    profile.noMidi = (profile.noMidi || []).filter((id) => id !== control.id);

    // A three-position switch might send one message with a different value per
    // position. Remember the values in the order they came (position 1, 2, 1&2).
    if (control.type === 'switch3') {
      profile.values = { ...(profile.values || {}), [control.id]: values };
    }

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
    // Is Learn waiting on a control that might send nothing? (shows the "Sends nothing" button)
    isOptionalStep: () => steps.length > 0 && Boolean(currentControl().optional),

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
      if (ownerId === control.id && step.append) {
        return; // this control's own first-step messages: already learned, wait for the second step
      }
      // A message owned by a button but with an in-between value was learned by
      // mistake, so it is free to take. Anything else owned by another control is ignored.
      const wronglyOnButton = owner && isButtonLike(owner) && isInBetweenValue(msg);
      if (owner && ownerId !== control.id && !wronglyOnButton) {
        onIgnored(msg, `that is already ${owner.name}`);
        return;
      }

      if (!capture) {
        clearTimeout(nothingTimer); // something arrived, so it does send MIDI
        capture = { keys: new Set(), values: [], timer: setTimeout(finishCapture, LISTEN_MS[control.type]) };
      }
      capture.keys.add(msg.key);
      if (msg.kind === 'cc' && !capture.values.includes(msg.value)) capture.values.push(msg.value);
    },

    // The user says this control sends nothing (only offered for optional controls).
    sendsNothing() {
      if (this.isOptionalStep() && !capture) markNoMidi();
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
