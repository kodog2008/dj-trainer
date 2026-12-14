// midi.js
// Talks to the browser's Web MIDI API: asks permission, finds the controller,
// and turns each raw MIDI message (three numbers) into something readable.
//
// A MIDI message is three numbers, e.g. [144, 11, 127]:
//   1st number = what kind of message + which channel (1-16) it is on
//   2nd number = which note or control number (which button/knob it is)
//   3rd number = the value (0-127): how far a knob is turned, or 127/0 for pressed/released

let access = null; // the browser's MIDI access object
let currentInput = null; // the input (controller) we are listening to
let messageHandler = () => {};

// Turn three raw numbers into an object the rest of the app can use.
export function parseMessage(data) {
  const [status, number, value = 0] = data;
  const type = status & 0xf0; // top half of the first number = message type
  const channel = (status & 0x0f) + 1; // bottom half = channel, shown 1-16
  let kind;
  let v = value;
  if (type === 0x90) {
    kind = 'note'; // Note On: a button was pressed (value 0 means released)
  } else if (type === 0x80) {
    kind = 'note'; // Note Off: a button was released
    v = 0;
  } else if (type === 0xb0) {
    kind = 'cc'; // Control Change: a knob, fader or jog wheel moved
  } else {
    kind = 'other'; // anything else (we don't use it)
  }
  return {
    kind,
    channel,
    number,
    value: v,
    // "key" names the physical control: same key = same knob/button.
    key: `${kind}:${channel}:${number}`,
    raw: Array.from(data),
  };
}

// Ask the browser for MIDI access. Returns a list of input names.
export async function connect(onMessage, onDevicesChanged) {
  if (!navigator.requestMIDIAccess) {
    throw new Error('This browser has no Web MIDI. Please use Chrome or Edge (Safari does not support it).');
  }
  messageHandler = onMessage;
  access = await navigator.requestMIDIAccess({ sysex: false });
  // Fires when a controller is plugged in or unplugged.
  access.onstatechange = () => onDevicesChanged(listInputs());
  return listInputs();
}

export function listInputs() {
  if (!access) return [];
  return Array.from(access.inputs.values()).map((input) => ({ id: input.id, name: input.name }));
}

// Pick the best input automatically: anything with "FLX4" in its name, otherwise the first one.
export function guessInput(inputs) {
  return inputs.find((i) => /flx4/i.test(i.name)) || inputs[0] || null;
}

// Start listening to one input (and stop listening to the old one).
export function useInput(id) {
  if (currentInput) currentInput.onmidimessage = null;
  currentInput = access ? access.inputs.get(id) || null : null;
  if (currentInput) {
    currentInput.onmidimessage = (event) => messageHandler(parseMessage(event.data));
  }
  return currentInput ? currentInput.name : null;
}
