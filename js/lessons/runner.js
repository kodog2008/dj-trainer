// runner.js
// The lesson engine: one screen that every lesson uses. A lesson is a data file
// (lesson1.js, lesson3.js...); plan.js works out its timeline; this file runs it.
//
// Every lesson goes the same way:
//   Lesson card      what you'll learn, why, what you need, and how the lesson works
//   1. Watch it      the app does the whole thing by itself, with real sound: the drawing's
//                    knobs turn and faders slide as your hands should, with captions (and
//                    spoken narration if you like). Pause, replay, half speed.
//   2. Step by step  for each step: watch just that step, then the music rewinds a few bars
//                    and you try it. If it isn't right, it rewinds and you go again, until
//                    you get it. ("Get ready" first: put the knobs where they should be.)
//   3. Full run      the whole thing, start to finish. "Do it with me" shows a faint ghost
//                    of the demo's hands on the drawing to follow.
//   Done             how each step went (practice mode: no score yet)
// "Skip to the full run" jumps straight to 3.
//
// While you're doing it: a big bar and beat counter, the move's bar shaded on the waveform,
// the control flashing on the drawing with an arrow (which way to turn, slide or press),
// goal needles that turn green when they match, and a big "4, 3, 2, 1, NOW" (with a click).
//
// How it checks: many times a second it looks at the decks (playing? which beat?) and the
// mixer (where's each knob?) and checks the current step. Hot cues are reported by the deck
// as they happen (deck.onEvent).

import { LESSONS, COMING } from './index.js';
import { CARDS } from '../cards.js';
import { makePlan, beatOfBar, goalValue, fullScript, oneStepScript, ghostValues, caption } from './plan.js';
import { createDemo } from './demo.js';

const STORAGE_KEY = 'djtrainer.lessons.v1'; // which lessons you've finished
const OPTIONS_KEY = 'djtrainer.lessonOptions.v1'; // narration, click, "do it with me"
const KNOB_TOL = 0.06; // how close a knob must be to its goal (the EQ's middle "click" is about this wide)
const MIXER_IDS = ['m1.trim', 'm1.hi', 'm1.mid', 'm1.low', 'm1.cfx', 'm1.fader', 'm2.trim', 'm2.hi', 'm2.mid', 'm2.low', 'm2.cfx', 'm2.fader', 'mx.crossfader'];

