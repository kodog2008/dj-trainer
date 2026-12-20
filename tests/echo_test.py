"""
echo_test.py
Tests Beat FX: Echo (stage 3 of the practice decks), without a real controller.

  1. The sound, rendered offline (faster than real time) from a track of short clicks:
     - the echoes land exactly on the beat, each quieter than the last,
     - BEAT ◀ ▶ lengths (1/4 to 4 beats), and the echo follows the tempo slider,
     - LEVEL/DEPTH 0 = no echoes; a low level gives fewer repeats than a high one,
     - the channel switch: only the chosen channel is echoed,
     - OFF stops new sound going in, but echoes already playing fade out by themselves,
     - "echo out": pulling the channel fader down leaves the echoes ringing.
  2. The FLX4 controls (through a pretend FLX4): ON/OFF lights up, BEAT ◀ ▶, LEVEL/DEPTH,
     the channel switch and FX SELECT all change what the screen says.

Run it (with the app served at http://localhost:8000, from the repo's top folder):
    python3 -m http.server 8000 &
    python3 tests/echo_test.py
"""

import sys
from playwright.sync_api import sync_playwright
from fake_controller_test import FAKE_MIDI, PROFILE_KEY, SENDS_NOTHING, numbers, expected_keys

URL = "http://localhost:8000/index.html#practice"  # the practice screen (decks + drawing)

# Renders a track of clicks through the app's engine and lists every sound it hears:
# [start time, loudness in dB]. `setup` runs before playing; `events` = [[time, code]]
# runs part-way through (the render pauses at that moment, the code runs, it carries on).
RENDER = """async ({ bpm = 120, clicks = [0.1], deck = 1, setup = '', events = [], seconds = 6 }) => {
  const { createEngine } = await import('./js/audio/engine.js');
  const { measureSlices } = await import('./js/audio/analyze.js');
  const sr = 44100;
  const ctx = new OfflineAudioContext(2, sr * seconds, sr);
  const e = createEngine(ctx);
  // A track of short 2 kHz clicks (5 ms each).
  const buf = new AudioBuffer({ length: sr * seconds, sampleRate: sr, numberOfChannels: 2 });
  for (const c of [0, 1]) {
    const x = buf.getChannelData(c);
    for (const t of clicks) for (let i = 0; i < 220; i++) x[Math.round(t * sr) + i] = 0.8 * Math.sin(2 * Math.PI * 2000 * i / sr);
  }
  const d = e.deck(deck);
  d.load(buf, { ...measureSlices(buf), bpm, bar1: 0 }, 'clicks');
  const fx = e.fx, m = e.mixer;
  eval(setup);
  for (const [t, code] of events) ctx.suspend(t).then(() => { eval(code); ctx.resume(); });
  d.play();
  const out = await ctx.startRendering();
  // Find each sound: where the level first rises above a threshold after a quiet gap.
  const x = out.getChannelData(0);
  const found = [];
  let quietSince = 0;
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i]);
    if (a > 1e-4 && i - quietSince > sr * 0.05) {
      let peak = 0;
      for (let j = i; j < Math.min(x.length, i + 400); j++) peak = Math.max(peak, Math.abs(x[j]));
      found.push([i / sr, 20 * Math.log10(peak)]);
    }
    if (a > 1e-4) quietSince = i;
  }
  return found;
}"""


