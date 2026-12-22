// main.js
// The starting point of the app. It connects the pieces:
//   midi.js     -> gets messages from the controller
//   learn.js    -> setup mode that records which control sends which message
//   profile.js  -> saves that record in the browser
//   diagram.js  -> the drawing that lights up and moves
//   audio/      -> the practice decks and mixer that make the sound
//   actions.js  -> what each control does to the practice decks
//   ui/         -> the deck strips (waveforms, BPM) at the top of the page
// and fills in the checklist and the MIDI message log.

import { CONTROLS, CONTROLS_BY_ID, LEARN_HINTS } from './controls.js';
import * as midi from './midi.js';
import * as diagram from './diagram.js';
import { createLearner } from './learn.js';
import { createEngine } from './audio/engine.js';
import { createActions } from './actions.js';
import { createDeckStrips } from './ui/deckstrip.js';
import { formatBeats as formatFxBeats } from './audio/echo.js';
import { createTour } from './tour.js';
import { createLessons } from './lessons/runner.js';
import { parseMix, mixLesson } from './lessons/mix.js';
import { setupRecorder } from './lessons/recorder.js';
import {
  emptyProfile, loadProfile, saveProfile, clearProfile, isLearned, isNoMidi,
  buildLookup, isFinePart, exportProfile, importProfile,
} from './profile.js';

const $ = (id) => document.getElementById(id);

// ---------- App state ----------
let profile = loadProfile() || emptyProfile();
let lookup = buildLookup(profile); // MIDI message key -> control id
const seen = new Set(); // controls that have sent a message since the check started

// The practice decks: the sound engine, what the controls do, and the deck strips.
const engine = createEngine();
const act = createActions(engine);
const strips = createDeckStrips($('decks'), engine, { onError: (text) => alert(text) });
// Start with two practice tracks that mix well (122 and 124 BPM, keys 8A and 9A), so a
// beginner can press PLAY straight away. Done just after the page appears, and only on
// a deck that's still empty.
// (Not when a Playground lesson is opening: it loads its own tracks.)
setTimeout(async () => {
  if (location.hash.startsWith('#mix?')) return;
  for (const [i, id] of [[0, 'night-shift'], [1, 'copper-lines']]) {
    if (!engine.decks[i].loaded) await strips[i].loadPractice(id);
  }
});
// Light up the drawing like the FLX4's own lights: SYNC when it's on, the loop
// buttons while looping, and each pad that has a hot cue saved on it.
for (const deck of engine.decks) {
  deck.onChange(() => {
    const d = `d${deck.number}`;
    diagram.setLit(`${d}.sync`, deck.synced);
    const looping = Boolean(deck.loop?.on);
    for (const name of ['loopIn', 'loopOut', 'loop4']) diagram.setLit(`${d}.${name}`, looping);
    if (!looping && deck.loop && deck.loop.out === null) diagram.setLit(`${d}.loopIn`, true); // IN set, waiting for OUT
    deck.hotCues.forEach((cue, i) => diagram.setLit(`${d}.pad${i + 1}`, cue !== null));
  });
}
// Beat FX: light ON/OFF like the FLX4 does, and show the settings in words.
const fxStatus = $('fx-status');
function showFx(fx) {
  diagram.setLit('fx.on', fx.on);
  const channel = fx.channels.length === 2 ? '1&2' : fx.channels[0];
  fxStatus.classList.toggle('on', fx.on);
  fxStatus.innerHTML = `<strong>BEAT FX: ECHO</strong> · ${formatFxBeats(fx.beats)} beat${fx.beats > 1 ? 's' : ''} `
    + `(${Math.round(fx.seconds * 1000)} ms at ${fx.bpm.toFixed(1)} BPM) · channel ${channel} · `
    + `level ${Math.round(fx.level * 100)}% · <span class="fx-onoff">${fx.on ? 'ON' : 'OFF'}</span>`
    + (fx.message ? ` · <em>${fx.message}</em>` : '');
}
engine.fx.onChange(showFx);
showFx(engine.fx);
// The lessons' demos play the FLX4 themselves: this does what a real message does
// (moves or lights the control on the drawing, and acts on it), without any MIDI.
function perform(id, event) {
  if ('pressed' in event) diagram.setPressed(id, event.pressed);
  if ('value' in event) diagram.setValue(id, event.value);
  act(id, event);
}

