// echo.js
// Beat FX: Echo, locked to the beat, controlled like the FLX4's BEAT FX section:
//   FX SELECT     chooses the effect (only Echo so far; Delay and Reverb come later)
//   BEAT ◀ ▶      the echo's length in beats: 1/4, 1/2, 3/4, 1, 2 or 4
//   LEVEL/DEPTH   how loud the echoes are, and how long they keep repeating
//   ON/OFF        starts and stops sending sound into the echo
//   channel switch  which deck is echoed: 1, 2, or 1&2
//
// How an echo works: the sound is copied, and each copy comes out later and quieter:
// copy 1 one echo-length later, copy 2 two lengths later, and so on (10 copies).
// A DelayNode is the browser's "play this a set time later". The echoes lose a little
// bass and treble first, so they sit behind the music, like echoes in a real room.
//
//   channel 1 ─ send 1 ┐                ┌─> delay 1×  ─> volume 1    ┐
//                      ├─> filters ─────┼─> delay 2×  ─> volume 0.6  ├─> wet ─> master
//   channel 2 ─ send 2 ┘                └─> ... up to 10×            ┘
//
// (Most echo effects feed the output back into the delay instead. In Chrome that loop
// makes each repeat 128 samples (2.9 ms) late, so they drift off the beat. Separate
// copies land exactly on the beat, every time.)
//
// "Locked to the beat": the delay time is the echo length in beats × the length of one
// beat at the deck's current speed. Change the tempo and the echo follows.
//
// The sound is taken after the channel fader and crossfader, and turning ON/OFF only
// stops NEW sound going in: echoes already playing fade away by themselves. That's what
// makes the classic "echo out" work: turn Echo on, pull the fader down, and the track
// fades away in echoes.

export const BEATS = [1 / 4, 1 / 2, 3 / 4, 1, 2, 4];
export const EFFECTS = ['Echo']; // more to come (Delay, Reverb)
const SMOOTH = 0.01; // change settings over ~10 ms, so they never click
const REPEATS = 10; // how many echoes each sound makes (the quiet ones are hard to hear)

export class BeatFx {
  constructor(ctx, mixer, decks) {
    this.ctx = ctx;
    this.decks = decks;
    this.on = false;
    this.beatIndex = BEATS.indexOf(1); // start at 1 beat
    this.level = 0.5; // LEVEL/DEPTH, 0 to 1
    this.channels = [1]; // which channels are echoed (the switch: [1], [2] or [1, 2])
    this.effect = 0;
    this.message = ''; // a short note for the screen (after FX SELECT)
    this.listeners = new Set();

    // The sends: one per channel, silent until Echo is on for that channel.
    this.sends = [1, 2].map((ch) => {
      const send = new GainNode(ctx, { gain: 0 });
      mixer.fxSend(ch).connect(send);
      return send;
    });
    // The echoes lose a little bass (below 150 Hz) and treble (above 8 kHz).
    const lowCut = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 150 });
    const highCut = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 8000 });
    for (const send of this.sends) send.connect(lowCut);
    lowCut.connect(highCut);
    this.wet = new GainNode(ctx, { gain: 0 });
    this.wet.connect(mixer.master);
    // The copies: repeat k is delayed k echo-lengths (up to 10 × 4 beats = 40 beats).
    this.taps = [];
    for (let k = 1; k <= REPEATS; k++) {
      const delay = new DelayNode(ctx, { maxDelayTime: 60 });
      const volume = new GainNode(ctx, { gain: 0 });
      highCut.connect(delay).connect(volume).connect(this.wet);
      this.taps.push({ k, delay, volume });
    }

    // Follow the tempo: whenever a deck changes speed (tempo slider, SYNC, new track).
    for (const deck of decks) deck.onChange(() => this._update());
    this._update();
  }

  // ---------- The controls ----------
  toggle() {
    this.on = !this.on;
    this._update();
  }

  beatLeft() {
    this.beatIndex = Math.max(0, this.beatIndex - 1);
    this._update();
  }

  beatRight() {
    this.beatIndex = Math.min(BEATS.length - 1, this.beatIndex + 1);
    this._update();
  }

  setLevel(v) {
    this.level = v;
    this._update();
  }

  // The channel switch: position 0 = channel 1, 1 = channel 2, 2 = both.
  setChannelSwitch(position) {
    this.channels = [[1], [2], [1, 2]][position] || this.channels;
    this._update();
  }

  // Only one effect so far, so FX SELECT just says so (the screen shows a message).
  select() {
    this.effect = (this.effect + 1) % EFFECTS.length;
    this.message = 'Only Echo so far: Delay and Reverb come later.';
    this._update();
    this.message = ''; // shown once; the next change clears it
  }

  // ---------- What it's set to ----------
  get beats() {
    return BEATS[this.beatIndex];
  }

  // The deck whose beat the echo follows: the echoed channel's deck. With 1&2, the
  // deck that's playing (deck 1 if both are).
  get followDeck() {
    const [d1, d2] = this.decks;
    if (this.channels.length === 1) return this.decks[this.channels[0] - 1];
    return d1.playing || !d2.playing ? d1 : d2;
  }

  get bpm() {
    const deck = this.followDeck;
    return deck.loaded ? deck.effectiveBpm() : 120;
  }

  // The delay time in seconds: beats × the length of one beat.
  get seconds() {
    return (this.beats * 60) / this.bpm;
  }

  // Set the sound to match the controls.
  _update() {
    const now = this.ctx.currentTime;
    // LEVEL/DEPTH turns up the echoes' volume and how long they keep going: each repeat
    // is `fade` times the one before (0.25 = gone after 2 or 3 repeats; 0.65 = about 8).
    const fade = 0.25 + 0.4 * this.level;
    for (const { k, delay, volume } of this.taps) {
      delay.delayTime.setTargetAtTime(k * this.seconds, now, SMOOTH);
      volume.gain.setTargetAtTime(fade ** (k - 1), now, SMOOTH);
    }
    // At full level the first echo is a little quieter than the track (85%), so echoes
    // never come out louder than the music.
    this.wet.gain.setTargetAtTime(0.85 * this.level, now, SMOOTH);
    this.sends.forEach((send, i) => {
      send.gain.setTargetAtTime(this.on && this.channels.includes(i + 1) ? 1 : 0, now, SMOOTH);
    });
    for (const listener of this.listeners) listener(this);
  }

  onChange(listener) {
    this.listeners.add(listener);
  }
}

// Beat lengths the way DJs say them: 1/4, 1/2, 3/4, 1, 2, 4.
export function formatBeats(b) {
  return { 0.25: '1/4', 0.5: '1/2', 0.75: '3/4' }[b] || String(b);
}
