// cards.js
// A card for every one of the FLX4's 77 controls, written for total beginners:
// what it's called, what it does in plain words, why DJs use it, and one "Try it"
// using the practice decks. The controller tour shows them, and lessons link to them.
//
// Deck 1 and deck 2 have the same controls, so their cards are written once with
// {deck} (this deck's number) and {other} (the other deck's number) in the text,
// and filled in for each deck. The mixer's two channels work the same way with {ch}.
//
// Each card has:
//   title   what it's called
//   what    what it does (in the trainer)
//   why     why DJs use it
//   tryIt   one thing to try right now
//   works   true = it does something in the trainer. false = it's on the FLX4 but the
//           trainer doesn't use it yet, and the card says so.
//   note    (optional) anything else worth knowing

import { CONTROLS } from './controls.js';

// ---------- Deck controls (written once, used for deck 1 and deck 2) ----------
const DECK = {
  play: {
    title: 'PLAY / PAUSE',
    what: 'Starts and stops the track on deck {deck}.',
    why: 'You start the next track with it, right on the "1" of a bar, so it lands in time with the music that\'s already playing.',
    tryIt: 'Press it: deck {deck}\'s practice track starts. Press it again to pause.',
    works: true,
  },
  cue: {
    title: 'CUE',
    what: 'Your "starting line". While paused, CUE saves where you are as the cue point. Hold CUE to listen from there; let go and it jumps back. While playing, CUE jumps back to the cue point and stops.',
    why: 'DJs park the next track on its first beat with CUE, so it\'s ready to start exactly on time.',
    tryIt: 'Play deck {deck} for a few seconds, then press CUE: it jumps back to the start. Now hold CUE: it plays while you hold it.',
    works: true,
  },
  sync: {
    title: 'BEAT SYNC',
    what: 'Makes deck {deck} play at the same speed as deck {other} and lines up their beats. It lights up while it\'s on. Moving deck {deck}\'s own tempo slider turns it off.',
    why: 'Matching two tracks\' speeds by ear ("beatmatching") takes a lot of practice. SYNC does it for you, so you can learn timing and the EQs first. The lessons start with SYNC on.',
    tryIt: 'Play both decks: the kicks drift apart, because the tracks have different speeds. Press SYNC on deck {deck}: now the kicks hit together.',
    works: true,
  },
  tempo: {
    title: 'TEMPO slider',
    what: 'Speeds deck {deck}\'s track up or slows it down, up to 10% either way. Towards you (+) is faster. The middle is the track\'s own speed.',
    why: 'To match two tracks\' speeds by hand, without SYNC.',
    tryIt: 'Play deck {deck} and move the slider slowly: watch the BPM number change and hear the track speed up. Then put it back in the middle.',
    works: true,
  },
  jog: {
    title: 'Jog wheel',
    what: 'Touch the TOP and the track stops under your hand like a record: turn it to scratch, and let go to play on. Turn the outer EDGE while playing to speed up or slow down for a moment, or while paused to move through the track.',
    why: 'Nudging the edge fixes small drifts when you match speeds by hand. Turning it while paused finds the exact spot for a cue.',
    tryIt: 'Play deck {deck}, then turn the edge a little: it speeds up for a moment. Then rest your hand on top and rock it back and forth.',
    works: true,
  },
  shift: {
    title: 'SHIFT',
    what: 'Hold it to give other buttons a second job. In the trainer, SHIFT + a pad deletes that pad\'s hot cue.',
    why: 'The FLX4 is small, so many buttons do two things.',
    tryIt: 'Press pad 1 on deck {deck} to save a hot cue (it lights up), then hold SHIFT and press pad 1: it\'s deleted.',
    works: true,
  },
  loopIn: {
    title: 'Loop IN',
    what: 'Marks where a loop will start (snapped to the nearest beat). Then press OUT to start looping.',
    why: 'Loops let a part of a track repeat, giving you more time to mix the next track in.',
    tryIt: 'Play deck {deck}. Press IN on the "1" of a bar, then press OUT one bar later.',
    works: true,
  },
  loopOut: {
    title: 'Loop OUT',
    what: 'After IN, marks where the loop ends, and the track starts looping between the two (shaded yellow on the waveform). Press 4 BEAT/EXIT to leave the loop.',
    why: 'A loop of a few bars of drums is a safe place to wait while you bring the next track in.',
    tryIt: 'Press IN, count "1, 2, 3, 4", and press OUT on the next "1": that bar repeats. Press 4 BEAT/EXIT to carry on.',
    works: true,
  },
  loop4: {
    title: '4 BEAT / EXIT',
    what: 'Starts a 4-beat (one bar) loop from the beat you\'re on. Press it again to leave the loop.',
    why: 'The quickest loop there is: when a track is about to end, loop its last bar while the next track comes in.',
    tryIt: 'Play deck {deck} and press it: one bar repeats and "LOOP 4" appears. Press it again to carry on.',
    works: true,
  },
  callLeft: {
    title: 'CUE/LOOP CALL ◀',
    what: 'During a loop, halves it: 4 beats become 2, then 1, then 1/2, down to 1/8 of a beat.',
    why: 'A loop getting shorter and shorter sounds like a drum roll: it builds tension before a drop.',
    tryIt: 'Start a 4-beat loop on deck {deck}, then press ◀ three times and listen to it speed up.',
    works: true,
  },
  callRight: {
    title: 'CUE/LOOP CALL ▶',
    what: 'During a loop, doubles it: 4 beats become 8, then 16, up to 64 beats.',
    why: 'To make a loop longer again after halving it, or to loop a whole phrase.',
    tryIt: 'Start a 4-beat loop on deck {deck}, press ◀ twice, then ▶ twice to get back to 4 beats.',
    works: true,
  },
  modeHotCue: {
    title: 'HOT CUE (pad mode)',
    what: 'Turns deck {deck}\'s 8 pads into hot cues: the pad mode the trainer uses. Each deck has its own pad mode.',
    why: 'Hot cues are the pad mode DJs use most: bookmarks in a track you can jump to.',
    tryIt: 'Press HOT CUE on deck {deck}, then press pad 1: it lights up.',
    note: 'If a pad does nothing, press Relearn pads (under the decks).',
    works: true,
  },
  modePadFx: {
    title: 'PAD FX1 (pad mode)',
    what: 'In rekordbox, turns the pads into quick effects you hold down.',
    why: 'Short bursts of effect for fun moments, once the basics are solid.',
    tryIt: 'Nothing to try here yet: keep deck {deck}\'s pads in HOT CUE mode.',
    works: false,
  },
  modeBeatJump: {
    title: 'BEAT JUMP (pad mode)',
    what: 'In rekordbox, turns the pads into jumps forwards or backwards by a set number of beats.',
    why: 'To skip a part of a track while staying on the beat.',
    tryIt: 'Nothing to try here yet: keep deck {deck}\'s pads in HOT CUE mode.',
    works: false,
  },
  modeSampler: {
    title: 'SAMPLER (pad mode)',
    what: 'In rekordbox, turns the pads into short sounds you can play over the mix (horns, sirens, vocals).',
    why: 'To add your own sounds on top of the music.',
    tryIt: 'Nothing to try here yet: keep deck {deck}\'s pads in HOT CUE mode.',
    works: false,
  },
};