const lessons = createLessons({
  engine,
  strips,
  diagram,
  perform,
  isConnected: () => !$('learn-all-btn').disabled, // the Learn buttons switch on once connected
  padsLearned: (deck) => [1, 2, 3, 4, 5, 6, 7, 8].every((k) => isLearned(profile, `d${deck}.pad${k}`)),
});
setupRecorder(); // Settings → Lessons → Record narration
window.djTrainer = { engine, lessons }; // lets the tests (and curious people) look inside

// Controls still to learn: not learned yet, and not found to send nothing.
const missingIds = () => CONTROLS.filter((c) => !isLearned(profile, c.id) && !isNoMidi(profile, c.id)).map((c) => c.id);

// ---------- Learn mode ----------
const learner = createLearner({
  getProfile: () => profile,

  onPrompt(control, i, total, hint) {
    $('learn-bar').hidden = false;
    $('learn-step').textContent = `Step ${i + 1} of ${total}`;
    $('learn-name').textContent = control.name;
    $('learn-hint').textContent = (hint || LEARN_HINTS[control.type]) +
      (control.optional ? ' This one may send nothing at all: if so, wait a few seconds or press "Sends nothing".' : '');
    $('learn-nothing-btn').hidden = !control.optional;
    diagram.setPrompt(control.id);
  },

  // changedIds = this control, plus any control that lost a message it had by mistake.
  onLearned(control, keys, changedIds) {
    saveProfile(profile);
    lookup = buildLookup(profile);
    for (const id of changedIds) drawState(id);
    $('learn-last').textContent = `✓ ${control.name} learned (${keys.map(describeKey).join(', ')})`;
    renderChecklist();
  },

  onNoMidi(control) {
    saveProfile(profile);
    lookup = buildLookup(profile);
    drawState(control.id);
    $('learn-last').textContent = `✓ ${control.name} sends no MIDI, so it's shown as a label only.`;
    renderChecklist();
  },

  onIgnored(msg, reason) {
    $('learn-last').textContent = `(Ignored ${describeKey(msg.key)}: ${reason})`;
  },

  onFinished() {
    $('learn-bar').hidden = true;
    $('learn-last').textContent = '';
    diagram.setPrompt(null);
    renderChecklist();
  },
});

// ---------- What happens to every MIDI message ----------
function onMidiMessage(msg) {
  const id = lookup.get(msg.key) || shiftedPad(msg);
  logMessage(msg, id);

  if (learner.isActive()) {
    learner.handle(msg);
    return;
  }
  if (!id) return; // a control we haven't learned (or one we don't use)

  const control = CONTROLS_BY_ID[id];
  markSeen(id);
  diagram.flash(id);
  tour.touched(id); // show its card (or tick off the tour step)

  // Turn the message into a simple event, show it on the drawing, and act on it.
  if (control.type === 'switch3') {
    const position = switchPosition(id, msg);
    diagram.setPosition(id, position);
    act(id, { position });
  } else if (msg.kind === 'note' || control.type === 'button' || control.type === 'pad') {
    // Buttons and pads: pressed while the value is above 0.
    // The jog wheel and browse knob also send a note when touched or pressed.
    const pressed = msg.value > 0;
    diagram.setPressed(id, pressed);
    if (pressed) lessons.heard(id); // (before acting: the lesson notes which beat it was pressed on)
    act(id, { pressed });
  } else if (control.type === 'jog') {
    // The jog wheel sends "how far it moved": 64 = still, above 64 = clockwise, below = back.
    diagram.turn(id, (msg.value - 64) * 3);
    act(id, { delta: msg.value - 64 });
  } else if (control.type === 'encoder') {
    diagram.turn(id, encoderClicks(msg.value) * 15);
    act(id, { delta: encoderClicks(msg.value) });
  } else {
    const value = readValue(id, msg); // knobs and faders: 0 to 1
    diagram.setValue(id, value);
    act(id, { value });
  }
}

