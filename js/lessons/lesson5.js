// lesson5.js
// Lesson 5: Filter fade. (See lesson1.js for how a lesson file works.)
//
// The FILTER knob (CFX) in the middle does nothing. Turned right it cuts the low sounds
// away (a "high-pass" filter), leaving a thin, far-away sound; fully right, only the
// highest hi-hats are left. In this mix the filters do the work instead of the EQ:
//   Deck 1 (Copper Lines, disco house, 9A) starts at bar 89, near the end of its drop.
//   Its outro is bars 97 to 112; it ends after bar 112.
//   Deck 2 (Night Shift, deep house, 8A) starts on deck 1's bar 97 with its FILTER turned
//   right (thin) and its fader down. Deck 2's bar 9 = deck 1's bar 105, bar 17 = 113.
//   1. Bring channel 2's fader up (it sounds thin, so it doesn't clash).
//   2. Slowly open deck 2's filter (back to the middle) before its bar 9: it fills out.
//   3. Slowly turn deck 1's filter fully right before deck 2's bar 17: deck 1 thins out
//      and disappears, as if it's drifting away.

export default {
  id: 'filter-fade',
  number: 5,
  title: 'Filter fade',
  goal: 'Use the FILTER knobs to fade one song away while the next one opens up.',
  whyShort: 'A filter makes a song sound thin and far away. It\'s a quick, smooth way to swap songs.',
  what: 'Start deck 2 on a phrase with its FILTER turned right (thin). Bring its fader up, slowly open its filter back to the middle, then slowly turn deck 1\'s filter all the way right so it thins out and disappears.',
  why: 'Turning the filter right removes a track\'s bass and body, so two tracks can play together without clashing. Opening one filter while closing the other is a fast, smooth transition, and it works even when the two songs don\'t quite match.',
  need: ['Your FLX4, connected', 'About 2 minutes'],
  card: 'm1.cfx',
  decks: {
    1: { track: 'copper-lines', bar: 89 },
    2: { track: 'night-shift', bar: 1 },
  },
  watchStart: 'The starting position: deck 2\'s SYNC on, its FILTER turned right (thin) and its fader down. Deck 1 waits at bar 89.',
  setup: [
    { sync: 2, text: 'Deck 2\'s BEAT SYNC on' },
    { control: 'm2.cfx', min: 0.8, text: 'Deck 2\'s FILTER turned most of the way right' },
    { control: 'm2.fader', max: 0.05, text: 'Channel 2 fader all the way down' },
    { control: 'm1.cfx', to: 0.5, text: 'Deck 1\'s FILTER in the middle' },
    { control: 'm1.fader', min: 0.95, text: 'Channel 1 fader all the way up' },
    { control: 'mx.crossfader', to: 0.5, tol: 0.1, text: 'Crossfader in the middle' },
  ],
  steps: [
    {
      action: 'play', deck: 1, control: 'd1.play',
      do: 'Press PLAY on deck 1',
      watch: 'PLAY on deck 1, near the end of its drop.',
      how: 'Press PLAY on deck 1. It starts at bar 89.',
    },
    {
      action: 'startOnPhrase', deck: 2, with: 1, bars: [97], slack: 0.5, control: 'd2.play',
      do: 'Press PLAY on deck 2 on deck 1\'s bar {bar}',
      watch: 'Deck 1\'s bar 97 is coming, a new phrase. PLAY on deck 2 on the "1".',
      how: 'Count along with deck 1. When it reaches bar {bar}, press PLAY on deck 2 right on the "1". Its fader is down, so nobody hears it yet.',
    },
    {
      action: 'move', goals: { 'm2.fader': 1 }, tol: 0.1, by: { deck: 2, bar: 5 }, demoBars: 2, control: 'm2.fader',
      do: 'Push the channel 2 fader up',
      watch: 'Channel 2\'s fader comes up. Deck 2 sounds thin: its filter is turned right.',
      how: 'Push channel 2\'s fader all the way up, before deck 2\'s bar 5. Deck 2 sounds thin and far away because its FILTER is turned right.',
    },
    {
      action: 'move', goals: { 'm2.cfx': 0.5 }, by: { deck: 2, bar: 9 }, smooth: true, demoBars: 3, control: 'm2.cfx',
      do: 'Slowly turn deck 2\'s FILTER back to the middle',
      watch: 'Deck 2\'s FILTER turns slowly back to the middle: it fills out, bass and all.',
      how: 'Turn deck 2\'s FILTER slowly back to the middle (it clicks there), over a few bars, before deck 2\'s bar 9. It fills out.',
    },
    {
      action: 'move', goals: { 'm1.cfx': 1 }, tol: 0.1, by: { deck: 2, bar: 17 }, smooth: true, demoBars: 6, control: 'm1.cfx',
      do: 'Slowly turn deck 1\'s FILTER all the way right',
      watch: 'Now deck 1\'s FILTER turns slowly right: it thins out and drifts away.',
      how: 'Turn deck 1\'s FILTER slowly all the way right, over a few bars, before deck 2\'s bar 17. Deck 1 thins out until only a whisper is left.',
    },
  ],
};
