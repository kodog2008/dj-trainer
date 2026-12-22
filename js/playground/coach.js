// coach.js: the rules of the coach over rekordbox (Milestone 4b), with no screen code (the test checks them).
//
// Rekordbox plays the music; the app can't see what rekordbox is doing. So the coach keeps its own beat clock:
//   - Hot cue A on song 1 is 8 bars before its last 32 bars (40 bars before the end).
//   - When you start deck 1 from hot cue A (PLAY, or the hot cue pad), that's bar 1 on the coach's clock.
//   - From the BPM you typed (the one rekordbox shows), the coach knows which bar and beat it is.
// It hears every button, knob and fader on the FLX4 (rekordbox does too: both can listen at once), so it can
// count each move in (4, 3, 2, 1, NOW) and check it. The clock is an estimate (your PLAY press might be a
// little early or late), so the timing is judged more loosely than in the lessons.

export const COUNT_IN_BARS = 8; // from hot cue A to the first move
export const CUE_BARS_FROM_END = 40; // hot cue A: 8 bars to count in + the last 32 bars

// A knob or fader test: `pos` holds the last position heard from the FLX4 (0 to 1), or nothing if it hasn't moved.
const up = (id) => (pos) => pos[id] !== undefined && pos[id] >= 0.9;
const down = (id) => (pos) => pos[id] !== undefined && pos[id] <= 0.05;
const middle = (id) => (pos) => pos[id] !== undefined && Math.abs(pos[id] - 0.5) <= 0.08;
const right = (id) => (pos) => pos[id] !== undefined && pos[id] >= 0.85;

// Each technique: the starting position (what to set before you start) and the moves, timed in bars on the
// coach's clock. kind: 'press' = a button on a bar's "1"; 'at' = a knob/fader move on a bar's "1";
// 'by' = a move finished before a bar (fades: take your time).
export const COACH = {
  bassSwap: {
    setup: [
      { text: "Deck 2's BEAT SYNC on" },
      { text: "Deck 2's LOW fully left", test: down('m2.low') },
      { text: 'Channel 2 fader down', test: down('m2.fader') },
      { text: 'Channel 1 fader up', test: up('m1.fader') },
    ],
    moves: [
      { kind: 'press', bar: 9, control: 'd2.play', say: 'PLAY deck 2' },
      { kind: 'by', bar: 17, say: 'Channel 2 fader up, slowly', test: up('m2.fader') },
      { kind: 'at', bar: 17, say: 'Swap the LOWs', test: (p) => p['m1.low'] !== undefined && p['m1.low'] <= 0.15 && p['m2.low'] >= 0.4 },
      { kind: 'by', bar: 25, say: 'Channel 1 fader down, slowly', test: down('m1.fader') },
    ],
  },
  filterFade: {
    setup: [
      { text: "Deck 2's BEAT SYNC on" },
      { text: "Deck 2's FILTER turned right", test: right('m2.cfx') },
      { text: 'Channel 2 fader down', test: down('m2.fader') },
      { text: 'Channel 1 fader up', test: up('m1.fader') },
    ],
    moves: [
      { kind: 'press', bar: 9, control: 'd2.play', say: 'PLAY deck 2' },
      { kind: 'by', bar: 13, say: 'Channel 2 fader up', test: up('m2.fader') },
      { kind: 'by', bar: 17, say: "Deck 2's FILTER to the middle", test: middle('m2.cfx') },
      { kind: 'by', bar: 25, say: "Deck 1's FILTER right, slowly", test: right('m1.cfx') },
      { kind: 'at', bar: 25, say: 'Channel 1 fader down', test: down('m1.fader') },
    ],
  },
  echoOut: {
    setup: [
      { text: 'Beat FX: Echo, 1 beat, channel 1' },
      { text: "Deck 2's BEAT SYNC off" },
      { text: 'Channel 1 fader up', test: up('m1.fader') },
      { text: 'Channel 2 fader up', test: up('m2.fader') },
    ],
    moves: [
      { kind: 'press', bar: 7, control: 'fx.on', say: 'Echo ON' },
      { kind: 'at', bar: 8, say: 'Channel 1 fader down, fast', test: down('m1.fader') },
      { kind: 'press', bar: 9, control: 'd2.play', say: 'PLAY deck 2' },
      { kind: 'press', bar: 13, by: true, control: 'fx.on', say: 'Echo OFF' },
    ],
  },
};