// Holding SHIFT changes what the FLX4's pads send: the same note number, one MIDI
// channel up (pad 1 = note 0 ch 8, SHIFT + pad 1 = note 0 ch 9). Learn only records the
// normal messages, so while SHIFT is held, an unknown note is checked for that pattern.
// (actions.js sees SHIFT is held and deletes the hot cue.)
function shiftedPad(msg) {
  if (msg.kind !== 'note' || !act.shiftHeld()) return undefined;
  const id = lookup.get(`note:${msg.channel - 1}:${msg.number}`);
  return id && CONTROLS_BY_ID[id].type === 'pad' ? id : undefined;
}

// Knobs and faders: the FLX4 sends a coarse position (0-127) and then a fine one,
// for extra precision ("14-bit"). Put them together: coarse × 128 + fine, out of 16,383.
// That gives the tempo slider about 16,000 steps instead of 128.
const coarse = {};
const fine = {};
function readValue(id, msg) {
  if (isFinePart(msg, profile.controls[id])) fine[id] = msg.value;
  else {
    coarse[id] = msg.value;
  }
  if (coarse[id] === undefined) coarse[id] = 0;
  return fine[id] === undefined ? coarse[id] / 127 : (coarse[id] * 128 + fine[id]) / 16383;
}

// The browse knob sends "clicks turned", not a position. Controllers write that
// in one of two ways: around 64 (63 = one back, 65 = one forward), or around 0
// (1 = one forward, 127 = one back). This handles both.
function encoderClicks(value) {
  if (value >= 56 && value <= 72) return value - 64;
  return value < 64 ? value : value - 128;
}

// Which position (0, 1 or 2) a three-position switch is in.
// If each position sends its own message, it's the order they were learned in.
// If one message sends a different value per position, it's the order of the values.
function switchPosition(id, msg) {
  const values = profile.values[id] || [];
  if (msg.kind === 'cc' && values.includes(msg.value)) return values.indexOf(msg.value);
  if (msg.kind === 'cc') return Math.min(2, Math.floor(msg.value / 43)); // fallback: split 0-127 in thirds
  return msg.value > 0 ? profile.controls[id].indexOf(msg.key) : -1;
}

// ---------- Connecting to the controller ----------
async function connectController() {
  try {
    const inputs = await midi.connect(onMidiMessage, showInputs);
    showInputs(inputs);
  } catch (err) {
    setStatus(err.name === 'SecurityError' || err.name === 'NotAllowedError'
      ? 'MIDI permission was blocked. Allow it in the address bar, then reload.'
      : err.message, 'bad');
  }
}

// Fill in the device dropdown and listen to the best match.
function showInputs(inputs) {
  const select = $('input-select');
  const previous = select.value;
  select.innerHTML = '';
  for (const input of inputs) {
    const option = document.createElement('option');
    option.value = input.id;
    option.textContent = input.name;
    select.appendChild(option);
  }
  select.hidden = inputs.length === 0;
  $('connect-btn').hidden = true;

  const keep = inputs.find((i) => i.id === previous);
  const pick = keep || midi.guessInput(inputs);
  if (!pick) {
    midi.useInput(null);
    setStatus('No controller found. Plug in the FLX4 (it can stay connected to rekordbox).', 'bad');
    setLearnButtons(false);
    return;
  }
  select.value = pick.id;
  chooseInput(pick.id);
}

function chooseInput(id) {
  const name = midi.useInput(id);
  setStatus(`Listening to ${name}`, 'ok');
  if (!profile.inputName) profile.inputName = name;
  setLearnButtons(true);
}

