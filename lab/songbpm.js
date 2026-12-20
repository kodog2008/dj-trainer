// Helpers for the song lookup test page (lab/songbpm.html). Kept separate so a test can check them.

// GetSongBPM gives keys in "Open Key" notation: a number 1-12 plus d (major) or m (minor),
// e.g. "1d" = C major, "1m" = A minor. DJs (and rekordbox) use the Camelot wheel instead:
// "8B" = C major, "8A" = A minor. Both wheels go round in the same order, just numbered 7 apart,
// so: Camelot number = Open Key number + 7 (wrapping round after 12), d -> B, m -> A.
export function toCamelot(openKey) {
  const m = /^(\d{1,2})\s*([dm])$/i.exec(String(openKey ?? '').trim());
  if (!m) return null;
  const n = Number(m[1]);
  if (n < 1 || n > 12) return null;
  return `${((n + 6) % 12) + 1}${m[2].toLowerCase() === 'd' ? 'B' : 'A'}`;
}

// Turns whatever GetSongBPM sent into a simple list: { title, artist, bpm, key, openKey, url }.
// Its answers put the list under different names (search, tempo, key...), so take the first list found,
// and read each field from whichever name it uses.
export function songsFrom(data) {
  if (!data || typeof data !== 'object') return [];
  let list = Object.values(data).find(Array.isArray);
  if (!list && data.song && typeof data.song === 'object') list = [data.song]; // one song by id
  if (!list) return [];
  return list
    .filter((s) => s && typeof s === 'object')
    .map((s) => ({
      title: s.title ?? s.song_title ?? '?',
      artist: (s.artist && (s.artist.name ?? s.artist)) || s.artist_name || '?',
      bpm: s.tempo != null && s.tempo !== '' ? Number(s.tempo) : null,
      key: s.key_of ?? null,
      openKey: s.open_key ?? null,
      // Only links back to GetSongBPM itself (their rule asks for links; nothing else is trusted as a link).
      url: /^https:\/\/getsongbpm\.com\//.test(s.uri ?? s.song_uri ?? '') ? (s.uri ?? s.song_uri) : null,
    }));
}
