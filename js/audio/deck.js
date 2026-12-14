// deck.js
// One practice deck: it holds a track and plays it, like one side of the FLX4 in rekordbox.
//
// How playback works, in plain words:
//   - The browser's Web Audio "AudioBufferSourceNode" plays the decoded track.
//     Its playbackRate makes it faster or slower (and higher or lower in pitch,
//     like a record: key lock comes later).
//   - To know where the track is, the deck remembers an "anchor": at this moment
//     on the audio clock, the track was at this position, moving at this speed.
//     Position now = anchor position + time since then × speed.
//     Every time the speed changes, a new anchor is noted.
//
// The beat grid: bpm (beats per minute) + bar1 (the time, in seconds, where bar 1 starts).
// Beat number k is at bar1 + k × (60 / bpm). Every 4 beats is a bar, every 8 bars a phrase.

const FADE = 0.004; // 4 ms fade in/out when starting or stopping, so there's no click

export class Deck {
  constructor(ctx, output, number) {
    this.ctx = ctx; // the AudioContext: the browser's sound system
    this.output = output; // where this deck's sound goes (its mixer channel)
    this.number = number;
    this.listeners = new Set();
    this.tempoPct = 0; // tempo slider, in percent (+10 = 10% faster)
    this.tempoRange = 10; // the slider covers −10% to +10%, like rekordbox's default
    this.nudge = 0; // a small temporary speed change from the jog wheel
    this.unload();
  }

  unload() {
    this.buffer = null;
    this.analysis = null;
    this.name = '';
    this.bpm = 0;
    this.bar1 = 0;
    this.playing = false;
    this.pausedAt = 0;
    this.cuePoint = 0;
    this.cuePreview = false; // true while CUE is held down and playing
    this.source = null;
  }

  // ---------- Loading ----------
  load(buffer, analysis, name) {
    this._stopSource();
    this.unload();
    this.buffer = buffer;
    this.analysis = analysis;
    this.name = name;
    this.bpm = analysis.bpm;
    this.bar1 = analysis.bar1;
    // Like rekordbox: the track loads paused at its first beat, which is also the cue point.
    this.cuePoint = this.bar1;
    this.pausedAt = this.bar1;
    this._changed();
  }

  get loaded() {
    return Boolean(this.buffer);
  }

  get duration() {
    return this.buffer ? this.buffer.duration : 0;
  }

  // ---------- Where are we? ----------
  position() {
    if (!this.playing) return this.pausedAt;
    const p = this.anchor.pos + (this.ctx.currentTime - this.anchor.time) * this.anchor.rate;
    return Math.min(p, this.duration);
  }

  // Speed: 1 = normal. Tempo slider plus any nudge from the jog wheel.
  rate() {
    return (1 + this.tempoPct / 100) * (1 + this.nudge);
  }

  // The BPM you hear right now (the track's BPM changed by the tempo slider).
  effectiveBpm() {
    return this.bpm * (1 + this.tempoPct / 100);
  }

  // ---------- The beat grid ----------
  beatLength() {
    return 60 / this.bpm; // seconds per beat, in the track's own time
  }

  // Which beat a time is on, counting from bar 1 (beat 0). 4.5 = halfway between beats 4 and 5.
  beatAt(t) {
    return (t - this.bar1) / this.beatLength();
  }

  timeOfBeat(k) {
    return this.bar1 + k * this.beatLength();
  }

  // The beat nearest to time t (for "quantize": snapping actions to the beat).
  nearestBeat(t) {
    return this.timeOfBeat(Math.round(this.beatAt(t)));
  }

  setBpm(bpm) {
    if (!(bpm > 20 && bpm < 300)) return;
    this.bpm = Math.round(bpm * 100) / 100;
    this._changed();
  }

  setBar1(t) {
    this.bar1 = Math.max(0, Math.min(t, this.duration));
    this._changed();
  }

  // ---------- Transport: play, pause, seek ----------
  play() {
    if (!this.loaded || this.playing) return;
    if (this.pausedAt >= this.duration - 0.01) this.pausedAt = this.cuePoint; // at the end: start again from the cue
    this.playing = true;
    this._startSource(this.pausedAt);
    this._changed();
  }

  pause() {
    if (!this.playing) return;
    this.pausedAt = this.position();
    this.playing = false;
    this._stopSource();
    this._changed();
  }

  togglePlay() {
    if (this.cuePreview) {
      // PLAY pressed while CUE is held: keep playing after CUE is let go (like a CDJ).
      this.cuePreview = false;
      this._changed();
      return;
    }
    if (this.playing) this.pause();
    else this.play();
  }

  seek(t) {
    if (!this.loaded) return;
    t = Math.max(0, Math.min(t, this.duration - 0.001));
    if (this.playing) this._startSource(t);
    else this.pausedAt = t;
    this._changed();
  }

  // ---------- CUE, the way a CDJ / rekordbox does it ----------
  //   Playing  -> jump back to the cue point and stop there.
  //   Paused somewhere else -> set a new cue point here (snapped to the nearest beat).
  //   Paused on the cue point -> play while CUE is held; let go to jump back.
  cueDown() {
    if (!this.loaded) return;
    if (this.playing) {
      this.pause();
      this.pausedAt = this.cuePoint;
    } else if (Math.abs(this.pausedAt - this.cuePoint) < 0.01) {
      this.cuePreview = true;
      this.play();
    } else {
      this.cuePoint = this.nearestBeat(this.pausedAt);
      this.pausedAt = this.cuePoint;
    }
    this._changed();
  }

  cueUp() {
    if (!this.cuePreview) return;
    this.cuePreview = false;
    this.pause();
    this.pausedAt = this.cuePoint;
    this._changed();
  }

  // ---------- Tempo ----------
  setTempo(pct) {
    this.tempoPct = Math.max(-this.tempoRange, Math.min(this.tempoRange, pct));
    this._speedChanged();
  }

  _speedChanged() {
    if (this.playing && this.source) {
      // Note a new anchor: where we are now, and the new speed from now on.
      const pos = this.position();
      const now = this.ctx.currentTime;
      const rate = this.rate();
      this.source.playbackRate.setValueAtTime(rate, now);
      this.anchor = { time: now, pos, rate };
    }
    this._changed();
  }

  // ---------- Starting and stopping the actual sound ----------
  _startSource(pos) {
    this._stopSource();
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    const fade = ctx.createGain();
    source.buffer = this.buffer;
    const rate = this.rate();
    source.playbackRate.value = rate;
    fade.gain.setValueAtTime(0, now);
    fade.gain.linearRampToValueAtTime(1, now + FADE);
    source.connect(fade).connect(this.output);
    source.start(now, pos);
    source.onended = () => {
      // The track reached its end by itself.
      if (this.source === source && this.playing) {
        this.playing = false;
        this.pausedAt = this.duration;
        this.source = null;
        this._changed();
      }
    };
    this.source = source;
    this.fade = fade;
    this.anchor = { time: now, pos, rate };
  }

  _stopSource() {
    if (!this.source) return;
    const now = this.ctx.currentTime;
    this.fade.gain.cancelScheduledValues(now);
    this.fade.gain.setValueAtTime(this.fade.gain.value, now);
    this.fade.gain.linearRampToValueAtTime(0, now + FADE);
    this.source.stop(now + FADE + 0.001);
    this.source = null;
  }

  // ---------- Telling the screen something changed ----------
  onChange(listener) {
    this.listeners.add(listener);
  }

  _changed() {
    for (const listener of this.listeners) listener(this);
  }
}
