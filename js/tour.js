// tour.js
// Two things that explain the FLX4 to a beginner:
//
//  1. Cards: touch any control on the FLX4 (or click it on the drawing) and a short card
//     says what it's called, what it does, why DJs use it, and one thing to try.
//     (Touch cards can be switched off, so they don't pop up while you mix.)
//
//  2. The tour: press "Controller tour" and it walks through the main controls in order,
//     one at a time. Each step lights the control on the drawing, shows its card, and
//     ticks itself off when you touch that control on your real FLX4. Back and Next
//     always work, so you can skip a step (or do the tour without the FLX4).
//
// Where you got to is saved in the browser.

import { CARDS } from './cards.js';
import { CONTROLS_BY_ID } from './controls.js';

const STORAGE_KEY = 'djtrainer.tour.v2';

// The tour's steps, in order. `show` is the card to show; touching any of `ids` on the
// FLX4 counts (so deck 1's PLAY or deck 2's PLAY both do).
const both = (name) => [`d1.${name}`, `d2.${name}`];
const channels = (name) => [`m1.${name}`, `m2.${name}`];
const pads = [...Array(8).keys()].flatMap((i) => both(`pad${i + 1}`));
export const STEPS = [
  { label: 'PLAY', show: 'd1.play', ids: both('play') },
  { label: 'CUE', show: 'd1.cue', ids: both('cue') },
  { label: 'SYNC', show: 'd2.sync', ids: both('sync') },
  { label: 'Tempo', show: 'd1.tempo', ids: both('tempo') },
  { label: 'HI EQ', show: 'm1.hi', ids: channels('hi') },
  { label: 'MID EQ', show: 'm1.mid', ids: channels('mid') },
  { label: 'LOW EQ', show: 'm1.low', ids: channels('low') },
  { label: 'Filter', show: 'm1.cfx', ids: channels('cfx') },
  { label: 'Faders', show: 'm1.fader', ids: channels('fader') },
  { label: 'Crossfader', show: 'mx.crossfader', ids: ['mx.crossfader'] },
  { label: 'Hot cues', show: 'd1.pad1', ids: pads },
  { label: 'Loops', show: 'd1.loop4', ids: [...both('loop4'), ...both('loopIn'), ...both('loopOut')] },
  { label: 'Beat FX', show: 'fx.on', ids: ['fx.on'] },
];

