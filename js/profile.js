// profile.js
// A "controller profile" remembers which MIDI message each control sends.
// It is made in Learn mode and saved in the browser (localStorage), so you only
// do Learn once. It can also be exported to a file and imported again.
//
// Example profile:
// {
//   "version": 1,
//   "name": "My DDJ-FLX4",
//   "controls": {
//     "d1.play": ["note:1:11"],             <- deck 1 play sends note 11 on channel 1
//     "m1.fader": ["cc:1:19", "cc:1:51"]    <- a fader can send two messages (see below)
//   },
//   "noMidi": ["mx.masterLevel"],          <- controls that send nothing (drawn as a label only)
//   "values": { "fx.channel": [0, 1, 2] }  <- the 3-position switch's value for each position
// }

const STORAGE_KEY = 'djtrainer.profile.v1';

export function emptyProfile(inputName = '') {
  return {
    version: 1,
    name: inputName ? `My ${inputName}` : 'My controller',
    inputName,
    createdAt: new Date().toISOString(),
    controls: {},
    noMidi: [],
    values: {},
  };
}

export function loadProfile() {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    return text ? validate(JSON.parse(text)) : null;
  } catch {
    return null; // a broken saved profile is treated as "no profile"
  }
}

export function saveProfile(profile) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
}

export function clearProfile() {
  localStorage.removeItem(STORAGE_KEY);
}

// Has this control been learned (does it have at least one message)?
export function isLearned(profile, id) {
  return Boolean(profile.controls[id]?.length);
}

// Was this control found to send no MIDI at all?
export function isNoMidi(profile, id) {
  return (profile.noMidi || []).includes(id);
}

// Flip the profile around: from "control -> messages" to "message -> control",
// so when a message arrives we can find its control instantly.
export function buildLookup(profile) {
  const lookup = new Map();
  for (const [id, keys] of Object.entries(profile.controls)) {
    for (const key of keys) lookup.set(key, id);
  }
  return lookup;
}

// Some faders and knobs send their position as TWO messages for extra precision
// ("14-bit"): a coarse one on control number N and a fine one on N + 32.
// We only need the coarse one to draw the knob, so this spots the fine one.
export function isFinePart(msg, keysForControl) {
  return (
    msg.kind === 'cc' &&
    msg.number >= 32 &&
    keysForControl.includes(`cc:${msg.channel}:${msg.number - 32}`)
  );
}

// Save the profile as a .json file the user can keep or share.
export function exportProfile(profile) {
  const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'controller-profile.json';
  link.click();
  URL.revokeObjectURL(link.href);
}

export async function importProfile(file) {
  return validate(JSON.parse(await file.text()));
}

// Make sure a profile has the right shape before we trust it.
function validate(p) {
  if (!p || p.version !== 1 || typeof p.controls !== 'object' || p.controls === null) {
    throw new Error('This file is not a DJ Trainer controller profile.');
  }
  for (const keys of Object.values(p.controls)) {
    if (!Array.isArray(keys) || !keys.every((k) => typeof k === 'string')) {
      throw new Error('This controller profile is damaged.');
    }
  }
  // Profiles saved before these were added don't have them yet: start them empty.
  if (!Array.isArray(p.noMidi)) p.noMidi = [];
  if (typeof p.values !== 'object' || p.values === null) p.values = {};
  return p;
}
