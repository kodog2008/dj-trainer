// runner.js
// The lesson engine: one full-screen "stage" that every lesson uses. A lesson is a data
// file (lesson1.js, lesson3.js...); plan.js works out its timeline; this file runs it.
//
// Every lesson goes the same way (the thin progress bar at the top: Watch → Practice → Full run):
//   Lesson card   what you'll learn, why, what you need
//   1. Watch      the app does the whole thing by itself, with real sound. Pause, replay,
//                 half speed, and the owner's recorded voice if there is one (narration.js).
//   2. Practice   for each step: watch just that step, "Get ready" (set the knobs), then the
//                 music rewinds a few bars and you try it, again and again until it's right.
//   3. Full run   the whole thing, start to finish, scored. "Do it with me" shows a faint
//                 ghost of the demo on the drawing to follow.
//   Done          1 to 3 stars; 2 stars unlock the next lesson on the lesson map.
//
// The stage has three parts:
//   - the move highway (highway.js): the moves coming up scroll towards a hit line, in time
//     with the music. This is the main thing to watch.
//   - the coach (left): ONE instruction at a time, in big plain words, and at most one big
//     button. (A beginner found a list of checks and long texts hard to follow, so: "Get
//     ready" shows only the next thing to set; "How?" and the details are folded away.)
//   - the focus view (focus.js): a close-up of just the controls you need, with the arrow
//     and goal needle, and a small map of the whole controller.
// Each move is rated as it happens: PERFECT / GOOD / LATE / MISS (score.js), with combos.
//
// How it checks: many times a second it looks at the decks (playing? which beat?) and the
// mixer (where's each knob?) and checks the current step. Hot cues are reported by the deck
// as they happen (deck.onEvent).

import { LESSONS, COMING } from './index.js';
import { CARDS } from '../cards.js';
import { makePlan, beatOfBar, goalValue, fullScript, oneStepScript, ghostValues, caption } from './plan.js';
import { createDemo } from './demo.js';
import { createHighway } from './highway.js';
import { createFocus } from './focus.js';
import { grade, ratingLabel, starsFor, playRatingSound, RATINGS, STARS_TO_UNLOCK } from './score.js';
import { createPlayer } from './narration.js';
import { BEATS } from '../audio/echo.js';
import { ownLesson } from './mix.js';

const STORAGE_KEY = 'djtrainer.lessons.v1'; // per lesson: done, best stars
const OPTIONS_KEY = 'djtrainer.lessonOptions.v1'; // voice, click, "do it with me", sounds
export const UNLOCK_KEY = 'djtrainer.unlockAll.v1'; // Settings → "Unlock all lessons" (for testing)
const KNOB_TOL = 0.06; // how close a knob must be to its goal (the EQ's middle "click" is about this wide)
const MIXER_IDS = ['fx.level', 'm1.trim', 'm1.hi', 'm1.mid', 'm1.low', 'm1.cfx', 'm1.fader', 'm2.trim', 'm2.hi', 'm2.mid', 'm2.low', 'm2.cfx', 'm2.fader', 'mx.crossfader'];
const ORDER = [...LESSONS].sort((a, b) => a.number - b.number); // the lessons you can do, in order