export function createTour({ diagram, onRelearn, canRelearn, onFinish }) {
  const $ = (id) => document.getElementById(id);
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  let touring = false;
  let step = saved.step || 0; // which step of the tour you're on
  const done = new Set(saved.done || []); // the steps you've done on your FLX4
  let cardsOn = saved.cardsOn !== false; // show a card when a control is touched (on unless switched off)
  let shownId = null; // the control whose card is showing
  let lit = []; // the controls lit up on the drawing right now

  const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify({ step, done: [...done], cardsOn }));

  // Light some controls on the drawing (and unlight the ones lit before).
  function light(ids) {
    for (const id of lit) diagram.mark(id, 'tour-current', false);
    lit = ids;
    for (const id of lit) diagram.mark(id, 'tour-current', true);
  }

  // ---------- The card ----------
  function showCard(id) {
    const card = CARDS[id];
    if (!card) return;
    shownId = id;
    $('tour-card').hidden = false;
    $('tour-card').dataset.control = id;
    $('tour-card-control').textContent = CONTROLS_BY_ID[id].name;
    $('tour-card-title').textContent = card.title;
    $('tour-card-what').textContent = card.what;
    $('tour-card-why').textContent = card.why;
    $('tour-card-try').textContent = card.tryIt;
    const note = card.note || (card.works ? '' : 'The trainer doesn\'t use this control yet.');
    $('tour-card-note').textContent = note;
    $('tour-card-note').hidden = !note;
    $('tour-card').classList.toggle('not-used', !card.works);
    $('tour-relearn').disabled = !canRelearn();
    // On the tour, looking at another control's card: offer the way back to the step.
    $('tour-back-to-step').hidden = !(touring && id !== STEPS[step].show);
    light(touring && id === STEPS[step].show ? STEPS[step].ids : [id]);
    $('tour').scrollIntoView({ block: 'nearest' }); // only scrolls if it's off screen
  }

  function hideCard() {
    shownId = null;
    $('tour-card').hidden = true;
    light(touring ? STEPS[step].ids : []);
  }

  // ---------- The tour ----------
  function render() {
    $('tour').classList.toggle('touring', touring);
    $('tour-bar').hidden = !touring;
    $('tour-cards-on').checked = cardsOn;
    if (!touring) return;
    const s = STEPS[step];
    $('tour-step').textContent = `Step ${step + 1} of ${STEPS.length}: ${s.label}`;
    // A row of small dots: green = done on the FLX4, outlined = the step you're on.
    $('tour-dots').innerHTML = STEPS.map((x, i) =>
      `<span class="dot${done.has(i) ? ' done' : ''}${i === step ? ' here' : ''}" title="${x.label}"></span>`).join('');
    $('tour-status').textContent = done.has(step)
      ? '✓ Found it on your FLX4. Try it out, then press Next.'
      : 'Find it on your FLX4 (it\'s lit up on the drawing below) and touch it.';
    $('tour-status').classList.toggle('good', done.has(step));
    $('tour-back').disabled = step === 0;
    $('tour-next').textContent = step === STEPS.length - 1 ? 'Finish' : 'Next';
    $('tour-next').classList.toggle('primary', done.has(step));
  }

  function goTo(n) {
    step = Math.max(0, Math.min(STEPS.length - 1, n));
    save();
    render();
    showCard(STEPS[step].show);
  }

  function start() {
    touring = true;
    $('tour-finished').hidden = true;
    if (done.size === STEPS.length) done.clear(); // finished before: start again from scratch
    goTo(done.size === 0 ? 0 : step); // otherwise carry on where you left off
    // Scroll so the tour is at the top of the screen with the drawing right below it.
    window.scrollTo({ top: $('tour').getBoundingClientRect().top + window.scrollY });
  }

  function end() {
    touring = false;
    hideCard();
    render();
  }

  function finish() {
    end();
    $('tour-finished-count').textContent = `You found ${done.size} of ${STEPS.length} on your FLX4.`;
    $('tour-finished').hidden = false;
  }

  // ---------- Buttons ----------
  for (const b of document.querySelectorAll('.tour-start')) b.addEventListener('click', start);
  $('tour-back').addEventListener('click', () => goTo(step - 1));
  $('tour-next').addEventListener('click', () => (step === STEPS.length - 1 ? finish() : goTo(step + 1)));
  $('tour-end').addEventListener('click', end);
  $('tour-back-to-step').addEventListener('click', () => showCard(STEPS[step].show));
  $('tour-close').addEventListener('click', hideCard);
  $('tour-relearn').addEventListener('click', () => shownId && onRelearn(shownId));
  $('tour-finished-close').addEventListener('click', () => ($('tour-finished').hidden = true));
  $('tour-to-lesson').addEventListener('click', () => {
    $('tour-finished').hidden = true;
    onFinish?.();
  });
  $('tour-cards-on').addEventListener('change', () => {
    cardsOn = $('tour-cards-on').checked;
    save();
  });

  render();

  return {
    // For the tests: what's going on right now.
    get state() {
      return { touring, step, done: [...done].sort((a, b) => a - b), shown: shownId, cardsOn };
    },
    // A control was touched on the FLX4.
    touched(id) {
      if (touring && STEPS[step].ids.includes(id)) {
        if (!done.has(step)) {
          done.add(step);
          save();
          render();
        }
        if (shownId !== STEPS[step].show) showCard(STEPS[step].show);
        return;
      }
      // (A knob sends many messages as it turns: only show its card once.)
      if ((touring || cardsOn) && shownId !== id) showCard(id);
    },
    // A control was clicked on the drawing: show its card.
    clicked(id) {
      showCard(id);
    },
  };
}