def main():
    failures = []

    def check(ok, text):
        print(("  ok   " if ok else "  FAIL ") + text)
        if not ok:
            failures.append(text)

    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        page = browser.new_page(viewport={"width": 1300, "height": 1000})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script(FAKE_MIDI)
        page.goto(URL)
        js = page.evaluate
        render = lambda **opts: js(RENDER, opts)
        times = lambda found: [round(t, 4) for t, _ in found]

        # ---- 1. The sound ----
        print("Echo on the beat (120 BPM: one beat = 0.5 s; one click at 0.1 s)")
        on = "fx.setLevel(1); fx.toggle();"
        found = render(setup=on)
        gaps = [b[0] - a[0] for a, b in zip(found, found[1:])]
        check(len(found) >= 6 and all(abs(g - 0.5) < 0.0002 for g in gaps),
              f"echoes every beat: {times(found)[:7]} (worst {max(abs(g - 0.5) for g in gaps) * 1000:.2f} ms off)")
        levels = [round(db, 1) for _, db in found]
        check(all(b < a for a, b in zip(levels, levels[1:])), f"each echo quieter than the last: {levels[:6]} dB")
        check(len(render()) == 1, "with Echo off, just the click (no echoes)")

        for index, beats in enumerate([0.25, 0.5, 0.75, 1, 2, 4]):
            moves = "fx.beatLeft();" * 5 + "fx.beatRight();" * index
            f = render(setup=on + moves, seconds=10)
            gap = f[1][0] - f[0][0]
            check(abs(gap - beats * 0.5) < 0.0002, f"BEAT {beats} beat(s): first echo {gap * 1000:.1f} ms after the click (expected {beats * 500:.0f})")

        f = render(setup=on + "d.setTempo(8);")  # +8%: 129.6 BPM
        gap = f[1][0] - f[0][0]
        check(abs(gap - 60 / 129.6) < 0.0002, f"follows the tempo slider: +8% = 129.6 BPM, echo after {gap * 1000:.1f} ms (expected {60000 / 129.6:.1f})")
        f = render(setup=on, events=[[0.3, "d.setTempo(-10);"]], clicks=[0.1, 2.1], seconds=4)
        late = [t for t, _ in f if t > 2.05]
        check(abs((late[1] - late[0]) - 60 / 108) < 0.0002,
              f"tempo changed while playing (to 108 BPM): new echoes {1000 * (late[1] - late[0]):.1f} ms apart (expected {60000 / 108:.1f})")

        lo = render(setup="fx.setLevel(0.2); fx.toggle();", seconds=8)
        hi = render(setup=on, seconds=8)
        audible = lambda f: [t for t, db in f if db > f[0][1] - 40]  # within 40 dB of the click
        check(len(render(setup="fx.setLevel(0); fx.toggle();")) == 1, "LEVEL/DEPTH fully down: no echoes")
        check(1 < len(audible(lo)) < len(audible(hi)),
              f"LEVEL/DEPTH: a low level gives fewer, quieter repeats ({len(audible(lo)) - 1} vs {len(audible(hi)) - 1}), and the first echo is {hi[1][1] - lo[1][1]:.0f} dB louder at full")

        check(len(render(setup=on + "fx.setChannelSwitch(1);")) == 1, "channel switch on 2: deck 1 isn't echoed")
        check(len(render(setup=on + "fx.setChannelSwitch(2);")) > 3, "channel switch on 1&2: deck 1 is echoed")
        check(len(render(setup=on + "fx.setChannelSwitch(1);", deck=2)) > 3, "channel switch on 2: deck 2 is echoed")

        f = render(setup=on, events=[[0.3, "fx.toggle();"]], clicks=[0.1, 2.35])
        t = times(f)
        trail = [x for x in t if x < 2.3]
        check(len(trail) >= 4 and any(abs(x - 2.35) < 0.01 for x in t) and not any(abs(x - 2.85) < 0.01 for x in t),
              f"OFF after the first click: its echoes fade out by themselves ({len(trail) - 1} heard), the second click (2.35 s) gets none")
        f = render(setup=on, events=[[0.3, "m.setFader(1, 0);"]], clicks=[0.1, 2.35])
        t = times(f)
        check(len(t) >= 4 and not any(abs(x - 2.35) < 0.01 for x in t),
              f"echo out: fader pulled down after the click, the echoes keep going ({len(t) - 1} heard), and the track is silent")

        # ---- 2. The FLX4 controls ----
        print("The FLX4's BEAT FX controls")
        controls = js("() => import('./js/controls.js').then(m => m.CONTROLS.map(c => ({id: c.id, type: c.type})))")
        index = {c["id"]: i for i, c in enumerate(controls)}
        profile = {"version": 1, "name": "test", "inputName": "DDJ-FLX4", "createdAt": "2026-12-18T00:00:00Z",
                   "controls": {c["id"]: expected_keys(c, index[c["id"]]) for c in controls if c["id"] not in SENDS_NOTHING},
                   "noMidi": sorted(SENDS_NOTHING), "values": {"fx.channel": [0, 1, 2]}}
        js(f"p => localStorage.setItem('{PROFILE_KEY}', JSON.stringify(p))", profile)
        page.reload()
        page.click("#connect-btn")
        page.wait_for_selector("#midi-status.ok")
        page.wait_for_function("window.djTrainer.engine.decks.every(d => d.loaded)", timeout=15000)
        send = lambda m: js("d => window.fakeSend(d)", m)

        def tap(cid):
            ch, n = numbers(index[cid])
            send([0x90 + ch, n, 127]); send([0x90 + ch, n, 0])

        def cc(cid, value):
            ch, n = numbers(index[cid])
            send([0xB0 + ch, n, value])

        status = lambda: page.inner_text("#fx-status")
        lit = lambda cid: "lit" in (page.get_attribute(f'[data-id="{cid}"]', "class") or "")
        sends = lambda: js("() => window.djTrainer.engine.fx.sends.map(s => s.gain.value)")

        check("ECHO" in status() and "1 beat" in status() and "122.0 BPM" in status() and "OFF" in status(),
              f"the screen shows the echo's settings: \"{status()}\"")
        tap("fx.on")
        page.wait_for_timeout(100)
        check(js("() => window.djTrainer.engine.fx.on") and lit("fx.on") and "ON" in status(), "ON/OFF: Echo on, the button lights up")
        check(sends()[0] > 0.9 and sends()[1] < 0.1, "deck 1's sound goes into the echo, deck 2's doesn't (channel 1)")
        tap("fx.beatRight")
        check("2 beats" in status(), f"BEAT ▶: 2 beats (\"{status().split('·')[1].strip()}\")")
        for _ in range(3):
            tap("fx.beatLeft")
        check("1/2 beat" in status() and "246 ms" in status(), f"BEAT ◀ ×3: 1/2 beat = 246 ms at 122 BPM (\"{status().split('·')[1].strip()}\")")
        ch, n = numbers(index["fx.level"])
        send([0xB0 + ch, n, 32]); send([0xB0 + ch, n + 32, 0])  # a quarter of the way
        check("level 25%" in status(), "LEVEL/DEPTH a quarter of the way: level 25%")
        cc("fx.channel", 1)
        page.wait_for_timeout(100)
        check("channel 2" in status() and "124.0 BPM" in status() and sends()[0] < 0.1 and sends()[1] > 0.9,
              "channel switch on 2: deck 2 is echoed, at deck 2's BPM (124)")
        cc("fx.channel", 2)
        page.wait_for_timeout(100)
        check("channel 1&2" in status() and min(sends()) > 0.9, "channel switch on 1&2: both decks are echoed")
        tap("fx.select")
        check("Only Echo so far" in status(), "FX SELECT: says only Echo is available so far")
        tap("fx.on")
        page.wait_for_timeout(100)
        check(not lit("fx.on") and "OFF" in status() and max(sends()) < 0.1, "ON/OFF again: off, the light goes out")
        page.screenshot(path="tests/last-run.png")

        for e in errors:
            check(False, f"page error: {e}")
        browser.close()

    if failures:
        print(f"FAILED: {len(failures)} check(s)")
        sys.exit(1)
    print("PASSED: Beat FX echo")


if __name__ == "__main__":
    main()
