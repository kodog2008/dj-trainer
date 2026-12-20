// score.js
// How lessons are scored: every move gets a rating as it happens, moves in a row make a
// combo, and a finished full run earns 1 to 3 stars. 2 stars unlock the next lesson.
//
//   PERFECT  right on the beat (within a quarter of a beat; half a beat for knob moves,
//            which take two hands)
//   GOOD     close enough to count as on time (within the step's slack)
//   LATE     done, but too far from the moment (EARLY if before it)
//   MISS     not done at all (in the full run the app then does it for you, so you can go on)

export const RATINGS = {
  perfect: { label: 'PERFECT', points: 3, colour: '#3ee08f' },
  good: { label: 'GOOD', points: 2, colour: '#36c5f0' },
  late: { label: 'LATE', points: 1, colour: '#ffb020' },
  miss: { label: 'MISS', points: 0, colour: '#ff5c6c' },
};

// Rate a move that was `off` beats from its moment (negative = early).
// perfectWithin: how close counts as perfect; slack: how far still counts as on time.
export function grade(off, slack, perfectWithin = 0.25) {
  const a = Math.abs(off);
  if (a <= perfectWithin) return 'perfect';
  if (a <= Math.max(slack, perfectWithin)) return 'good';
  return 'late';
}

// What to show for a rating: "LATE" becomes "EARLY" when the move came before its moment.
export const ratingLabel = (rating, off = 0) => (rating === 'late' && off < 0 ? 'EARLY' : RATINGS[rating].label);

// Stars for a full run, from each step's rating: 3 points for perfect, 2 good, 1 late, 0 miss.
// 90% or more of the points = 3 stars, 60% or more = 2, anything else (you finished) = 1.
export function starsFor(ratings) {
  const max = ratings.length * 3;
  const got = ratings.reduce((sum, r) => sum + RATINGS[r].points, 0);
  const pct = max ? got / max : 0;
  return { stars: pct >= 0.9 ? 3 : pct >= 0.6 ? 2 : 1, pct: Math.round(pct * 100) };
}

export const STARS_TO_UNLOCK = 2;

// A short sound for each rating, made in code (no sound files), played through the
// mixer's master output so it comes out of the same speakers as the music.
export function playRatingSound(engine, rating) {
  const ctx = engine.mixer.ctx;
  const t = ctx.currentTime;
  const notes = {
    perfect: [[880, 0], [1320, 0.07]], // two quick rising notes
    good: [[988, 0]],
    late: [[392, 0]],
    miss: [[180, 0]],
  }[rating];
  for (const [freq, at] of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = rating === 'miss' ? 'square' : rating === 'late' ? 'triangle' : 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t + at);
    gain.gain.exponentialRampToValueAtTime(rating === 'miss' ? 0.08 : 0.22, t + at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + at + (rating === 'miss' ? 0.2 : 0.16));
    osc.connect(gain).connect(engine.mixer.master);
    osc.start(t + at);
    osc.stop(t + at + 0.25);
  }
}
