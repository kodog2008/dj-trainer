// analyze.js
// Looks at a track's sound and works out:
//   - the waveform picture (how loud each tiny slice of the track is),
//   - the BPM (beats per minute),
//   - where the beats fall, and where bar 1 is.
// Everything happens inside the browser. The music file is never uploaded anywhere.
//
// How BPM detection works, in plain words:
//   1. Cut the track into 5-millisecond slices and measure how loud each slice is,
//      especially in the bass, where the kick drum lives.
//   2. Mark every moment the sound suddenly gets louder (an "onset"): usually a drum hit.
//   3. Look for the gap that repeats most often between onsets. That gap is one beat.
//      (This is called autocorrelation: compare the onsets with a shifted copy of themselves.)
//   4. Fine-tune: try BPMs 0.01 apart and keep the one where the onsets line up best
//      with an evenly spaced grid. The same step tells us where the beats fall.
//   5. Finally, give every clear drum hit its beat number (beat 0, 1, 2...) and draw
//      the best straight line through "beat number vs. time". Its slope is the exact
//      length of one beat. This matters most for short tracks.

export const SLICE_SECONDS = 0.005; // we look at the sound in 5 ms slices

export function analyzeTrack(buffer) {
  const slices = measureSlices(buffer);
  const beat = detectBeat(slices);
  // Sharpen bar 1 to the exact sample where the drum hit starts.
  beat.bar1 = findAttack(buffer, beat.bar1);
  return { ...slices, ...beat };
}

// Step 1 and 2: loudness per slice, and onsets.
export function measureSlices(buffer) {
  const sampleRate = buffer.sampleRate;
  const hop = Math.round(sampleRate * SLICE_SECONDS); // samples per slice
  const count = Math.floor(buffer.length / hop);
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;

  const peaks = new Float32Array(count); // loudest point in each slice (for the waveform)
  const lows = new Float32Array(count); // same, bass only (to colour the kicks)
  const loud = new Float32Array(count); // average loudness of each slice
  const lowLoud = new Float32Array(count); // average loudness of the bass

  // A simple "low-pass filter": it smooths the wave so only sounds below ~150 Hz remain.
  const smooth = Math.exp((-2 * Math.PI * 150) / sampleRate);
  let bass = 0;
  for (let i = 0; i < count; i++) {
    let peak = 0, lowPeak = 0, sum = 0, lowSum = 0;
    for (let s = i * hop; s < (i + 1) * hop; s++) {
      const x = (left[s] + right[s]) * 0.5;
      bass = (1 - smooth) * x + smooth * bass;
      const ax = Math.abs(x), ab = Math.abs(bass);
      if (ax > peak) peak = ax;
      if (ab > lowPeak) lowPeak = ab;
      sum += x * x;
      lowSum += bass * bass;
    }
    peaks[i] = peak;
    lows[i] = lowPeak;
    loud[i] = Math.sqrt(sum / hop);
    lowLoud[i] = Math.sqrt(lowSum / hop);
  }

  // Onset strength: how much louder this slice is than the one before (only rises count).
  // The bass counts double, because in house music the kick drum marks the beat.
  const onsets = new Float32Array(count);
  for (let i = 1; i < count; i++) {
    onsets[i] = 2 * Math.max(0, lowLoud[i] - lowLoud[i - 1]) + Math.max(0, loud[i] - loud[i - 1]);
  }
  return { slice: hop / sampleRate, peaks, lows, onsets, duration: buffer.duration };
}

// Steps 3 and 4: BPM and beat positions.
function detectBeat({ slice, onsets }) {
  const n = onsets.length;
  let max = 0;
  for (let i = 0; i < n; i++) if (onsets[i] > max) max = onsets[i];
  if (max === 0) return { bpm: 120, bar1: 0, detected: false }; // silence

  // Step 3: rough BPM from the most common gap between onsets (first 2 minutes is plenty).
  const usable = Math.min(n, Math.round(120 / slice));
  const shortestGap = Math.floor(60 / 180 / slice); // 180 BPM
  const longestGap = Math.ceil(60 / 70 / slice); // 70 BPM
  let bestScore = -1, bestGap = shortestGap;
  for (let gap = shortestGap; gap <= longestGap; gap++) {
    let match = 0;
    for (let i = 0; i + gap < usable; i++) match += onsets[i] * onsets[i + gap];
    // Gently prefer tempos near 120 BPM, so we don't pick half or double speed.
    const bpm = 60 / (gap * slice);
    const preference = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.6) ** 2);
    if (match * preference > bestScore) {
      bestScore = match * preference;
      bestGap = gap;
    }
  }
  let rough = 60 / (bestGap * slice);
  while (rough < 88) rough *= 2; // keep it in the usual DJ range, 88 to 176 BPM
  while (rough >= 176) rough /= 2;

  // Step 4: fine-tune. Only the clear onsets are needed, which makes this quick.
  const hits = [];
  for (let i = 0; i < n; i++) if (onsets[i] > 0.1 * max) hits.push([i, onsets[i]]);
  const fit = (bpm) => gridFit(hits, 60 / bpm / slice);
  let bpm = rough, bestFit = fit(rough).strength;
  for (let candidate = rough - 2; candidate <= rough + 2; candidate += 0.01) {
    const f = fit(candidate).strength;
    if (f > bestFit) {
      bestFit = f;
      bpm = candidate;
    }
  }
  // Step 5: the straight-line fit through the strong hits.
  bpm = fitLine(hits, max, 60 / bpm / slice, slice) ?? bpm;
  // Most house tracks are a whole number of BPM: snap if we are very close.
  if (Math.abs(bpm - Math.round(bpm)) < 0.03) bpm = Math.round(bpm);
  else bpm = Math.round(bpm * 100) / 100;

  // Where the beats fall: the grid's offset, in slices.
  const period = 60 / bpm / slice;
  const phase = beatOffset(hits, period);
  // Bar 1 = the first beat at (or just before) the first strong drum hit.
  let first = 0;
  while (first < n && onsets[first] < 0.3 * max) first++;
  const k = Math.ceil((first - phase - period / 2) / period);
  // + half a slice: an onset is seen in the slice where it lands, so on average it's half a slice early.
  const bar1 = Math.max(0, (phase + k * period + 0.5) * slice);
  return { bpm, bar1, detected: true };
}

