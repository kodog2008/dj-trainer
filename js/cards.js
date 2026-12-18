// cards.js
// The controller tour's cards: for each control, what it does, why DJs use it, and a
// "Try it" line. The same card covers a control on both decks (deck 1's PLAY and
// deck 2's PLAY share one), and groups of controls share one card (the 8 pads).
// Lessons will reuse these cards (an ⓘ on each step).
//
// Each card has:
//   title   what it's called
//   what    what it does in the trainer
//   why     why DJs use it
//   tryIt   something to try right now
//   core    true = it works in the trainer and counts towards the tour.
//           false = it's on the FLX4 but the trainer doesn't use it (yet); the card says so.
//   note    (optional) anything else worth knowing

export const CARDS = {
  // ---------- Decks ----------
  play: {
    title: 'PLAY / PAUSE',
    what: 'Starts and stops the track on this deck.',
    why: 'You start the next track with it, right on the first beat of a phrase, so it lands in time with the music that is playing.',
    tryIt: 'Press it to start this deck, and again to stop it.',
    core: true,
  },
  cue: {
    title: 'CUE',
    what: 'While paused, CUE saves the spot you are at (snapped to the nearest beat) as the cue point. Hold CUE to listen from there, let go and it jumps back. While playing, CUE jumps back to the cue point and stops.',
    why: 'DJs park the next track on its first beat with CUE, so it is ready to start exactly on time.',
    tryIt: 'Pause the deck, turn the jog edge to a beat, and tap CUE. Then hold CUE to hear it, and let go.',
    core: true,
  },
  sync: {
    title: 'BEAT SYNC',
    what: 'Matches this deck\'s tempo to the other deck and lines up the beats. It lights up while it\'s on, and it follows the other deck\'s tempo slider. Moving this deck\'s own tempo slider turns it off.',
    why: 'Matching speeds by ear ("beatmatching") takes a lot of practice. SYNC does it for you, so you can focus on timing and the EQs. The lessons start with SYNC on.',
    tryIt: 'Play both decks, then press SYNC on deck 2: the kicks of both tracks should hit together.',
    core: true,
  },
  tempo: {
    title: 'TEMPO slider',
    what: 'Speeds the track up or slows it down, up to 10% either way. Towards you (+) is faster. The BPM next to the deck changes as you move it. The middle is the track\'s own speed.',
    why: 'To match two tracks\' speeds by hand, without SYNC.',
    tryIt: 'While a track plays, move it slowly and watch the BPM. Then put it back in the middle.',
    core: true,
  },
  jog: {
    title: 'Jog wheel',
    what: 'Touch the TOP and the track stops under your hand like a record: turn it to scratch forwards and backwards, and let go to play on. Turn the outer EDGE while playing to nudge the speed for a moment, or while paused to move through the track.',
    why: 'Nudging fixes small drifts when you beatmatch by hand. Moving through a paused track finds the exact spot for a cue.',
    tryIt: 'While playing, turn the edge a little and hear it speed up. Then touch the top and rock it back and forth.',
    core: true,
  },
  shift: {
    title: 'SHIFT',
    what: 'Hold it to give other buttons a second job. In the trainer, SHIFT + a pad deletes that pad\'s hot cue.',
    why: 'The FLX4 is small, so many buttons do two things.',
    tryIt: 'Save a hot cue on pad 1, then hold SHIFT and press pad 1: the green flag disappears.',
    core: true,
  },
  loopInOut: {
    title: 'Loop IN and OUT',
    what: 'IN marks where a loop starts, OUT marks where it ends and starts looping. Both snap to the beat. Press 4 BEAT/EXIT to leave the loop.',
    why: 'Looping a drum part gives you more time to bring in the next track, or to keep a part you like going.',
    tryIt: 'Press IN on the "1" of a bar, wait one bar, and press OUT. It loops (shaded yellow on the waveform).',
    core: true,
  },
  loop4: {
    title: '4 BEAT / EXIT',
    what: 'Starts a 4-beat loop from the current beat. Press it again to leave the loop.',
    why: 'The quickest loop there is: stretch the end of a track while the next one comes in.',
    tryIt: 'While playing, press it: "LOOP 4" appears. Press it again to carry on.',
    core: true,
  },
  call: {
    title: 'CUE/LOOP CALL ◀ ▶',
    what: 'In the trainer: during a loop, ◀ halves it and ▶ doubles it (from 1/8 of a beat up to 64 beats).',
    why: 'Making a loop shorter and shorter (4 beats, 2, 1, 1/2) builds tension before a drop.',
    tryIt: 'Start a 4-beat loop, then press ◀ a few times and ▶ to go back.',
    core: true,
  },
  pads: {
    title: 'Pads (HOT CUE mode)',
    what: 'Eight hot cues per deck. Press an empty pad to save the spot (snapped to the beat). Press it again to jump there, staying on the beat. While paused, hold it to listen. SHIFT + pad deletes it. Saved pads light up green, with a numbered flag on the waveform.',
    why: 'DJs mark bar 1, the breakdown and the drop, to jump straight to them or to start the next track at the right place.',
    tryIt: 'At the start of a track, press pad 1. Play for a while, then press pad 1 again.',
    note: 'Press HOT CUE (above the pads) first. Each deck has its own pad mode.',
    core: true,
  },
  modeHotCue: {
    title: 'HOT CUE (pad mode)',
    what: 'Switches this deck\'s pads to hot cues, the pad mode the trainer uses. Each deck has its own pad mode.',
    why: 'Hot cues are the pad mode DJs use most.',
    tryIt: 'Press HOT CUE on both decks, then press a pad.',
    note: 'If the MIDI log says "(not learned)" for a pad, press Relearn pads.',
    core: true,
  },
  otherModes: {
    title: 'PAD FX1, BEAT JUMP and SAMPLER (pad modes)',
    what: 'In rekordbox these turn the pads into effects, jumps of a set number of beats, or sound samples.',
    why: 'Extra tricks once the basics are solid.',
    tryIt: 'Nothing to try here yet: keep the pads in HOT CUE mode.',
    core: false,
  },

  // ---------- Mixer ----------
  trim: {
    title: 'TRIM',
    what: 'The channel\'s starting volume, before everything else. The middle leaves it unchanged; left is quieter, right is louder.',
    why: 'Tracks are made at different volumes. Trim makes them equally loud, so the switch from one to the other isn\'t jarring.',
    tryIt: 'While a track plays, turn TRIM left and right, then back to the middle.',
    core: true,
  },
  hi: {
    title: 'HI (high EQ)',
    what: 'Turns the highs up or down: hi-hats, claps and cymbals. Fully left takes them away; right boosts them a little.',
    why: 'With two tracks playing, two sets of hi-hats sound busy. Cutting the highs of the track coming in keeps the mix clean.',
    tryIt: 'During a track\'s groove, turn HI fully left: the hats and claps disappear. Then back to the middle.',
    core: true,
  },
  mid: {
    title: 'MID (middle EQ)',
    what: 'Turns the middle up or down: chords, melodies and vocals.',
    why: 'Two melodies at once can clash. Pulling the MID down on one track makes room for the other.',
    tryIt: 'During a track\'s groove, turn MID fully left: the chords move far into the background.',
    core: true,
  },
  low: {
    title: 'LOW (low EQ)',
    what: 'Turns the lows up or down: the kick drum and the bass line.',
    why: 'Two bass lines at once sound muddy. So DJs bring the next track in with its LOW down, then swap the bass on a phrase: one LOW down, the other up. That\'s the "bass swap", one of the lessons.',
    tryIt: 'During a track\'s groove, turn LOW fully left: the kick and bass disappear.',
    core: true,
  },
  cfx: {
    title: 'CFX (filter)',
    what: 'The middle is off. Turning left cuts the highs (it sounds muffled, like from the next room). Turning right cuts the lows (it sounds thin).',
    why: 'Sweeping the filter builds energy before a drop, or fades a track out smoothly.',
    tryIt: 'Turn it slowly all the way left, back to the middle, then all the way right.',
    core: true,
  },
  fader: {
    title: 'Channel fader',
    what: 'The volume of this channel. Up is loud, down is silent.',
    why: 'The main tool for bringing a track in and taking one out.',
    tryIt: 'While a track plays, pull its fader down slowly, then push it back up.',
    core: true,
  },
  crossfader: {
    title: 'Crossfader',
    what: 'Fully left plays only channel 1, fully right only channel 2, and the middle plays both.',
    why: 'Some DJs mix with it. Many house DJs leave it in the middle and use the channel faders instead.',
    tryIt: 'Play both decks and slide it from one side to the other.',
    core: true,
  },
  headCue: {
    title: 'Headphone CUE (per channel)',
    what: 'Sends this channel to your headphones, so you can hear the next track before anyone else does.',
    why: 'In a club, the crowd only hears the mix; you get the next track ready in your headphones.',
    tryIt: 'Nothing to try here yet.',
    note: 'Not in the trainer yet: everything plays through one output.',
    core: false,
  },
  headphones: {
    title: 'Headphones MIX and LEVEL',
    what: 'MIX blends what you hear in your headphones between the cued channel and the main mix. LEVEL is the headphones\' volume.',
    why: 'To check the next track against what\'s playing.',
    tryIt: 'Nothing to try here yet.',
    note: 'The trainer doesn\'t use these yet.',
    core: false,
  },
  browseLoad: {
    title: 'BROWSE and LOAD',
    what: 'In rekordbox, BROWSE scrolls through your music and LOAD 1 / LOAD 2 put the chosen track on a deck.',
    why: 'Picking the next track without touching the laptop.',
    tryIt: 'In the trainer, pick a track with the menu on each deck instead.',
    core: false,
  },
  mic: {
    title: 'MIC LEVEL',
    what: 'The volume of a microphone plugged into the FLX4.',
    why: 'For talking to the crowd.',
    tryIt: 'Nothing to try here: the trainer doesn\'t use the microphone.',
    core: false,
  },
  masterLevel: {
    title: 'MASTER',
    what: 'The overall volume of the sound coming out of the FLX4 itself.',
    why: 'Keeps the main output at a safe level for the speakers.',
    tryIt: 'If "Sound to" is set to the FLX4, this changes the volume. Otherwise it does nothing.',
    core: false,
  },
  masterCue: {
    title: 'Master CUE',
    what: 'Puts the main mix in your headphones.',
    why: 'To hear exactly what the crowd hears.',
    tryIt: 'Nothing to try here yet.',
    note: 'Not in the trainer yet.',
    core: false,
  },
  smartCfx: {
    title: 'SMART CFX',
    what: 'A rekordbox feature that puts several effects on the CFX knob at once.',
    why: 'Big build-ups with one knob.',
    tryIt: 'Nothing to try here: in the trainer, CFX is a plain filter.',
    core: false,
  },
  smartFader: {
    title: 'SMART FADER',
    what: 'A rekordbox feature that does part of a transition for you (volume, tempo and EQ) when you move a fader.',
    why: 'Quick, easy mixes.',
    tryIt: 'Nothing to try here: the trainer leaves it out so you learn to do each part yourself.',
    core: false,
  },

  // ---------- Beat FX ----------
  fxChannel: {
    title: 'BEAT FX channel switch',
    what: 'Picks which channel the effect is on: 1, 2, or both (1&2).',
    why: 'Usually you put the effect on the track that is leaving.',
    tryIt: 'Move it through each position and watch the Beat FX line under the decks.',
    core: true,
  },
  fxSelect: {
    title: 'FX SELECT',
    what: 'Chooses the effect. The trainer has Echo so far; Delay and Reverb come later.',
    why: 'Different effects for different moments.',
    tryIt: 'Press it: the Beat FX line says which effects there are.',
    core: true,
  },
  fxBeat: {
    title: 'BEAT ◀ ▶',
    what: 'Sets the effect\'s length in beats: 1/4, 1/2, 3/4, 1, 2 or 4. Echo repeats every that many beats, locked to the tempo.',
    why: 'Short echoes add rhythm; long ones (1 or 2 beats) are for an "echo out".',
    tryIt: 'With Echo on, press ◀ and ▶ and listen to the echoes get closer together and further apart.',
    core: true,
  },
  fxLevel: {
    title: 'LEVEL/DEPTH',
    what: 'How strong the effect is. For Echo: how loud the echoes are and how long they keep repeating.',
    why: 'A little Echo adds space; a lot takes over.',
    tryIt: 'With Echo on, turn it slowly from left to right.',
    core: true,
  },
  fxOn: {
    title: 'BEAT FX ON/OFF',
    what: 'Turns the effect on (it lights up) and off. When you turn Echo off, the echoes already playing fade out by themselves.',
    why: 'The "echo out": turn Echo on, pull the fader down, and the track fades away in echoes. That\'s one of the lessons.',
    tryIt: 'Play a track, press ON/OFF, then pull that channel\'s fader down.',
    core: true,
  },
};

