// plan.js
// Works out a lesson's whole timeline from its data file, so every lesson gets
// "Watch it first", step-by-step practice and "Do it with me" without writing them by hand.
//
// The idea: every step happens at a beat of some deck ("deck 2's bar 17"). One deck is the
// lesson's main deck (its first deck). Once deck 2 is started on deck 1's bar 81, deck 1 is
// always 320 beats ahead of deck 2 (deck 2's "gap"), so any moment can also be said in the
// main deck's beats. From that, the plan knows for each step:
//   - when it happens (on its own deck, and on the main deck)
//   - where every knob and fader should be just before it (the setup, plus earlier steps)
//   - which decks are playing, and where to rewind the music to practise just that step
//   - what the demo's hands do (press a pad, slide a fader over 4 bars...)

export const beatOfBar = (bar) => (bar - 1) * 4; // bar 1 starts on beat 0

// Where a setup line or a goal wants a control: { to } exactly, { min } = up, { max } = down.
export const goalValue = (g) => g.to ?? (g.min !== undefined ? 1 : 0);

export function makePlan(lesson) {
  const decks = Object.keys(lesson.decks).map(Number);
  const main = decks[0];
  const cued = (d) => beatOfBar(lesson.decks[d].bar); // where deck d waits at the start (its own beats)

  // When each deck starts playing, and how far behind the main deck it then is.
  const gap = { [main]: 0 };
  const starts = {}; // deck -> { step: which step starts it, at: main-deck beat }
  lesson.steps.forEach((s, i) => {
    if (s.action === 'startOnPhrase' && !starts[s.deck]) {
      gap[s.deck] = beatOfBar(s.bars[0]) - cued(s.deck);
      starts[s.deck] = { step: i, at: beatOfBar(s.bars[0]) };
    } else if ((s.action === 'play' || s.action === 'playFrom') && !starts[s.deck]) {
      gap[s.deck] ??= 0;
      starts[s.deck] = { step: i, at: cued(s.deck) + gap[s.deck] };
    }
  });
  const toMain = (d, beat) => beat + (gap[d] ?? 0);

  // The starting position: from the lesson's setup check.
  const setup = {};
  const sync = [];
  for (const c of lesson.setup) {
    if (c.control) setup[c.control] = { to: c.to, min: c.min, max: c.max, tol: c.tol };
    if (c.sync) sync.push(c.sync);
  }

  const before = { ...setup }; // where the controls are before the next step (goal objects)
  const hotCues = []; // hot cues set so far: { deck, pad, beat }
  let anchor = { deck: main, beat: cued(main) }; // "the previous step happened here"
  let echoOn = false; // is Echo on by now (a "press" step turned it on)?
  const loops = []; // loops started so far: { deck, beat, beats }

  const steps = lesson.steps.map((s, i) => {
    const p = { index: i, before: { ...before }, hotCues: [...hotCues], echoOn, loops: [...loops] };
    // When it happens: on deck `clock`, at beat `at` (that deck's own beats).
    if (s.action === 'setHotCue') Object.assign(p, { clock: s.deck, at: beatOfBar(s.bar), press: `d${s.deck}.pad${s.pad}` });
    if (s.action === 'play' || s.action === 'playFrom') Object.assign(p, { clock: s.deck, at: cued(s.deck), press: `d${s.deck}.play` });
    if (s.action === 'startOnPhrase') Object.assign(p, { clock: s.with, at: beatOfBar(s.bars[0]), press: `d${s.deck}.play` });
    if (s.action === 'press') {
      // A button pressed on a bar's "1" (SHIFT to count, 4 BEAT to loop, Echo ON...), or by a deadline.
      if (s.bar) Object.assign(p, { clock: s.deck, at: beatOfBar(s.bar), press: s.control });
      else Object.assign(p, { clock: anchor.deck, at: anchor.beat + 4, press: s.control });
    }
    if (s.action === 'move') {
      if (s.bar) {
        // Timed on a bar: the hands turn in the beat before, finishing right on the "1".
        Object.assign(p, { clock: s.deck, at: beatOfBar(s.bar) });
        p.glide = [p.at - 1, p.at];
      } else {
        // "By" a deadline: start a bar after the previous step, over `demoBars` bars (4 if not given).
        Object.assign(p, { clock: anchor.deck, at: anchor.beat + 4 });
        p.glide = [p.at, p.at + 4 * (s.demoBars ?? 4)];
      }
    }
    p.main = toMain(p.clock, p.at); // the same moment, in the main deck's beats
    // Is the music playing when this step happens? Only once the main deck has been started.
    p.playing = starts[main] !== undefined && starts[main].step < i;
    // Practising this step: rewind `lead` bars before it (4 if not given), not before the start.
    p.rewind = p.playing ? Math.max(cued(main), p.main - 4 * (s.lead ?? 4)) : cued(main);

    // What this step changes, for the steps after it.
    if (s.goals) for (const [id, v] of Object.entries(s.goals)) before[id] = { to: v, tol: s.tol };
    if (s.action === 'setHotCue') hotCues.push({ deck: s.deck, pad: s.pad, beat: beatOfBar(s.bar) });
    if (s.expect === 'echoOn') echoOn = true;
    if (s.expect === 'echoOff') echoOn = false;
    if (s.expect === 'looping') loops.push({ deck: s.deck, beat: beatOfBar(s.bar), beats: 4 });
    anchor = s.action === 'startOnPhrase' ? { deck: s.deck, beat: cued(s.deck) } : { deck: p.clock, beat: p.glide ? p.glide[1] : p.at };
    return p;
  });

  // The decks when practising step i: which are playing and where (own beats), and
  // which should start by themselves later (`startAt`, a main-deck beat).
  function transport(i) {
    const R = steps[i].rewind;
    return decks.map((d) => {
      const st = starts[d];
      if (!st || st.step >= i) return { deck: d, playing: false, beat: cued(d) };
      if (st.at <= R) return { deck: d, playing: true, beat: R - gap[d] };
      return { deck: d, playing: false, beat: cued(d), startAt: st.at };
    });
  }

  return { main, decks, gap, starts, setup, sync, steps, transport, toMain, cued, final: { ...before } };
}

