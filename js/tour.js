// tour.js
// The controller tour: the first thing a new user does.
// Touch any control on the FLX4 (or click it on the drawing) and a card explains what it
// does, why DJs use it, and something to try. While the tour is on, every control you
// touch on the real FLX4 counts as "tried", and the drawing shows which ones are left.
//
//   Clicking a control only SHOWS its card. Touching it on the FLX4 is what counts,
//   because the point is to learn where things are on the real controller.
//
// What you've tried is saved in the browser, so the tour picks up where you left off.

import { CARDS, CORE_KEYS, cardKey } from './cards.js';
import { CONTROLS, CONTROLS_BY_ID } from './controls.js';

const STORAGE_KEY = 'djtrainer.tour.v1';

export function createTour({ diagram, onRelearn, canRelearn }) {
  const $ = (id) => document.getElementById(id);
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  const tried = new Set(saved.tried || []); // card keys tried on the FLX4
  let on = false;
  let dismissed = Boolean(saved.dismissed); // "Not now" on the offer
  let shownId = null; // the control whose card is showing

  const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify({ tried: [...tried], dismissed }));

  // ---------- The card ----------
  function showCard(id) {
    const key = cardKey(id);
    const card = CARDS[key];
    if (!card) return;
    shownId = id;
    $('tour-card').hidden = false;
    $('tour-card-control').textContent = CONTROLS_BY_ID[id].name;
    $('tour-card-title').textContent = card.title;
    $('tour-card-what').textContent = card.what;
    $('tour-card-why').textContent = card.why;
    $('tour-card-try').textContent = card.tryIt;
    $('tour-card-note').hidden = !card.note && card.core;
    $('tour-card-note').textContent = card.note || (card.core ? '' : 'Not used by the trainer yet.');
    $('tour-card').classList.toggle('not-core', !card.core);
    $('tour-relearn').disabled = !canRelearn();
    $('tour-card-tried').hidden = !(on && tried.has(key));
    // Outline this card's controls on the drawing (both decks' PLAY, all 16 pads...).
    for (const c of CONTROLS) diagram.mark(c.id, 'tour-current', cardKey(c.id) === key);
    $('tour-card').scrollIntoView({ block: 'nearest' }); // only scrolls if it's off screen
  }

  function hideCard() {
    shownId = null;
    $('tour-card').hidden = true;
    for (const c of CONTROLS) diagram.mark(c.id, 'tour-current', false);
  }

  // ---------- Progress ----------
  function render() {
    const offer = !on && !dismissed && tried.size === 0;
    $('tour').classList.toggle('touring', on); // progress and card side by side
    $('tour-offer').hidden = !offer;
    $('tour-progress').hidden = !on;
    $('tour-start-btn').hidden = on;
    const done = CORE_KEYS.filter((k) => tried.has(k));
    $('tour-count').textContent = `Tried on your FLX4: ${done.length} of ${CORE_KEYS.length}`;
    $('tour-finished').hidden = done.length < CORE_KEYS.length;
    // The ones still to try, as small buttons: click one to see its card.
    const left = $('tour-left');
    left.innerHTML = '';
    for (const key of CORE_KEYS.filter((k) => !tried.has(k))) {
      const b = document.createElement('button');
      b.className = 'chip';
      b.textContent = CARDS[key].title;
      b.dataset.key = key;
      b.addEventListener('click', () => showCard(CONTROLS.find((c) => cardKey(c.id) === key).id));
      left.appendChild(b);
    }
    // On the drawing: a purple outline = still to try; a green outline = tried.
    for (const c of CONTROLS) {
      const key = cardKey(c.id);
      const core = CARDS[key]?.core;
      diagram.mark(c.id, 'tour-todo', on && core && !tried.has(key));
      diagram.mark(c.id, 'tour-done', on && core && tried.has(key));
    }
    if (shownId) showCard(shownId);
  }

  function start() {
    on = true;
    render();
    // Put the tour and the drawing on screen together.
    $('tour').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function end() {
    on = false;
    hideCard();
    render();
  }

  // ---------- Buttons ----------
  $('tour-start-btn').addEventListener('click', start);
  $('tour-offer-start').addEventListener('click', start);
  $('tour-offer-later').addEventListener('click', () => {
    dismissed = true;
    save();
    render();
  });
  $('tour-end-btn').addEventListener('click', end);
  $('tour-reset-btn').addEventListener('click', () => {
    tried.clear();
    save();
    render();
  });
  $('tour-close').addEventListener('click', hideCard);
  $('tour-relearn').addEventListener('click', () => shownId && onRelearn(shownId));

  render();

  return {
    get on() {
      return on;
    },
    // A control was touched on the FLX4.
    touched(id) {
      if (!on) return;
      const key = cardKey(id);
      if (!CARDS[key]) return;
      if (CARDS[key].core && !tried.has(key)) {
        tried.add(key);
        save();
        render();
      }
      if (shownId !== id) showCard(id); // (a knob sends many messages: show its card once)
    },
    // A control was clicked on the drawing: show its card (doesn't count as tried).
    clicked(id) {
      showCard(id);
    },
    refresh: render,
  };
}
