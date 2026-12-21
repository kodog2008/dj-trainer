// lesson4.js
// Lesson 4: EQ blend. (See lesson1.js for how a lesson file works.)
//
// A longer, smoother mix than the bass swap: deck 2 comes in one EQ band at a time.
// The plan, in bars:
//   Deck 1 (Night Shift, deep house, 8A) starts at bar 81, in its drop. Its outro
//   (drums only) starts on bar 97 and the track ends after bar 112.
//   Deck 2 (Open Window, piano house, 8B: a good key match) starts on deck 1's bar 89
//   with its fader UP but HI, MID and LOW all turned fully left, so you hear almost nothing.
//   Deck 2's bars: its bar 9 = deck 1's bar 97, its bar 17 = deck 1's bar 105.
//   1. Bring in deck 2's HI (its hi-hats) slowly, before its bar 9.
//   2. Bring in deck 2's MID (its chords) slowly, before its bar 17.
//   3. On deck 2's bar 17: swap the LOWs (as in Lesson 3).
//   4. Fade deck 1 out before deck 2's bar 25 (where deck 1 ends).

export default {
  id: 'eq-blend',
  number: 4,
  title: 'EQ blend',
  goal: 'Blend the next song in slowly, one EQ knob at a time: highs, then mids, then the bass.',
  whyShort: 'A slow blend sounds smooth, like one long song.',
  what: 'Start deck 2 on a phrase with its fader up but all three EQ knobs turned down. Bring in its HI, then its MID, slowly, over a few bars each. Then swap the LOWs on the phrase and fade deck 1 out.',
  why: 'Bringing a track in one band at a time lets the two songs overlap for a long time without clashing: the crowd hears the new hi-hats first, then the chords, and the bass swap is the big moment. It\'s how a lot of house DJs mix long, smooth blends.',
  need: ['Your FLX4, connected', 'About 3 minutes'],
  card: 'm2.hi',
  decks: {
    1: { track: 'night-shift', bar: 81 },
    2: { track: 'open-window', bar: 1 },
  },
  watchStart: 'The starting position: deck 2\'s SYNC on, its fader up, but its HI, MID and LOW all turned down. Deck 1 waits at bar 81.',
  setup: [
    { sync: 2, text: 'Deck 2\'s BEAT SYNC on' },
    { control: 'm2.hi', to: 0, text: 'Deck 2\'s HI fully left' },
    { control: 'm2.mid', to: 0, text: 'Deck 2\'s MID fully left' },
    { control: 'm2.low', to: 0, text: 'Deck 2\'s LOW fully left' },
    { control: 'm2.fader', min: 0.95, text: 'Channel 2 fader all the way up' },
    { control: 'm1.low', to: 0.5, text: 'Deck 1\'s LOW in the middle' },
    { control: 'm1.fader', min: 0.95, text: 'Channel 1 fader all the way up' },
    { control: 'mx.crossfader', to: 0.5, tol: 0.1, text: 'Crossfader in the middle' },
  ],
  steps: [
    {
      action: 'play', deck: 1, control: 'd1.play',
      do: 'Press PLAY on deck 1',
      watch: 'PLAY on deck 1: the song the crowd is dancing to.',
      how: 'Press PLAY on deck 1. It starts at bar 81, in its drop.',
    },
    {
      action: 'startOnPhrase', deck: 2, with: 1, bars: [89], slack: 0.5, control: 'd2.play',
      do: 'Press PLAY on deck 2 on deck 1\'s bar {bar}',
      watch: 'Deck 1\'s bar 89 is coming, a new phrase. PLAY on deck 2 on the "1". Its EQ is all the way down, so you barely hear it.',
      how: 'Count along with deck 1. When it reaches bar {bar}, press PLAY on deck 2 right on the "1". You\'ll hardly hear it: its EQ knobs are all down.',
    },
    {
      action: 'move', goals: { 'm2.hi': 0.5 }, by: { deck: 2, bar: 9 }, smooth: true, demoBars: 4, control: 'm2.hi',
      do: 'Slowly turn deck 2\'s HI up to the middle',
      watch: 'Deck 2\'s HI comes up slowly, over 4 bars: its hi-hats join in.',
      how: 'Turn deck 2\'s HI slowly up to the middle, over about 4 bars, before deck 2\'s bar 9. You hear its hi-hats join in.',
    },
    {
      action: 'move', goals: { 'm2.mid': 0.5 }, by: { deck: 2, bar: 17 }, smooth: true, demoBars: 4, control: 'm2.mid',
      do: 'Slowly turn deck 2\'s MID up to the middle',
      watch: 'Now deck 2\'s MID, slowly: its piano chords join in.',
      how: 'Turn deck 2\'s MID slowly up to the middle, over about 4 bars, before deck 2\'s bar 17. Its piano chords join in.',
    },
    {
      action: 'move', goals: { 'm1.low': 0, 'm2.low': 0.5 }, deck: 2, bar: 17, slack: 2, short: 'SWAP', control: ['m1.low', 'm2.low'],
      do: 'On bar 17: deck 1\'s LOW down, deck 2\'s LOW up',
      watch: 'Deck 2\'s bar 17, a new phrase: swap the bass. Deck 1\'s LOW down, deck 2\'s LOW up, together.',
      how: 'On deck 2\'s bar 17, do both at once: deck 1\'s LOW fully left and deck 2\'s LOW up to the middle. One hand on each knob.',
    },
    {
      action: 'move', goals: { 'm1.fader': 0 }, tol: 0.05, by: { deck: 2, bar: 25 }, smooth: true, demoBars: 6, control: 'm1.fader',
      do: 'Slowly pull the channel 1 fader down',
      watch: 'Deck 1 fades out slowly over its outro. Deck 2 is now playing on its own.',
      how: 'Slowly pull channel 1\'s fader all the way down over a few bars, before deck 1 ends (deck 2\'s bar 25).',
    },
  ],
};
