// lesson1.js
// Lesson 1: Prep your track with hot cues.
// A lesson is just data: what it's about, which track it uses, and a list of steps.
// The lesson runner (runner.js) shows it, watches what you do on the FLX4, and checks it.
//
// Step types:
//   hotCue  set hot cue `pad` exactly on the first beat of `section` (Intro, Groove...)
//   jump    press hot cue `pad` while the track is playing, to jump there
//
// In the text, {bar} is replaced with the bar number where that step's section starts.

export default {
  id: 'hot-cue-prep',
  number: 1,
  title: 'Prep your track with hot cues',
  what: 'Mark where each part of a track starts with a hot cue: the intro, the groove, the breakdown, the drop and the outro, on pads 1 to 5. Then use them to jump around.',
  why: 'House tracks change every 8, 16 or 32 bars, and each change is where something can happen in a mix. DJs mark these spots before they play, so they know when to bring the next track in and can jump straight there. The next lessons use these cues.',
  need: ['Your FLX4, connected', 'The pads on deck 1 in HOT CUE mode (press HOT CUE above the pads)', 'About 5 minutes'],
  track: 'night-shift', // the practice track this lesson uses (Night Shift, deep house)
  deck: 1,
  card: 'd1.pad1', // the controller card to show with the ⓘ
  steps: [
    {
      type: 'hotCue', pad: 1, section: 'Intro',
      do: 'Set hot cue 1 on bar 1',
      how: 'The track is paused on bar 1, its very first beat. Press pad 1.',
      listen: 'Bar 1: the intro starts with just drums. This is where you start the track when you mix it in.',
    },
    {
      type: 'hotCue', pad: 2, section: 'Groove',
      do: 'Set hot cue 2 where the groove starts (bar {bar})',
      how: 'Press PLAY and listen: after the drums-only intro, the bass and chords come in on bar {bar}. Press pad 2 right on that "1". Or pause just before it, turn the jog edge to the purple line, and press pad 2.',
      listen: 'Bar {bar}: the groove. The bass and chords come in.',
    },
    {
      type: 'hotCue', pad: 3, section: 'Breakdown',
      do: 'Set hot cue 3 where the breakdown starts (bar {bar})',
      how: 'Keep listening: on bar {bar} the kick drum stops and the music opens up. Press pad 3 on that "1".',
      listen: 'Bar {bar}: the breakdown. The kick stops.',
    },
    {
      type: 'hotCue', pad: 4, section: 'Drop',
      do: 'Set hot cue 4 on the drop (bar {bar})',
      how: 'The breakdown builds up (listen for the rising noise), then the kick comes back on bar {bar}: the drop. Press pad 4 on that "1".',
      listen: 'Bar {bar}: the drop. The kick comes back, everything plays.',
    },
    {
      type: 'hotCue', pad: 5, section: 'Outro',
      do: 'Set hot cue 5 where the outro starts (bar {bar})',
      how: 'On bar {bar} the bass and chords stop and it\'s drums only again: the outro. This is where you bring in the next track. Press pad 5 on that "1".',
      listen: 'Bar {bar}: the outro. Drums only again: time to mix in the next track.',
    },
    {
      type: 'jump', pad: 4,
      do: 'Jump to the drop',
      how: 'While the track plays, press pad 4: it jumps straight to the drop and stays on the beat. (Use the other pads too, if you like.)',
    },
  ],
};
