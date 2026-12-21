// lesson7.js
// Lesson 7: Echo out. (See lesson1.js for how a lesson file works.)
//
// A quick, dramatic way out of a song: switch Echo on, cut the fader, and the echoes ring
// on and fade while the next song drops in on the next phrase.
// The plan, in bars:
//   Deck 1 (Low Tide, tech house, 7A) starts at bar 85, in its drop.
//   Deck 2 (Night Shift, 8A) waits at ITS bar 33, the start of its groove (bass and all),
//   fader up, so it comes in at full energy.
//   1. Echo ON on deck 1's bar 95 (Echo is set to 1 beat, on channel 1).
//   2. One bar later, on bar 96, pull channel 1's fader down: only the echoes are left.
//   3. Start deck 2 on deck 1's bar 97, the next phrase.
//   4. Switch Echo off again.
// Echo is taken after the channel fader (echo.js), so the echoes carry on after the cut.

export default {
  id: 'echo-out',
  number: 7,
  title: 'Echo out',
  goal: 'Leave a song with an echo, then drop the next song in on the next phrase.',
  whyShort: 'The echo fills the gap, so a quick cut sounds planned, not sudden.',
  what: 'Turn Echo on for deck 1 on bar 95, pull its fader down on bar 96 so only the echoes are left, start deck 2 (already at its groove) on bar 97, then switch Echo off.',
  why: 'Sometimes two songs don\'t blend well (different styles, keys or tempos). An echo out lets the old song ring away while the new one starts fresh on the phrase: quick, clean and dramatic.',
  need: ['Your FLX4, connected', 'About 2 minutes'],
  card: 'fx.on',
  decks: {
    1: { track: 'low-tide', bar: 85 },
    2: { track: 'night-shift', bar: 33 },
  },
  echo: { beats: 1, channel: 1 }, // the app sets Echo to 1 beat on channel 1 (and off) at the start
  watchStart: 'The starting position: Echo set to 1 beat on channel 1, both faders up. Deck 2 waits at its bar 33, where its bass comes in.',
  setup: [
    { sync: 2, text: 'Deck 2\'s BEAT SYNC on' },
    { control: 'fx.level', min: 0.5, text: 'Beat FX LEVEL/DEPTH past halfway (the echoes last longer)' },
    { control: 'm1.fader', min: 0.95, text: 'Channel 1 fader all the way up' },
    { control: 'm2.fader', min: 0.95, text: 'Channel 2 fader all the way up' },
    { control: 'mx.crossfader', to: 0.5, tol: 0.1, text: 'Crossfader in the middle' },
    { remind: true, text: 'the Beat FX channel switch is on 1' },
  ],
  steps: [
    {
      action: 'play', deck: 1, control: 'd1.play',
      do: 'Press PLAY on deck 1',
      watch: 'PLAY on deck 1, in its drop.',
      how: 'Press PLAY on deck 1. It starts at bar 85.',
    },
    {
      action: 'press', deck: 1, bar: 95, slack: 1, control: 'fx.on', expect: 'echoOn', short: 'ECHO ON',
      do: 'Press Beat FX ON/OFF on bar 95',
      watch: 'Bar 95: Echo ON. Every beat now repeats.',
      how: 'On deck 1\'s bar 95, press ON/OFF in the BEAT FX section (top right of the mixer) right on the "1". It lights up and every beat starts to echo.',
    },
    {
      action: 'move', goals: { 'm1.fader': 0 }, tol: 0.05, deck: 1, bar: 96, slack: 2, short: 'CUT', control: 'm1.fader',
      do: 'On bar 96: pull the channel 1 fader down, fast',
      watch: 'Bar 96: channel 1\'s fader down, fast. Only the echoes are left, fading away.',
      how: 'One bar later, on bar 96, pull channel 1\'s fader all the way down in one quick move. The echoes keep ringing and fade away.',
    },
    {
      action: 'startOnPhrase', deck: 2, with: 1, bars: [97], slack: 0.5, control: 'd2.play',
      do: 'Press PLAY on deck 2 on bar {bar}',
      watch: 'Deck 1\'s bar 97, the next phrase: PLAY on deck 2. It drops straight in.',
      how: 'Keep counting deck 1 (you can still see its bars). On bar {bar}, press PLAY on deck 2 right on the "1": it comes in at full energy.',
    },
    {
      action: 'press', by: { deck: 2, bar: 37 }, control: 'fx.on', expect: 'echoOff', short: 'ECHO OFF',
      do: 'Press Beat FX ON/OFF to switch Echo off',
      watch: 'Echo OFF again, ready for next time.',
      how: 'Press ON/OFF in the BEAT FX section again, so the echo is off for the next mix. Do it within 4 bars.',
    },
  ],
};
