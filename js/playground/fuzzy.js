// fuzzy.js: instant, typo-tolerant search over songs the app already knows (the built-in list + My songs).
// No network: it runs on every key press. "feel so cloes" finds "Feel So Close".
//
// How it scores: the search and each song ("title artist") are split into words. Every word typed must match
// a word of the song, either as the start of it (so half-typed words work: "feel so cl") or with a small typo
// (1 letter wrong in words of 3-6 letters, 2 in longer words; swapped letters count as one). Exact words
// score highest, then starts, then typos. Title words count more than artist words.

// Lower case, no accents or punctuation (but keeps every word, unlike lookup.js's norm).
export function words(text) {
  return String(text ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9$ ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

// How many single-letter changes turn a into b (insert, delete, replace, or swap two neighbours).
// Stops early (returns max + 1) once it's clearly more than max.
export function typos(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}

const allowed = (w) => (w.length >= 7 ? 2 : w.length >= 3 ? 1 : 0);

// How well one typed word matches one song word: 1 exact, 0.85 start of it, less with typos, 0 no match.
function wordScore(q, w, last) {
  if (q === w) return 1;
  if (w.startsWith(q) && (last || q.length >= 3)) return 0.85;
  const n = allowed(q);
  if (!n) return 0;
  // A typo in a half-typed last word: compare with the start of the song word.
  const t = Math.min(typos(q, w, n), last && w.length > q.length ? typos(q, w.slice(0, q.length), n) : n + 1);
  return t <= n ? 0.75 - 0.15 * t : 0;
}

// Scores one song for the search (0 = no match). Each song is { title, artist }.
export function scoreSong(query, song) {
  const q = words(query);
  if (!q.length) return 0;
  const title = words(song.title);
  const artist = words(song.artist);
  let total = 0;
  for (const [i, qw] of q.entries()) {
    const last = i === q.length - 1;
    const t = Math.max(0, ...title.map((w) => wordScore(qw, w, last)));
    const a = Math.max(0, ...artist.map((w) => wordScore(qw, w, last))) * 0.8; // artist words count a bit less
    const best = Math.max(t, a);
    if (!best) return 0; // every typed word has to match something
    total += best;
  }
  // A bonus when the title starts the way the search does ("one more" → "One More Time").
  const starts = title.join(' ').startsWith(q.join(' ')) ? 0.3 : 0;
  return total / q.length + starts;
}

// The best `count` songs for a search, best first. Songs marked `mine` win ties.
export function searchSongs(query, songs, count = 8) {
  if (words(query).join('').length < 2) return [];
  return songs
    .map((s) => ({ s, score: scoreSong(query, s) + (s.mine ? 0.01 : 0) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || String(a.s.title).localeCompare(b.s.title))
    .slice(0, count)
    .map((x) => x.s);
}
