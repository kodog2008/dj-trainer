// runner.js
// The lesson engine: one screen that every lesson uses. A lesson is a data file
// (lesson1.js, lesson3.js...); this file shows it and watches what you do.
//
//   1. Lesson card   what you'll learn, why, and what you need
//   2. Setup check   a list that ticks itself off as the app sees each thing on the FLX4
//                    (SYNC on, deck 2's LOW down...), with goal needles on the drawing
//   3. Your turn     a big bar and beat counter, the move's bar shaded on the waveform,
//                    a "Next: in X beats" countdown, the control pulsing on the drawing,
//                    goal needles on knobs and faders (green when they match), and a step
//                    list that ticks off
//   4. Done          how each step went, in plain words (practice mode: no score yet)
//
// How it watches: many times a second it looks at the decks (playing? where?) and the
// mixer (where is each knob and fader?) and checks the current step. Hot cues are reported
// by the deck as they happen (deck.onEvent). Each practice track knows exactly where
// every bar is, so "bar 17" means the same thing to the app as it does to you.

import { LESSONS, COMING } from './index.js';
import { CARDS } from '../cards.js';

const STORAGE_KEY = 'djtrainer.lessons.v1'; // which lessons you've finished
const KNOB_TOL = 0.06; // how close a knob must be to its goal (the EQ's middle "click" is about this wide)

