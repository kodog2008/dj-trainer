// engine.js
// The sound engine: the browser's AudioContext (its built-in sound system),
// with two decks plugged into the mixer.
//
//   Deck 1 -> mixer channel 1 ┐
//                             ├-> master -> the output you choose (speakers, FLX4, headphones...)
//   Deck 2 -> mixer channel 2 ┘      (+ Beat FX: Echo, see echo.js)
//
// It also loads music files. A file is read and decoded on your computer, inside
// the browser. It is never uploaded anywhere.

import { Deck } from './deck.js';
import { Mixer } from './mixer.js';
import { analyzeTrack, measureSlices } from './analyze.js';
import { makeTestBeat, PRACTICE_BEATS } from './testbeats.js';
import { makePracticeTrack, PRACTICE_TRACKS } from './housetracks.js';
import { BeatFx } from './echo.js';

export function createEngine(ctx = new AudioContext({ latencyHint: 'interactive' })) {
  const mixer = new Mixer(ctx);
  const decks = [new Deck(ctx, mixer.input(1), 1), new Deck(ctx, mixer.input(2), 2)];
  // Each deck knows the other one, for SYNC.
  decks[0].other = decks[1];
  decks[1].other = decks[0];
  // Beat FX (Echo), fed from both mixer channels.
  const fx = new BeatFx(ctx, mixer, decks);

  return {
    ctx,
    mixer,
    decks,
    fx,
    deck: (n) => decks[n - 1],

    // Read a music file from your computer and put it on a deck.
    async loadFile(n, file) {
      const bytes = await file.arrayBuffer(); // read the file (stays on this computer)
      const buffer = await ctx.decodeAudioData(bytes); // turn MP3/WAV/etc. into raw sound
      const analysis = analyzeTrack(buffer);
      decks[n - 1].load(buffer, analysis, file.name.replace(/\.[^.]+$/, ''));
    },

    // Make one of the built-in practice tracks (see housetracks.js) and put it on a deck.
    // The track comes with its own beat grid, so there's nothing to detect: we only
    // measure the waveform picture.
    // (`id` can also be a whole track: a practice track re-made at another tempo and key, see lessons/mix.js.)
    loadPracticeTrack(n, id) {
      const track = typeof id === 'object' ? id : PRACTICE_TRACKS.find((t) => t.id === id);
      const made = makePracticeTrack(track, { sampleRate: ctx.sampleRate });
      const analysis = {
        ...measureSlices(made.buffer),
        bpm: made.bpm,
        bar1: made.bar1,
        detected: true,
        builtIn: true,
        key: track.key,
        style: track.style,
        keyName: track.keyName,
        sections: made.sections,
      };
      decks[n - 1].load(made.buffer, analysis, track.name);
    },

    // Put one of the app's simple practice beats on a deck (a plain loop, used by the tests too).
    loadPracticeBeat(n, which = n - 1) {
      const info = PRACTICE_BEATS[which];
      const buffer = makeTestBeat({ bpm: info.bpm, variant: info.variant, sampleRate: ctx.sampleRate });
      decks[n - 1].load(buffer, analyzeTrack(buffer), info.name);
    },

    // ---------- Sound output ----------
    // Browsers start with sound switched off until you click the page once.
    get soundIsOn() {
      return ctx.state === 'running';
    },
    turnSoundOn: () => ctx.resume(),

    // Can this browser choose the output? (Chrome and Edge can.)
    canChooseOutput: typeof ctx.setSinkId === 'function',

    async listOutputs() {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.filter((d) => d.kind === 'audiooutput');
    },

    // deviceId '' = the computer's default output.
    setOutput: (deviceId) => ctx.setSinkId(deviceId),
  };
}