// How well a list of hits lines up with a grid that repeats every `period` slices.
// Each hit is turned into an arrow pointing to where it falls within one beat;
// if they all point the same way, the grid fits. Returns that strength and the offset.
function gridFit(hits, period) {
  let x = 0, y = 0;
  for (const [i, weight] of hits) {
    const angle = (2 * Math.PI * i) / period;
    x += weight * Math.cos(angle);
    y += weight * Math.sin(angle);
  }
  let angle = Math.atan2(y, x);
  if (angle < 0) angle += 2 * Math.PI;
  return { strength: Math.hypot(x, y), phase: (angle / (2 * Math.PI)) * period };
}

// Step 5: number each strong hit that sits on a beat, then find the line
// "time = start + beat number × beat length" that passes closest to all of them
// (the "least squares" line). Returns the BPM, or null if there are too few hits.
function fitLine(hits, max, period, slice) {
  const phase = beatOffset(hits, period);
  const points = [];
  for (const [i, weight] of hits) {
    if (weight < 0.3 * max) continue;
    const k = Math.round((i - phase) / period);
    if (Math.abs(i - phase - k * period) < period * 0.1) points.push([k, i]); // close to a beat line
  }
  if (points.length < 16) return null;
  const count = points.length;
  const meanK = points.reduce((s, [k]) => s + k, 0) / count;
  const meanI = points.reduce((s, [, i]) => s + i, 0) / count;
  let top = 0, bottom = 0;
  for (const [k, i] of points) {
    top += (k - meanK) * (i - meanI);
    bottom += (k - meanK) ** 2;
  }
  if (bottom === 0) return null;
  const slope = top / bottom; // slices per beat
  return 60 / (slope * slice);
}

// Where in the beat do the hits pile up most? Make a tally with one box per slice
// of the beat, add each hit's strength to the box it lands in, and take the fullest box.
// (Averaging all hits doesn't work: hi-hats and bass notes between beats pull the
// average away from the kick drum.)
function beatOffset(hits, period) {
  const boxes = Math.round(period);
  const tally = new Float32Array(boxes);
  for (const [i, weight] of hits) tally[Math.round(((i % period) / period) * boxes) % boxes] += weight;
  let best = 0;
  for (let b = 1; b < boxes; b++) if (tally[b] > tally[best]) best = b;
  return (best / boxes) * period;
}

// Find the exact moment a drum hit starts near time t: the first sample within
// ±12 ms that reaches half the loudest level in that window.
export function findAttack(buffer, t, window = 0.012) {
  const data = buffer.getChannelData(0);
  const sr = buffer.sampleRate;
  const from = Math.max(0, Math.floor((t - window) * sr));
  const to = Math.min(data.length, Math.ceil((t + window) * sr));
  let loudest = 0;
  for (let s = from; s < to; s++) loudest = Math.max(loudest, Math.abs(data[s]));
  if (loudest === 0) return t;
  for (let s = from; s < to; s++) if (Math.abs(data[s]) >= loudest * 0.5) return s / sr;
  return t;
}

// When you click the waveform to set bar 1, snap to the drum hit nearest the click
// (within 60 ms), so you don't have to click with perfect precision.
export function snapToHit(analysis, buffer, t) {
  const { onsets, slice } = analysis;
  const centre = Math.round(t / slice);
  const reach = Math.round(0.06 / slice);
  let best = -1, bestValue = 0;
  for (let i = Math.max(1, centre - reach); i <= Math.min(onsets.length - 1, centre + reach); i++) {
    if (onsets[i] > bestValue) {
      bestValue = onsets[i];
      best = i;
    }
  }
  if (best < 0) return t; // nothing there: use the click as it is
  return findAttack(buffer, (best + 0.5) * slice);
}
