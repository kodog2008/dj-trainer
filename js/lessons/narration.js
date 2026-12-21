// narration.js
// The owner's own voice for the lessons, instead of the browser's robot voice.
//
// Every lesson has a few "lines" to record: one for the lesson card ("intro"), one for the
// start of the demo ("start"), one per step ("step-1", "step-2"...) and one at the end ("end").
// The text of each line is what the screen shows at that moment, so you read it out.
//
// Where the recordings live:
//   1. In this browser (IndexedDB, a small database every browser has), right after you record.
//      Only you hear these.
//   2. In the project, in audio/narration/ (for everyone). "Download all" makes a .zip with
//      one file per line plus a list (manifest.json); unzip it into audio/narration/ and
//      commit it, and every visitor hears them.
// A recording in this browser wins over the project's copy, so you can re-record and listen.
//
// Nothing is uploaded anywhere: the recording stays on your computer until you commit it.

import { caption } from './plan.js';

const DB_NAME = 'djtrainer-narration';
const STORE = 'clips';
const PROJECT_DIR = 'audio/narration/';

// ---------- The lines of a lesson ----------
export function linesFor(lesson) {
  const lines = [{ clip: 'intro', when: 'Lesson card', text: `${lesson.goal} ${lesson.whyShort || ''}`.trim() }];
  lines.push({ clip: 'start', when: 'Start of the demo', text: lesson.watchStart || 'The starting position.' });
  lesson.steps.forEach((s, i) => lines.push({ clip: `step-${i + 1}`, when: `Step ${i + 1}`, text: caption(s) }));
  lines.push({ clip: 'end', when: 'End of the demo', text: 'That\'s the whole thing. Your turn!' });
  return lines;
}

// ---------- The database (this browser) ----------
let dbPromise = null;
function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}
async function store(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
  });
}
const keyOf = (lessonId, clip) => `${lessonId}/${clip}`;
export const saveClip = (lessonId, clip, blob, seconds) => store('readwrite', (s) => s.put({ blob, seconds, at: new Date().toISOString() }, keyOf(lessonId, clip)));
export const deleteClip = (lessonId, clip) => store('readwrite', (s) => s.delete(keyOf(lessonId, clip)));
export const getClip = (lessonId, clip) => store('readonly', (s) => s.get(keyOf(lessonId, clip)));
export const allKeys = () => store('readonly', (s) => s.getAllKeys());

// ---------- The project's copies (audio/narration/manifest.json) ----------
let manifest = null; // { "bass-swap/step-2": "bass-swap/step-2.webm", ... }
async function projectFile(lessonId, clip) {
  if (!manifest) {
    try {
      const r = await fetch(`${PROJECT_DIR}manifest.json`, { cache: 'no-cache' });
      manifest = r.ok ? await r.json() : {};
    } catch {
      manifest = {};
    }
  }
  const file = manifest[keyOf(lessonId, clip)];
  return file ? PROJECT_DIR + file : null;
}

// ---------- Playing ----------
// One line at a time: a new one stops the last.
export function createPlayer() {
  const audio = new Audio();
  let url = null; // a recording from this browser is played from a temporary address
  let token = 0;

  function stop() {
    token++;
    audio.pause();
    if (url) URL.revokeObjectURL(url);
    url = null;
  }

  // Play a lesson's line if there's a recording of it (this browser first, then the project).
  async function play(lessonId, clip) {
    stop();
    const mine = token;
    let src = null;
    try {
      const saved = await getClip(lessonId, clip);
      if (saved?.blob) src = url = URL.createObjectURL(saved.blob);
    } catch { /* (no database: fine) */ }
    src ??= await projectFile(lessonId, clip);
    if (!src || mine !== token) return false;
    audio.src = src;
    audio.play().catch(() => {}); // (a browser may refuse sound before the first click: then it's silent)
    return true;
  }

  return {
    play,
    stop,
    pause: () => audio.pause(),
    resume: () => { if (audio.src && audio.currentTime > 0 && !audio.ended) audio.play().catch(() => {}); },
    get playing() { return !audio.paused && !audio.ended; },
  };
}

// ---------- Recording ----------
// Uses the microphone (the browser asks for permission the first time).
export async function startRecording() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const recorder = new MediaRecorder(stream);
  const chunks = [];
  const began = performance.now();
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.start();
  return {
    // Stop: resolves with { blob, seconds }.
    stop: () => new Promise((resolve) => {
      recorder.onstop = () => {
        for (const t of stream.getTracks()) t.stop(); // the microphone light goes off
        resolve({ blob: new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }), seconds: (performance.now() - began) / 1000 });
      };
      recorder.stop();
    }),
  };
}

// The file ending for a recording's type: Chrome records webm, Safari mp4.
export const extensionOf = (type) => (/mp4|aac/.test(type) ? 'm4a' : /ogg/.test(type) ? 'ogg' : 'webm');

// ---------- "Download all": a .zip of every recording in this browser ----------
// A .zip is simple when nothing is compressed ("stored"): for each file a small header,
// the bytes, and at the end a table of contents. CRC-32 is the checksum zip files use.
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function makeZip(files) { // files: [{ name, bytes: Uint8Array }]
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.bytes);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true); // "local file header"
    head.setUint16(4, 20, true); // zip version needed
    head.setUint32(14, crc, true);
    head.setUint32(18, f.bytes.length, true); // size (stored, so the same twice)
    head.setUint32(22, f.bytes.length, true);
    head.setUint16(26, name.length, true);
    parts.push(new Uint8Array(head.buffer), name, f.bytes);
    const dir = new DataView(new ArrayBuffer(46));
    dir.setUint32(0, 0x02014b50, true); // "central directory entry"
    dir.setUint16(4, 20, true);
    dir.setUint16(6, 20, true);
    dir.setUint32(16, crc, true);
    dir.setUint32(20, f.bytes.length, true);
    dir.setUint32(24, f.bytes.length, true);
    dir.setUint16(28, name.length, true);
    dir.setUint32(42, offset, true);
    central.push(new Uint8Array(dir.buffer), name);
    offset += 30 + name.length + f.bytes.length;
  }
  const size = central.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); // "end of central directory"
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}

// Every recording in this browser, as narration.zip (with manifest.json), ready to unzip
// into audio/narration/. Returns how many recordings went in.
export async function downloadAll() {
  const keys = await allKeys();
  const files = [];
  const list = {};
  for (const key of keys) {
    const [lessonId, clip] = key.split('/');
    const saved = await getClip(lessonId, clip);
    if (!saved?.blob) continue;
    const name = `${key}.${extensionOf(saved.blob.type)}`;
    files.push({ name, bytes: new Uint8Array(await saved.blob.arrayBuffer()) });
    list[key] = name;
  }
  files.push({ name: 'manifest.json', bytes: new TextEncoder().encode(JSON.stringify(list, null, 2)) });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(makeZip(files));
  a.download = 'narration.zip';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return files.length - 1;
}