// ---------- The demo script ----------
// A list of things for the demo player (demo.js) to do, in order:
//   { say, clip }      show a caption (and play the recorded line `clip`, if there is one)
//   { wait }           wait this many seconds
//   { until, deck }    wait until that deck reaches this beat
//   { press }          press and let go of a button or pad
//   { glide }          move a knob/fader from one value to another between two beats
//   { set }            put knobs and faders straight to these values
//   { startAt }        start a deck by itself when the main deck reaches a beat
//   { step }           "now showing step i" (so the screen can follow along)
//   { end }            the end

const fillBar = (text, s) => (text || '').replace(/\{bar\}/g, s.action === 'startOnPhrase' ? s.bars[0] : s.bar);
export const caption = (s) => fillBar(s.watch || s.do, s);

// The demo of one step (the decks are already where they should be).
function stepScript(plan, lesson, i) {
  const s = lesson.steps[i];
  const p = plan.steps[i];
  const out = [{ step: i }];
  if (!p.playing) {
    // Paused: say what's next, wait a moment, do it.
    out.push({ say: caption(s), clip: `step-${i + 1}` }, { wait: 2 }, { press: p.press }, { wait: 1.5 });
    return out;
  }
  if (p.glide) {
    // Say it 2 bars before the hands move, then move.
    out.push({ until: p.glide[0] - 8, deck: p.clock }, { say: caption(s), clip: `step-${i + 1}` }, { until: p.glide[0], deck: p.clock });
    for (const [id, v] of Object.entries(s.goals)) {
      out.push({ glide: { id, from: goalValue(p.before[id] ?? { to: 0.5 }), to: v, deck: p.clock, b0: p.glide[0], b1: p.glide[1] } });
    }
    out.push({ until: p.glide[1], deck: p.clock });
  } else {
    out.push({ until: p.at - 8, deck: p.clock }, { say: caption(s), clip: `step-${i + 1}` }, { until: p.at, deck: p.clock }, { press: p.press });
  }
  return out;
}

// The whole lesson, from the starting position to the end.
export function fullScript(plan, lesson) {
  const out = [{ say: lesson.watchStart || 'The starting position.', clip: 'start' }, { set: plan.setup }, { wait: 2.5 }];
  lesson.steps.forEach((s, i) => out.push(...stepScript(plan, lesson, i)));
  const last = plan.steps[plan.steps.length - 1];
  out.push(last.playing ? { until: (last.glide ? last.glide[1] : last.at) + 8, deck: last.clock } : { wait: 1.5 });
  out.push({ say: 'That\'s the whole thing. Your turn!', clip: 'end' }, { wait: 1 }, { end: true });
  return out;
}

// Just step i: from 4 bars before it (the decks are rewound first), to a bar after.
export function oneStepScript(plan, lesson, i) {
  const p = plan.steps[i];
  const out = [{ set: p.before }];
  for (const t of plan.transport(i)) if (t.startAt !== undefined) out.push({ startAt: { deck: t.deck, beat: t.startAt, main: plan.main } });
  out.push(...stepScript(plan, lesson, i));
  out.push(p.playing ? { until: (p.glide ? p.glide[1] : p.at) + 4, deck: p.clock } : { wait: 0.5 });
  out.push({ end: true });
  return out;
}

// "Do it with me": where the demo's hands would have each knob/fader at this moment,
// given each deck's current beat. Returns { id: value }.
export function ghostValues(plan, lesson, beatNow) {
  const out = {};
  for (const [id, g] of Object.entries(plan.setup)) out[id] = goalValue(g);
  lesson.steps.forEach((s, i) => {
    const p = plan.steps[i];
    if (!p.glide) return;
    const b = beatNow(p.clock);
    const t = Math.max(0, Math.min(1, (b - p.glide[0]) / (p.glide[1] - p.glide[0])));
    for (const [id, v] of Object.entries(s.goals)) {
      const from = goalValue(p.before[id] ?? { to: 0.5 });
      if (t > 0) out[id] = from + (v - from) * t;
    }
  });
  return out;
}
