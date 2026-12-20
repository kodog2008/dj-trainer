// build_catalog.mjs: builds the Playground's built-in song list (js/playground/catalog.js).
//
// It reads tools/songlist.txt ("Artist - Title | Genre" lines), looks each song up on GetSongBPM through the
// live site's server function (which holds the key), and saves title, artist, BPM, Camelot key, the genre
// from the list (for the Playground's genre filter) and the artist's genres from GetSongBPM. GetSongBPM's data is licensed CC BY 4.0, so it may be saved and reused with credit
// (the Playground shows "Song data from GetSongBPM.com" on every page).
//
// Run it again to refresh the BPMs and keys, or after adding songs to the list:
//     node tools/build_catalog.mjs
// It waits a moment between songs, so it takes a few minutes. Songs GetSongBPM doesn't know are listed
// at the end (and left out of the app).

import { readFileSync, writeFileSync } from 'node:fs';
import { lookupLine } from '../js/playground/lookup.js';

const SITE = process.env.SITE || 'https://dj-trainer-sigma.vercel.app';
const here = new URL('.', import.meta.url);
const lines = readFileSync(new URL('songlist.txt', here), 'utf8')
  .split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ask(params) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(`${SITE}/api/songbpm?${new URLSearchParams(params)}`);
    if (r.status === 429 || r.status >= 500) { await sleep(5000); continue; } // busy: wait and try again
    const data = await r.json();
    if (data.error) throw new Error(data.error);
    return data;
  }
  throw new Error('GetSongBPM is busy');
}

const songs = [];
const missing = [];
const seen = new Set();
for (const [i, full] of lines.entries()) {
  const [line, genre = null] = full.split(/\s+\|\s+(?=[^|]+$)/); // "Artist - Title | Genre"
  const song = await lookupLine(ask, line);
  if (song && !seen.has(song.id)) {
    seen.add(song.id);
    songs.push({ ...song, genre, asked: line });
  } else if (!song) {
    missing.push(line);
  }
  process.stdout.write(`\r${i + 1} of ${lines.length}: ${songs.length} found, ${missing.length} not found   `);
  await sleep(400);
}

const today = new Date().toISOString().slice(0, 10);
const out = `// catalog.js: the Playground's built-in song list (made by tools/build_catalog.mjs; don't edit by hand).
// ${songs.length} well-known house, dance and dance-pop songs, with BPM and key from GetSongBPM.com
// (data licensed CC BY 4.0: https://creativecommons.org/licenses/by/4.0/), looked up on ${today}.
// BPMs under 80 were doubled (marked doubled: true) and over 190 halved: GetSongBPM had counted them at half or double speed.

export const CATALOG_DATE = '${today}';

export const CATALOG = [
${songs.map(({ asked, ...s }) => '  ' + JSON.stringify(s)).join(',\n')},
];
`;
writeFileSync(new URL('../js/playground/catalog.js', here), out);
console.log(`\n\nSaved ${songs.length} songs to js/playground/catalog.js.`);
if (missing.length) console.log(`Not found on GetSongBPM (${missing.length}):\n  ${missing.join('\n  ')}`);
