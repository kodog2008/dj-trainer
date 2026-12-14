// main.js
// The starting point of the app. It connects the pieces:
//   midi.js     -> gets messages from the controller
//   learn.js    -> setup mode that records which control sends which message
//   profile.js  -> saves that record in the browser
//   diagram.js  -> the drawing that lights up and moves
// and fills in the checklist and the MIDI message log.

import { CONTROLS, CONTROLS_BY_ID, LEARN_HINTS } from './controls.js';
import * as midi from './midi.js';
import * as diagram from './diagram.js';
import { createLearner } from './learn.js';
import {
  emptyProfile, loadProfile, saveProfile, clearProfile,
  buildLookup, isFinePart, exportProfile, importProfile,
} from './profile.js';

const $ = (id) => document.getElementById(id);

// ---------- App state ----------
let profile = loadProfile() || emptyProfile();
let lookup = buildLookup(profile); // MIDI message key -> control id
const seen = new Set(); // controls that have sent a message since the check started

// ---------- Learn mode ----------
const learner = createLearner({
  getProfile: () => profile,

  onPrompt(control, i, total, hint) {
    $('learn-bar').hidden = false;
    $('learn-step').textContent = `Step ${i + 1} of ${total}`;
    $('learn-name').textContent = control.name;
    $('learn-hint').textContent = hint || LEARN_HINTS[control.type];
    diagram.setPrompt(control.id);
  },

  // changedIds = this control, plus any control that lost a message it had by mistake.
  onLearned(control, keys, changedIds) {
    saveProfile(profile);
    lookup = buildLookup(profile);
    for (const id of changedIds) {
      diagram.resetControl(id); // clear any old "stuck" look
      diagram.setLearned(id, Boolean(profile.controls[id]?.length));
    }
    $('learn-last').textContent = `✓ ${control.name} learned (${keys.map(describeKey).join(', ')})`;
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
  const id = lookup.get(msg.key);
  logMessage(msg, id);

  if (learner.isActive()) {
    learner.handle(msg);
    return;
  }
  if (!id) return; // a control we haven't learned (or one we don't use)

  const control = CONTROLS_BY_ID[id];
  markSeen(id);
  diagram.flash(id);

  if (msg.kind === 'note') {
    // Buttons and pads: pressed while the value is above 0.
    // The jog wheel also sends a note when you touch its top.
    diagram.setPressed(id, msg.value > 0);
  } else if (msg.kind === 'cc') {
    if (control.type === 'jog') {
      // The jog wheel sends "how far it moved": 64 = still, above 64 = clockwise, below = back.
      diagram.turnJog(id, (msg.value - 64) * 3);
    } else if (control.type === 'button' || control.type === 'pad') {
      diagram.setPressed(id, msg.value > 0);
    } else if (!isFinePart(msg, profile.controls[id])) {
      diagram.setValue(id, msg.value / 127); // knobs and faders: 0-127 becomes 0-1
    }
  }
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
      const learned = Boolean(profile.controls[c.id]?.length);
      chip.className = `chip ${learned ? 'learned' : ''} ${seen.has(c.id) ? 'seen' : ''}`;
      chip.textContent = c.name.split(' · ')[1];
      chip.title = learned ? c.name : `${c.name} (not learned yet)`;
      div.querySelector('.check-items').appendChild(chip);
    }
    box.appendChild(div);
  }
  const learnedCount = CONTROLS.filter((c) => profile.controls[c.id]?.length).length;
  $('checklist-count').textContent =
    `${seen.size} of ${CONTROLS.length} working · ${learnedCount} learned`;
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

// ---------- Applying a whole profile to the drawing ----------
function applyProfile() {
  lookup = buildLookup(profile);
  for (const c of CONTROLS) {
    diagram.resetControl(c.id);
    diagram.setLearned(c.id, Boolean(profile.controls[c.id]?.length));
  }
  renderChecklist();
}

// ---------- Buttons ----------
$('connect-btn').addEventListener('click', connectController);
$('input-select').addEventListener('change', (e) => chooseInput(e.target.value));

$('learn-all-btn').addEventListener('click', () => learner.start(CONTROLS.map((c) => c.id)));
$('learn-missing-btn').addEventListener('click', () =>
  learner.start(CONTROLS.filter((c) => !profile.controls[c.id]?.length).map((c) => c.id)));
$('learn-skip-btn').addEventListener('click', () => learner.skip());
$('learn-back-btn').addEventListener('click', () => learner.back());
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

// ---------- Start up ----------
// Clicking a control on the drawing learns just that one again.
diagram.drawController($('controller'), CONTROLS, (id) => {
  if ($('learn-all-btn').disabled) return; // not connected yet
  learner.start([id]);
});
applyProfile();

// If MIDI permission was already given on an earlier visit, connect straight away.
navigator.permissions?.query({ name: 'midi' })
  .then((p) => { if (p.state === 'granted') connectController(); })
  .catch(() => {});