// The 8 pads work the same way; each gets a line about what DJs often put there
// (pads 1 to 5 match Lesson 1, which puts one on each part of the track).
const PAD_BASE = {
  what: 'A hot cue: a bookmark in the track. Press it when it\'s empty to save the spot you\'re at (it lights up, with a flag on the waveform). Press it again to jump back there, staying on the beat. SHIFT + pad deletes it.',
  note: 'The pads only act as hot cues in HOT CUE mode (the button above them).',
  works: true,
};
const PAD_USE = [
  ['Pad 1', 'DJs often put pad 1 on bar 1, the very first beat, so they can always get back to the start.', 'Pause deck {deck} at the start and press pad 1. Play for a while, then press pad 1 again: you\'re back at the start.'],
  ['Pad 2', 'Pad 2 often marks where the groove starts: where the bass and chords come in.', 'Play deck {deck} until the bass comes in, press pad 2 on that beat, then use pads 1 and 2 to jump between the intro and the groove.'],
  ['Pad 3', 'Pad 3 often marks the breakdown: where the kick drum stops.', 'Find where deck {deck}\'s kick stops (the dip on the waveform) and press pad 3 there.'],
  ['Pad 4', 'Pad 4 often marks the drop: where everything comes back in.', 'Press pad 4 on deck {deck}\'s drop (where the waveform gets big again after the dip), then jump to it while the track plays.'],
  ['Pad 5', 'Pad 5 often marks the outro: drums only again, the place to mix the next track in.', 'Set pad 5 near the end of deck {deck}\'s track where the bass stops, and jump there.'],
  ['Pad 6', 'A spare: DJs use it for a favourite moment, like a vocal or a big fill.', 'Save a moment you like on deck {deck} with pad 6, then jump back to it.'],
  ['Pad 7', 'A spare: handy for a second drop or a part you want to repeat.', 'Save any spot on deck {deck} with pad 7, then delete it with SHIFT + pad 7.'],
  ['Pad 8', 'A spare: some DJs keep the last pad for the very end of the track.', 'Save a spot on deck {deck} with pad 8, jump to it, then delete it with SHIFT + pad 8.'],
];
PAD_USE.forEach(([title, why, tryIt], i) => (DECK[`pad${i + 1}`] = { ...PAD_BASE, title, why, tryIt }));

