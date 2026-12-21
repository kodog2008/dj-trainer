// lesson3.js
// Lesson 3: Bass swap. (See lesson1.js for how a lesson file works.)
//
// The plan, in bars:
//   Deck 1 (Night Shift) starts at bar 73, near the end of its drop. Its outro (drums
//   only, no bass) starts on bar 97.
//   Deck 2 (Copper Lines) starts on deck 1's bar 81, with its LOW down. Its intro is
//   16 bars of drums, so its groove (with the bass) starts on ITS bar 17, which is deck 1's
//   bar 97. That's the moment to swap: deck 1's LOW down, deck 2's LOW up. Then deck 1
//   fades out over its outro.
// The swap is timed on deck 2's own bar 17, so it's right even if deck 2 started on bar 89.

export default {
  id: 'bass-swap',
  number: 3,
  title: 'Bass swap',
  goal: 'Mix into the next song by swapping the bass on the "1" of a new phrase.',
  whyShort: 'Two bass lines at once sound muddy. Swapping them in one move keeps it clean.',
  what: 'Mix from one track into another by swapping their bass: start deck 2 on a phrase with its LOW turned down, bring its fader up, then on the next phrase change turn deck 1\'s LOW down and deck 2\'s LOW up at the same moment. Then fade deck 1 out.',
  why: 'Two bass lines playing at once sound muddy and messy. Swapping them in one move, on a phrase change, keeps the low end clean, and it\'s the most common way house DJs mix.',
  need: ['Your FLX4, connected', 'Both decks: the lesson loads a practice track on each', 'About 3 minutes'],
  card: 'm2.low',
  decks: {
    1: { track: 'night-shift', bar: 73 },
    2: { track: 'copper-lines', bar: 1 },
  },
  watchStart: 'The starting position: deck 2\'s SYNC on, its LOW down, its fader down. Deck 1 waits at bar 73.',
  setup: [
    { sync: 2, text: 'Deck 2\'s BEAT SYNC on (it plays at deck 1\'s speed, in time)' },
    { control: 'm2.low', to: 0, text: 'Deck 2\'s LOW turned fully left (its bass is off)' },
    { control: 'm2.fader', max: 0.05, text: 'Channel 2 fader all the way down' },
    { control: 'm1.low', to: 0.5, text: 'Deck 1\'s LOW in the middle' },
    { control: 'm1.fader', min: 0.95, text: 'Channel 1 fader all the way up' },
    { control: 'mx.crossfader', to: 0.5, tol: 0.1, text: 'Crossfader in the middle' },
  ],
  steps: [
    {
      action: 'play', deck: 1, control: 'd1.play',
      do: 'Press PLAY on deck 1',
      watch: 'PLAY on deck 1: this is the track the crowd is dancing to.',
      how: 'Press PLAY on deck 1. It starts at bar 73, near the end of its drop. This is the track the crowd is dancing to.',
    },
    {
      action: 'startOnPhrase', deck: 2, with: 1, bars: [81, 89], slack: 0.5, control: 'd2.play',
      do: 'Press PLAY on deck 2 on deck 1\'s bar {bar}',
      watch: 'Deck 1\'s bar 81 is coming, a new phrase. PLAY on deck 2, right on the "1". Its fader is down, so nobody hears it yet.',
      how: 'Watch the counter and count along with deck 1: "1, 2, 3, 4". When deck 1 reaches bar {bar}, a new phrase, press PLAY on deck 2 right on the "1". You won\'t hear it yet: its fader is down.',
    },
    {
      action: 'move', goals: { 'm2.fader': 1 }, tol: 0.1, by: { deck: 2, bar: 17 }, control: 'm2.fader',
      do: 'Slowly push the channel 2 fader up',
      watch: 'Channel 2\'s fader comes up slowly, over 4 bars: deck 2\'s drums join in, but not its bass.',
      how: 'Slowly push channel 2\'s fader all the way up, over a few bars. You hear deck 2\'s drums join in, but not its bass, because its LOW is down. Get it up before deck 2\'s bar 17.',
    },
    {
      action: 'move', goals: { 'm1.low': 0, 'm2.low': 0.5 }, deck: 2, bar: 17, slack: 2, short: 'SWAP', control: ['m1.low', 'm2.low'],
      do: 'On bar 17: deck 1\'s LOW down, deck 2\'s LOW up',
      watch: 'Deck 2\'s bar 17 is coming, where its bass comes in. On the "1": deck 1\'s LOW down, deck 2\'s LOW up, together.',
      how: 'On the next phrase change (deck 2\'s bar 17, where its bass comes in), do both at once: turn deck 1\'s LOW fully left and deck 2\'s LOW up to the middle. Use one hand on each knob.',
    },
    {
      action: 'move', goals: { 'm1.fader': 0 }, tol: 0.05, by: { deck: 1, bar: 113 }, smooth: true, demoBars: 8, control: 'm1.fader',
      do: 'Slowly pull the channel 1 fader down',
      watch: 'Deck 1 fades out slowly over 8 bars of its outro. Deck 2 is now the track playing.',
      how: 'Deck 1 is on its outro now (drums only). Slowly pull channel 1\'s fader all the way down over a few bars, before deck 1 ends. Deck 2 is now the track playing.',
    },
  ],
};
