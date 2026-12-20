// mixer.js
// The mixer, like the middle of the FLX4. Each deck's sound passes through its own
// channel, in this order (the same order as on the real controller):
//
//   TRIM -> HI / MID / LOW EQ -> CFX filter -> channel fader -> crossfader ┐
//                                                                         ├-> master -> speakers
//   (the other deck goes through its own channel the same way)           ┘
//
// Each step is a Web Audio "node": a small sound processor the browser provides.
//   GainNode         makes sound louder or quieter (trim, faders, crossfader)
//   BiquadFilterNode boosts or cuts some frequencies (the EQ and the CFX filter)
//
// Every knob on the FLX4 gives a number from 0 to 1. The functions at the top
// turn that number into decibels or Hertz, following the markings on the knobs.

const SMOOTH = 0.01; // change sound settings over ~10 ms, so moving a knob doesn't crackle
const DETENT = 0.015; // knobs within this distance of the middle count as "exactly middle"

// ---------- Knob position (0-1) -> sound setting ----------

// Decibels (dB) measure loudness change: −6 dB is about half as loud, +6 dB about twice.
const dbToGain = (db) => 10 ** (db / 20);

// EQ: −26 dB fully left, 0 dB in the middle, +6 dB fully right (the FLX4's markings).
export function eqKnobToDb(v) {
  if (Math.abs(v - 0.5) < DETENT) return 0;
  return v < 0.5 ? -26 * (1 - v / 0.5) : 6 * ((v - 0.5) / 0.5);
}

// TRIM: silent (−∞) fully left, 0 dB in the middle, +9 dB fully right.
export function trimKnobToGain(v) {
  if (Math.abs(v - 0.5) < DETENT) return 1;
  return v < 0.5 ? (v / 0.5) ** 2 : dbToGain(9 * ((v - 0.5) / 0.5));
}

// CFX filter: middle = off. Turning LEFT cuts the highs (a low-pass filter sweeps
// down from 20,000 Hz to 150 Hz). Turning RIGHT cuts the lows (a high-pass filter
// sweeps up from 20 Hz to 6,000 Hz). Returns the two filter frequencies.
export function cfxKnobToFilters(v) {
  if (Math.abs(v - 0.5) < DETENT) return { lowPass: 20000, highPass: 10 };
  if (v < 0.5) {
    const amount = (0.5 - DETENT - v) / (0.5 - DETENT); // 0 near the middle, 1 fully left
    return { lowPass: 20000 * (150 / 20000) ** Math.max(0, amount), highPass: 10 };
  }
  const amount = (v - 0.5 - DETENT) / (0.5 - DETENT); // 0 near the middle, 1 fully right
  return { lowPass: 20000, highPass: 20 * (6000 / 20) ** Math.max(0, amount) };
}

// Channel fader: a curve, so the first half of the fader's travel changes the volume gently.
export const faderToGain = (v) => v * v;

// Crossfader: left = deck 1 only, right = deck 2 only, middle = both (a little quieter
// each, so the total stays about as loud). This is a "constant power" curve.
export function crossfaderToGains(v) {
  return [Math.cos((v * Math.PI) / 2), Math.sin((v * Math.PI) / 2)];
}

// ---------- Building the mixer ----------
export class Mixer {
  constructor(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    // A limiter at the end: if both decks together get too loud, it turns them down
    // instead of letting the sound distort.
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -3;
    this.limiter.knee.value = 0;
    this.limiter.ratio.value = 20;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.1;
    this.master.connect(this.limiter).connect(ctx.destination);

    this.channels = [this._buildChannel(), this._buildChannel()];
    // What each control is set to, in plain numbers (shown on screen and used by tests).
    this.state = [0, 1].map(() => ({ trim: 1, hi: 0, mid: 0, low: 0, lowPass: 20000, highPass: 10, fader: 1 }));
    // Where each knob and fader is (0 = fully left / down, 1 = fully right / up), as the
    // app last heard from the FLX4. The lessons check these ("is deck 2's LOW down?").
    for (const s of this.state) s.pos = { trim: 0.5, hi: 0.5, mid: 0.5, low: 0.5, cfx: 0.5, fader: 1 };
    this.state.crossfader = 0.5;
    this.setCrossfader(0.5);
  }

  // The input of channel 1 or 2 (where a deck plugs in).
  input(ch) {
    return this.channels[ch - 1].trim;
  }

  // After the channel fader and crossfader: where Beat FX (like Echo) take their sound from.
  // So pulling the fader down stops new sound going into the echo, but the echoes
  // already playing carry on: that's the "echo out".
  fxSend(ch) {
    return this.channels[ch - 1].cross;
  }

  _buildChannel() {
    const ctx = this.ctx;
    const trim = ctx.createGain();
    const low = new BiquadFilterNode(ctx, { type: 'lowshelf', frequency: 250 }); // bass: kick and bassline
    const mid = new BiquadFilterNode(ctx, { type: 'peaking', frequency: 1000, Q: 0.7 }); // vocals, synths
    const hi = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 2500 }); // hi-hats, cymbals
    const lowPass = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 20000, Q: 1 });
    const highPass = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 10, Q: 1 });
    const fader = ctx.createGain();
    const cross = ctx.createGain();
    trim.connect(low).connect(mid).connect(hi).connect(lowPass).connect(highPass).connect(fader).connect(cross).connect(this.master);
    return { trim, low, mid, hi, lowPass, highPass, fader, cross };
  }

  _set(param, value) {
    param.setTargetAtTime(value, this.ctx.currentTime, SMOOTH);
  }

  // ---------- Controls (v = knob or fader position, 0 to 1) ----------
  setTrim(ch, v) {
    const gain = trimKnobToGain(v);
    this.state[ch - 1].trim = gain;
    this.state[ch - 1].pos.trim = v;
    this._set(this.channels[ch - 1].trim.gain, gain);
  }

  setEq(ch, band, v) {
    const db = eqKnobToDb(v);
    this.state[ch - 1][band] = db;
    this.state[ch - 1].pos[band] = v;
    this._set(this.channels[ch - 1][band].gain, db);
  }

  setCfx(ch, v) {
    const { lowPass, highPass } = cfxKnobToFilters(v);
    Object.assign(this.state[ch - 1], { lowPass, highPass });
    this.state[ch - 1].pos.cfx = v;
    this._set(this.channels[ch - 1].lowPass.frequency, lowPass);
    this._set(this.channels[ch - 1].highPass.frequency, highPass);
  }

  setFader(ch, v) {
    const gain = faderToGain(v);
    this.state[ch - 1].fader = gain;
    this.state[ch - 1].pos.fader = v;
    this._set(this.channels[ch - 1].fader.gain, gain);
  }

  setCrossfader(v) {
    const [left, right] = crossfaderToGains(v);
    this.state.crossfader = v;
    this._set(this.channels[0].cross.gain, left);
    this._set(this.channels[1].cross.gain, right);
  }
}