export function createLessons({ engine, strips, diagram, isConnected, padsLearned }) {
  const $ = (id) => document.getElementById(id);
  const progress = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  let lesson = null;
  let screen = 'closed'; // closed | intro | turn | done
  let steps = []; // the lesson's steps, plus { done, note, good } while running
  let stopEvents = []; // call these to stop listening to the decks
  let wasPlaying = {}; // was each deck playing on the last check? (to see it start)
  let marked = { pulse: [], goals: [] }; // what's drawn on the drawing right now
  let feedback = '';
  // The controller drawing, and where it normally lives (it moves next to the lesson).
  const drawing = document.querySelector('main');
  const drawingHome = drawing.nextElementSibling;

  // ---------- Small helpers ----------
  const deck = (n) => engine.deck(n);
  const beatNow = (n) => deck(n).beatAt(deck(n).position()); // e.g. 66.5 = bar 17, halfway through beat 3
  const beatOfBar = (bar) => (bar - 1) * 4; // bar 1 starts on beat 0
  const barText = (beat) => `bar ${Math.floor(beat / 4) + 1}, beat ${(((Math.floor(beat) % 4) + 4) % 4) + 1}`;
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const howFar = (beats) => { // "1 beat", "2 bars", "1.5 bars"
    const n = Math.abs(Math.round(beats));
    return n >= 4 ? plural(Math.round((n / 4) * 10) / 10, 'bar') : plural(n, 'beat');
  };
  const list = (x) => (x === undefined ? [] : [].concat(x));
  const current = () => steps.find((s) => !s.done);
  const fill = (text, values) => (text || '').replace(/\{(\w+)\}/g, (all, k) => values[k] ?? all);

  // Where a knob or fader is, 0 to 1, as the app last heard from the FLX4.
  function pos(id) {
    if (id === 'mx.crossfader') return engine.mixer.state.crossfader;
    const [part, name] = id.split('.');
    return engine.mixer.state[Number(part[1]) - 1].pos[name];
  }
  // Is it where it should be? A goal is { to, tol } or { min } or { max }.
  function meets(id, goal) {
    const v = pos(id);
    if (goal.min !== undefined) return v >= goal.min;
    if (goal.max !== undefined) return v <= goal.max;
    return Math.abs(v - goal.to) <= (goal.tol ?? KNOB_TOL);
  }
  // A goal to draw as a needle: where it should end up.
  const goalValue = (g) => g.to ?? (g.min !== undefined ? 1 : 0);

  // ---------- The steps' actions ----------
  // Each action knows how to check itself. check(step) runs many times a second; it
  // returns nothing until the step is done (or there's something to say).
  const ACTIONS = {
    // Set hot cue `pad` on `bar`: checked when the deck reports the pad was set (onDeckEvent).
    setHotCue: {
      target: (s) => ({ deck: s.deck, bar: s.bar, label: `PAD ${s.pad} · BAR ${s.bar}` }),
    },
    // Play from hot cue `pad`: the deck starts playing from that spot (PLAY, or the pad).
    playFrom: {
      check(s) {
        const d = deck(s.deck);
        const cue = d.hotCues[s.pad - 1];
        if (started(s.deck) && cue !== null && Math.abs(d.position() - cue) < (60 / d.effectiveBpm()) * 1.5) {
          return { done: true, good: true, note: `Playing from hot cue ${s.pad}.` };
        }
      },
    },
    // Press PLAY on a deck.
    play: {
      check(s) {
        if (started(s.deck)) return { done: true, good: true, note: `Deck ${s.deck} is playing.` };
      },
    },
    // Start `deck` on the first beat of one of the `with` deck's `bars` (a phrase start).
    // With SYNC on, the beats always line up; this checks the BARS line up too.
    startOnPhrase: {
      target(s) {
        const now = beatNow(s.with);
        const bar = s.bars.find((b) => beatOfBar(b) >= now - s.slack) ?? s.bars[s.bars.length - 1];
        return { deck: s.with, bar, label: `START DECK ${s.deck}` };
      },
      check(s) {
        if (!started(s.deck) || deck(s.deck).cuePreview) return; // (holding CUE to listen doesn't count)
        // How far apart the two decks are, in beats. Deck 2 started on its bar `startBar`,
        // so if it started exactly on deck 1's bar 81, the gap is (81 − 1) × 4 beats.
        const gap = beatNow(s.with) - beatNow(s.deck);
        const startBeat = beatOfBar(lesson.decks[s.deck].bar);
        const fits = s.bars.map((b) => ({ bar: b, off: gap - (beatOfBar(b) - startBeat) }));
        const best = fits.reduce((a, b) => (Math.abs(b.off) < Math.abs(a.off) ? b : a));
        if (Math.abs(best.off) <= s.slack) {
          s.startedOn = best.bar;
          return { done: true, good: true, note: `Deck ${s.deck} started right on deck ${s.with}'s bar ${best.bar}: the phrases line up.` };
        }
        const later = s.bars.find((b) => beatOfBar(b) > beatNow(s.with) + 2);
        const which = Math.abs(best.off) < 16 ? `${howFar(best.off)} ${best.off > 0 ? 'late' : 'early'} for deck ${s.with}'s bar ${best.bar}` : `off the phrase`;
        return { note: `Deck ${s.deck} started ${which}, so the phrases won't line up. Press CUE on deck ${s.deck} (it jumps back and stops), then `
          + (later ? `start it on deck ${s.with}'s bar ${later}.` : 'press Start over: deck 1 is nearly at its end.') };
      },
    },
    // Move knobs/faders to their goals, e.g. { 'm1.low': 0, 'm2.low': 0.5 }. Timed either
    // on a bar (bar + slack: "on time") or by a deadline (by: { deck, bar }).
    move: {
      target(s) {
        if (s.bar) return { deck: s.deck, bar: s.bar, label: `${s.short || 'HERE'} · BAR ${s.bar}` };
        return { deck: s.by.deck, bar: s.by.bar, label: `BY BAR ${s.by.bar}`, deadline: true };
      },
      check(s) {
        const ids = Object.keys(s.goals);
        // For "smooth": note when the move started (the control left where it was).
        if (s.smooth && s.movedAt === undefined && ids.some((id) => Math.abs(pos(id) - s.from[id]) > 0.1)) {
          s.movedAt = beatNow(s.by?.deck ?? s.deck);
        }
        if (!ids.every((id) => meets(id, { to: s.goals[id], tol: s.tol }))) return;
        const result = { done: true, good: true, note: 'Done.' };
        if (s.bar) {
          const off = beatNow(s.deck) - beatOfBar(s.bar);
          result.good = Math.abs(off) <= s.slack;
          result.note = result.good ? `Right on deck ${s.deck}'s bar ${s.bar}.`
            : `${howFar(off)} ${off < 0 ? 'early' : 'late'} (deck ${s.deck}'s bar ${s.bar} was the moment). Try to do it right on the "1".`;
        } else if (s.by) {
          const late = beatNow(s.by.deck) - beatOfBar(s.by.bar);
          result.good = late <= 0;
          result.note = result.good ? `Done before deck ${s.by.deck}'s bar ${s.by.bar}.` : `Done, but ${howFar(late)} after deck ${s.by.deck}'s bar ${s.by.bar}: a little earlier next time.`;
        }
        if (s.smooth && result.good) {
          const took = beatNow(s.by?.deck ?? s.deck) - (s.movedAt ?? beatNow(s.by?.deck ?? s.deck));
          result.note = took < 4
            ? 'Done, but quite suddenly (in under a bar). Next time take 4 to 8 bars, so it fades smoothly.'
            : `Faded over ${howFar(took)}: smooth.`;
          result.good = took >= 4;
        }
        return result;
      },
    },
  };

  // Did deck n just start playing (since the last check)?
  function started(n) {
    return deck(n).playing && !wasPlaying[n];
  }

  // ---------- The list of lessons ----------
  function renderList() {
    const box = $('lesson-list');
    box.innerHTML = '';
    const all = [...LESSONS.map((l) => ({ ...l, ready: true })), ...COMING].sort((a, b) => a.number - b.number);
    for (const l of all) {
      if (!l.ready) {
        const span = document.createElement('span');
        span.className = 'lesson-soon';
        span.textContent = `${l.number}. ${l.title} · soon`;
        box.appendChild(span);
        continue;
      }
      const b = document.createElement('button');
      const done = progress[l.id]?.completed;
      b.className = `lesson-pick${done ? ' done' : ''}`;
      b.dataset.lesson = l.id;
      b.textContent = `${done ? '✓ ' : ''}${l.number}. ${l.title}`;
      b.addEventListener('click', () => open(LESSONS.find((x) => x.id === l.id)));
      box.appendChild(b);
    }
  }

  // ---------- Opening a lesson ----------
  async function open(l) {
    close();
    lesson = l;
    document.body.classList.add('in-lesson');
    $('lesson').hidden = false;
    $('lesson-area').appendChild(drawing); // the drawing goes next to the lesson, so both fit on screen
    $('lesson-label').textContent = `Lesson ${l.number}`;
    $('lesson-title').textContent = l.title;
    $('lesson-what').textContent = l.what;
    $('lesson-why').textContent = l.why;
    $('lesson-need').innerHTML = l.need.map((n) => `<li>${n}</li>`).join('');
    $('lesson-info-btn').textContent = `ⓘ ${CARDS[l.card].title}`;
    $('lesson-info').textContent = `${CARDS[l.card].what} ${CARDS[l.card].note || ''}`;
    $('lesson-info').hidden = true;
    show('loading');
    // Put the lesson's practice tracks on the decks (making a track takes under a second).
    for (const [n, d] of Object.entries(l.decks)) await strips[n - 1].loadPractice(d.track);
    if (lesson !== l) return; // closed while loading
    prepareDecks();
    show('intro');
    loop();
  }

  // Put each deck where the lesson starts: paused on its starting bar, nothing looping.
  function prepareDecks() {
    for (const [n, d] of Object.entries(lesson.decks)) {
      const k = deck(Number(n));
      k.pause();
      k.loop = null;
      if (lesson.clearHotCues) k.hotCues.fill(null);
      const t = k.timeOfBeat(beatOfBar(d.bar));
      k.seek(t);
      k.cuePoint = t;
      k._changed();
    }
  }

  function close() {
    for (const stop of stopEvents) stop();
    stopEvents = [];
    clearDrawing();
    for (const k of engine.decks) k.guides = [];
    lesson = null;
    document.body.classList.remove('in-lesson');
    $('lesson').hidden = true;
    drawingHome.before(drawing); // and back where it was
    screen = 'closed';
    renderList();
  }

  function show(name) {
    screen = name;
    for (const s of ['intro', 'turn', 'done']) $(`lesson-${s}`).hidden = s !== name;
    $('lesson-loading').hidden = name !== 'loading';
  }

  // ---------- Setup check ----------
  // Worked out again many times a second, so each line ticks itself off as you fix it.
  function setupChecks() {
    const checks = [{ ok: isConnected(), text: 'FLX4 connected' }];
    for (const n of lesson.usesPads || []) {
      checks.push({ ok: padsLearned(n), text: `Deck ${n}'s pads learned (if not: press Relearn pads, under the decks)` });
    }
    for (const c of lesson.setup) {
      if (c.remind) checks.push({ ok: null, text: c.text });
      else if (c.sync) checks.push({ ok: deck(c.sync).synced, text: c.text, control: `d${c.sync}.sync` });
      else checks.push({ ok: meets(c.control, c), text: c.text, control: c.control, goal: goalValue(c) });
    }
    return checks;
  }

  function renderSetup() {
    const checks = setupChecks();
    $('lesson-checks').innerHTML = checks
      .map((c) => `<li class="${c.ok === null ? 'remind' : c.ok ? 'ok' : 'todo'}">${c.ok === null ? '•' : c.ok ? '✓' : '✗'} ${c.text}</li>`)
      .join('');
    $('lesson-start-btn').disabled = !checks.every((c) => c.ok !== false);
    // On the drawing: the controls still to set up pulse, with their goal needles.
    const todo = checks.filter((c) => c.control && !c.ok);
    drawOnController(todo.map((c) => c.control), Object.fromEntries(checks.filter((c) => c.goal !== undefined).map((c) => [c.control, c.goal])));
  }

  // ---------- Your turn ----------
  function start() {
    prepareDecks();
    for (const stop of stopEvents) stop();
    stopEvents = Object.keys(lesson.decks).map((n) => deck(Number(n)).onEvent((e) => onDeckEvent(Number(n), e)));
    steps = lesson.steps.map((s) => ({ ...s, done: false, note: '', good: true, tries: 0 }));
    wasPlaying = { 1: deck(1).playing, 2: deck(2).playing };
    feedback = '';
    show('turn');
    activate(current());
  }

  // A step becomes the current one: remember where its controls were (for "smooth").
  function activate(s) {
    if (s?.goals) s.from = Object.fromEntries(Object.keys(s.goals).map((id) => [id, pos(id)]));
  }

  // The deck told us about a hot cue being set, deleted or used.
  function onDeckEvent(n, e) {
    if (screen !== 'turn') return;
    const step = steps.find((s) => s.action === 'setHotCue' && s.deck === n && s.pad === e.pad);
    if (e.type === 'hotCueSet') {
      if (!step) {
        feedback = `That's pad ${e.pad}: this lesson doesn't use it. Hold SHIFT and press pad ${e.pad} to delete it.`;
        return;
      }
      if (step.done) return; // (already right: nothing to check)
      const off = Math.round(deck(n).beatAt(e.time)) - beatOfBar(step.bar);
      step.tries++;
      if (off === 0) {
        finishStep(step, { good: step.tries === 1, note: `Pad ${step.pad} landed right on bar ${step.bar}${step.tries > 1 ? ` (on try ${step.tries})` : ''}.` });
        feedback = `✓ Pad ${step.pad} is right on bar ${step.bar}.`;
      } else {
        feedback = `Pad ${step.pad} landed on ${barText(beatOfBar(step.bar) + off)}: ${howFar(off)} ${off < 0 ? 'early' : 'late'}. `
          + `Hold SHIFT and press pad ${step.pad} to delete it, then try again.`;
      }
    } else if (e.type === 'hotCueDelete' && step?.done) {
      step.done = false;
      feedback = `Pad ${step.pad} deleted: set it again on bar ${step.bar}.`;
    }
  }

  function finishStep(step, { good, note }) {
    step.done = true;
    step.good = good;
    step.note = note;
    if (!current()) finish();
    else activate(current());
  }

  // Each step's words, with {bar} filled in.
  function fillStep(s) {
    const bar = s.action === 'startOnPhrase' ? ACTIONS.startOnPhrase.target(s).bar : s.bar;
    return { do: fill(s.do, { bar }), how: fill(s.how, { bar }) };
  }

  // ---------- Done ----------
  function finish() {
    for (const stop of stopEvents) stop();
    stopEvents = [];
    clearDrawing();
    for (const k of engine.decks) k.guides = [];
    $('lesson-summary').innerHTML = steps
      .map((s) => `<li class="${s.good ? 'good' : 'warn'}">${s.good ? '✓' : '△'} <strong>${fillStep(s).do}:</strong> ${s.note}</li>`)
      .join('');
    const toFix = steps.filter((s) => !s.good).length;
    $('lesson-done-head').textContent = toFix ? `Lesson done. ${plural(toFix, 'thing')} to work on (marked △).` : 'Lesson done. Everything was on time: well done!';
    progress[lesson.id] = { completed: true, lastDone: new Date().toISOString() };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    show('done');
  }

  // ---------- What's drawn: the drawing (pulse, goal needles) and the waveforms ----------
  function drawOnController(pulse, goals) {
    const key = JSON.stringify([pulse, goals]);
    if (key !== marked.key) redraw(pulse, goals, key);
    // Every time: move the real needles, and turn them green when they're on the goal.
    for (const [id, v] of Object.entries(goals)) {
      diagram.setValue(id, pos(id)); // the real needle, where the app thinks the control is
      diagram.mark(id, 'goal-met', Math.abs(pos(id) - v) <= KNOB_TOL || meetsEnd(id, v));
    }
  }
  // (Faders only need to be nearly at the end: within 10% of the top, or 5% of the bottom.)
  const meetsEnd = (id, v) => (v === 1 ? pos(id) >= 0.9 : v === 0 ? pos(id) <= 0.05 : false);

  // Something changed: take the old pulses and goal needles off, and draw the new ones.
  function redraw(pulse, goals, key) {
    for (const id of marked.pulse) diagram.mark(id, 'lesson-pulse', false);
    for (const id of marked.goals) {
      diagram.setGoal(id, null);
      diagram.mark(id, 'goal-met', false);
    }
    marked = { pulse, goals: Object.keys(goals), key };
    for (const id of pulse) diagram.mark(id, 'lesson-pulse', true);
    for (const [id, v] of Object.entries(goals)) diagram.setGoal(id, v);
  }

  function clearDrawing() {
    drawOnController([], {});
  }

  // ---------- Every frame while a lesson is open ----------
  function loop() {
    if (!lesson) return;
    if (screen === 'intro') renderSetup();
    if (screen === 'turn') tick();
    requestAnimationFrame(loop);
  }

  function tick() {
    const step = current();
    if (!step) return;
    const action = ACTIONS[step.action];
    const result = action.check?.(step);
    for (const n of [1, 2]) wasPlaying[n] = deck(n).playing;
    if (result?.done) {
      finishStep(step, result);
      feedback = `${result.good ? '✓' : '△'} ${result.note}`;
    } else if (result?.note) {
      feedback = result.note;
    }
    if (screen === 'turn') renderTurn();
  }

  function renderTurn() {
    const step = current();
    const words = fillStep(step);
    const target = ACTIONS[step.action].target?.(step);
    // The big counter: the bar and beat of the deck this step is timed on.
    const n = target?.deck ?? Number(Object.keys(lesson.decks)[0]);
    const now = beatNow(n);
    $('lesson-counter').innerHTML = `<span class="which">Deck ${n}</span> BAR <b>${Math.floor(now / 4) + 1}</b> · BEAT <b>${(((Math.floor(now + 1e-6) % 4) + 4) % 4) + 1}</b>`;
    // The countdown to the move.
    let countdown = '';
    if (target) {
      const toGo = beatOfBar(target.bar) - now;
      const slack = step.slack ?? 0.5;
      if (target.deadline) countdown = toGo > 0 ? `Before deck ${n}'s bar ${target.bar}: <span class="big">${howFar(toGo)}</span> left` : `Deck ${n}'s bar ${target.bar} has passed`;
      else if (Math.abs(toGo) <= Math.max(slack, 0.5) && deck(n).playing) countdown = '<span class="big now">NOW</span>';
      else if (toGo > 0 && toGo <= 16) countdown = `Next: in <span class="big">${Math.ceil(toGo - 0.5)}</span> beat${Math.ceil(toGo - 0.5) === 1 ? '' : 's'}`;
      else if (toGo > 16) countdown = `Next: in <span class="big">${Math.ceil(toGo / 4)}</span> bars (deck ${n}'s bar ${target.bar})`;
      else countdown = `Deck ${n}'s bar ${target.bar} has passed`;
      if (!deck(n).playing && !target.deadline) countdown += ` · deck ${n} is paused`;
    }
    $('lesson-countdown').innerHTML = countdown;
    // The step list, the current step, and what happened.
    $('lesson-steps').innerHTML = steps
      .map((s) => `<li class="${s.done ? 'done' : s === step ? 'now' : ''}">${s.done ? '✓' : s === step ? '▶' : '○'} ${fillStep(s).do}</li>`)
      .join('');
    $('lesson-do').textContent = words.do;
    $('lesson-how').textContent = words.how;
    $('lesson-feedback').textContent = feedback;
    $('lesson-feedback').className = `lesson-feedback${feedback.startsWith('✓') ? ' good' : feedback ? ' warn' : ''}`;
    // The waveform: the move's bar shaded, with a label.
    for (const k of engine.decks) k.guides = [];
    if (target) {
      const k = deck(target.deck);
      k.guides = [{ time: k.timeOfBeat(beatOfBar(target.bar)), until: target.deadline ? null : k.timeOfBeat(beatOfBar(target.bar) + 4), label: target.label }];
    }
    // The drawing: the step's controls pulse; knobs and faders show their goals.
    drawOnController(list(step.control), step.goals || {});
  }

  // ---------- Buttons ----------
  $('lesson-start-btn').addEventListener('click', start);
  $('lesson-exit-btn').addEventListener('click', close);
  $('lesson-again-btn').addEventListener('click', () => { prepareDecks(); show('intro'); });
  $('lesson-back-btn').addEventListener('click', close);
  $('lesson-restart-btn').addEventListener('click', () => {
    for (const stop of stopEvents) stop();
    stopEvents = [];
    for (const k of engine.decks) k.guides = [];
    prepareDecks();
    show('intro');
  });
  $('lesson-info-btn').addEventListener('click', () => ($('lesson-info').hidden = !$('lesson-info').hidden));

  renderList();
  return {
    // For the tests (and curious people): what's going on right now.
    get state() {
      return {
        screen, lesson: lesson?.id,
        steps: steps.map((s) => ({ action: s.action, done: s.done, good: s.good, note: s.note })),
      };
    },
    open: (id) => open(LESSONS.find((l) => l.id === id)),
  };
}
