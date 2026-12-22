// coachwin.js: the small coach window that floats over rekordbox (the rules are in coach.js).
//
// The window: Chrome's "Document Picture-in-Picture" (Chrome 116 and later) makes a small window that stays on top
// of every other app, rekordbox included. Where that's missing, a normal small pop-up window opens instead (it
// doesn't stay on top: put it beside rekordbox). Everything in it is drawn by this page, so it keeps working
// while you're clicked into rekordbox.
//
// The FLX4: this page listens to it with Web MIDI (rekordbox keeps working: both can listen at once), using the
// controls you taught the trainer in Settings (the same saved setup, js/profile.js).

import { parseMessage, guessInput } from '../midi.js';
import { loadProfile, buildLookup, isFinePart } from '../profile.js';
import { CONTROLS_BY_ID } from '../controls.js';
import { COACH, createRun, barBeat } from './coach.js';

const NAMES = { bassSwap: 'Bass swap', filterFade: 'Filter fade', echoOut: 'Echo out' };
const LABEL = { perfect: 'PERFECT', good: 'GOOD', early: 'EARLY', late: 'LATE', miss: 'MISS' };

let midi = null; // { lookup, profile }
let onMidi = () => {};

// Connects to the FLX4 once. Returns an error message, or '' if all is well.
export async function connectMidi() {
  if (midi) return '';
  const profile = loadProfile();
  if (!profile || !Object.keys(profile.controls).length) return 'Teach the trainer your FLX4 first: Settings → Learn.';
  if (!navigator.requestMIDIAccess) return 'This browser has no Web MIDI. Use Chrome.';
  try {
    const access = await navigator.requestMIDIAccess({ sysex: false });
    const inputs = [...access.inputs.values()];
    const pick = guessInput(inputs.map((i) => ({ id: i.id, name: i.name })));
    if (!pick) return 'No controller found. Plug in the FLX4.';
    const input = inputs.find((i) => i.id === pick.id);
    midi = { profile, lookup: buildLookup(profile) };
    input.onmidimessage = (e) => onMidi(parseMessage(e.data), e.timeStamp || performance.now());
    return '';
  } catch {
    return 'MIDI permission was blocked. Allow it in the address bar.';
  }
}

// Turns a MIDI message into ('press', id) or ('move', id, 0..1), like the trainer does (main.js).
function hear(msg, t, run) {
  const id = midi.lookup.get(msg.key);
  if (!id) return;
  const control = CONTROLS_BY_ID[id];
  if (msg.kind === 'note' || control.type === 'button' || control.type === 'pad') {
    if (msg.value > 0) run.press(id, t);
  } else if (control.type === 'knob' || control.type === 'fader' || control.type === 'crossfader') {
    if (isFinePart(msg, midi.profile.controls[id])) return; // (the coarse part is enough here)
    run.move(id, msg.value / 127, t);
  }
}

const STYLE = `
  * { box-sizing: border-box; }
  body { margin: 0; font: 15px/1.3 system-ui, -apple-system, sans-serif; color: #f1f2f7; background: #0b0d13; overflow: hidden; }
  .c { padding: 12px 14px; height: 100vh; display: flex; flex-direction: column; gap: 6px;
       background: radial-gradient(400px 200px at 50% -20%, #1b1733, #0b0d13); }
  .top { display: flex; justify-content: space-between; color: #9aa0b4; font-size: 13px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; }
  .count { font-size: 44px; font-weight: 900; letter-spacing: -.02em; font-variant-numeric: tabular-nums; line-height: 1; }
  .count small { font-size: 20px; color: #9aa0b4; }
  .say { font-size: 22px; font-weight: 900; padding: 8px 12px; border-left: 5px solid #8b7bff; background: rgba(139,123,255,.12); border-radius: 8px; }
  .say.now { border-color: #43e08a; background: rgba(67,224,138,.18); }
  .when { color: #ffcf40; font-weight: 800; font-size: 18px; min-height: 22px; }
  .when.big { font-size: 54px; font-weight: 900; text-align: center; line-height: 1; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 3px; font-size: 14px; overflow: auto; }
  li b { display: inline-block; min-width: 66px; font-size: 12px; color: #5d6275; }
  .perfect { color: #43e08a; } .good { color: #8be0ff; } .early, .late { color: #ffb347; } .miss { color: #ff7a7a; }
  .pop { text-align: center; font-size: 26px; font-weight: 900; min-height: 30px; }
  button { font: inherit; font-weight: 700; padding: 6px 12px; border-radius: 8px; border: 1px solid rgba(255,255,255,.15); background: rgba(255,255,255,.08); color: #fff; cursor: pointer; }
  .foot { margin-top: auto; display: flex; justify-content: space-between; align-items: center; color: #9aa0b4; font-size: 12px; }
`;