function setStatus(text, kind = '') {
  const el = $('midi-status');
  el.textContent = text;
  el.className = `status ${kind}`;
}

function setLearnButtons(on) {
  $('learn-all-btn').disabled = !on;
  $('learn-missing-btn').disabled = !on;
  $('learn-pads-btn').disabled = !on;
  $('learn-new-btn').disabled = !on;
}

// ---------- Checklist ----------
function markSeen(id) {
  if (seen.has(id)) return;
  seen.add(id);
  renderChecklist();
}

function renderChecklist() {
  const box = $('checklist');
  box.innerHTML = '';
  const sections = [...new Set(CONTROLS.map((c) => c.section))];
  for (const section of sections) {
    const div = document.createElement('div');
    div.className = 'check-section';
    div.innerHTML = `<h3>${section}</h3><div class="check-items"></div>`;
    for (const c of CONTROLS.filter((x) => x.section === section)) {
      const chip = document.createElement('span');
      const learned = isLearned(profile, c.id);
      const noMidi = isNoMidi(profile, c.id);
      chip.className = `chip ${learned ? 'learned' : ''} ${seen.has(c.id) ? 'seen' : ''} ${noMidi ? 'nomidi' : ''}`;
      chip.textContent = c.name.split(' · ')[1];
      chip.title = noMidi ? `${c.name} (sends no MIDI, not counted)` : learned ? c.name : `${c.name} (not learned yet)`;
      div.querySelector('.check-items').appendChild(chip);
    }
    box.appendChild(div);
  }
  // Controls that send no MIDI can't be checked, so they're left out of the count.
  const counted = CONTROLS.filter((c) => !isNoMidi(profile, c.id));
  const learnedCount = counted.filter((c) => isLearned(profile, c.id)).length;
  const working = counted.filter((c) => seen.has(c.id)).length;
  $('checklist-count').textContent = `${working} of ${counted.length} working · ${learnedCount} learned`;

  // If a saved setup is missing some controls (for example, after new controls
  // were added to the app), offer to learn just those.
  const missing = missingIds().length;
  const hasSetup = CONTROLS.some((c) => isLearned(profile, c.id));
  $('new-controls').hidden = !(hasSetup && missing > 0) || learner.isActive();
  $('new-controls-count').textContent = missing;
}

// ---------- MIDI log ----------
function describeKey(key) {
  const [kind, channel, number] = key.split(':');
  return `${kind === 'cc' ? 'CC' : 'note'} ${number} ch ${channel}`;
}

function logMessage(msg, id) {
  const log = $('midi-log');
  const li = document.createElement('li');
  const who = id ? `<span class="who">${CONTROLS_BY_ID[id].name}</span>` : '<span class="unknown">(not learned)</span>';
  li.innerHTML = `${describeKey(msg.key)} = ${msg.value} → ${who}`;
  log.prepend(li);
  while (log.children.length > 60) log.lastChild.remove(); // keep the list short
}

// ---------- Drawing a control's saved state ----------
function drawState(id) {
  diagram.resetControl(id); // clear any old "stuck" look
  diagram.setNoMidi(id, isNoMidi(profile, id));
  diagram.setLearned(id, isLearned(profile, id) || isNoMidi(profile, id));
}

function applyProfile() {
  lookup = buildLookup(profile);
  for (const c of CONTROLS) drawState(c.id);
  renderChecklist();
}

// ---------- Buttons ----------
$('connect-btn').addEventListener('click', connectController);
$('input-select').addEventListener('change', (e) => chooseInput(e.target.value));

$('learn-all-btn').addEventListener('click', () => learner.start(CONTROLS.map((c) => c.id)));
$('learn-missing-btn').addEventListener('click', () => learner.start(missingIds()));
// Each pad mode makes the pads send different messages, and each deck has its own pad
// mode. If the pads were learned in the wrong mode, this learns all 16 again.
$('learn-pads-btn').addEventListener('click', () => learner.start(CONTROLS.filter((c) => c.type === 'pad').map((c) => c.id)));
$('learn-new-btn').addEventListener('click', () => learner.start(missingIds()));
$('learn-skip-btn').addEventListener('click', () => learner.skip());
$('learn-back-btn').addEventListener('click', () => learner.back());
$('learn-nothing-btn').addEventListener('click', () => learner.sendsNothing());
$('learn-stop-btn').addEventListener('click', () => learner.stop());

