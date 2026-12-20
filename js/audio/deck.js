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
//
// Stage 2 adds the performance tools (all "quantized": snapped to the beat grid, like
// rekordbox with QUANTIZE on, so a beginner's presses still land on the beat):
//   - 8 hot cues: a pad saves a spot; pressing it again jumps there.
//   - Loops: IN / OUT, a 4-beat loop, and halving or doubling the loop.
//   - The jog wheel: the TOP grabs the track like a record (vinyl mode: scratch forwards
//     and backwards, with sound); the EDGE nudges the speed while playing, or moves
//     through the track while paused.
//   - SYNC: matches the other deck's BPM and lines up the beats.

const FADE = 0.004; // 4 ms fade in/out when starting or stopping, so there's no click
const START_AHEAD = 0.01; // when two decks must start in step, start 10 ms from now (see _startSource)
const SCRUB_PER_TICK = 0.0025; // paused jog: each tick moves 2.5 ms (a turn ≈ 1.8 s, like a record)
const NUDGE_PER_TICK = 0.004; // playing jog: each tick in the last 0.1 s speeds up by 0.4%
const NUDGE_MAX = 0.15; // never bend the speed by more than 15%
const NUDGE_WINDOW_MS = 100; // the jog "counts" ticks from the last 0.1 s
const SCRATCH_WINDOW = 0.05; // scratching: the hand's speed is measured over the last 0.05 s
const SCRATCH_MAX_RATE = 4; // scratching never plays faster than 4× normal speed
const SCRATCH_DRIFT = 0.03; // if the sound gets 30 ms away from the hand, restart it where the hand is
const LOOP_BEATS_MIN = 1 / 8; // the shortest loop ◀ can make
const LOOP_BEATS_MAX = 64; // the longest loop ▶ can make
const SYNC_RANGE = 50; // SYNC may move the tempo up to ±50% (beyond the slider's ±10%)

export class Deck {
  constructor(ctx, output, number) {
    this.ctx = ctx; // the AudioContext: the browser's sound system
    this.output = output; // where this deck's sound goes (its mixer channel)
    this.number = number;
    this.listeners = new Set();
    this.eventListeners = new Set(); // told about things the DJ did (for the lessons)
    this.guides = []; // purple lines a lesson draws on the waveform: { time, label }
    this.tempoPct = 0; // tempo slider, in percent (+10 = 10% faster)
    this.tempoRange = 10; // the slider covers −10% to +10%, like rekordbox's default
    this.nudge = 0; // a small temporary speed change from the jog wheel
    this.speed = 1; // practice speed for the lessons' demos (0.5 = half speed, like slowing a video). Not the tempo.
    this.jogTicks = []; // recent jog movements: { at: time in ms, delta }
    this.jogTimer = null;
    this.other = null; // the other deck (set by the engine), which SYNC follows
    this.synced = false; // SYNC is on: keep this deck's tempo matched to the other deck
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
    this.cuePreview = false; // true while CUE (or a hot cue pad) is held down and playing
    this.previewPad = null; // which hot cue pad is being held, if it's a pad and not CUE
    this.hotCues = new Array(8).fill(null); // the time saved on each of the 8 pads (null = empty)
    this.loop = null; // { in, out, on }: the loop's start and end times, and whether it's looping now
    this.scratch = null; // while the jog's top is touched: { wasPlaying, ticks, direction }
    this.reversedBuffer = null; // the track backwards, made the first time it's scratched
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
    this.synced = false;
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
    return this.positionAt(this.ctx.currentTime);
  }

  // Where the track is (or will be) at a moment on the audio clock.
  positionAt(time) {
    if (!this.playing) return this.pausedAt;
    const p = this.anchor.pos + (time - this.anchor.time) * this.anchor.rate;
    return Math.min(this._wrap(p), this.duration);
  }

  // Inside an active loop: once the track passes OUT, it's back near IN.
  // (Work out how far past IN we are, and keep only the part of one loop length.)
  _wrap(p) {
    const loop = this.loop;
    if (!loop || !loop.on || p < loop.out) return p;
    return loop.in + ((p - loop.in) % (loop.out - loop.in));
  }