// Opens the coach window and runs the coach in it. Must be called from a click (browsers require it).
export async function openCoach({ tech, bpm }) {
  let win = null;
  let mode = 'popup';
  if ('documentPictureInPicture' in window) {
    try {
      win = await window.documentPictureInPicture.requestWindow({ width: 360, height: 380 });
      mode = 'pip';
    } catch { win = null; }
  }
  if (!win) win = window.open('', 'djtrainer-coach', 'popup,width=360,height=410');
  if (!win) return { error: 'The coach window was blocked. Allow pop-ups for this site.' };

  const doc = win.document;
  doc.title = 'DJ Trainer coach';
  doc.head.innerHTML = '';
  const style = doc.createElement('style');
  style.textContent = STYLE;
  doc.head.append(style);
  doc.body.innerHTML = `
    <div class="c">
      <div class="top"><span></span><span></span></div>
      <div class="count"></div>
      <div class="say"></div>
      <div class="when"></div>
      <div class="pop"></div>
      <ul></ul>
      <div class="foot"><span></span><button>↺ Again</button></div>
    </div>`;
  const q = (s) => doc.querySelector(s);
  const [techEl, bpmEl] = doc.querySelectorAll('.top span');
  techEl.textContent = NAMES[tech];
  bpmEl.textContent = `${bpm} BPM`;

  const plan = COACH[tech];
  let run = createRun(tech, bpm);
  let popUntil = 0;
  const seen = new Set();
  onMidi = (msg, t) => hear(msg, t, run);
  q('.foot button').addEventListener('click', () => { run = createRun(tech, bpm); seen.clear(); q('.pop').textContent = ''; });

  const put = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  const draw = () => {
    if (win.closed) return;
    const t = performance.now();
    run.tick(t);
    const beat = run.beat(t);
    const list = q('ul');
    if (!run.started) {
      // Before the start: the starting position (ticked off when the FLX4 shows it), then "start deck 1".
      put(q('.count'), 'Ready');
      put(q('.say'), 'Start deck 1 from hot cue A');
      q('.say').classList.remove('now');
      put(q('.when'), '');
      q('.when').classList.remove('big');
      const html = plan.setup.map((s) => `<li>${s.test && s.test(run.pos) ? '✓' : '○'} ${s.text}</li>`).join('');
      if (list.innerHTML !== html) list.innerHTML = html;
    } else {
      const bb = barBeat(Math.max(0, beat));
      q('.count').innerHTML = `BAR ${bb.bar} <small>· ${bb.beat}</small>`;
      const next = run.next(t);
      if (next) {
        put(q('.say'), next.move.say);
        const left = next.beatsLeft;
        const now = left <= 0.5 && left > -2;
        q('.say').classList.toggle('now', now);
        const counting = !now && left <= 4 && next.move.kind !== 'by'; // the last 4 beats: 4, 3, 2, 1, NOW in big numbers
        q('.when').classList.toggle('big', now || counting);
        put(q('.when'), now ? 'NOW' : counting ? String(Math.ceil(left)) : `${next.move.kind === 'by' ? 'before' : 'on'} bar ${next.move.bar}`);
      } else {
        const s = run.score();
        put(q('.say'), `${'★'.repeat(s.stars)}${'☆'.repeat(3 - s.stars)}  ${s.onTime} of ${plan.moves.length} on time`);
        q('.say').classList.add('now');
        q('.when').classList.remove('big');
        put(q('.when'), `${s.pct}%`);
      }
      // A rating pops up when a move is judged.
      run.results.forEach((r, i) => {
        if (r && !seen.has(i)) { seen.add(i); popUntil = t + 1200; put(q('.pop'), LABEL[r.rating]); q('.pop').className = `pop ${r.rating}`; }
      });
      if (t > popUntil) put(q('.pop'), '');
      const html = plan.moves.map((m, i) => `<li>${run.results[i] ? `<b class="${run.results[i].rating}">${LABEL[run.results[i].rating]}</b>` : '<b>·</b>'} ${m.say} <small>(bar ${m.bar})</small></li>`).join('');
      if (list.innerHTML !== html) list.innerHTML = html;
    }
    put(q('.foot span'), mode === 'pip' ? 'Stays on top of rekordbox' : 'Put this window beside rekordbox');
    win.requestAnimationFrame(draw);
  };
  win.requestAnimationFrame(draw);

  const api = { mode, win, get run() { return run; } };
  window.coach = api; // (for the tests)
  return api;
}