// Which card a control belongs to, e.g. "d2.pad5" -> "pads", "m1.low" -> "low".
export function cardKey(id) {
  const [part, name] = id.split('.');
  if (part === 'd1' || part === 'd2') {
    if (name.startsWith('pad')) return 'pads';
    if (name === 'loopIn' || name === 'loopOut') return 'loopInOut';
    if (name === 'callLeft' || name === 'callRight') return 'call';
    if (name === 'modePadFx' || name === 'modeBeatJump' || name === 'modeSampler') return 'otherModes';
    return name;
  }
  if (part === 'm1' || part === 'm2') return name; // trim, hi, mid, low, cfx, fader, headCue
  if (part === 'fx') {
    if (name === 'beatLeft' || name === 'beatRight') return 'fxBeat';
    return { channel: 'fxChannel', select: 'fxSelect', level: 'fxLevel', on: 'fxOn' }[name];
  }
  return {
    load1: 'browseLoad', load2: 'browseLoad', browse: 'browseLoad', hpMix: 'headphones', hpLevel: 'headphones',
    micLevel: 'mic', masterLevel: 'masterLevel', masterCue: 'masterCue', smartCfx: 'smartCfx', smartFader: 'smartFader',
    crossfader: 'crossfader',
  }[name];
}

// The cards that count towards the tour: the ones that work in the trainer.
export const CORE_KEYS = Object.keys(CARDS).filter((k) => CARDS[k].core);
