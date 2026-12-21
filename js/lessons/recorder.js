// recorder.js
// Settings → "Record narration": record your own voice for each line of each lesson.
// Pick a lesson; each line shows the words to say and has Record / Play / Delete.
// The recordings are kept in this browser (narration.js); "Download all" saves them as a
// .zip to put in the project (audio/narration/) so everyone hears them.

import { LESSONS } from './index.js';
import { linesFor, startRecording, saveClip, deleteClip, getClip, createPlayer, downloadAll } from './narration.js';

export function setupRecorder() {
  const $ = (id) => document.getElementById(id);
  const dialog = $('narration-dialog');
  const pick = $('narration-lesson');
  const box = $('narration-lines');
  const player = createPlayer();
  let recording = null; // { clip, rec } while the microphone is on

  const ordered = [...LESSONS].sort((a, b) => a.number - b.number);
  pick.innerHTML = ordered.map((l) => `<option value="${l.id}">Lesson ${l.number}: ${l.title}</option>`).join('');

  const lesson = () => LESSONS.find((l) => l.id === pick.value);
  const status = (text) => ($('narration-status').textContent = text);

  async function render() {
    const l = lesson();
    const lines = linesFor(l);
    box.innerHTML = lines.map((x) => `
      <li data-clip="${x.clip}">
        <div class="nl-when">${x.when}</div>
        <div class="nl-text">${x.text}</div>
        <div class="nl-btns">
          <button class="nl-rec">● Record</button>
          <button class="nl-play" disabled>▶ Play</button>
          <button class="nl-del link" disabled>Delete</button>
          <span class="nl-state">Not recorded</span>
        </div>
      </li>`).join('');
    for (const x of lines) {
      const saved = await getClip(l.id, x.clip).catch(() => null);
      if (saved) showSaved(x.clip, saved.seconds);
    }
  }

  const row = (clip) => box.querySelector(`[data-clip="${clip}"]`);
  function showSaved(clip, seconds) {
    const r = row(clip);
    if (!r) return;
    r.classList.toggle('has', seconds !== null);
    r.querySelector('.nl-play').disabled = seconds === null;
    r.querySelector('.nl-del').disabled = seconds === null;
    r.querySelector('.nl-state').textContent = seconds === null ? 'Not recorded' : `✓ Recorded (${seconds.toFixed(1)} s)`;
  }

  box.addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const clip = btn.closest('li').dataset.clip;
    const l = lesson();
    if (btn.classList.contains('nl-rec')) {
      if (recording?.clip === clip) {
        // Stop and keep it.
        const { blob, seconds } = await recording.rec.stop();
        recording = null;
        btn.textContent = '● Record';
        btn.classList.remove('on');
        await saveClip(l.id, clip, blob, seconds);
        showSaved(clip, seconds);
        status('Saved in this browser.');
        return;
      }
      if (recording) return; // one at a time
      try {
        player.stop();
        recording = { clip, rec: await startRecording() };
        btn.textContent = '■ Stop';
        btn.classList.add('on');
        status('Recording… press Stop when you\'ve said the line.');
      } catch {
        recording = null;
        status('The microphone isn\'t available: allow it for this site in the browser, then try again.');
      }
    } else if (btn.classList.contains('nl-play')) {
      player.play(l.id, clip);
    } else if (btn.classList.contains('nl-del')) {
      await deleteClip(l.id, clip);
      showSaved(clip, null);
      status('Deleted.');
    }
  });

  pick.addEventListener('change', render);
  $('narration-open').addEventListener('click', () => {
    dialog.showModal();
    render();
  });
  $('narration-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', async () => {
    player.stop();
    if (recording) { await recording.rec.stop(); recording = null; }
  });
  $('narration-download').addEventListener('click', async () => {
    const n = await downloadAll();
    status(n ? `Downloaded narration.zip (${n} recording${n === 1 ? '' : 's'}). Unzip it into audio/narration/ in the project and commit it.` : 'Nothing recorded yet.');
  });
}