$('export-btn').addEventListener('click', () => exportProfile(profile));
$('import-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    profile = await importProfile(file);
    saveProfile(profile);
    applyProfile();
  } catch (err) {
    alert(err.message);
  }
});
$('reset-btn').addEventListener('click', () => {
  if (!confirm('Forget every learned control? You will need to run Learn again.')) return;
  learner.stop();
  clearProfile();
  profile = emptyProfile(profile.inputName);
  seen.clear();
  applyProfile();
});
$('reset-seen-btn').addEventListener('click', () => {
  seen.clear();
  renderChecklist();
});

// ---------- Sound on/off and output ----------
// Browsers keep sound off until the page is clicked once. Any click turns it on.
function showSoundState() {
  $('sound-off').hidden = engine.soundIsOn;
}
engine.ctx.onstatechange = showSoundState;
document.addEventListener('pointerdown', () => engine.turnSoundOn(), { capture: true });
document.addEventListener('keydown', () => engine.turnSoundOn(), { capture: true });
$('sound-on-btn').addEventListener('click', () => engine.turnSoundOn());
showSoundState();

// Choose where the sound plays (speakers, the FLX4's output, headphones...).
async function fillOutputs() {
  const outputs = await engine.listOutputs();
  const select = $('output-select');
  const chosen = select.value;
  select.innerHTML = '<option value="">Computer default</option>';
  outputs.filter((o) => o.deviceId !== 'default').forEach((o, i) => {
    const option = document.createElement('option');
    option.value = o.deviceId;
    option.textContent = o.label || `Output ${i + 1}`;
    select.appendChild(option);
  });
  select.value = chosen;
  // Browsers hide device names until the page has been allowed to use a microphone.
  $('output-names-btn').hidden = outputs.every((o) => o.label);
}
if (engine.canChooseOutput) {
  $('output-box').hidden = false;
  fillOutputs();
  navigator.mediaDevices.addEventListener('devicechange', fillOutputs);
  $('output-select').addEventListener('change', (e) => engine.setOutput(e.target.value).catch((err) => alert(err.message)));
  $('output-names-btn').addEventListener('click', async (e) => {
    e.preventDefault();
    // Asking for the microphone is the only way a browser will show device names.
    // Nothing is recorded: the microphone is switched off again straight away.
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      alert('Without microphone permission the browser only shows numbered outputs. They still work.');
    }
    fillOutputs();
  });
}

// ---------- Start up ----------
// Clicking a control on the drawing learns just that one again.
// Clicking a control on the drawing shows its card (what it does, why DJs use it).
// The card has a "Learn this control again" button.
diagram.drawController($('controller'), CONTROLS, (id) => tour.clicked(id));
const tour = createTour({
  diagram,
  canRelearn: () => !$('learn-all-btn').disabled, // only once the controller is connected
  onRelearn: (id) => learner.start([id]),
  onFinish: () => document.querySelector('[data-lesson="hot-cue-prep"]').click(), // "Start Lesson 1"
});
window.djTrainer.tour = tour;
applyProfile();

// "Learn this transition" in the Playground opens index.html#mix?... : the pair as a lesson (lessons/mix.js).
const mix = parseMix(location.hash);
if (mix) {
  const l = mixLesson(mix);
  l.mix.askOwn = mix.own; // "Learn it on my files": the file pickers open straight away
  lessons.openLesson(l);
}

// If MIDI permission was already given on an earlier visit, connect straight away.
navigator.permissions?.query({ name: 'midi' })
  .then((p) => { if (p.state === 'granted') connectController(); })
  .catch(() => {});