// Beats on the coach's clock: bar 1 starts on beat 0.
export const beatOf = (bar) => (bar - 1) * 4;
export const barBeat = (beat) => ({ bar: Math.floor(beat / 4) + 1, beat: (((Math.floor(beat) % 4) + 4) % 4) + 1 });

// How far off a move was (in beats; minus = early) → a rating. Looser than the lessons: the clock is a guess.
export function rate(off) {
  const a = Math.abs(off);
  if (a <= 0.75) return 'perfect';
  if (a <= 2) return 'good';
  return off < 0 ? 'early' : 'late';
}

// Where hot cue A goes on song 1: seconds from the start (if its length is known) and from the end.
export function cuePoint(bpm, lengthSec = null) {
  const fromEnd = (CUE_BARS_FROM_END * 4 * 60) / bpm;
  return { fromEnd, at: lengthSec != null && lengthSec > fromEnd ? lengthSec - fromEnd : null };
}

// One run of the coach. Feed it what the FLX4 does (press, move) and the time (tick); it says what to show.
// Times are in milliseconds (performance.now()).
export function createRun(tech, bpm) {
  const plan = COACH[tech];
  const beatMs = 60000 / bpm;
  const pos = {}; // last heard position of each knob/fader
  const results = plan.moves.map(() => null); // { rating, off } per move
  let t0 = null; // when bar 1 started (deck 1 started from hot cue A)

  const beatAt = (t) => (t - t0) / beatMs;
  const nextIndex = () => results.findIndex((r) => r === null);

  // Judges moves that can be judged now (a knob reached its goal, a deadline passed).
  function check(t) {
    if (t0 === null) return;
    const beat = beatAt(t);
    plan.moves.forEach((m, i) => {
      if (results[i]) return;
      const target = beatOf(m.bar);
      const done = m.test && m.test(pos);
      if (m.kind === 'by' && done && beat >= target - 32) results[i] = { rating: beat <= target ? 'perfect' : beat <= target + 4 ? 'good' : 'late', off: Math.max(0, beat - target) };
      else if (m.kind === 'at' && done && beat >= target - 4) results[i] = { rating: rate(beat - target), off: beat - target };
      else if (beat > target + (m.kind === 'by' ? 8 : 8)) results[i] = { rating: 'miss', off: null };
    });
  }

  return {
    get started() { return t0 !== null; },
    get done() { return t0 !== null && results.every(Boolean); },
    results,
    pos,
    beat: (t) => (t0 === null ? null : beatAt(t)),
    // A button: deck 1's PLAY or hot cue A starts the clock; then presses are judged.
    press(id, t) {
      if (t0 === null) {
        if (id === 'd1.play' || id === 'd1.pad1') t0 = t;
        return;
      }
      const beat = beatAt(t);
      const i = plan.moves.findIndex((m, k) => !results[k] && m.kind === 'press' && m.control === id && beat >= beatOf(m.bar) - (m.by ? 16 : 4));
      if (i < 0) return;
      const off = beat - beatOf(plan.moves[i].bar);
      results[i] = plan.moves[i].by ? { rating: off <= 0 ? 'perfect' : off <= 4 ? 'good' : 'late', off: Math.max(0, off) } : { rating: rate(off), off };
      check(t);
    },
    move(id, value, t) {
      pos[id] = value;
      check(t);
    },
    tick(t) { check(t); },
    // What's next: the move, and how many beats until it (negative once it's due).
    next(t) {
      const i = nextIndex();
      if (i < 0 || t0 === null) return null;
      return { index: i, move: plan.moves[i], beatsLeft: beatOf(plan.moves[i].bar) - beatAt(t) };
    },
    // (for the tests) pretend the clock started `beats` ago.
    startedBeatsAgo(beats, t) { t0 = t - beats * beatMs; },
    score() {
      const points = { perfect: 3, good: 2, early: 1, late: 1, miss: 0 };
      const got = results.reduce((n, r) => n + (r ? points[r.rating] : 0), 0);
      const pct = Math.round((got / (3 * results.length)) * 100);
      return { pct, stars: pct >= 90 ? 3 : pct >= 60 ? 2 : 1, onTime: results.filter((r) => r && (r.rating === 'perfect' || r.rating === 'good')).length };
    },
  };
}
