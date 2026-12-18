// runner.js
// Runs a lesson: shows it, plays a demo, watches what you do on the FLX4, and checks it.
//
// A lesson goes through these screens:
//   intro    what you'll learn, why, what you need, and a setup check that ticks itself off
//   watch    "Watch it first": the trainer plays each spot and lights the pad that goes there
//   turn     your turn: a step list that ticks off, the current step, a countdown, feedback
//   done     results: how many you got right first time, and the one thing to fix
//
// How it checks a hot cue: the deck tells us whenever a hot cue is set, deleted or used
// (deck.onEvent). The lesson knows which bar each section starts on (the practice track's
// own grid), so it compares the beat the pad landed on with the beat it should be on.

import { LESSONS, COMING } from './index.js';
import { CARDS } from '../cards.js';

const STORAGE_KEY = 'djtrainer.lessons.v1'; // which lessons you've finished, and your best score

export function createLessons({ engine, strips, diagram, isConnected, padsLearned }) {
  const $ = (id) => document.getElementById(id);
  const progress = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  let lesson = null;
  let screen = 'closed';
  let deck = null;
  let steps = []; // the lesson's steps, plus { bar, beat, done, misses } while running
  let stopListening = null;
  let demo = null; // { timer } while "Watch it first" is playing
  let demoLog = []; // the spots the last demo played (the tests check this)
  let feedback = '';

  // ---------- Small helpers ----------
  const fill = (text, step) => (text || '').replace(/\{bar\}/g, step.bar);
  const barAndBeat = (beat) => `bar ${Math.floor(beat / 4) + 1}, beat ${(((beat % 4) + 4) % 4) + 1}`;
  const padId = (pad) => `d${lesson.deck}.pad${pad}`;
  const current = () => steps.find((s) => !s.done);
  const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));

  function show(name) {
    screen = name;
    document.body.classList.toggle('in-lesson', name !== 'closed');
    $('lesson').hidden = name === 'closed';
    for (const s of ['intro', 'watch', 'turn', 'done']) $(`lesson-${s}`).hidden = s !== name;
    render();
  }

  // Light the pad a step uses on the drawing, and draw a purple line where it goes.
  function guide(step) {
    for (let k = 1; k <= 8; k++) diagram.mark(`d${lesson.deck}.pad${k}`, 'lesson-target', step?.pad === k);
    deck.guides = step && step.type === 'hotCue' ? [{ time: deck.timeOfBeat(step.beat), label: `PAD ${step.pad} · ${step.section.toUpperCase()}` }] : [];
  }

  // ---------- The list of lessons ----------
  function renderList() {
    const list = $('lesson-list');
    list.innerHTML = '';
    for (const l of LESSONS) {
      const b = document.createElement('button');
      const done = progress[l.id]?.completed;
      b.className = `lesson-pick${done ? ' done' : ''}`;
      b.dataset.lesson = l.id;
      b.textContent = `${done ? '✓ ' : ''}${l.number}. ${l.title}`;
      b.addEventListener('click', () => open(l));
      list.appendChild(b);
    }
    for (const c of COMING) {
      const span = document.createElement('span');
      span.className = 'lesson-soon';
      span.textContent = `${c.number}. ${c.title} · soon`;
      list.appendChild(span);
    }
  }

  // ---------- Opening a lesson ----------
  async function open(l) {
    close();
    lesson = l;
    deck = engine.deck(l.deck);
    // Put the lesson's track on its deck (this also clears that deck's hot cues).
    await strips[l.deck - 1].loadPractice(l.track);
    const sections = deck.analysis.sections;
    steps = l.steps.map((s) => {
      const section = sections.find((x) => x.name === s.section);
      return { ...s, bar: section ? section.startBar + 1 : null, beat: section ? section.startBar * 4 : null, done: false, misses: [] };
    });
    $('lesson-label').textContent = `Lesson ${l.number}`;
    $('lesson-title').textContent = l.title;
    $('lesson-what').textContent = l.what;
    $('lesson-why').textContent = l.why;
    $('lesson-need').innerHTML = l.need.map((n) => `<li>${n}</li>`).join('');
    $('lesson-info-btn').textContent = `ⓘ ${CARDS[l.card].title}`;
    $('lesson-info').textContent = `${CARDS[l.card].what} ${CARDS[l.card].note || ''}`;
    $('lesson-info').hidden = true;
    show('intro');
    loop();
  }

  function close() {
    stopDemo();
    if (stopListening) stopListening();
    stopListening = null;
    if (lesson) guide(null);
    lesson = null;
    show('closed');
    renderList();
  }

  // ---------- Intro: the setup check ----------
  // Each check is worked out again many times a second, so it ticks itself off as you fix it.
  function setupChecks() {
    const m = engine.mixer;
    const ch = lesson.deck;
    return [
      { ok: isConnected(), text: 'FLX4 connected' },
      { ok: padsLearned(lesson.deck), text: `Deck ${lesson.deck}'s pads learned (if not: press Relearn pads)` },
      { ok: m.state[ch - 1].fader > 0.2, text: `Channel ${ch} fader up` },
      { ok: ch === 1 ? m.state.crossfader < 0.9 : m.state.crossfader > 0.1, text: `Crossfader not all the way to deck ${3 - ch}` },
      { ok: null, text: `Pads in HOT CUE mode: press HOT CUE on deck ${lesson.deck} (the app can't see the pad mode)` },
    ];
  }

  function renderIntro() {
    const checks = setupChecks();
    $('lesson-checks').innerHTML = checks
      .map((c) => `<li class="${c.ok === null ? 'remind' : c.ok ? 'ok' : 'todo'}">${c.ok === null ? '•' : c.ok ? '✓' : '✗'} ${c.text}</li>`)
      .join('');
    $('lesson-start-btn').disabled = !checks.every((c) => c.ok !== false);
  }

  // ---------- Watch it first ----------
  // For each hot cue step: play from 2 bars before the spot to 2 bars after it,
  // with the pad lit on the drawing and the purple line on the waveform.
  function watch() {
    show('watch');
    demo = { timer: null };
    demoLog = [];
    const spots = steps.filter((s) => s.type === 'hotCue');
    let i = 0;
    const next = () => {
      if (!demo) return;
      deck.pause();
      if (i >= spots.length) {
        stopDemo();
        show('intro');
        return;
      }
      const step = spots[i++];
      demoLog.push(step.section);
      guide(step);
      $('lesson-watch-text').textContent = `${fill(step.listen, step)} (pad ${step.pad})`;
      const from = Math.max(0, step.beat - 8); // 2 bars before
      deck.seek(deck.timeOfBeat(from));
      deck.play();
      const bars = (step.beat - from) / 4 + 2; // ...to 2 bars after
      demo.timer = setTimeout(next, ((bars * 4 * 60) / deck.effectiveBpm()) * 1000);
    };
    next();
  }

  function stopDemo() {
    if (!demo) return;
    clearTimeout(demo.timer);
    demo = null;
    if (deck?.playing) deck.pause();
    if (deck?.loaded) deck.seek(deck.bar1);
    if (lesson) guide(null);
  }

  // ---------- Your turn ----------
  function start() {
    stopDemo();
    if (stopListening) stopListening();
    // A clean start: no hot cues, paused on bar 1.
    for (let i = 0; i < 8; i++) deck.hotCues[i] = null;
    deck.pause();
    deck.seek(deck.bar1);
    deck.cuePoint = deck.bar1;
    deck._changed();
    for (const s of steps) Object.assign(s, { done: false, misses: [] });
    feedback = '';
    stopListening = deck.onEvent(onDeckEvent);
    show('turn');
    guide(current());
  }

  function onDeckEvent(event) {
    const step = current();
    if (!step) return;
    const forPad = steps.find((s) => s.type === 'hotCue' && s.pad === event.pad);

    if (event.type === 'hotCueSet') {
      if (!forPad) {
        feedback = `That's pad ${event.pad}: this lesson uses pads 1 to 5. Hold SHIFT and press pad ${event.pad} to delete it.`;
      } else if (forPad.done) {
        feedback = '';
      } else {
        const off = Math.round(deck.beatAt(event.time)) - forPad.beat; // in beats: − early, + late
        if (off === 0) {
          forPad.done = true;
          feedback = `✓ Pad ${forPad.pad} is right on bar ${forPad.bar}: the start of the ${forPad.section.toLowerCase()}.`;
        } else {
          forPad.misses.push(off);
          const n = Math.abs(off);
          const size = n >= 4 ? `${Math.round((n / 4) * 10) / 10} bar${n === 4 ? '' : 's'}` : `${n} beat${n > 1 ? 's' : ''}`;
          feedback = `Pad ${forPad.pad} landed on ${barAndBeat(forPad.beat + off)}: ${size} ${off < 0 ? 'early' : 'late'}. `
            + `Hold SHIFT and press pad ${forPad.pad} to delete it, then try again.`;
        }
      }
    } else if (event.type === 'hotCueDelete' && forPad) {
      if (forPad.done) {
        forPad.done = false;
        feedback = `Pad ${forPad.pad} deleted: set it again on bar ${forPad.bar}.`;
      } else {
        feedback = `Pad ${forPad.pad} deleted. Try again: bar ${forPad.bar}.`;
      }
    } else if (event.type === 'hotCueJump' && step.type === 'jump' && event.pad === step.pad) {
      if (event.playing) {
        step.done = true;
        feedback = '✓ Straight to the drop, on the beat.';
      } else {
        feedback = `Press PLAY first, then pad ${step.pad}. (While paused, a pad plays only while you hold it.)`;
      }
    }

    if (!current()) finish();
    else guide(current());
    render();
  }

  // A countdown to the next spot, while the track plays towards it.
  function countdown() {
    const step = current();
    if (!step || step.type !== 'hotCue' || !deck.loaded) return '';
    const here = deck.beatAt(deck.position());
    const toGo = step.beat - here;
    if (deck.playing && toGo > -0.5 && toGo <= 8.5) {
      const n = Math.ceil(toGo - 0.5);
      return n <= 0 ? `<span class="big now">NOW: pad ${step.pad}</span>` : `${step.section} in <span class="big">${n}</span>`;
    }
    const beat = Math.floor(here + 1e-6); // (exactly on a beat can come out as 255.9999...)
    return here < 0 ? '' : `You're at ${barAndBeat(beat)}. The ${step.section.toLowerCase()} starts on bar ${step.bar}.`;
  }

  // ---------- Results ----------
  function finish() {
    if (stopListening) stopListening();
    stopListening = null;
    guide(null);
    const cues = steps.filter((s) => s.type === 'hotCue');
    const firstTime = cues.filter((s) => !s.misses.length).length;
    const misses = cues.flatMap((s) => s.misses);
    const early = misses.filter((m) => m < 0).length;
    const late = misses.length - early;
    $('lesson-score').textContent = `All ${steps.length} steps done. Hot cues right first time: ${firstTime} of ${cues.length}.`;
    let fix;
    if (!misses.length) fix = 'Nothing to fix: every hot cue was right first time. Well done!';
    else if (misses.some((m) => Math.abs(m) >= 4)) fix = 'One thing to fix: some cues were a whole bar or more out. Watch the bar numbers on the waveform, and listen for the change (the bass coming in, the kick stopping).';
    else if (early >= late) fix = 'One thing to fix: you tend to press a little early. Count along with the kick, "1, 2, 3, 4", and press on the next "1", not just before it.';
    else fix = 'One thing to fix: you tend to press a little late. Count the last bar out loud, "1, 2, 3, 4", and press as you say the next "1". Or pause just before and turn the jog edge to the spot.';
    $('lesson-fix').textContent = fix;
    const best = Math.max(firstTime, progress[lesson.id]?.bestFirstTime ?? 0);
    progress[lesson.id] = { completed: true, bestFirstTime: best, of: cues.length, lastDone: new Date().toISOString() };
    save();
    show('done');
  }

  // ---------- Drawing the lesson panel ----------
  function render() {
    if (!lesson) return;
    if (screen === 'intro') renderIntro();
    if (screen === 'turn') {
      $('lesson-steps').innerHTML = steps
        .map((s) => `<li class="${s.done ? 'done' : s === current() ? 'now' : ''}">${s.done ? '✓' : s === current() ? '▶' : '○'} ${fill(s.do, s)}</li>`)
        .join('');
      const step = current();
      if (step) {
        $('lesson-do').textContent = fill(step.do, step);
        $('lesson-how').textContent = fill(step.how, step);
      }
      $('lesson-feedback').textContent = feedback;
      $('lesson-feedback').className = `lesson-feedback${feedback.startsWith('✓') ? ' good' : feedback ? ' warn' : ''}`;
    }
  }

  // Many times a second while a lesson is open: the setup checks and the countdown.
  function loop() {
    if (!lesson) return;
    if (screen === 'intro') renderIntro();
    if (screen === 'turn') $('lesson-countdown').innerHTML = countdown();
    requestAnimationFrame(loop);
  }

  // ---------- Buttons ----------
  $('lesson-watch-btn').addEventListener('click', watch);
  $('lesson-watch-stop').addEventListener('click', () => {
    stopDemo();
    show('intro');
  });
  $('lesson-start-btn').addEventListener('click', start);
  $('lesson-exit-btn').addEventListener('click', close);
  $('lesson-again-btn').addEventListener('click', start);
  $('lesson-back-btn').addEventListener('click', close);
  $('lesson-restart-btn').addEventListener('click', start);
  $('lesson-info-btn').addEventListener('click', () => ($('lesson-info').hidden = !$('lesson-info').hidden));

  renderList();
  return {
    // For the tests (and curious people): what's going on right now.
    get state() {
      return { screen, lesson: lesson?.id, steps: steps.map((s) => ({ pad: s.pad, done: s.done, misses: s.misses })), demo: demoLog, demoPlaying: Boolean(demo) };
    },
  };
}
