// lesson6.js
// Lesson 6: Loop the outro. (See lesson1.js for how a lesson file works.)
//
// The problem: deck 1's outro is only 16 bars, and it ends before you've finished mixing.
// The fix: loop a bar of its drums, so it keeps going as long as you need.
// The plan, in bars:
//   Deck 1 (Night Shift) starts at bar 89. Its outro (drums only) is bars 97 to 112, then
//   the track ends.
//   Deck 2 (Open Window) starts on deck 1's bar 97 with its LOW and fader down.
//   Deck 2's bar 13 = deck 1's bar 109; deck 2's bar 17 (where its bass comes in) would be
//   deck 1's bar 113: past deck 1's end! So:
//   1. Fader up before deck 2's bar 9.
//   2. On deck 1's bar 109, press 4 BEAT/EXIT: deck 1 now repeats that bar for ever.
//   3. Swap the LOWs on deck 2's bar 17 (deck 1 is still there, looping).
//   4. Fade deck 1 (still looping) out.
// After the loop, deck 1's bar number stops moving on, so every later step is timed on
// deck 2's bars.

export default {
  id: 'loop-outro',
  number: 6,
  title: 'Loop the outro',
  goal: 'Make the end of a song last longer by looping it, so you have time to mix.',
  whyShort: 'Some outros are too short. A loop keeps the drums going until you\'re ready.',
  what: 'Start deck 2 on a phrase and bring its fader up. On deck 1\'s bar 109, press 4 BEAT/EXIT so deck 1 repeats one bar of drums. Then swap the bass on deck 2\'s bar 17 and fade deck 1 out.',
  why: 'Without the loop, deck 1 would run out (after its bar 112) before deck 2\'s bass comes in on its bar 17. A loop on the "1" of a bar sounds seamless, because the drums just keep going in time.',
  need: ['Your FLX4, connected', 'About 3 minutes'],
  card: 'd1.loop4',
  decks: {
    1: { track: 'night-shift', bar: 89 },
    2: { track: 'open-window', bar: 1 },
  },
  watchStart: 'The starting position: deck 2\'s SYNC on, its LOW down, its fader down. Deck 1 waits at bar 89.',
  setup: [
    { sync: 2, text: 'Deck 2\'s BEAT SYNC on' },
    { control: 'm2.low', to: 0, text: 'Deck 2\'s LOW fully left' },
    { control: 'm2.fader', max: 0.05, text: 'Channel 2 fader all the way down' },
    { control: 'm1.low', to: 0.5, text: 'Deck 1\'s LOW in the middle' },
    { control: 'm1.fader', min: 0.95, text: 'Channel 1 fader all the way up' },
    { control: 'mx.crossfader', to: 0.5, tol: 0.1, text: 'Crossfader in the middle' },
  ],
  steps: [
    {
      action: 'play', deck: 1, control: 'd1.play',
      do: 'Press PLAY on deck 1',
      watch: 'PLAY on deck 1. Its outro starts on bar 97, and it ends after bar 112.',
      how: 'Press PLAY on deck 1. It starts at bar 89.',
    },
    {
      action: 'startOnPhrase', deck: 2, with: 1, bars: [97], slack: 0.5, control: 'd2.play',
      do: 'Press PLAY on deck 2 on deck 1\'s bar {bar}',
      watch: 'Deck 1\'s bar 97, its outro: PLAY on deck 2 on the "1".',
      how: 'Count along with deck 1. When it reaches bar {bar}, press PLAY on deck 2 right on the "1".',
    },
    {
      action: 'move', goals: { 'm2.fader': 1 }, tol: 0.1, by: { deck: 2, bar: 9 }, control: 'm2.fader',
      do: 'Slowly push the channel 2 fader up',
      watch: 'Channel 2\'s fader comes up: deck 2\'s drums join in.',
      how: 'Push channel 2\'s fader all the way up over a few bars, before deck 2\'s bar 9.',
    },
    {
      action: 'press', deck: 1, bar: 109, slack: 1, control: 'd1.loop4', expect: 'looping', short: 'LOOP',
      do: 'Press 4 BEAT/EXIT on deck 1\'s bar 109',
      watch: 'Deck 1\'s bar 109: 4 BEAT/EXIT on the "1". Deck 1 now repeats this bar, so it never runs out.',
      how: 'On deck 1\'s bar 109, press 4 BEAT/EXIT (deck 1\'s loop section) right on the "1". Deck 1 repeats that bar of drums until you press it again.',
    },
    {
      action: 'move', goals: { 'm1.low': 0, 'm2.low': 0.5 }, deck: 2, bar: 17, slack: 2, short: 'SWAP', control: ['m1.low', 'm2.low'],
      do: 'On bar 17: deck 1\'s LOW down, deck 2\'s LOW up',
      watch: 'Deck 2\'s bar 17: swap the bass while deck 1 loops.',
      how: 'On deck 2\'s bar 17, turn deck 1\'s LOW fully left and deck 2\'s LOW up to the middle, together.',
    },
    {
      action: 'move', goals: { 'm1.fader': 0 }, tol: 0.05, by: { deck: 2, bar: 25 }, smooth: true, demoBars: 6, control: 'm1.fader',
      do: 'Slowly pull the channel 1 fader down',
      watch: 'Deck 1\'s loop fades out slowly. Deck 2 is now playing on its own.',
      how: 'Slowly pull channel 1\'s fader all the way down over a few bars, before deck 2\'s bar 25.',
    },
  ],
};
