// demo.js
// Plays a lesson's demo script (made by plan.js) on the real practice decks: the music
// plays, the drawing's knobs turn and faders slide exactly as your hands should, and a
// caption explains each move. It can speak the captions (the browser's built-in voice),
// pause, and run at half speed.
//
// How it keeps time: most waits are "until deck 2 reaches beat 64", so pausing the decks
// pauses the demo too, and half speed slows everything (the decks play at half speed).

export function createDemo({ engine, perform, onCaption, onEnd, onStep = () => {} }) {
  let script = [];
  let i = 0;
  let running = false;
  let paused = false;
  let speed = 1;
  let narrate = false;
  let waitLeft = null; // seconds left of a { wait }
  let glides = []; // knobs/faders moving right now
  let startAts = []; // decks to start by themselves at a beat
  let resumeDecks = []; // which decks to restart after a pause
  let last = 0;

  const deck = (n) => engine.deck(n);
  const beatOf = (n) => deck(n).beatAt(deck(n).position());

  function say(text) {
    onCaption(text);
    if (!narrate || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = speed < 1 ? 0.85 : 1.05;
    speechSynthesis.speak(u);
  }

  function press(id) {
    perform(id, { pressed: true });
    setTimeout(() => perform(id, { pressed: false }), 180); // let go a moment later, like a finger
  }

  function start(newScript) {
    script = newScript;
    i = 0;
    waitLeft = null;
    glides = [];
    startAts = [];
    paused = false;
    running = true;
    for (const k of engine.decks) k.setSpeed(speed);
    last = performance.now();
    requestAnimationFrame(frame);
  }

  function frame(now) {
    if (!running) return;
    const dt = (now - last) / 1000;
    last = now;
    if (!paused) advance(dt);
    if (running) requestAnimationFrame(frame);
  }

  // Do everything that's due now.
  function advance(dt) {
    // Knobs and faders in the middle of a move: where they should be at this beat.
    glides = glides.filter((g) => {
      const t = Math.max(0, Math.min(1, (beatOf(g.deck) - g.b0) / (g.b1 - g.b0)));
      perform(g.id, { value: g.from + (g.to - g.from) * t });
      return t < 1;
    });
    // Decks that start by themselves (when practising a later step).
    startAts = startAts.filter((a) => {
      if (deck(a.deck).playing) return false; // (already playing: nothing to do)
      if (beatOf(a.main) < a.beat) return true;
      press(`d${a.deck}.play`);
      return false;
    });
    while (i < script.length) {
      const it = script[i];
      if (it.wait !== undefined) {
        if (waitLeft === null) waitLeft = it.wait / speed;
        waitLeft -= dt;
        dt = 0;
        if (waitLeft > 0) return;
        waitLeft = null;
      } else if (it.until !== undefined) {
        if (beatOf(it.deck) < it.until) return;
      } else if (it.step !== undefined) {
        onStep(it.step);
      } else if (it.say) {
        say(it.say);
      } else if (it.press) {
        press(it.press);
      } else if (it.set) {
        for (const [id, g] of Object.entries(it.set)) perform(id, { value: g.to ?? (g.min !== undefined ? 1 : 0) });
      } else if (it.glide) {
        glides.push(it.glide);
      } else if (it.startAt) {
        startAts.push(it.startAt);
      } else if (it.end) {
        if (glides.length) return; // let the last move finish
        stop();
        onEnd();
        return;
      }
      i++;
    }
  }

  function stop() {
    running = false;
    paused = false;
    if (window.speechSynthesis) speechSynthesis.cancel();
    for (const k of engine.decks) {
      k.pause();
      k.setSpeed(1);
    }
  }

  function pause() {
    if (!running || paused) return;
    paused = true;
    resumeDecks = engine.decks.filter((k) => k.playing);
    for (const k of resumeDecks) k.pause();
    if (window.speechSynthesis) speechSynthesis.pause();
  }

  function resume() {
    if (!paused) return;
    paused = false;
    last = performance.now();
    for (const k of resumeDecks) k.play(); // deck 1 first, so a synced deck 2 lines up with it
    if (window.speechSynthesis) speechSynthesis.resume();
  }

  return {
    start,
    stop,
    pause,
    resume,
    get running() { return running; },
    get paused() { return paused; },
    get speed() { return speed; },
    get progress() { return script.length ? i / script.length : 0; }, // how far through, 0 to 1
    setSpeed(x) {
      speed = x;
      if (running) for (const k of engine.decks) k.setSpeed(x);
    },
    setNarrate(on) {
      narrate = on;
      if (!on && window.speechSynthesis) speechSynthesis.cancel();
    },
  };
}