export function createLessons({ engine, strips, diagram, perform, isConnected, padsLearned }) {
  const $ = (id) => document.getElementById(id);
  const progress = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  const options = { narrate: false, click: false, ghost: false, ...JSON.parse(localStorage.getItem(OPTIONS_KEY) || '{}') };
  let lesson = null;
  let plan = null;
  let screen = 'closed'; // loading | intro | watch | ready | turn | setup | done
  let mode = 'full'; // during 'turn': 'step' (one step at a time) or 'full' (the full run)
  let stepNo = 0; // step by step: which step
  let watching = null; // 'full', or the number of the step being demonstrated
  let steps = []; // the steps being checked, plus { done, note, good }
  let stopEvents = []; // call these to stop listening to the decks (empty = not checking)
  let wasPlaying = {};
  let startAts = []; // step by step: decks that start by themselves (the app does earlier steps)
  let feedback = '';
  let after = null; // a timer: what happens after "✓ Got it" or a miss
  let readySince = null; // "Get ready": when everything became ready
  let lastCount = ''; // the big countdown's last number (to click once per beat)
  let saved = null; // the mixer and SYNC before a demo, to put back after
  let drawn = { pulse: [], goals: [], arrows: [], ghosts: [], ghostPress: [], key: '' };
  const drawing = document.querySelector('main'); // the controller drawing moves next to the lesson
  const drawingHome = drawing.nextElementSibling;

  const demo = createDemo({
    engine,
    perform,
    onCaption: (text) => ($('lesson-caption').textContent = text),
    onEnd: demoEnded,
  });

  // ---------- Small helpers ----------
  const deck = (n) => engine.deck(n);
  const beatNow = (n) => deck(n).beatAt(deck(n).position()); // e.g. 66.5 = bar 17, halfway through beat 3
  const barText = (beat) => `bar ${Math.floor(beat / 4) + 1}, beat ${(((Math.floor(beat) % 4) + 4) % 4) + 1}`;
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const howFar = (beats) => { // "1 beat", "2 bars", "1.5 bars"
    const n = Math.abs(Math.round(beats));
    return n >= 4 ? plural(Math.round((n / 4) * 10) / 10, 'bar') : plural(n, 'beat');
  };
  const list = (x) => (x === undefined ? [] : [].concat(x));
  const current = () => steps.find((s) => !s.done);
  const fill = (text, values) => (text || '').replace(/\{(\w+)\}/g, (all, k) => values[k] ?? all);
  const later = (fn, ms) => { clearTimeout(after); after = setTimeout(fn, ms); };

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
  // "Channel 2 fader", "Deck 1's LOW"...
  function controlLabel(id) {
    if (id === 'mx.crossfader') return 'Crossfader';
    const [part, name] = id.split('.');
    if (name === 'fader') return `Channel ${part[1]} fader`;
    return `Deck ${part[1]}'s ${name === 'cfx' ? 'filter (CFX)' : name.toUpperCase()}`;
  }

  // ---------- The steps' actions ----------
  // Each kind of step knows how to check itself. check(step) runs many times a second;
  // it returns nothing until the step is done (or there's something to say).
  const ACTIONS = {
    // Set hot cue `pad` on `bar`: checked when the deck reports it (onDeckEvent).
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
        // How far apart the two decks are, in beats. If deck 2 started on its bar 1 exactly on
        // deck 1's bar 81, deck 1 is (81 − 1) × 4 = 320 beats ahead.
        const gap = beatNow(s.with) - beatNow(s.deck);
        const startBeat = beatOfBar(lesson.decks[s.deck].bar);
        const fits = s.bars.map((b) => ({ bar: b, off: gap - (beatOfBar(b) - startBeat) }));
        const best = fits.reduce((a, b) => (Math.abs(b.off) < Math.abs(a.off) ? b : a));
        if (Math.abs(best.off) <= s.slack) {
          return { done: true, good: true, note: `Deck ${s.deck} started right on deck ${s.with}'s bar ${best.bar}: the phrases line up.` };
        }
        const which = Math.abs(best.off) < 16 ? `${howFar(best.off)} ${best.off > 0 ? 'late' : 'early'} for deck ${s.with}'s bar ${best.bar}` : 'off the phrase';
        if (mode === 'step') return { done: true, good: false, note: `Deck ${s.deck} started ${which}, so the phrases don't line up.` };
        const nextBar = s.bars.find((b) => beatOfBar(b) > beatNow(s.with) + 2);
        return { note: `Deck ${s.deck} started ${which}, so the phrases won't line up. Press CUE on deck ${s.deck} (it jumps back and stops), then `
          + (nextBar ? `start it on deck ${s.with}'s bar ${nextBar}.` : 'press Start over: deck 1 is nearly at its end.') };
      },
    },
    // Move knobs/faders to their goals, e.g. { 'm1.low': 0, 'm2.low': 0.5 }. Timed either
    // on a bar (bar ± slack = "on time") or by a deadline (by: { deck, bar }).
    move: {
      target(s) {
        if (s.bar) return { deck: s.deck, bar: s.bar, label: `${s.short || 'HERE'} · BAR ${s.bar}` };
        return { deck: s.by.deck, bar: s.by.bar, label: `BY BAR ${s.by.bar}`, deadline: true };
      },
      check(s) {
        const ids = Object.keys(s.goals);
        const clock = s.by?.deck ?? s.deck;
        // For "smooth": note when the move started (the control left where it was).
        if (s.smooth && s.movedAt === undefined && ids.some((id) => Math.abs(pos(id) - s.from[id]) > 0.1)) s.movedAt = beatNow(clock);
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
          const took = beatNow(clock) - (s.movedAt ?? beatNow(clock));
          result.good = took >= 4;
          result.note = result.good ? `Faded over ${howFar(took)}: smooth.`
            : 'Done, but quite suddenly (in under a bar). Next time take 4 to 8 bars, so it fades smoothly.';
        }
        return result;
      },
    },
  };

  // Did deck n just start playing (since the last check)?
  const started = (n) => deck(n).playing && !wasPlaying[n];

  // Practising one step: has the moment passed with nothing done?
  function missed(s) {
    const p = plan.steps[lesson.steps.indexOf(s.source)];
    if (!p.playing) return false; // (paused: take your time)
    if (s.by) return beatNow(s.by.deck) > beatOfBar(s.by.bar) + 2;
    if (s.action === 'startOnPhrase') return beatNow(s.with) > beatOfBar(s.bars[s.bars.length - 1]) + 4;
    return beatNow(p.clock) > p.at + 6;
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

  // ---------- Opening and closing ----------
  async function open(l) {
    close();
    lesson = l;
    plan = makePlan(l);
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
    stopEverything();
    if (lesson) for (const n of plan.decks) deck(n).pause(); // the lesson's music stops too
    lesson = null;
    document.body.classList.remove('in-lesson');
    $('lesson').hidden = true;
    if (drawing.parentElement.id === 'lesson-area') drawingHome.before(drawing); // and back where it was
    screen = 'closed';
    renderList();
  }

  // Stop whatever is going on: a demo, the checking, timers, the drawing's hints.
  function stopEverything() {
    if (demo.running) {
      demo.stop();
      restoreAfterDemo();
    }
    stopChecking();
    clearTimeout(after);
    startAts = [];
  }

  function show(name) {
    screen = name;
    for (const s of ['intro', 'watch', 'ready', 'turn', 'setup', 'done']) $(`lesson-${s}`).hidden = s !== name;
    $('lesson-loading').hidden = name !== 'loading';
    // The three parts at the top: which one you're in.
    const phase = name === 'watch' && watching === 'full' ? 1
      : name === 'watch' || name === 'ready' || (name === 'turn' && mode === 'step') ? 2
        : name === 'setup' || name === 'turn' || name === 'done' ? 3 : 0;
    document.querySelectorAll('.lesson-phase').forEach((el) => el.classList.toggle('here', Number(el.dataset.phase) === phase));
    $('lesson-skip-btn').hidden = phase === 3 || name === 'loading';
  }

  // ---------- 1 and 2: watching a demo ----------
  // Before a demo, remember where the knobs, faders and SYNC are (that's where your real
  // ones are), so they can be put back after: the demo moves them on screen.
  function beginDemo(kind) {
    stopEverything();
    watching = kind;
    saved = { pos: Object.fromEntries(MIXER_IDS.map((id) => [id, pos(id)])), sync: engine.decks.map((k) => k.synced) };
    prepareDecks();
    for (const n of plan.sync) {
      if (deck(n).synced) continue;
      perform(`d${n}.sync`, { pressed: true });
      perform(`d${n}.sync`, { pressed: false });
    }
    let script;
    if (kind === 'full') {
      script = fullScript(plan, lesson);
      $('lesson-watch-title').textContent = 'Watch it first: the whole thing';
    } else {
      setDecksFor(kind);
      script = oneStepScript(plan, lesson, kind);
      $('lesson-watch-title').textContent = `Step ${kind + 1} of ${lesson.steps.length}: watch this step`;
    }
    $('lesson-caption').textContent = '';
    $('lesson-after-watch').hidden = true;
    $('lesson-watch-controls').hidden = false;
    show('watch');
    renderWatchButtons();
    demo.start(script);
  }

  function demoEnded() {
    restoreAfterDemo();
    $('lesson-watch-controls').hidden = true;
    $('lesson-after-watch').hidden = false;
    $('lesson-your-turn').textContent = watching === 'full' ? 'Your turn: step by step ▶' : 'Your turn: try this step ▶';
  }

  // Put the mixer and SYNC back where your real FLX4 is, and the decks back to the start.
  function restoreAfterDemo() {
    if (!saved) return;
    for (const [id, v] of Object.entries(saved.pos)) if (Math.abs(pos(id) - v) > 1e-6) perform(id, { value: v });
    engine.decks.forEach((k, i) => { if (k.synced !== saved.sync[i]) k.toggleSync(); });
    saved = null;
    prepareDecks();
  }

  function renderWatchButtons() {
    $('lesson-pause').textContent = demo.paused ? '▶ Resume' : '❚❚ Pause';
    $('lesson-half').classList.toggle('on', demo.speed < 1);
    $('lesson-half').textContent = demo.speed < 1 ? '½ speed: on' : '½ speed';
  }

  // ---------- 2: step by step ----------
  // Put the decks where practising step i starts: earlier hot cues set, the music rewound
  // a few bars before the step (or paused at the start), playing if it should be.
  function setDecksFor(i) {
    prepareDecks();
    for (const n of plan.decks) deck(n).hotCues.fill(null);
    for (const c of plan.steps[i].hotCues) deck(c.deck).hotCues[c.pad - 1] = deck(c.deck).timeOfBeat(c.beat);
    const t = plan.transport(i);
    for (const x of t) deck(x.deck).seek(deck(x.deck).timeOfBeat(x.beat));
    for (const x of t) if (x.playing) deck(x.deck).play(); // the main deck first, so the others line up with it
    for (const k of engine.decks) k._changed();
    return t;
  }

  // "Get ready": put the knobs and faders where they should be before step i.
  function ready(i) {
    stopEverything();
    stepNo = i;
    readySince = null;
    $('lesson-ready-title').textContent = `Step ${i + 1} of ${lesson.steps.length}: ${fillStep(lesson.steps[i]).do}`;
    show('ready');
  }

  function readyChecks(i) {
    const checks = [{ ok: isConnected(), text: 'FLX4 connected' }];
    for (const n of plan.sync) checks.push({ ok: deck(n).synced, text: `Deck ${n}'s BEAT SYNC on`, control: `d${n}.sync` });
    for (const [id, g] of Object.entries(plan.steps[i].before)) {
      const v = goalValue(g);
      const fader = id.endsWith('fader') && id !== 'mx.crossfader';
      const where = v === 0 ? (fader ? 'all the way down' : 'fully left') : v === 1 ? (fader ? 'all the way up' : 'fully right') : 'in the middle';
      checks.push({ ok: meets(id, g), text: `${controlLabel(id)} ${where}`, control: id, goal: v });
    }
    return checks;
  }

  function renderReady() {
    const checks = readyChecks(stepNo);
    $('lesson-ready-checks').innerHTML = checks.map((c) => `<li class="${c.ok ? 'ok' : 'todo'}">${c.ok ? '✓' : '✗'} ${c.text}</li>`).join('');
    showChecksOnDrawing(checks);
    if (!checks.every((c) => c.ok)) {
      readySince = null;
      $('lesson-ready-status').textContent = 'Set these on your FLX4. It starts by itself when everything is ticked.';
      return;
    }
    readySince ??= performance.now();
    const left = 2 - (performance.now() - readySince) / 1000;
    $('lesson-ready-status').textContent = `Ready! Starting in ${Math.max(1, Math.ceil(left))}…`;
    if (left <= 0) tryStep(stepNo);
  }

  // Try just step i: the music rewinds and plays; you do the step.
  function tryStep(i) {
    stopEverything();
    mode = 'step';
    stepNo = i;
    startAts = setDecksFor(i).filter((x) => x.startAt !== undefined);
    beginChecking([lesson.steps[i]]);
  }

  function stepSucceeded(result) {
    steps[0].done = true;
    feedback = `✓ Got it! ${result.note}`;
    renderTurn();
    stopChecking();
    later(() => {
      for (const k of engine.decks) k.pause();
      if (stepNo + 1 < lesson.steps.length) beginDemo(stepNo + 1);
      else fullRunSetup(true);
    }, 2000);
  }

  function stepMissed(note) {
    feedback = `${note} Let's go again.`;
    renderTurn();
    stopChecking();
    later(() => {
      for (const k of engine.decks) k.pause();
      ready(stepNo);
    }, 2500);
  }

  // ---------- 3: the full run ----------
  function fullRunSetup(fromSteps) {
    stopEverything();
    prepareDecks();
    mode = 'full';
    $('lesson-setup-intro').textContent = fromSteps
      ? 'You\'ve done every step. Now the whole thing, start to finish, like a real mix.'
      : 'The whole thing, start to finish, like a real mix.';
    show('setup');
  }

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
    showChecksOnDrawing(checks);
  }

  // Setup and "Get ready": the controls still to set flash, with an arrow and a goal needle.
  function showChecksOnDrawing(checks) {
    const todo = checks.filter((c) => c.control && !c.ok);
    const arrows = {};
    for (const c of todo) arrows[c.control] = c.goal === undefined ? 'press' : arrowFor(c.control, c.goal);
    drawHints(todo.map((c) => c.control), Object.fromEntries(checks.filter((c) => c.goal !== undefined).map((c) => [c.control, c.goal])), arrows);
  }

  function startFullRun() {
    stopEverything();
    mode = 'full';
    prepareDecks();
    beginChecking(lesson.steps);
  }

  // ---------- Checking (step by step, and the full run) ----------
  function beginChecking(which) {
    stopEvents = plan.decks.map((n) => deck(n).onEvent((e) => onDeckEvent(n, e)));
    steps = which.map((s) => ({ ...s, source: s, done: false, note: '', good: true, tries: 0 }));
    wasPlaying = { 1: deck(1).playing, 2: deck(2).playing };
    feedback = '';
    lastCount = '';
    $('lesson-turn-title').textContent = mode === 'step' ? `Step ${stepNo + 1} of ${lesson.steps.length}: your turn` : 'The full run: your turn';
    $('lesson-steps').hidden = mode === 'step';
    $('lesson-restart-btn').textContent = mode === 'step' ? 'Watch this step again' : 'Start over';
    show('turn');
    activate(current());
  }

  function stopChecking() {
    for (const stop of stopEvents) stop();
    stopEvents = [];
    clearDrawing();
    for (const k of engine.decks) k.guides = [];
  }

  // A step becomes the current one: remember where its controls were (for "smooth").
  function activate(s) {
    if (s?.goals) s.from = Object.fromEntries(Object.keys(s.goals).map((id) => [id, pos(id)]));
  }

  // The deck told us about a hot cue being set, deleted or used.
  function onDeckEvent(n, e) {
    if (screen !== 'turn' || !stopEvents.length) return;
    const step = steps.find((s) => s.action === 'setHotCue' && s.deck === n && s.pad === e.pad);
    if (e.type === 'hotCueSet') {
      if (!step) {
        const want = current()?.action === 'setHotCue' ? ` This step uses pad ${current().pad}.` : '';
        feedback = `That's pad ${e.pad}: this lesson doesn't use it. Hold SHIFT and press pad ${e.pad} to delete it.${want}`;
        return;
      }
      if (step.done) return;
      const off = Math.round(deck(n).beatAt(e.time)) - beatOfBar(step.bar);
      step.tries++;
      if (off === 0) {
        const result = { good: step.tries === 1, note: `Pad ${step.pad} landed right on bar ${step.bar}${step.tries > 1 ? ` (on try ${step.tries})` : ''}.` };
        if (mode === 'step') return stepSucceeded(result);
        finishStep(step, result);
        feedback = `✓ Pad ${step.pad} is right on bar ${step.bar}.`;
      } else {
        const what = `Pad ${step.pad} landed on ${barText(beatOfBar(step.bar) + off)}: ${howFar(off)} ${off < 0 ? 'early' : 'late'}.`;
        if (mode === 'step') return stepMissed(what);
        feedback = `${what} Hold SHIFT and press pad ${step.pad} to delete it, then try again.`;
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
    const bar = s.action === 'startOnPhrase' ? (screen === 'turn' ? ACTIONS.startOnPhrase.target(s).bar : s.bars[0]) : s.bar;
    return { do: fill(s.do, { bar }), how: fill(s.how, { bar }) };
  }

  // ---------- Done ----------
  function finish() {
    stopChecking();
    $('lesson-summary').innerHTML = steps
      .map((s) => `<li class="${s.good ? 'good' : 'warn'}">${s.good ? '✓' : '△'} <strong>${fillStep(s).do}:</strong> ${s.note}</li>`)
      .join('');
    const toFix = steps.filter((s) => !s.good).length;
    $('lesson-done-head').textContent = toFix ? `Lesson done. ${plural(toFix, 'thing')} to work on (marked △).` : 'Lesson done. Everything was on time: well done!';
    progress[lesson.id] = { completed: true, lastDone: new Date().toISOString() };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    show('done');
  }

  // ---------- The drawing: flashing controls, arrows, goal needles, ghosts ----------
  function drawHints(pulse, goals, arrows = {}) {
    const key = JSON.stringify([pulse, goals, arrows]);
    if (key !== drawn.key) {
      for (const id of drawn.pulse) diagram.mark(id, 'lesson-pulse', false);
      for (const id of drawn.goals) { diagram.setGoal(id, null); diagram.mark(id, 'goal-met', false); }
      for (const id of drawn.arrows) diagram.setArrow(id, null);
      for (const id of pulse) diagram.mark(id, 'lesson-pulse', true);
      for (const [id, v] of Object.entries(goals)) diagram.setGoal(id, v);
      for (const [id, dir] of Object.entries(arrows)) diagram.setArrow(id, dir);
      drawn = { ...drawn, pulse, goals: Object.keys(goals), arrows: Object.keys(arrows), key };
    }
    // Every time: move the real needles, and turn them green when they're on the goal.
    for (const [id, v] of Object.entries(goals)) {
      diagram.setValue(id, pos(id)); // the real needle, where the app thinks the control is
      diagram.mark(id, 'goal-met', meets(id, { to: v }));
    }
  }

  function drawGhost(values, presses) {
    for (const id of drawn.ghosts) if (!(id in values)) diagram.setGhost(id, null);
    for (const [id, v] of Object.entries(values)) diagram.setGhost(id, v);
    for (const id of drawn.ghostPress) diagram.mark(id, 'ghost-press', false);
    for (const id of presses) diagram.mark(id, 'ghost-press', true);
    drawn.ghosts = Object.keys(values);
    drawn.ghostPress = presses;
  }

  function clearDrawing() {
    drawHints([], {});
    drawGhost({}, []);
  }

  // Which way to move a control to reach its goal: the arrow on the drawing.
  function arrowFor(id, goal) {
    if (meets(id, { to: goal })) return null;
    const more = goal > pos(id);
    if (id === 'mx.crossfader') return more ? 'right' : 'left';
    if (id.endsWith('fader')) return more ? 'up' : 'down';
    return more ? 'cw' : 'ccw';
  }

  // ---------- Sound: the countdown click ----------
  function click(accent) {
    const ctx = engine.mixer.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = accent ? 1760 : 1100; // a higher click on NOW
    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(gain).connect(engine.mixer.master);
    osc.start(t);
    osc.stop(t + 0.07);
    clicks++;
  }
  let clicks = 0; // (counted for the tests)

  // ---------- Every frame while a lesson is open ----------
  function loop() {
    if (!lesson) return;
    if (screen === 'setup') renderSetup();
    if (screen === 'ready') renderReady();
    if (screen === 'turn' && stopEvents.length) tick();
    requestAnimationFrame(loop);
  }

  function tick() {
    // Step by step: decks that start by themselves (the app does the earlier steps for you).
    startAts = startAts.filter((x) => {
      if (beatNow(plan.main) < x.startAt) return true;
      if (!deck(x.deck).playing) perform(`d${x.deck}.play`, { pressed: true });
      perform(`d${x.deck}.play`, { pressed: false });
      return false;
    });
    const step = current();
    if (!step) return;
    const result = ACTIONS[step.action].check?.(step);
    for (const n of [1, 2]) wasPlaying[n] = deck(n).playing;
    if (mode === 'step') {
      if (result?.done && result.good) return stepSucceeded(result);
      if (result?.done) return stepMissed(result.note);
      if (missed(step)) return stepMissed(`You missed it: ${fillStep(step).do.toLowerCase()}.`);
      if (result?.note) feedback = result.note;
    } else if (result?.done) {
      finishStep(step, result);
      feedback = `${result.good ? '✓' : '△'} ${result.note}`;
    } else if (result?.note) {
      feedback = result.note;
    }
    if (screen === 'turn') renderTurn();
  }

  function renderTurn() {
    const step = current() ?? steps[steps.length - 1];
    const words = fillStep(step);
    const target = ACTIONS[step.action].target?.(step);
    // The big counter: the bar and beat of the deck this step is timed on.
    const n = target?.deck ?? plan.main;
    const now = beatNow(n);
    $('lesson-counter').innerHTML = `<span class="which">Deck ${n}</span> BAR <b>${Math.floor(now / 4) + 1}</b> · BEAT <b>${(((Math.floor(now + 1e-6) % 4) + 4) % 4) + 1}</b>`;
    // The countdown: "Next: in 12 beats", then a big 4, 3, 2, 1, NOW on the beats.
    let countdown = '';
    let big = '';
    if (target && !step.done) {
      const toGo = beatOfBar(target.bar) - now;
      if (target.deadline) {
        countdown = toGo > 0 ? `Before deck ${n}'s bar ${target.bar}: <span class="big">${howFar(toGo)}</span> left` : `Deck ${n}'s bar ${target.bar} has passed`;
      } else if (deck(n).playing && toGo <= 4 && toGo > -0.6) {
        big = toGo > 0 ? String(Math.ceil(toGo)) : 'NOW';
      } else if (toGo > 4 && toGo <= 16) {
        countdown = `Next: in <span class="big">${Math.ceil(toGo)}</span> beats`;
      } else if (toGo > 16) {
        countdown = `Next: in <span class="big">${Math.ceil(toGo / 4)}</span> bars (deck ${n}'s bar ${target.bar})`;
      } else if (toGo <= -0.6) {
        countdown = `Deck ${n}'s bar ${target.bar} has passed`;
      }
      if (!deck(n).playing && !target.deadline) countdown += `${countdown ? ' · ' : ''}deck ${n} is paused`;
    }
    $('lesson-countdown').innerHTML = countdown;
    $('lesson-bigcount').textContent = big;
    $('lesson-bigcount').className = `lesson-bigcount${big === 'NOW' ? ' now' : ''}`;
    if (big && big !== lastCount && options.click) click(big === 'NOW');
    lastCount = big;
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
    if (target && !step.done) {
      const k = deck(target.deck);
      k.guides = [{ time: k.timeOfBeat(beatOfBar(target.bar)), until: target.deadline ? null : k.timeOfBeat(beatOfBar(target.bar) + 4), label: target.label }];
    }
    // The drawing: the step's controls flash, with arrows; knobs and faders show their goals.
    if (step.done) return clearDrawing();
    const goals = step.goals || {};
    const arrows = {};
    for (const [id, v] of Object.entries(goals)) { const a = arrowFor(id, v); if (a) arrows[id] = a; }
    if (!step.goals) arrows[list(step.control)[0]] = 'press';
    drawHints(list(step.control), goals, arrows);
    // "Do it with me": the demo's ghost hands, following the music.
    if (mode === 'full' && options.ghost) {
      const presses = [];
      const i = lesson.steps.indexOf(step.source);
      const p = plan.steps[i];
      if (p.press && (!p.playing || Math.abs(beatNow(p.clock) - p.at) < 1)) presses.push(p.press);
      drawGhost(ghostValues(plan, lesson, beatNow), presses);
    } else {
      drawGhost({}, []);
    }
  }

  // ---------- Buttons ----------
  $('lesson-watch-btn').addEventListener('click', () => beginDemo('full'));
  $('lesson-skip-btn').addEventListener('click', () => fullRunSetup(false));
  $('lesson-pause').addEventListener('click', () => { if (demo.paused) demo.resume(); else demo.pause(); renderWatchButtons(); });
  $('lesson-replay').addEventListener('click', () => beginDemo(watching));
  $('lesson-half').addEventListener('click', () => { demo.setSpeed(demo.speed < 1 ? 1 : 0.5); renderWatchButtons(); });
  $('lesson-your-turn').addEventListener('click', () => (watching === 'full' ? beginDemo(0) : ready(watching)));
  $('lesson-watch-again').addEventListener('click', () => beginDemo(watching));
  $('lesson-ready-watch').addEventListener('click', () => beginDemo(stepNo));
  $('lesson-ready-skip').addEventListener('click', () => (stepNo + 1 < lesson.steps.length ? beginDemo(stepNo + 1) : fullRunSetup(true)));
  $('lesson-start-btn').addEventListener('click', startFullRun);
  $('lesson-exit-btn').addEventListener('click', close);
  $('lesson-again-btn').addEventListener('click', () => fullRunSetup(false));
  $('lesson-rewatch-btn').addEventListener('click', () => beginDemo('full'));
  $('lesson-back-btn').addEventListener('click', close);
  $('lesson-restart-btn').addEventListener('click', () => (mode === 'step' ? beginDemo(stepNo) : fullRunSetup(false)));
  $('lesson-info-btn').addEventListener('click', () => ($('lesson-info').hidden = !$('lesson-info').hidden));
  for (const name of ['narrate', 'click', 'ghost']) {
    const box = $(`lesson-opt-${name}`);
    box.checked = options[name];
    box.addEventListener('change', () => {
      options[name] = box.checked;
      localStorage.setItem(OPTIONS_KEY, JSON.stringify(options));
      if (name === 'narrate') demo.setNarrate(box.checked);
    });
  }
  demo.setNarrate(options.narrate);

  renderList();
  return {
    // For the tests (and curious people): what's going on right now.
    get state() {
      return {
        screen, mode, stepNo, watching, lesson: lesson?.id, demoRunning: demo.running, demoPaused: demo.paused,
        demoSpeed: demo.speed, caption: $('lesson-caption').textContent, clicks,
        steps: steps.map((s) => ({ action: s.action, done: s.done, good: s.good, note: s.note })),
      };
    },
    open: (id) => open(LESSONS.find((l) => l.id === id)),
    setDemoSpeed: (x) => demo.setSpeed(x), // (the tests run demos faster than real time)
    caption,
  };
}
