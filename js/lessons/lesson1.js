// lesson1.js
// Lesson 1: Prep your track with hot cues.
//
// A lesson is just data: what it's about, which practice tracks it uses, what has to be
// set up first, and a list of steps. The lesson engine (runner.js) shows it, watches what
// you do on the FLX4, and tells you how it went. To add a lesson, write a file like this.
//
// Each step says:
//   action   what to do (see runner.js for the list: setHotCue, playFrom, play,
//            startOnPhrase, move)
//   control  which control(s) pulse on the drawing
//   deck/bar when: on that deck's bar (each practice track knows its own bars exactly)
//   slack    how far off (in beats) still counts as "on time"
//   do/how   the words: a short instruction, and how to do it in plain words
//   watch    the caption for the demo ("Watch it first"), said just before the move
// The demo, the step-by-step practice and "Do it with me" are all worked out from these
// steps by plan.js, so a new lesson gets them for free.
// Bars are counted the DJ way: bar 1 is the first bar. {bar} in the text becomes the bar.

export default {
  id: 'hot-cue-prep',
  number: 1,
  title: 'Prep your track with hot cues',
  // The lesson card's big words (goal) and one short reason (whyShort). Keep them plain.
  goal: 'Mark the start of each part of a song, so you can jump straight to it.',
  whyShort: 'DJs press a pad to save a spot (a "hot cue"). The next lessons use these spots.',
  what: 'Mark bar 1 of a track with a hot cue, play from it, then mark the next two phrases (bars 17 and 33) with hot cues 2 and 3.',
  why: 'House music is built in phrases of 16 bars: something new comes in or drops out every 16 bars. DJs mark these spots before they play, so they can jump to them and start the next track at the right moment. The next lessons use these cues.',
  need: ['Your FLX4, connected', 'Deck 1\'s pads in HOT CUE mode (press HOT CUE above the pads)', 'About 3 minutes'],
  card: 'd1.pad1', // the ⓘ shows this control's card
  usesPads: [1], // check these decks' pads have been learned
  // Copper Lines: its groove (bass and chords) starts on bar 17, and a crash marks bar 33.
  decks: { 1: { track: 'copper-lines', bar: 1 } },
  clearHotCues: true,
  watchStart: 'Copper Lines is on deck 1, paused on bar 1: its very first beat.',
  setup: [
    { control: 'm1.fader', min: 0.5, text: 'Channel 1 fader up' },
    { control: 'mx.crossfader', to: 0.5, tol: 0.4, text: 'Crossfader not all the way to one side' },
    { remind: true, text: 'Pads in HOT CUE mode: press HOT CUE on deck 1 (the app can\'t see the pad mode)' },
  ],
  steps: [
    {
      action: 'setHotCue', deck: 1, pad: 1, bar: 1, control: 'd1.pad1',
      do: 'Press pad 1 to mark bar 1',
      watch: 'Pad 1, on bar 1: the start of the track is saved. The pad lights up.',
      how: 'The track is paused on bar 1, its very first beat. Press pad 1: it lights up, and a flag "1" appears on the waveform.',
    },
    {
      action: 'playFrom', deck: 1, pad: 1, control: ['d1.play', 'd1.pad1'],
      do: 'Press PLAY',
      watch: 'PLAY: the track plays from hot cue 1. Count the bars with the counter.',
      how: 'Press PLAY: the track plays from bar 1. (Pressing pad 1 again at any time jumps back here.)',
    },
    {
      action: 'setHotCue', deck: 1, pad: 2, bar: 17, control: 'd1.pad2',
      do: 'Press pad 2 on bar 17',
      watch: 'Bar 17 is coming: the bass and chords come in. Pad 2, right on the "1".',
      how: 'Count the bars with the big counter. On bar 17 a new phrase starts: the bass and chords come in. Press pad 2 right on that "1". Missed it? Press pad 1 to go back to the start, or pause and turn the jog edge to the purple bar, then press pad 2.',
    },
    {
      action: 'setHotCue', deck: 1, pad: 3, bar: 33, control: 'd1.pad3',
      do: 'Press pad 3 on bar 33',
      watch: 'Bar 33 is coming: the next phrase, with a crash cymbal. Pad 3, right on the "1".',
      how: 'Sixteen bars later, bar 33 starts the next phrase: listen for the crash cymbal. Press pad 3 on that "1". Missed it? Press pad 2 to jump back to bar 17 and try again.',
    },
  ],
};