export function createLessons({ engine, strips, diagram, perform, isConnected, padsLearned }) {
  const $ = (id) => document.getElementById(id);
  const progress = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  // voice: play the owner's recordings (there's no robot voice any more: with no recordings it's silent).
  const options = { voice: true, click: false, ghost: false, sfx: true, ...JSON.parse(localStorage.getItem(OPTIONS_KEY) || '{}') };
  let lesson = null;
  let plan = null;
  let screen = 'closed'; // loading | intro | watch | ready | turn | setup | done
  let mode = 'full'; // during 'turn': 'step' (practising one step) or 'full' (the full run)
  let stepNo = 0; // practice: which step
  let watching = null; // 'full', or the number of the step being demonstrated
  let demoStep = 0; // which step the demo is showing
  let steps = []; // the steps being checked, plus { done, note, good, rating }
  let stopEvents = []; // call these to stop listening to the decks (empty = not checking)
  let wasPlaying = {};
  let startAts = []; // practice: decks that start by themselves (the app does earlier steps)
  let feedback = '';
  let after = null; // a timer: what happens after "✓ Got it" or a miss
  let readySince = null; // "Get ready": when everything became ready
  let lastCount = ''; // the big countdown's last number (to click once per beat)
  let saved = null; // the mixer and SYNC before a demo, to put back after
  let combo = 0;
  let bestCombo = 0;
  let clicks = 0; // (counted for the tests)
  const popped = []; // the ratings shown, newest last (for the tests: the pop-ups only last a second)
  let presses = []; // buttons pressed on the FLX4 during "your turn": { id, beats: { 1: deck 1's beat, 2: ... } }
  let drawn = { pulse: [], goals: [], arrows: [], ghosts: [], ghostPress: [], key: '' };
  const svg = $('controller'); // the controller drawing moves into the focus view during a lesson
  const svgHome = svg.parentElement;
  const highway = createHighway($('lesson-highway'), engine);
  const focus = createFocus({ box: $('lesson-focus'), svg, map: $('lesson-map') });

  // The recorded voice: plays this lesson's line (if the voice is switched on and there's a recording).
  const player = createPlayer();
  const voice = {
    // (a Playground lesson uses its template lesson's recordings: `narration`; null = none)
    play: (clip) => {
      const id = lesson && (lesson.narration === undefined ? lesson.id : lesson.narration);
      return options.voice && id ? player.play(id, clip) : Promise.resolve(false);
    },
    stop: () => player.stop(),
    pause: () => player.pause(),
    resume: () => player.resume(),
  };

  const demo = createDemo({
    engine,
    perform,
    onCaption: (text) => ($('lesson-caption').textContent = text),
    onEnd: demoEnded,
    onStep: (i) => (demoStep = i),
    voice,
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
  const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
  const put = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; }; // (only when it changes)

  // Where a knob or fader is, 0 to 1, as the app last heard from the FLX4.
  function pos(id) {
    if (id === 'mx.crossfader') return engine.mixer.state.crossfader;
    if (id === 'fx.level') return engine.fx.level;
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
    if (id === 'fx.level') return 'Beat FX LEVEL/DEPTH';
    const [part, name] = id.split('.');
    if (name === 'fader') return `Channel ${part[1]} fader`;
    return `Deck ${part[1]}'s ${name === 'cfx' ? 'filter (CFX)' : name.toUpperCase()}`;
  }

  // The same, as an instruction in plain words: "Turn deck 2's LOW fully left".
  function commandFor(id, goal) {
    const v = goalValue(goal);
    if (id === 'mx.crossfader') return v === 0.5 ? 'Put the crossfader in the middle' : `Slide the crossfader fully ${v < 0.5 ? 'left' : 'right'}`;
    const [part, name] = id.split('.');
    if (name === 'fader') return v >= 0.5 ? `Push the channel ${part[1]} fader all the way up` : `Pull the channel ${part[1]} fader all the way down`;
    const knob = id === 'fx.level' ? 'the Beat FX LEVEL/DEPTH knob' : `deck ${part[1]}'s ${name === 'cfx' ? 'FILTER' : name.toUpperCase()}`;
    if (goal.min !== undefined && goal.min < 0.95) return `Turn ${knob} ${goal.min <= 0.5 ? 'past halfway to the right' : 'most of the way right'}`;
    if (goal.max !== undefined && goal.max > 0.05) return `Turn ${knob} ${goal.max >= 0.5 ? 'below halfway' : 'most of the way left'}`;
    return `Turn ${knob} ${v === 0 ? 'fully left' : v === 1 ? 'fully right' : 'to the middle'}`;
  }

  // ---------- Lessons in order, and which are unlocked ----------
  const previousOf = (l) => ORDER[ORDER.indexOf(l) - 1];
  const nextOf = (l) => ORDER[ORDER.indexOf(l) + 1];
  const bestStars = (l) => progress[l.id]?.stars ?? 0;
  // The first lesson is always open; each one after needs 2 stars on the one before.
  // Settings → "Unlock all lessons" opens them all (for testing).
  const unlockAll = () => localStorage.getItem(UNLOCK_KEY) === '1';
  const unlocked = (l) => unlockAll() || !previousOf(l) || bestStars(previousOf(l)) >= STARS_TO_UNLOCK;

  // ---------- The steps' actions ----------
  // Each kind of step knows how to check itself. check(step) runs many times a second;
  // it returns nothing until the step is done (or there's something to say). A result says
  // { done, good (✓ or △), note, rating (perfect / good / late), off (beats from the moment) }.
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
          return { done: true, good: true, rating: 'perfect', note: `Playing from hot cue ${s.pad}.` };
        }
      },
    },
    // Press PLAY on a deck.
    play: {
      check(s) {
        if (started(s.deck)) return { done: true, good: true, rating: 'perfect', note: `Deck ${s.deck} is playing.` };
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
          s.startedOn = best.bar;
          return { done: true, good: true, rating: grade(best.off, s.slack), off: best.off,
            note: `Deck ${s.deck} started right on deck ${s.with}'s bar ${best.bar}: the phrases line up.` };
        }
        const which = Math.abs(best.off) < 16 ? `${howFar(best.off)} ${best.off > 0 ? 'late' : 'early'} for deck ${s.with}'s bar ${best.bar}` : 'off the phrase';
        if (mode === 'step') return { done: true, good: false, rating: 'late', off: best.off, note: `Deck ${s.deck} started ${which}, so the phrases don't line up.` };
        const nextBar = s.bars.find((b) => beatOfBar(b) > beatNow(s.with) + 2);
        return { attempt: true, rating: 'late', off: best.off,
          note: `Deck ${s.deck} started ${which}, so the phrases won't line up. Press CUE on deck ${s.deck} (it jumps back and stops), then `
          + (nextBar ? `start it on deck ${s.with}'s bar ${nextBar}.` : 'press Start over: deck 1 is nearly at its end.') };
      },
    },
    // Press a button on a bar's "1" (bar ± slack), or by a deadline (by: { deck, bar }):
    // SHIFT to count phrases, 4 BEAT/EXIT to loop, Echo ON/OFF. `expect` says what the press
    // should have done (echoOn, echoOff, looping), so a press that switched it the wrong way
    // asks for one more. A count-along press (no `expect`) far too early is just ignored.
    press: {
      target(s) {
        if (s.bar) return { deck: s.deck, bar: s.bar, label: `${s.short || 'PRESS'} · BAR ${s.bar}` };
        return { deck: s.by.deck, bar: s.by.bar, label: `BY BAR ${s.by.bar}`, deadline: true };
      },
      check(s) {
        const i = presses.findIndex((x) => x.id === s.control);
        if (i < 0) return;
        const hit = presses[i];
        presses = [];
        if (s.expect && !EXPECT[s.expect](s)) return { note: FIX[s.expect] };
        if (s.bar) {
          const off = hit.beats[s.deck] - beatOfBar(s.bar);
          if (!s.expect && off < -2) return { note: `That was ${barText(hit.beats[s.deck])}: too early. Wait for bar ${s.bar}'s "1".` };
          const rating = grade(off, s.slack ?? 1);
          const good = rating !== 'late';
          return { done: true, good, rating, off,
            note: good ? `Right on deck ${s.deck}'s bar ${s.bar}.` : `${howFar(off)} ${off < 0 ? 'early' : 'late'} for deck ${s.deck}'s bar ${s.bar}. Count along and press on the "1".` };
        }
        const late = hit.beats[s.by.deck] - beatOfBar(s.by.bar);
        const good = late <= 0;
        return { done: true, good, rating: good ? 'perfect' : 'late', off: Math.max(0, late),
          note: good ? `Done before deck ${s.by.deck}'s bar ${s.by.bar}.` : `Done, but ${howFar(late)} after deck ${s.by.deck}'s bar ${s.by.bar}.` };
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
        const result = { done: true, good: true, rating: 'perfect', note: 'Done.' };
        if (s.bar) {
          const off = beatNow(s.deck) - beatOfBar(s.bar);
          result.off = off;
          result.rating = grade(off, s.slack, 0.5); // two hands on two knobs: half a beat counts as perfect
          result.good = result.rating !== 'late';
          result.note = result.good ? `Right on deck ${s.deck}'s bar ${s.bar}.`
            : `${howFar(off)} ${off < 0 ? 'early' : 'late'} (deck ${s.deck}'s bar ${s.bar} was the moment). Try to do it right on the "1".`;
        } else if (s.by) {
          const late = beatNow(s.by.deck) - beatOfBar(s.by.bar);
          result.good = late <= 0;
          result.rating = result.good ? 'perfect' : 'late';
          result.off = Math.max(0, late);
          result.note = result.good ? `Done before deck ${s.by.deck}'s bar ${s.by.bar}.` : `Done, but ${howFar(late)} after deck ${s.by.deck}'s bar ${s.by.bar}: a little earlier next time.`;
        }
        if (s.smooth && result.good) {
          const took = beatNow(clock) - (s.movedAt ?? beatNow(clock));
          result.good = took >= 4;
          result.rating = result.good ? 'perfect' : 'good';
          result.note = result.good ? `Faded over ${howFar(took)}: smooth.`
            : 'Done, but quite suddenly (in under a bar). Next time take 4 to 8 bars, so it fades smoothly.';
        }
        return result;
      },
    },
  };

  // What a press step should have done, and what to say if it didn't.
  const EXPECT = {
    echoOn: () => engine.fx.on,
    echoOff: () => !engine.fx.on,
    looping: (s) => !!deck(s.deck).loop?.on,
  };
  const FIX = {
    echoOn: 'Echo is off now: press ON/OFF once more to turn it on.',
    echoOff: 'Echo is still on: press ON/OFF once more to turn it off.',
    looping: 'The loop is off now: press 4 BEAT/EXIT once more.',
  };

  // Did deck n just start playing (since the last check)?
  const started = (n) => deck(n).playing && !wasPlaying[n];

  // Has the moment for step s passed with nothing done? Practising one step it's a miss
  // soon after; in the full run there's more time (you might still be fixing a mistake).
  function missed(s) {
    const p = plan.steps[lesson.steps.indexOf(s.source)];
    if (!p.playing) return false; // (an untimed step, the music paused: take your time)
    const extra = mode === 'step' ? 0 : 1;
    // (A deck that has reached the end of its track can't go any further, so that counts too.)
    const past = (d, limit) => beatNow(d) > Math.min(limit, deck(d).beatAt(deck(d).duration) - 0.5);
    if (s.by) return past(s.by.deck, beatOfBar(s.by.bar) + 2 + extra * 6);
    if (s.action === 'startOnPhrase') return past(s.with, beatOfBar(s.bars[s.bars.length - 1]) + 4);
    return past(p.clock, p.at + 6 + extra * 10);
  }

  // In the full run, a missed step is done for you so you can carry on.
  function doForYou(s) {
    if (s.action === 'setHotCue') {
      const d = deck(s.deck);
      d.hotCues[s.pad - 1] = d.timeOfBeat(beatOfBar(s.bar));
      d._changed();
    } else if (s.action === 'startOnPhrase') {
      // Start deck 2 where it would be if it had started on the last phrase it could.
      const bar = s.bars[s.bars.length - 1];
      const d = deck(s.deck);
      d.seek(d.timeOfBeat(beatNow(s.with) - (beatOfBar(bar) - beatOfBar(lesson.decks[s.deck].bar))));
      perform(`d${s.deck}.play`, { pressed: true });
      perform(`d${s.deck}.play`, { pressed: false });
    } else if (s.goals) {
      for (const [id, v] of Object.entries(s.goals)) perform(id, { value: v });
    } else if (s.action === 'press' && s.expect === 'looping') {
      // The loop where it should have been (the deck jumps into it, even if it had reached its end).
      const k = deck(s.deck);
      const b = beatOfBar(s.bar);
      k.loop = { in: k.timeOfBeat(b), out: k.timeOfBeat(b + 4), on: true };
      k._loopChanged(k.position());
      if (!k.playing) k.play();
    } else if (s.action === 'press' && s.expect && !EXPECT[s.expect](s)) {
      perform(s.control, { pressed: true });
      perform(s.control, { pressed: false });
    }
  }

  // ---------- The lesson map (on the main page) ----------
  function renderList() {
    const box = $('lesson-list');
    box.innerHTML = '';
    const all = [...LESSONS.map((l) => ({ ...l, ready: true })), ...COMING].sort((a, b) => a.number - b.number);
    // The path is lit up to the furthest lesson you can open.
    const reach = Math.max(...ORDER.filter((l) => unlocked(l)).map((l) => l.number));
    for (const l of all) {
      const real = LESSONS.find((x) => x.id === l.id);
      const node = document.createElement('div');
      const stars = real ? bestStars(real) : 0;
      const open = real && unlocked(real);
      node.className = `map-node ${!l.ready ? 'soon' : !open ? 'locked' : stars ? 'done' : 'open'}${l.number <= reach ? ' reached' : ''}`;
      node.innerHTML = `<span class="map-num">${!l.ready ? l.number : !open ? '🔒' : l.number}</span>
        <span class="map-title">${l.title}</span>
        <span class="map-stars">${!l.ready ? 'soon' : !open ? `${STARS_TO_UNLOCK} ★ on Lesson ${previousOf(real).number}` : starText(stars)}</span>`;
      if (real) {
        const b = document.createElement('button');
        b.className = 'lesson-pick';
        b.dataset.lesson = l.id;
        b.disabled = !open;
        b.setAttribute('aria-label', `Lesson ${l.number}: ${l.title}`);
        b.addEventListener('click', () => open && openLesson(real));
        node.prepend(b);
      }
      box.appendChild(node);
    }
  }

  // ---------- Opening and closing ----------
  async function openLesson(l) {
    close();
    lesson = l;
    plan = makePlan(l);
    combo = 0;
    document.body.classList.add('in-lesson');
    $('lesson').hidden = false;
    $('lesson-focus').prepend(svg); // the drawing goes into the focus view
    $('lesson-label').textContent = l.label || `Lesson ${l.number}`;
    $('lesson-title').textContent = l.title;
    $('lesson-goal').textContent = l.goal;
    $('lesson-why-short').textContent = l.whyShort || '';
    $('lesson-what').textContent = l.what;
    $('lesson-why').textContent = l.why;
    $('lesson-need').textContent = l.need.join(' · ');
    $('lesson-best').textContent = bestStars(l) ? `Your best: ${starText(bestStars(l))}` : '';
    $('lesson-own').hidden = !l.mix || l.mix.own;
    $('lesson-own-pick').hidden = !(l.mix && l.mix.askOwn);
    if (l.mix) {
      $('lesson-own-name1').textContent = l.mix.s1.title;
      $('lesson-own-name2').textContent = l.mix.s2.title;
    }
    $('lesson-info-btn').textContent = `ⓘ ${CARDS[l.card].title}`;
    $('lesson-info').textContent = `${CARDS[l.card].what} ${CARDS[l.card].note || ''}`;
    $('lesson-info').hidden = true;
    $('lesson-how').hidden = true;
    show('loading');
    // Put the lesson's practice tracks on the decks (making a track takes under a second).
    // (A Playground lesson on your own files: they're already on the decks.)
    for (const [n, d] of Object.entries(l.decks)) if (!d.own) await strips[n - 1].loadPractice(d.track);
    if (lesson !== l) return; // closed while loading
    prepareDecks();
    show('intro');
    voice.play('intro');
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
    // Echo off (a lesson that uses it says how it should be set), and no loops.
    const { fx } = engine;
    if (fx.on) fx.toggle();
    if (lesson.echo) {
      fx.beatIndex = BEATS.indexOf(lesson.echo.beats);
      fx.channels = [lesson.echo.channel];
      fx._update();
    }
  }

  function close() {
    stopEverything();
    if (lesson) {
      // The lesson's music stops too, and no loop or Echo is left on for the practice decks.
      for (const n of plan.decks) {
        deck(n).pause();
        deck(n).loop = null;
        deck(n)._changed();
      }
      if (engine.fx.on) engine.fx.toggle();
    }
    lesson = null;
    document.body.classList.remove('in-lesson');
    $('lesson').hidden = true;
    voice.stop();
    if (svg.parentElement !== svgHome) svgHome.prepend(svg); // and the drawing goes back
    focus.reset();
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
    voice.stop();
  }

  // Which part of the lesson a screen belongs to: 1 Watch, 2 Practice, 3 Full run.
  function phaseOf(name) {
    if (name === 'watch' && watching === 'full') return 1;
    if (name === 'watch' || name === 'ready' || (name === 'turn' && mode === 'step')) return 2;
    if (name === 'setup' || name === 'turn' || name === 'done') return 3;
    return 0;
  }

  function show(name) {
    screen = name;
    for (const s of ['intro', 'watch', 'ready', 'turn', 'setup', 'done']) $(`lesson-${s}`).hidden = s !== name;
    $('lesson-loading').hidden = name !== 'loading';
    const phase = phaseOf(name);
    document.querySelectorAll('.lesson-phase').forEach((el) => {
      const n = Number(el.dataset.phase);
      el.classList.toggle('here', n === phase);
      el.classList.toggle('past', n < phase);
    });
    $('lesson-skip-btn').hidden = phase === 3 || name === 'loading';
    $('lesson').dataset.screen = name;
    if (name !== 'turn') {
      $('lesson-bigcount').textContent = '';
      $('lesson-countdown').textContent = '';
    }
  }

  // ---------- 1 and 2: watching a demo ----------
  // Before a demo, remember where the knobs, faders and SYNC are (that's where your real
  // ones are), so they can be put back after: the demo moves them on screen.
  function beginDemo(kind) {
    stopEverything();
    watching = kind;
    demoStep = kind === 'full' ? 0 : kind;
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
      $('lesson-watch-title').textContent = 'Watch first';
    } else {
      setDecksFor(kind, true);
      script = oneStepScript(plan, lesson, kind);
      $('lesson-watch-title').textContent = `Step ${kind + 1} of ${lesson.steps.length} · watch`;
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
    $('lesson-your-turn').textContent = watching === 'full' ? 'Now you: step by step ▶' : 'Your turn: try it ▶';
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

  // ---------- 2: practice, one step at a time ----------
  // Put the decks where practising step i starts: earlier hot cues set, the music rewound
  // a few bars before the step, and (if `play`) playing if it should be.
  function setDecksFor(i, play) {
    prepareDecks();
    for (const n of plan.decks) deck(n).hotCues.fill(null);
    for (const c of plan.steps[i].hotCues) deck(c.deck).hotCues[c.pad - 1] = deck(c.deck).timeOfBeat(c.beat);
    const t = plan.transport(i);
    for (const x of t) deck(x.deck).seek(deck(x.deck).timeOfBeat(x.beat));
    // Loops and Echo that earlier steps switched on (the deck folds its position into the loop).
    for (const l of plan.steps[i].loops) {
      const k = deck(l.deck);
      k.loop = { in: k.timeOfBeat(l.beat), out: k.timeOfBeat(l.beat + l.beats), on: true };
      k._loopChanged(k.position());
    }
    if (plan.steps[i].echoOn && !engine.fx.on) engine.fx.toggle();
    if (play) for (const x of t) if (x.playing) deck(x.deck).play(); // the main deck first, so the others line up with it
    for (const k of engine.decks) k._changed();
    return t;
  }

  // "Get ready": put the knobs and faders where they should be before step i.
  function ready(i) {
    stopEverything();
    stepNo = i;
    readySince = null;
    setDecksFor(i, false); // (so the highway shows what's coming)
    $('lesson-ready-kicker').textContent = `Step ${i + 1} of ${lesson.steps.length} · get ready`;
    show('ready');
  }

  function readyChecks(i) {
    const checks = [connectedCheck()];
    for (const n of plan.sync) checks.push(syncCheck(n));
    for (const [id, g] of Object.entries(plan.steps[i].before)) checks.push(controlCheck(id, g));
    return checks;
  }

  // Each check: is it done (ok), a short label for the list (text), and what to do in
  // plain words (say), shown big, one at a time.
  const connectedCheck = () => ({ ok: isConnected(), text: 'FLX4 connected', say: 'Connect your FLX4: close the lesson (✕) and press Connect' });
  const syncCheck = (n, text) => ({ ok: deck(n).synced, text: text || `Deck ${n}'s BEAT SYNC on`, say: `Press BEAT SYNC on deck ${n}`, control: `d${n}.sync` });
  function controlCheck(id, g, text) {
    const v = goalValue(g);
    const fader = id.endsWith('fader') && id !== 'mx.crossfader';
    const where = v === 0 ? (fader ? 'all the way down' : 'fully left') : v === 1 ? (fader ? 'all the way up' : 'fully right') : 'in the middle';
    return { ok: meets(id, g), text: text || `${controlLabel(id)} ${where}`, say: commandFor(id, g), control: id, goal: v };
  }

  function renderChecks(box, checks) {
    box.innerHTML = checks
      .map((c) => `<li class="${c.ok === null ? 'remind' : c.ok ? 'ok' : 'todo'}"><span class="tick">${c.ok === null ? '•' : c.ok ? '✓' : '✗'}</span> ${c.text}</li>`)
      .join('');
  }

  function renderReady() {
    const checks = readyChecks(stepNo);
    renderChecks($('lesson-ready-checks'), checks);
    showChecksOnDrawing(checks);
    // One thing at a time: the first control still to set, in big words.
    const todo = checks.filter((c) => c.ok === false);
    $('lesson-ready').classList.toggle('all-set', !todo.length);
    if (todo.length) {
      readySince = null;
      put('lesson-ready-title', todo[0].say);
      put('lesson-ready-status', todo.length > 1 ? `Then ${plural(todo.length - 1, 'more thing')} to set. The music starts by itself.` : 'Last thing to set! Then the music starts by itself.');
      return;
    }
    readySince ??= performance.now();
    const left = 2 - (performance.now() - readySince) / 1000;
    put('lesson-ready-title', `Next: ${fillStep(lesson.steps[stepNo]).do}`);
    put('lesson-ready-status', `Ready! Starting in ${Math.max(1, Math.ceil(left))}…`);
    if (left <= 0) tryStep(stepNo);
  }

  // Try just step i: the music rewinds and plays; you do the step.
  function tryStep(i) {
    stopEverything();
    mode = 'step';
    stepNo = i;
    startAts = setDecksFor(i, true).filter((x) => x.startAt !== undefined);
    beginChecking([lesson.steps[i]]);
  }

  function stepSucceeded(result) {
    steps[0].done = true;
    steps[0].rating = result.rating;
    rate(result.rating, result.off);
    feedback = `✓ Got it! ${result.note}`;
    renderTurn();
    stopChecking();
    later(() => {
      for (const k of engine.decks) k.pause();
      if (stepNo + 1 < lesson.steps.length) beginDemo(stepNo + 1);
      else fullRunSetup(true);
    }, 2000);
  }

  function stepMissed(note, rating = 'late', off = 0) {
    rate(rating, off);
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
      ? 'You\'ve practised every step. Now the whole thing, start to finish. This one is scored.'
      : 'The whole thing, start to finish, like a real mix. This one is scored.';
    show('setup');
  }

  function setupChecks() {
    const checks = [connectedCheck()];
    for (const n of lesson.usesPads || []) {
      checks.push({ ok: padsLearned(n), text: `Deck ${n}'s pads learned`, say: `Teach the app deck ${n}'s pads: close the lesson, then Settings → Relearn pads` });
    }
    for (const c of lesson.setup) {
      if (c.remind) checks.push({ ok: null, text: c.text });
      else if (c.sync) checks.push(syncCheck(c.sync, c.text));
      else checks.push(controlCheck(c.control, c, c.text));
    }
    return checks;
  }

  function renderSetup() {
    const checks = setupChecks();
    renderChecks($('lesson-checks'), checks);
    const todo = checks.filter((c) => c.ok === false);
    const reminders = checks.filter((c) => c.ok === null).map((c) => c.text);
    $('lesson-start-btn').disabled = todo.length > 0;
    $('lesson-start-btn').hidden = todo.length > 0; // (one thing at a time: Start appears when all is set)
    $('lesson-setup').classList.toggle('all-set', !todo.length);
    put('lesson-setup-do', todo.length ? todo[0].say : 'All set! Press Start.');
    put('lesson-setup-left', todo.length > 1 ? `Then ${plural(todo.length - 1, 'more thing')} to set.` : todo.length ? 'Last thing to set!' : '');
    put('lesson-setup-remind', reminders.length ? `Also check: ${reminders.join('; ')}.` : '');
    showChecksOnDrawing(checks);
  }

  // Setup and "Get ready": the controls still to set flash, with an arrow and a goal needle.
  // Only the FIRST one to set flashes (the one the big words are about).
  function showChecksOnDrawing(checks) {
    const first = checks.find((c) => c.ok === false);
    const todo = first?.control ? [first] : [];
    const arrows = {};
    for (const c of todo) arrows[c.control] = c.goal === undefined ? 'press' : arrowFor(c.control, c.goal);
    drawHints(todo.map((c) => c.control), Object.fromEntries(checks.filter((c) => c.goal !== undefined).map((c) => [c.control, c.goal])), arrows);
  }

  function startFullRun() {
    stopEverything();
    mode = 'full';
    combo = 0;
    bestCombo = 0;
    prepareDecks();
    beginChecking(lesson.steps);
  }

  // ---------- Checking (practice, and the full run) ----------
  function beginChecking(which) {
    stopEvents = plan.decks.map((n) => deck(n).onEvent((e) => onDeckEvent(n, e)));
    steps = which.map((s) => ({ ...s, source: s, done: false, note: '', good: true, tries: 0 }));
    wasPlaying = { 1: deck(1).playing, 2: deck(2).playing };
    feedback = '';
    lastCount = '';
    presses = [];
    $('lesson-turn-title').textContent = mode === 'step' ? `Step ${stepNo + 1} of ${lesson.steps.length} · your turn` : 'Full run · your turn';
    $('lesson-restart-btn').textContent = mode === 'step' ? '↺ Watch it again' : '↺ Start over';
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
      const target = beatOfBar(step.bar);
      const off = Math.round(deck(n).beatAt(e.time)) - target; // where the cue landed (it snaps to the nearest beat)
      const pressed = beatNow(n) - target; // where the music was when the pad was pressed
      step.tries++;
      if (off === 0) {
        let rating = grade(pressed, 0.5);
        if (step.tries > 1 && rating === 'perfect') rating = 'good';
        const result = { good: step.tries === 1, rating, off: pressed,
          note: `Pad ${step.pad} landed right on bar ${step.bar}${step.tries > 1 ? ` (on try ${step.tries})` : ''}.` };
        if (mode === 'step') return stepSucceeded(result);
        rate(rating, pressed);
        finishStep(step, result);
        feedback = `✓ Pad ${step.pad} is right on bar ${step.bar}.`;
      } else {
        const what = `Pad ${step.pad} landed on ${barText(target + off)}: ${howFar(off)} ${off < 0 ? 'early' : 'late'}.`;
        if (mode === 'step') return stepMissed(what, 'late', off);
        rate('late', off);
        feedback = `${what} Hold SHIFT and press pad ${step.pad} to delete it, then try again.`;
      }
    } else if (e.type === 'hotCueDelete' && step?.done) {
      step.done = false;
      feedback = `Pad ${step.pad} deleted: set it again on bar ${step.bar}.`;
    }
  }

  function finishStep(step, { good, note, rating }) {
    step.done = true;
    step.good = good;
    step.note = note;
    step.rating = (step.retried || step.tries > 1) && rating === 'perfect' ? 'good' : rating; // a second try is at best GOOD
    if (!current()) finish();
    else activate(current());
  }

  // Each step's words, with {bar} filled in.
  function fillStep(s) {
    const bar = s.action !== 'startOnPhrase' ? s.bar
      : s.startedOn ?? (screen === 'turn' ? ACTIONS.startOnPhrase.target(s).bar : s.bars[0]); // (once started: the bar you used)
    return { do: fill(s.do, { bar }), how: fill(s.how, { bar }) };
  }

  // ---------- Ratings, combos ----------
  // Show a rating over the hit line as it happens (with a sound), and count the combo.
  function rate(rating, off = 0) {
    if (rating === 'perfect' || rating === 'good') combo++;
    else combo = 0;
    bestCombo = Math.max(bestCombo, combo);
    const pop = document.createElement('div');
    pop.className = `pop pop-${rating}`;
    pop.innerHTML = `${ratingLabel(rating, off)}${combo >= 2 ? `<small>×${combo} combo</small>` : ''}`;
    $('lesson-popups').appendChild(pop);
    popped.push(ratingLabel(rating, off));
    setTimeout(() => pop.remove(), 1100);
    if (options.sfx) playRatingSound(engine, rating);
    renderCombo();
  }

  function renderCombo() {
    $('lesson-combo').textContent = combo >= 2 ? `×${combo} combo` : '';
  }

  // ---------- Done ----------
  function finish() {
    stopChecking();
    const ratings = steps.map((s) => s.rating);
    const { stars, pct } = starsFor(ratings);
    const before = bestStars(lesson);
    const next = nextOf(lesson);
    const wasLocked = next && !unlocked(next);
    if (!lesson.mix) { // (a Playground lesson isn't on the lesson map)
      progress[lesson.id] = { completed: true, lastDone: new Date().toISOString(), stars: Math.max(before, stars), lastStars: stars };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    }
    // The stars appear one by one (CSS), the earned ones gold.
    $('lesson-stars').innerHTML = [1, 2, 3].map((n) => `<span class="star ${n <= stars ? 'on' : ''}" style="animation-delay:${n * 0.18}s">★</span>`).join('');
    $('lesson-stars').dataset.stars = stars;
    const count = (r) => ratings.filter((x) => x === r).length;
    $('lesson-tally').innerHTML = ['perfect', 'good', 'late', 'miss']
      .map((r) => `<span class="chip chip-${r}"><b>${count(r)}</b> ${RATINGS[r].label}</span>`).join('')
      + `<span class="chip"><b>${pct}%</b> score</span><span class="chip"><b>×${bestCombo}</b> best combo</span>`;
    $('lesson-summary').innerHTML = steps
      .map((s) => `<li class="${s.good ? 'good' : 'warn'}"><span class="chip chip-${s.rating}">${RATINGS[s.rating].label}</span> ${s.good ? '✓' : '△'} <strong>${fillStep(s).do}:</strong> ${s.note}</li>`)
      .join('');
    const toFix = steps.filter((s) => !s.good).length;
    $('lesson-done-head').textContent = toFix ? `Done! ${plural(toFix, 'thing')} to work on.` : 'Done! Everything was on time.';
    const nowOpen = next && unlocked(next);
    $('lesson-unlock').hidden = !(wasLocked && nowOpen);
    $('lesson-unlock').textContent = nowOpen ? `🔓 Lesson ${next.number} unlocked: ${next.title}` : '';
    $('lesson-next-btn').hidden = !nowOpen;
    $('lesson-again-btn').classList.toggle('primary', !nowOpen); // (the one big button: Next, or else Try again)
    $('lesson-again-btn').classList.toggle('big-btn', !nowOpen);
    $('lesson-next-btn').textContent = nowOpen ? `Next: Lesson ${next.number} ▶` : '';
    $('lesson-need-more').hidden = !next || nowOpen;
    $('lesson-need-more').textContent = next ? `Get ${STARS_TO_UNLOCK} stars to unlock Lesson ${next.number}.` : '';
    // A Playground lesson: next, do it for real in rekordbox (the Playground keeps the pair).
    $('lesson-rb-btn').hidden = !lesson.mix;
    $('lesson-rb-btn').href = 'playground.html#rekordbox';
    if (lesson.mix) {
      $('lesson-again-btn').classList.remove('primary', 'big-btn');
      $('lesson-need-more').hidden = true;
    }
    $('lesson-back-btn').textContent = lesson.mix ? 'Back to Playground' : 'Lesson map';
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

  // ---------- The move highway ----------
  // How far apart a deck is from the main deck: its beat + offset = the main deck's beat.
  // A deck that hasn't started yet is drawn where it WILL be, once started on its phrase.
  function laneOffset(n) {
    if (n === plan.main) return 0;
    const waiting = !deck(n).playing && Math.abs(beatNow(n) - plan.cued(n)) < 0.01;
    if (!waiting) return beatNow(plan.main) - beatNow(n);
    const s = lesson.steps.find((x) => x.action === 'startOnPhrase' && x.deck === n);
    if (!s) return plan.gap[n] ?? 0;
    return beatOfBar(ACTIONS.startOnPhrase.target(s).bar) - plan.cued(n);
  }

  // The words on a block: "LOW ↓ Deck 1", "PLAY Deck 2", "PAD 2 Deck 1".
  const SHORT = { play: 'PLAY', cue: 'CUE', sync: 'SYNC', fader: 'FADER', crossfader: 'CROSSFADER', low: 'LOW', mid: 'MID', hi: 'HI', trim: 'TRIM', cfx: 'FILTER',
    shift: 'SHIFT', loop4: '4 BEAT', on: 'ECHO', loopIn: 'LOOP IN', loopOut: 'LOOP OUT' };
  function blockLabel(id, s, p) {
    const [part, name] = id.split('.');
    const n = part === 'mx' ? null : Number(part[1]);
    let word = SHORT[name] || (name.startsWith('pad') ? `PAD ${name.slice(3)}` : name.toUpperCase());
    if (s.goals && id in s.goals) {
      const from = goalValue(p.before[id] ?? { to: 0.5 });
      word += s.goals[id] > from ? ' ↑' : ' ↓';
    }
    return n ? `${word} Deck ${n}` : word;
  }

  // The blocks for these steps: [{ index, state: next | later | done, rating }].
  function blocksFor(entries) {
    const out = [];
    for (const { index, state, rating } of entries) {
      const s = lesson.steps[index];
      const p = plan.steps[index];
      let b0;
      let b1;
      if (!p.playing) {
        if (state !== 'next') continue; // an untimed step (the music is paused): shown on the hit line while it's next
        b0 = beatNow(plan.main);
      } else if (s.action === 'startOnPhrase') {
        const bar = state === 'done' ? (s.startedOn ?? steps.find((x) => x.source === s)?.startedOn ?? s.bars[0]) : ACTIONS.startOnPhrase.target(s).bar;
        b0 = beatOfBar(bar) + laneOffset(s.with);
      } else if (s.by && !p.glide) {
        // A button to press by a deadline: a long block from now-ish to the deadline.
        b0 = p.at + laneOffset(p.clock);
        b1 = beatOfBar(s.by.bar) + laneOffset(s.by.deck);
      } else if (s.by) {
        b0 = p.glide[0] + laneOffset(p.clock);
        b1 = p.glide[1] + laneOffset(p.clock);
      } else {
        b0 = p.at + laneOffset(p.clock);
      }
      const ids = s.goals ? Object.keys(s.goals) : [list(s.control)[0]];
      for (const id of ids) {
        const m = /^[dm]([12])\./.exec(id);
        out.push({ deck: m ? Number(m[1]) : plan.main, b0, b1: b1 ?? b0 + 1, label: blockLabel(id, s, p), state, rating, soft: !!s.by });
      }
    }
    return out;
  }

  function highwayModel() {
    const n = lesson.steps.length;
    let entries = [];
    if (screen === 'watch') {
      if (watching === 'full') entries = lesson.steps.map((_, i) => ({ index: i, state: i < demoStep ? 'done' : i === demoStep ? 'next' : 'later' }));
      else entries = [{ index: watching, state: 'next' }];
    } else if (screen === 'ready') {
      entries = [{ index: stepNo, state: 'next' }];
    } else if (screen === 'turn' && mode === 'step') {
      entries = [{ index: stepNo, state: steps[0]?.done ? 'done' : 'next', rating: steps[0]?.rating }];
    } else if (screen === 'turn' || screen === 'done') {
      const now = current();
      entries = steps.map((s, i) => ({ index: i, state: s.done ? 'done' : s === now ? 'next' : 'later', rating: s.rating }));
    } else {
      entries = Array.from({ length: n }, (_, i) => ({ index: i, state: i === 0 ? 'next' : 'later' }));
    }
    return {
      mainNow: beatNow(plan.main),
      mainPlaying: deck(plan.main).playing,
      lanes: plan.decks.map((d) => ({ deck: d, offset: laneOffset(d) })),
      blocks: blocksFor(entries),
    };
  }

  // The controls the focus view should show right now.
  function focusIds() {
    const stepIds = (s) => [...list(s.control), ...Object.keys(s.goals || {})];
    if (screen === 'done' || screen === 'closed' || screen === 'loading') return [];
    if (screen === 'setup' || screen === 'ready') {
      if (drawn.pulse.length) return drawn.pulse;
      return stepIds(lesson.steps[screen === 'ready' ? stepNo : 0]);
    }
    if (screen === 'watch') return stepIds(lesson.steps[demoStep] ?? lesson.steps[0]);
    if (screen === 'turn') {
      const s = current() ?? steps[steps.length - 1];
      return stepIds(s);
    }
    return stepIds(lesson.steps[0]);
  }

  // Everything on the stage that moves with the music, every frame.
  function renderStage() {
    const model = highwayModel();
    highway.draw(model);
    focus.show([...new Set(focusIds())]);
    // While a demo plays, the control it's about to use flashes too.
    if (screen === 'watch' && demo.running) {
      const s = lesson.steps[demoStep];
      if (s) drawHints(list(s.control), {});
    }
    // The counter (during your turn, renderTurn shows the step's own deck instead).
    if (screen !== 'turn') {
      const now = model.mainNow;
      $('lesson-counter').innerHTML = counterHtml(plan.main, now);
      // The demo counts down too: 4, 3, 2, 1, NOW on its next move.
      const next = model.blocks.find((b) => b.state === 'next' && !b.soft);
      let big = '';
      if (screen === 'watch' && next && model.mainPlaying) {
        const toGo = next.b0 - now;
        if (toGo <= 4 && toGo > -0.6) big = toGo > 0 ? String(Math.ceil(toGo)) : 'NOW';
      }
      setBig(big);
    }
    // The progress bar: how far through each part.
    const total = lesson.steps.length;
    const fills = { 1: 0, 2: 0, 3: 0 };
    const phase = phaseOf(screen);
    if (phase >= 2) fills[1] = 1;
    if (phase === 3) fills[2] = 1;
    if (phase === 1) fills[1] = demo.running ? demo.progress : 1;
    if (phase === 2) fills[2] = (stepNo + (screen === 'turn' ? 0.5 : 0)) / total;
    if (phase === 3) fills[3] = screen === 'done' ? 1 : steps.filter((s) => s.done).length / total;
    document.querySelectorAll('.lesson-phase .fill').forEach((el) => {
      el.style.width = `${Math.round(fills[el.closest('.lesson-phase').dataset.phase] * 100)}%`;
    });
  }

  const counterHtml = (n, now) => `<span class="which">Deck ${n}</span> BAR <b>${Math.max(1, Math.floor(now / 4) + 1)}</b> · BEAT <b>${(((Math.floor(now + 1e-6) % 4) + 4) % 4) + 1}</b>`;

  function setBig(big) {
    const el = $('lesson-bigcount');
    if (el.textContent !== big) {
      el.textContent = big;
      el.className = `lesson-bigcount${big === 'NOW' ? ' now' : ''}`;
      void el.offsetWidth; // (restart the "pop" animation)
      el.classList.add('tick');
    }
    if (big && big !== lastCount && options.click) click(big === 'NOW');
    lastCount = big;
  }

  // ---------- Every frame while a lesson is open ----------
  function loop() {
    if (!lesson) return;
    if (screen === 'setup') renderSetup();
    if (screen === 'ready') renderReady();
    if (screen === 'turn' && stopEvents.length) tick();
    if (screen !== 'loading') renderStage();
    requestAnimationFrame(loop);
  }

  function tick() {
    // Practice: decks that start by themselves (the app does the earlier steps for you).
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
      if (result?.done) return stepMissed(result.note, result.rating, result.off);
      if (missed(step)) return stepMissed(`You missed it: ${fillStep(step).do.toLowerCase()}.`, 'miss');
      if (result?.note) feedback = result.note;
    } else if (result?.done) {
      rate(result.rating, result.off);
      finishStep(step, result);
      feedback = `${result.good ? '✓' : '△'} ${result.note}`;
    } else if (result?.attempt) {
      rate(result.rating, result.off);
      step.retried = true;
      feedback = result.note;
    } else if (result?.note) {
      feedback = result.note;
    } else if (missed(step)) {
      rate('miss');
      doForYou(step);
      finishStep(step, { good: false, rating: 'miss', note: 'Missed: the app did it for you, so you could carry on.' });
      feedback = '✗ Missed that one: the app did it for you. Keep going!';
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
    $('lesson-counter').innerHTML = counterHtml(n, now);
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
    setBig(big);
    $('lesson-do').textContent = words.do;
    $('lesson-how').textContent = words.how;
    $('lesson-feedback').textContent = feedback;
    $('lesson-feedback').className = `lesson-feedback${feedback.startsWith('✓') ? ' good' : feedback ? ' warn' : ''}`;
    // The waveform (on the practice decks, under the stage): the move's bar shaded.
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
      const p = plan.steps[lesson.steps.indexOf(step.source)];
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
  // Leaving a Playground lesson goes back to the Playground's plan.
  const leave = () => {
    const fromPlayground = lesson && lesson.mix;
    close();
    if (fromPlayground) location.href = 'playground.html#plan';
  };
  $('lesson-exit-btn').addEventListener('click', leave);
  $('lesson-again-btn').addEventListener('click', () => fullRunSetup(false));
  $('lesson-rewatch-btn').addEventListener('click', () => beginDemo('full'));
  $('lesson-back-btn').addEventListener('click', leave);

  // "Have both songs as files? Use them": read the two files onto the decks (in this browser only),
  // then the same lesson again, timed on song 1's length.
  $('lesson-own-btn').addEventListener('click', () => ($('lesson-own-pick').hidden = !$('lesson-own-pick').hidden));
  const ownReady = () => ($('lesson-own-go').disabled = !($('lesson-own-file1').files[0] && $('lesson-own-file2').files[0]));
  $('lesson-own-file1').addEventListener('change', ownReady);
  $('lesson-own-file2').addEventListener('change', ownReady);
  $('lesson-own-go').addEventListener('click', async () => {
    const mix = lesson.mix;
    $('lesson-own-go').disabled = true;
    $('lesson-own-msg').textContent = 'Reading your songs… (they stay on this computer)';
    try {
      await engine.loadFile(1, $('lesson-own-file1').files[0]);
      await engine.loadFile(2, $('lesson-own-file2').files[0]);
    } catch {
      $('lesson-own-msg').textContent = "Couldn't read one of the files. Try MP3, WAV, AAC or FLAC.";
      ownReady();
      return;
    }
    $('lesson-own-msg').textContent = '';
    const d1 = deck(1);
    await openLesson(ownLesson(mix, Math.floor(d1.beatAt(d1.duration) / 4)));
  });
  $('lesson-next-btn').addEventListener('click', () => nextOf(lesson) && openLesson(nextOf(lesson)));
  $('lesson-restart-btn').addEventListener('click', () => (mode === 'step' ? beginDemo(stepNo) : fullRunSetup(false)));
  $('lesson-info-btn').addEventListener('click', () => ($('lesson-info').hidden = !$('lesson-info').hidden));
  $('lesson-how-btn').addEventListener('click', () => ($('lesson-how').hidden = !$('lesson-how').hidden));
  // The lesson options live in Settings → Lessons.
  for (const name of ['voice', 'click', 'ghost', 'sfx']) {
    const box = $(`lesson-opt-${name}`);
    box.checked = options[name];
    box.addEventListener('change', () => {
      options[name] = box.checked;
      localStorage.setItem(OPTIONS_KEY, JSON.stringify(options));
      if (name === 'voice' && !box.checked) voice.stop();
    });
  }
  $('unlock-all').checked = unlockAll();
  $('unlock-all').addEventListener('change', () => {
    if ($('unlock-all').checked) localStorage.setItem(UNLOCK_KEY, '1');
    else localStorage.removeItem(UNLOCK_KEY);
    renderList();
  });

  renderList();
  return {
    // For the tests (and curious people): what's going on right now.
    get state() {
      return {
        screen, mode, stepNo, watching, demoStep, lesson: lesson?.id, demoRunning: demo.running, demoPaused: demo.paused,
        demoSpeed: demo.speed, caption: $('lesson-caption').textContent, clicks, combo, bestCombo, popped: popped.slice(-5),
        focus: focus.view, blocks: lesson && screen !== 'loading' ? highwayModel().blocks : [],
        steps: steps.map((s) => ({ action: s.action, done: s.done, good: s.good, note: s.note, rating: s.rating })),
      };
    },
    open: (id) => openLesson(LESSONS.find((l) => l.id === id)),
    openLesson: (l) => openLesson(l), // a lesson made elsewhere (the Playground's, see mix.js)
    practise: (i) => ready(i), // "Get ready" for step i (the tests use it to jump to a step)
    // main.js tells us about every button pressed on the FLX4 (press steps check these).
    heard(id) {
      if (screen !== 'turn' || !stopEvents.length) return;
      presses = [...presses.slice(-7), { id, beats: { 1: beatNow(1), 2: beatNow(2) } }];
    },
    setDemoSpeed: (x) => demo.setSpeed(x), // (the tests run demos faster than real time)
    caption,
  };
}