// ---------- Mixer channels (written once, used for channel 1 and channel 2) ----------
const CHANNEL = {
  trim: {
    title: 'TRIM',
    what: 'Channel {ch}\'s starting volume, before everything else. The middle leaves it unchanged; left is quieter, right is louder.',
    why: 'Tracks are made at different volumes. TRIM makes them equally loud, so switching from one to the other isn\'t a jump in volume.',
    tryIt: 'Play deck {ch} and turn TRIM left and right, then back to the middle.',
    works: true,
  },
  hi: {
    title: 'HI (high EQ)',
    what: 'Turns channel {ch}\'s highs up or down: hi-hats, claps and cymbals. Fully left takes them away.',
    why: 'Two sets of hi-hats at once sound busy. Turning down the highs of the track coming in keeps the mix clean.',
    tryIt: 'Play deck {ch} until the groove and turn HI fully left: the hats and claps disappear. Then back to the middle.',
    works: true,
  },
  mid: {
    title: 'MID (middle EQ)',
    what: 'Turns channel {ch}\'s middle up or down: chords, melodies and vocals.',
    why: 'Two melodies at once can clash. Turning down the MID on one track makes room for the other.',
    tryIt: 'Play deck {ch} until the groove and turn MID fully left: the chords move far into the background.',
    works: true,
  },
  low: {
    title: 'LOW (low EQ)',
    what: 'Turns channel {ch}\'s lows up or down: the kick drum and the bass line.',
    why: 'Two bass lines at once sound muddy. DJs bring the next track in with its LOW down, then swap: one LOW down, the other up. That\'s the "bass swap", Lesson 3.',
    tryIt: 'Play deck {ch} until the groove and turn LOW fully left: the kick and bass disappear.',
    works: true,
  },
  cfx: {
    title: 'CFX (filter)',
    what: 'A filter. The middle is off. Turning left makes channel {ch} muffled, like music from the next room. Turning right makes it thin, with no bass.',
    why: 'Sweeping the filter builds energy before a drop, or fades a track out smoothly.',
    tryIt: 'Play deck {ch} and turn CFX slowly all the way left, back to the middle, then all the way right.',
    works: true,
  },
  fader: {
    title: 'Channel fader',
    what: 'Channel {ch}\'s volume. Up is loud, down is silent.',
    why: 'The main tool for bringing a track in and taking one out.',
    tryIt: 'Play deck {ch}, pull its fader down slowly, then push it back up.',
    works: true,
  },
  headCue: {
    title: 'Headphone CUE',
    what: 'Sends channel {ch} to your headphones, so you can hear the next track before anyone else does.',
    why: 'In a club, the crowd only hears the mix; you get the next track ready in your headphones.',
    tryIt: 'Nothing to try here yet.',
    note: 'Not in the trainer yet: everything plays through one output.',
    works: false,
  },
};

