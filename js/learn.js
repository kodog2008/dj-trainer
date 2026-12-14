// learn.js
// Setup mode ("Learn"). The app asks you to touch one control at a time and
// records which MIDI messages it sends. That way we never need Pioneer's spec
// sheet, and other controllers can be added later the same way.
//
// How one control is learned:
//   1. The app shows "Touch: Deck 1 · Play/Pause".
//   2. The first new message that arrives starts a short listening window.
//   3. Everything new that arrives in that window belongs to that control.
//      (A button sends "pressed" and "released"; a fader can send two messages;
//      the jog wheel sends different messages for its top and its edge.)
//   4. Messages that already belong to a different control are ignored,
//      so bumping something you already learned doesn't spoil anything.

import { CONTROLS_BY_ID } from './controls.js';
import { buildLookup } from './profile.js';

// How long to keep listening after the first message, in milliseconds.
const LISTEN_MS = { button: 700, pad: 700, knob: 1200, fader: 1200, crossfader: 1200, jog: 3000 };

export function createLearner({ getProfile, onPrompt, onLearned, onIgnored, onFinished }) {
  let queue = []; // ids of controls still to learn, in order
  let index = 0;
  let capture = null; // { keys: Set, timer } while listening

  function current() {
    return CONTROLS_BY_ID[queue[index]];
  }

  function prompt() {
    if (index >= queue.length) {
      queue = [];
      onFinished();
      return;
    }
    onPrompt(current(), index, queue.length);
  }

  function cancelCapture() {
    if (capture) clearTimeout(capture.timer);
    capture = null;
  }

  function finishCapture() {
    const control = current();
    const keys = Array.from(capture.keys);
    capture = null;
    getProfile().controls[control.id] = keys; // replaces anything learned before
    onLearned(control, keys);
    index += 1;
    prompt();
  }

  return {
    isActive: () => queue.length > 0,

    // Start learning a list of control ids.
    start(ids) {
      cancelCapture();
      queue = ids.slice();
      index = 0;
      prompt();
    },

    // Called for every MIDI message while Learn is running.
    handle(msg) {
      if (msg.kind === 'other') return;
      const control = current();
      const owner = buildLookup(getProfile()).get(msg.key);
      if (owner && owner !== control.id) {
        onIgnored(msg, owner);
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
      queue = [];
      onFinished();
    },
  };
}