  // Speed: 1 = normal. Tempo slider plus any nudge from the jog wheel.
  rate() {
    return (1 + this.tempoPct / 100) * (1 + this.nudge) * this.speed;
  }

  // Slow everything down (or speed it up) without touching the tempo or SYNC.
  // Both decks get the same speed, so they stay in time with each other.
  setSpeed(speed) {
    this.speed = speed;
    this._speedChanged();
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
    if (this.synced) this._matchTempo(); // a synced deck re-matches with its new BPM
    if (this.other?.synced) this.other._matchTempo(); // and a deck synced to this one follows
    this._changed();
  }

  setBar1(t) {
    this.bar1 = Math.max(0, Math.min(t, this.duration));
    this._changed();
  }

  // ---------- Transport: play, pause, seek ----------
  play() {
    if (!this.loaded || this.playing || this.scratch) return; // under the hand, a record doesn't play
    if (this.pausedAt >= this.duration - 0.01) this.pausedAt = this.cuePoint; // at the end: start again from the cue
    const lead = this.other;
    if (this.synced && lead?.playing) {
      // SYNC is on and the other deck is playing: start in step with its beats.
      // Both positions are worked out for the same moment, a few ms ahead, and the
      // sound is scheduled to start exactly then.
      const when = this.ctx.currentTime + START_AHEAD;
      this.playing = true;
      this._startSource(this.pausedAt + this._beatOffset(this.pausedAt, lead.positionAt(when), lead), when);
    } else {
      this.playing = true;
      this._startSource(this.pausedAt);
    }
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
      // PLAY pressed while CUE (or a hot cue) is held: keep playing after it's let go (like a CDJ).
      this.cuePreview = false;
      this.previewPad = null;
      this._changed();
      return;
    }
    if (this.playing) this.pause();
    else this.play();
  }

  seek(t) {
    if (!this.loaded) return;
    t = Math.max(0, Math.min(t, this.duration - 0.001));
    this._leaveLoopIfOutside(t);
    if (this.playing) this._startSource(t);
    else this.pausedAt = t;
    this._changed();
  }

  // ---------- CUE, the way a CDJ / rekordbox does it ----------
  //   Playing  -> jump back to the cue point and stop there.
  //   Paused somewhere else -> set a new cue point here (snapped to the nearest beat).
  //   Paused on the cue point -> play while CUE is held; let go to jump back.
  cueDown() {
    if (!this.loaded || this.scratch) return; // hand on the jog: CUE waits
    if (this.playing) {
      this.pause();
      this._leaveLoopIfOutside(this.cuePoint);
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
    if (!this.cuePreview || this.previewPad !== null) return; // a pad's preview ends when the pad is let go
    this._endPreview();
  }

  _endPreview() {
    this.cuePreview = false;
    this.previewPad = null;
    this.pause();
    this.pausedAt = this.cuePoint;
    this._changed();
  }

  // ---------- Hot cues (the 8 pads in HOT CUE mode) ----------
  //   Empty pad          -> save this spot (snapped to the nearest beat).
  //   Pad with a cue, playing -> jump there, keeping in step with the beat.
  //   Pad with a cue, paused  -> it becomes the cue point and plays while held,
  //                              just like CUE (let go to jump back, PLAY to keep going).
  //   SHIFT + pad        -> delete it (see actions.js).
  hotCueDown(i) {
    if (!this.loaded || this.scratch) return;
    const pos = this.position();
    const saved = this.hotCues[i];
    if (saved === null) {
      this.hotCues[i] = this.nearestBeat(pos);
      this._changed();
      this._event({ type: 'hotCueSet', pad: i + 1, time: this.hotCues[i] });
      return;
    }
    this._event({ type: 'hotCueJump', pad: i + 1, playing: this.playing });
    if (this.playing) {
      // "Quantize": if we're 0.3 beats past a beat now, land 0.3 beats past the hot cue,
      // so the music carries on in time instead of stumbling.
      const pastBeat = pos - this.timeOfBeat(Math.floor(this.beatAt(pos)));
      this.seek(saved + pastBeat);
    } else {
      this.seek(saved);
      this.cuePoint = saved;
      this.cuePreview = true;
      this.previewPad = i;
      this.play();
    }
  }

  hotCueUp(i) {
    if (this.cuePreview && this.previewPad === i) this._endPreview();
  }

  deleteHotCue(i) {
    const had = this.hotCues[i] !== null;
    this.hotCues[i] = null;
    this._changed();
    if (had) this._event({ type: 'hotCueDelete', pad: i + 1 });
  }

  // ---------- Loops ----------
  // How the sound loops: the Web Audio source has a built-in loop (loopStart and
  // loopEnd), which repeats the exact same samples with no gap. The deck only has to
  // keep its idea of the position in step (see _wrap).

  // IN: mark where the loop will start (snapped to the nearest beat).
  // Pressing it during a loop leaves that loop and starts marking a new one.
  loopIn() {
    if (!this.loaded) return;
    const pos = this.position();
    this.loop = { in: this.nearestBeat(pos), out: null, on: false };
    this._loopChanged(pos);
  }

  // OUT: mark where the loop ends, and start looping.
  loopOut() {
    if (!this.loaded || !this.loop || this.loop.on) return;
    const pos = this.position();
    let out = this.nearestBeat(pos);
    if (out < this.loop.in + this.beatLength() * 0.99) out = this.loop.in + this.beatLength(); // at least 1 beat
    this.loop.out = Math.min(out, this.duration);
    this.loop.on = true;
    this._loopChanged(pos);
  }

  // 4 BEAT/EXIT: start a 4-beat loop from the current beat, or leave the loop.
  loop4() {
    if (!this.loaded) return;
    if (this.loop?.on) {
      this.exitLoop();
      return;
    }
    const pos = this.position();
    const start = this.timeOfBeat(Math.floor(this.beatAt(pos) + 0.001));
    this.loop = { in: start, out: Math.min(start + 4 * this.beatLength(), this.duration), on: true };
    this._loopChanged(pos);
  }

  exitLoop() {
    if (!this.loop?.on) return;
    const pos = this.position();
    this.loop.on = false; // the track just carries on past OUT
    this._loopChanged(pos);
  }

  // CUE/LOOP CALL ◀ (factor ½) and ▶ (factor 2): halve or double the loop. IN stays put.
  resizeLoop(factor) {
    if (!this.loop?.on) return;
    const pos = this.position();
    const beats = (this.loop.out - this.loop.in) / this.beatLength();
    const newBeats = Math.max(LOOP_BEATS_MIN, Math.min(LOOP_BEATS_MAX, beats * factor));
    this.loop.out = Math.min(this.loop.in + newBeats * this.beatLength(), this.duration);
    this._loopChanged(pos);
  }

  // How many beats long the loop is (for the screen).
  loopBeats() {
    return this.loop?.out ? (this.loop.out - this.loop.in) / this.beatLength() : 0;
  }

  // Called after the loop changes. pos = where the track was just before the change.
  _loopChanged(pos) {
    if (this.playing && this.source) {
      const target = this._wrap(pos);
      if (Math.abs(target - pos) > 0.001) {
        // The new loop ends before where we are (e.g. after halving): jump back into it.
        this._startSource(target);
      } else {
        // Carry on from here: tell the sound source about the loop, and note a new anchor.
        this._applyLoop(this.source);
        this.anchor = { time: this.ctx.currentTime, pos, rate: this.rate() };
      }
    } else if (!this.playing) {
      this.pausedAt = this._wrap(pos);
    }
    this._changed();
  }

  // Jumping somewhere outside the loop (CUE, a hot cue, the overview) leaves the loop.
  _leaveLoopIfOutside(t) {
    if (this.loop?.on && (t < this.loop.in - 0.001 || t >= this.loop.out)) this.loop.on = false;
  }

  _applyLoop(source) {
    const on = Boolean(this.loop?.on);
    source.loop = on;
    if (on) {
      source.loopStart = this.loop.in;
      source.loopEnd = this.loop.out;
    }
  }

  // ---------- The jog wheel ----------
  // It sends "ticks": how far it just turned (+ forwards, − backwards).
  //   Top touched -> scratch (see "Scratching" below).
  //   Paused  -> move through the track (to find a spot, then set CUE or a hot cue).
  //   Playing -> nudge: speed up or slow down a little while it turns, to line up beats
  //              by hand. The faster you turn it, the bigger the nudge. Let go and the
  //              speed goes straight back to normal.
  jog(delta) {
    if (!this.loaded || !delta) return;
    if (this.scratch) {
      this._scratchMove(delta); // the top is touched: scratch
      return;
    }
    if (!this.playing) {
      this.seek(this.pausedAt + delta * SCRUB_PER_TICK);
      return;
    }
    const now = performance.now();
    this.jogTicks = this.jogTicks.filter((t) => now - t.at < NUDGE_WINDOW_MS);
    this.jogTicks.push({ at: now, delta });
    const ticks = this.jogTicks.reduce((sum, t) => sum + t.delta, 0);
    this.nudge = Math.max(-NUDGE_MAX, Math.min(NUDGE_MAX, ticks * NUDGE_PER_TICK));
    this._speedChanged();
    clearTimeout(this.jogTimer);
    this.jogTimer = setTimeout(() => {
      // The wheel stopped: back to normal speed.
      this.jogTicks = [];
      this.nudge = 0;
      this._speedChanged();
    }, NUDGE_WINDOW_MS);
  }

  // ---------- Scratching: the jog wheel's TOP (vinyl mode) ----------
  // Touch the top: the track stops under your hand, like a record.
  // Turn it: the track follows your hand, forwards or BACKWARDS, and you hear it.
  // Let go: if it was playing, it carries on playing from where your hand left it.
  //
  // How backwards sound works: Chrome can't play a sound backwards, so the first time
  // a track is scratched the deck makes a reversed copy of it. Going backwards plays
  // that copy forwards, starting from the matching spot (the track's length minus where we are).
  jogTouch(on) {
    if (!this.loaded) return;
    if (on && !this.scratch) {
      const wasPlaying = this.playing;
      this.cuePreview = false;
      this.previewPad = null;
      this.pause();
      this._reversed(); // make the backwards copy now, before the hand starts moving
      this.scratch = { wasPlaying, ticks: [], direction: 0, timer: null };
      this._changed();
    } else if (!on && this.scratch) {
      clearTimeout(this.scratch.timer);
      this._stopSource();
      const { wasPlaying } = this.scratch;
      this.scratch = null;
      if (wasPlaying) this.play();
      this._changed();
    }
  }

  // One movement of the top while it's touched.
  _scratchMove(delta) {
    const sc = this.scratch;
    // The track position follows the hand exactly: each tick is SCRUB_PER_TICK seconds.
    this.pausedAt = Math.max(0, Math.min(this.duration - 0.001, this.pausedAt + delta * SCRUB_PER_TICK));
    // How fast is the hand moving? Ticks in the last 0.05 s → seconds of track per second.
    const now = this.ctx.currentTime;
    sc.ticks = sc.ticks.filter((t) => now - t.at < SCRATCH_WINDOW);
    sc.ticks.push({ at: now, delta });
    const ticks = sc.ticks.reduce((sum, t) => sum + t.delta, 0);
    const speed = Math.max(-SCRATCH_MAX_RATE, Math.min(SCRATCH_MAX_RATE, (ticks * SCRUB_PER_TICK) / SCRATCH_WINDOW));
    const direction = Math.sign(delta);

    // Where does the sound think it is? If it has wandered from the hand, or the hand
    // changed direction, start the sound again from the hand's spot.
    const heard = this.source ? this.anchor.pos + (now - this.anchor.time) * this.anchor.rate : null;
    if (!this.source || direction !== sc.direction || Math.abs(heard - this.pausedAt) > SCRATCH_DRIFT) {
      this._startScratchSource(this.pausedAt, direction, Math.abs(speed));
      sc.direction = direction;
    } else {
      this.source.playbackRate.setValueAtTime(Math.max(0.05, Math.abs(speed)), now);
      this.anchor = { time: now, pos: this.pausedAt, rate: direction * Math.max(0.05, Math.abs(speed)) };
    }
    // The hand stopped moving (but is still on the top): silence, like a held record.
    clearTimeout(sc.timer);
    sc.timer = setTimeout(() => {
      if (this.scratch !== sc) return;
      this._stopSource();
      sc.direction = 0;
    }, SCRATCH_WINDOW * 1000);
    this._changed();
  }

  _startScratchSource(pos, direction, speed) {
    this._stopSource();
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const rate = Math.max(0.05, speed);
    const source = ctx.createBufferSource();
    const fade = ctx.createGain();
    source.buffer = direction < 0 ? this._reversed() : this.buffer;
    source.playbackRate.value = rate;
    fade.gain.setValueAtTime(0, now);
    fade.gain.linearRampToValueAtTime(1, now + FADE);
    source.connect(fade).connect(this.output);
    // Backwards: the same spot in the reversed copy is (length − position).
    source.start(now, direction < 0 ? Math.max(0, this.duration - pos) : pos);
    this.source = source;
    this.fade = fade;
    this.anchor = { time: now, pos, rate: direction * rate };
  }

  // The track backwards (made once, then kept).
  _reversed() {
    if (!this.reversedBuffer) {
      const b = this.buffer;
      const r = new AudioBuffer({ numberOfChannels: b.numberOfChannels, length: b.length, sampleRate: b.sampleRate });
      for (let c = 0; c < b.numberOfChannels; c++) {
        const copy = b.getChannelData(c).slice();
        copy.reverse();
        r.copyToChannel(copy, c);
      }
      this.reversedBuffer = r;
    }
    return this.reversedBuffer;
  }

  // ---------- SYNC ----------
  // Press SYNC on the deck you're bringing in: it takes the other deck's BPM, and if
  // both are playing its beats jump into line with the other deck's beats. It stays
  // locked: if the other deck's tempo changes, this one follows. Press again to turn
  // it off, or move this deck's tempo slider (that hands the tempo back to you).
  toggleSync() {
    if (this.synced) {
      this.synced = false;
      this._changed();
      return;
    }
    const lead = this.other;
    if (!this.loaded || !lead?.loaded) return;
    this.synced = true;
    this._matchTempo();
    if (this.playing && lead.playing) {
      // Work out both positions for the same moment just ahead, and restart there in step.
      const when = this.ctx.currentTime + START_AHEAD;
      const mine = this.positionAt(when);
      this._startSource(mine + this._beatOffset(mine, lead.positionAt(when), lead), when);
    }
    this._changed();
  }

  // Set the tempo so this deck's BPM equals the other deck's BPM (as you hear it).
  _matchTempo() {
    const target = this.other.effectiveBpm();
    const pct = (target / this.bpm - 1) * 100;
    this.tempoPct = Math.max(-SYNC_RANGE, Math.min(SYNC_RANGE, pct));
    this._speedChanged();
  }

  // How far (in seconds of this track) to move from `mine` so that this deck is
  // the same fraction of a beat past a beat as the other deck. Never more than half a beat.
  _beatOffset(mine, theirs, lead) {
    const frac = (b) => b - Math.floor(b);
    let shift = frac(lead.beatAt(theirs)) - frac(this.beatAt(mine)); // in beats
    if (shift >= 0.5) shift -= 1;
    if (shift < -0.5) shift += 1;
    return shift * this.beatLength();
  }

  // ---------- Tempo ----------
  setTempo(pct) {
    this.synced = false; // moving your own tempo slider takes over from SYNC
    this.tempoPct = Math.max(-this.tempoRange, Math.min(this.tempoRange, pct));
    this._speedChanged();
    if (this.other?.synced) this.other._matchTempo(); // a deck synced to this one follows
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
  // when = the moment on the audio clock to start (default: now). Starting a few ms
  // ahead lets two decks be worked out for exactly the same moment (used by SYNC).
  _startSource(pos, when = this.ctx.currentTime) {
    const ctx = this.ctx;
    const now = when;
    if (this.loop?.on && pos >= this.loop.out) this.loop.on = false;
    this._stopSource(now);
    const source = ctx.createBufferSource();
    const fade = ctx.createGain();
    source.buffer = this.buffer;
    const rate = this.rate();
    source.playbackRate.value = rate;
    fade.gain.setValueAtTime(0, now);
    fade.gain.linearRampToValueAtTime(1, now + FADE);
    this._applyLoop(source);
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

  _stopSource(now = this.ctx.currentTime) {
    if (!this.source) return;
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

  // Things the DJ did, like "set hot cue 2" (the lessons check these).
  onEvent(listener) {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener); // call this to stop listening
  }

  _event(event) {
    for (const listener of this.eventListeners) listener(event, this);
  }
}
