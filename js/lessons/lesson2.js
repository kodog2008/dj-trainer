// lesson2.js
// Lesson 2: Counting phrases. (See lesson1.js for how a lesson file works.)
//
// House music counts in 4s: 4 beats make a bar, and something new happens every 8 bars
// (a "phrase"). This lesson plays Copper Lines from the start and you tap SHIFT right on
// the "1" of each new phrase, where you hear something change:
//   bar 9   the tambourine and percussion come in
//   bar 17  the bass comes in (the groove)
//   bar 25  the lead melody comes in
//   bar 33  a crash cymbal, the next 16-bar phrase
// SHIFT does nothing by itself, so it's a safe button to tap along with.
// "press" steps are graded on the beat the button was pressed (± slack beats).

export default {
  id: 'counting-phrases',
  number: 2,
  title: 'Counting phrases',
  goal: 'Count the bars and feel where each new part of a song starts.',
  whyShort: 'Every 8 bars, something changes. Mixes sound right when changes land on these spots.',
  what: 'Play Copper Lines from bar 1 and tap SHIFT right on the "1" of bars 9, 17, 25 and 33, where a new phrase starts and you hear something new come in.',
  why: 'House music is built in blocks: 4 beats make a bar, 8 or 16 bars make a phrase, and something new comes in (or drops out) on the first beat of each phrase. DJs count along so they always know when the next phrase starts: that\'s when you start, swap or cut things in the next lessons.',
  need: ['Your FLX4, connected', 'About 2 minutes'],
  card: 'd1.shift',
  decks: { 1: { track: 'copper-lines', bar: 1 } },
  watchStart: 'Copper Lines is on deck 1, at bar 1. Count along: 1, 2, 3, 4.',
  setup: [
    { control: 'm1.fader', min: 0.5, text: 'Channel 1 fader up' },
    { control: 'mx.crossfader', to: 0.5, tol: 0.4, text: 'Crossfader not all the way to one side' },
  ],
  steps: [
    {
      action: 'play', deck: 1, control: 'd1.play',
      do: 'Press PLAY on deck 1',
      watch: 'PLAY. Count the beats with the counter: 1, 2, 3, 4, then the next bar.',
      how: 'Press PLAY on deck 1. Count along with the big counter: every 4 beats is one bar.',
    },
    {
      action: 'press', deck: 1, bar: 9, slack: 1, control: 'd1.shift', short: 'TAP',
      do: 'Tap SHIFT on bar 9',
      watch: 'Bar 9: 8 bars in, a new phrase. Listen: the tambourine comes in. Tap SHIFT on the "1".',
      how: 'Count the bars. When bar 9 starts, tap SHIFT right on its first beat. Listen: a tambourine comes in there.',
    },
    {
      action: 'press', deck: 1, bar: 17, slack: 1, control: 'd1.shift', short: 'TAP',
      do: 'Tap SHIFT on bar 17',
      watch: 'Bar 17: the bass comes in. Tap on the "1".',
      how: 'Eight bars later, on bar 17, the bass comes in. Tap SHIFT right on the "1".',
    },
    {
      action: 'press', deck: 1, bar: 25, slack: 1, control: 'd1.shift', short: 'TAP',
      do: 'Tap SHIFT on bar 25',
      watch: 'Bar 25: the melody comes in. Tap.',
      how: 'Eight more bars: on bar 25 a melody comes in. Tap SHIFT on the "1".',
    },
    {
      action: 'press', deck: 1, bar: 33, slack: 1, control: 'd1.shift', short: 'TAP',
      do: 'Tap SHIFT on bar 33',
      watch: 'Bar 33: a crash cymbal starts the next big phrase. Tap.',
      how: 'Bar 33 starts the next 16-bar phrase: listen for the crash cymbal. Tap SHIFT on the "1".',
    },
  ],
};