// ---------- The rest of the mixer, and Beat FX (one of each) ----------
const SINGLE = {
  'mx.crossfader': {
    title: 'Crossfader',
    what: 'Slides between the two channels: fully left plays only channel 1, fully right only channel 2, and the middle plays both.',
    why: 'Some DJs mix with it. Many house DJs leave it in the middle and use the channel faders instead.',
    tryIt: 'Play both decks, then slide the crossfader slowly from left to right.',
    works: true,
  },
  'mx.load1': {
    title: 'LOAD 1',
    what: 'In rekordbox, puts the track you picked with BROWSE on deck 1.',
    why: 'Loading the next track without touching the laptop.',
    tryIt: 'In the trainer, use the menu above deck 1 to pick a practice track instead.',
    works: false,
  },
  'mx.load2': {
    title: 'LOAD 2',
    what: 'In rekordbox, puts the track you picked with BROWSE on deck 2.',
    why: 'Loading the next track without touching the laptop.',
    tryIt: 'In the trainer, use the menu above deck 2 to pick a practice track instead.',
    works: false,
  },
  'mx.browse': {
    title: 'BROWSE knob',
    what: 'In rekordbox, turning it scrolls through your music and pressing it opens a folder.',
    why: 'Picking the next track without touching the laptop.',
    tryIt: 'In the trainer, pick tracks with the menu on each deck.',
    works: false,
  },
  'mx.hpMix': {
    title: 'Headphones MIX',
    what: 'Blends what you hear in your headphones: turn left for the track you\'ve cued, right for the main mix.',
    why: 'Hearing both at once lets you check the next track against what\'s playing.',
    tryIt: 'Nothing to try here yet.',
    note: 'The trainer doesn\'t use headphones yet.',
    works: false,
  },
  'mx.hpLevel': {
    title: 'Headphones LEVEL',
    what: 'The volume in your headphones.',
    why: 'Keep it comfortable: loud headphones damage hearing over time.',
    tryIt: 'Nothing to try here yet.',
    note: 'The trainer doesn\'t use headphones yet.',
    works: false,
  },
  'mx.micLevel': {
    title: 'MIC LEVEL',
    what: 'The volume of a microphone plugged into the FLX4.',
    why: 'For talking to the crowd.',
    tryIt: 'Nothing to try here: the trainer doesn\'t use the microphone.',
    works: false,
  },
  'mx.masterLevel': {
    title: 'MASTER level',
    what: 'The overall volume coming out of the FLX4 itself.',
    why: 'Keeps the main output at a safe level for the speakers.',
    tryIt: 'If "Sound to" is set to the FLX4, this changes the volume. Otherwise it does nothing.',
    works: false,
  },
  'mx.masterCue': {
    title: 'Master CUE',
    what: 'Puts the main mix in your headphones.',
    why: 'To hear exactly what the crowd hears.',
    tryIt: 'Nothing to try here yet.',
    note: 'Not in the trainer yet.',
    works: false,
  },
  'mx.smartCfx': {
    title: 'SMART CFX',
    what: 'A rekordbox feature that puts several effects on the CFX knob at once.',
    why: 'Big build-ups with one knob.',
    tryIt: 'Nothing to try here: in the trainer, CFX is a plain filter.',
    works: false,
  },
  'mx.smartFader': {
    title: 'SMART FADER',
    what: 'A rekordbox feature that does part of a mix for you (volume, tempo and EQ) when you move a fader.',
    why: 'Quick, easy mixes.',
    tryIt: 'Nothing to try here: the trainer leaves it out so you learn each part yourself.',
    works: false,
  },
  'fx.on': {
    title: 'BEAT FX ON/OFF',
    what: 'Turns the effect (Echo) on and off. It lights up while it\'s on. When you turn Echo off, the echoes already playing fade away by themselves.',
    why: 'The "echo out": turn Echo on, pull the fader down, and the track fades away in echoes. That\'s Lesson 7.',
    tryIt: 'Play deck 1, press ON/OFF, and clap along to the echoes. Then pull channel 1\'s fader down and listen to them fade.',
    works: true,
  },
  'fx.level': {
    title: 'LEVEL/DEPTH',
    what: 'How strong the effect is. For Echo: how loud the echoes are and how long they keep repeating.',
    why: 'A little Echo adds space; a lot takes over the track.',
    tryIt: 'With Echo on and deck 1 playing, turn LEVEL/DEPTH slowly from left to right.',
    works: true,
  },
  'fx.beatLeft': {
    title: 'BEAT ◀',
    what: 'Makes the effect shorter: the echoes come closer together (2 beats → 1 → 3/4 → 1/2 → 1/4). The length shows on the Beat FX line under the decks.',
    why: 'Short echoes add a rhythm on top of the beat.',
    tryIt: 'With Echo on, press BEAT ◀ a few times and listen to the echoes speed up.',
    works: true,
  },
  'fx.beatRight': {
    title: 'BEAT ▶',
    what: 'Makes the effect longer: the echoes come further apart (1 beat → 2 → 4).',
    why: 'Long echoes (1 or 2 beats) are what DJs use for an "echo out".',
    tryIt: 'With Echo on, press BEAT ▶ and listen to the echoes slow down.',
    works: true,
  },
  'fx.select': {
    title: 'FX SELECT',
    what: 'Chooses the effect. The trainer has Echo so far; more effects come later.',
    why: 'Different effects suit different moments.',
    tryIt: 'Press it: the Beat FX line under the decks says which effects there are.',
    works: true,
  },
  'fx.channel': {
    title: 'BEAT FX channel switch',
    what: 'Chooses which channel the effect is on: 1, 2, or both (1&2).',
    why: 'Usually you put the effect on the track that\'s leaving, not the one coming in.',
    tryIt: 'Move it through each position and watch the Beat FX line under the decks change.',
    works: true,
  },
};

// ---------- Put them together: one card per control ----------
const fill = (text, values) => text && text.replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all);
const fillCard = (card, values) => Object.fromEntries(Object.entries(card).map(([k, v]) => [k, typeof v === 'string' ? fill(v, values) : v]));

function makeCard(id) {
  const [part, name] = id.split('.');
  if (part === 'd1' || part === 'd2') {
    const deck = Number(part[1]);
    return DECK[name] && fillCard(DECK[name], { deck, other: 3 - deck });
  }
  if (part === 'm1' || part === 'm2') {
    const ch = Number(part[1]);
    return CHANNEL[name] && fillCard(CHANNEL[name], { ch, other: 3 - ch });
  }
  return SINGLE[id];
}

// CARDS["d1.play"], CARDS["m2.low"], CARDS["fx.on"]... one for every control.
export const CARDS = Object.fromEntries(CONTROLS.map((c) => [c.id, makeCard(c.id)]));
