// build_covers.mjs: finds a small album cover for each song in the built-in list (js/playground/catalog.js)
// with Apple's iTunes Search API, and writes js/playground/covers.js.
//
// Only the picture's address and the song's Apple Music page are saved, never the picture itself
// (Apple's rules: the cover is shown next to an Apple Music badge linking to the song). Apple allows about
// 20 searches a minute, so this waits 3.1 seconds between songs: 310 songs take about 16 minutes.
//     node tools/build_covers.mjs
// Songs Apple doesn't have (or a different song came back) get no entry: the app shows initials for them.

import { writeFileSync } from 'node:fs';
import { CATALOG } from '../js/playground/catalog.js';
import { pickResult, searchUrl } from '../js/playground/art.js';
import { norm } from '../js/playground/lookup.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = {};
let missing = 0;
for (const [i, s] of CATALOG.entries()) {
  let found = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(searchUrl(s.title, s.artist));
      if (r.status === 403 || r.status === 429) { await sleep(60000); continue; } // too fast: wait a minute
      found = pickResult((await r.json()).results, s.title, s.artist);
      break;
    } catch { await sleep(5000); }
  }
  if (found) out[`${norm(s.title)}|${norm(s.artist)}`] = found;
  else missing++;
  process.stdout.write(`\r${i + 1} of ${CATALOG.length}: ${Object.keys(out).length} covers, ${missing} not found   `);
  await sleep(3100);
}

const today = new Date().toISOString().slice(0, 10);
writeFileSync(new URL('../js/playground/covers.js', import.meta.url), `// covers.js: small album covers for the built-in song list (made by tools/build_covers.mjs on ${today}; don't edit by hand).
// From Apple's iTunes Search API: the picture's address (on Apple's servers), the song's Apple Music page, and its
// length in milliseconds. Shown only next to an Apple Music badge linking to the song (see art.js).

export const COVERS = ${JSON.stringify(out, null, 0).replace(/\},"/g, '},\n  "').replace(/^\{/, '{\n  ').replace(/\}$/, ',\n}')};
`);
console.log(`\nSaved ${Object.keys(out).length} covers (${missing} not found).`);
