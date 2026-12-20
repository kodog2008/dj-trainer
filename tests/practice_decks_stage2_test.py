"""
practice_decks_stage2_test.py
Tests stage 2 of the practice decks (hot cues, loops, jog wheel, SYNC) without a
real controller or any real music. All sound is generated in code.

It checks:
  0. The Dec 18 bug: deck 2's pads were learned in another pad mode, so in HOT CUE
     mode they sent "(not learned)" messages. "Relearn pads" fixes it.
  1. Hot cues: a pad saves a spot on the beat, jumps there in step while playing,
     plays while held when paused, and SHIFT + pad deletes it. On the real FLX4,
     SHIFT + pad sends the same note one MIDI channel up, so the test does the same.
  2. Loops: 4 BEAT/EXIT, halving and doubling with CUE/LOOP CALL ◀ ▶, IN and OUT,
     and (rendered offline) that a loop repeats exactly the same sound.
  3. The jog wheel: moves through the track while paused, nudges while playing,
     and the speed goes back to normal when it stops.
  4. SYNC: matches the BPM and lines up the beats, follows the other deck's
     tempo slider, and starts in step when PLAY is pressed on a synced deck.
  5. The big one (rendered offline): two click tracks at 124 and 120 BPM, SYNC
     pressed, and the clicks still land together 32 bars later.

Run it (with the app served on port 8000, see README):
    python3 tests/practice_decks_stage2_test.py
"""

import sys
from playwright.sync_api import sync_playwright
from fake_controller_test import FAKE_MIDI, PROFILE_KEY, SENDS_NOTHING, numbers, expected_keys

URL = "http://localhost:8000/index.html#practice"  # the practice screen (decks + drawing)
PAD_CHANNEL = 15  # the pretend pads send notes on channel 15, and channel 16 with SHIFT (like the FLX4's +1)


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
        send = lambda m: js("d => window.fakeSend(d)", m)

        # A saved setup for the pretend FLX4, with the pads moved to channel 15.
        controls = js("() => import('./js/controls.js').then(m => m.CONTROLS.map(c => ({id: c.id, type: c.type})))")
        index = {c["id"]: i for i, c in enumerate(controls)}
        profile = {"version": 1, "name": "test", "inputName": "DDJ-FLX4", "createdAt": "2026-12-18T00:00:00Z",
                   "controls": {c["id"]: expected_keys(c, index[c["id"]]) for c in controls if c["id"] not in SENDS_NOTHING},
                   "noMidi": sorted(SENDS_NOTHING), "values": {"fx.channel": [0, 1, 2]}}
        pad_note = lambda d, k: (d - 1) * 8 + (k - 1)
        WRONG_MODE_CHANNEL = 13  # deck 2's pads start out learned in the wrong pad mode
        for d in (1, 2):
            for k in range(1, 9):
                channel = PAD_CHANNEL if d == 1 else WRONG_MODE_CHANNEL
                profile["controls"][f"d{d}.pad{k}"] = [f"note:{channel}:{pad_note(d, k)}"]
        js(f"p => localStorage.setItem('{PROFILE_KEY}', JSON.stringify(p))", profile)
        page.reload()
        page.click("#connect-btn")
        page.wait_for_selector("#midi-status.ok")
        page.select_option('[data-deck="1"] .track-pick', 'beat-0')  # practice beat A: 124 BPM, bar 1 at 0.25 s
        page.select_option('[data-deck="2"] .track-pick', 'beat-1')  # practice beat B: 120 BPM
        page.wait_for_timeout(300)

        def press(cid, down=True):
            ch, n = numbers(index[cid])
            send([0x90 + ch, n, 127 if down else 0])

        def tap(cid):
            press(cid); press(cid, False)

        def pad(d, k, down=True, shift=False):
            send([0x90 + PAD_CHANNEL - 1 + (1 if shift else 0), pad_note(d, k), 127 if down else 0])

        def move(cid, value14):
            ch, n = numbers(index[cid])
            send([0xB0 + ch, n, value14 >> 7])
            send([0xB0 + ch, n + 32, value14 & 127])

        def jog_edge(cid, value, times):
            ch, n = numbers(index[cid])
            for _ in range(times):
                send([0xB0 + ch, n + 64, value])  # the pretend jog's edge is on number n + 64

        deck = lambda n, expr: js(f"() => {{ const d = window.djTrainer.engine.deck({n}); return {expr}; }}")
        lit = lambda cid: "lit" in (page.get_attribute(f'[data-id="{cid}"]', "class") or "")
        beat = 60 / 124

        # ---- 0. Relearn pads (the Dec 18 bug) ----
        print("Relearn pads")
        pad(2, 1); pad(2, 1, False)
        check(deck(2, "d.hotCues[0]") is None and "(not learned)" in page.inner_text("#midi-log li"),
              "(setup) deck 2's pads in HOT CUE mode: '(not learned)', nothing happens")
        page.click(".topbar [data-go=settings]")  # Relearn pads is in Settings (it opens the practice screen)
        page.click("#learn-pads-btn")
        check("HOT CUE" in page.inner_text("#learn-hint"), "the Learn hint says to press HOT CUE first")
        for d in (1, 2):
            for k in range(1, 9):
                pad(d, k); pad(d, k, False)
                page.wait_for_timeout(80)  # Learn's listening window (shortened in the test)
        page.wait_for_selector("#learn-bar", state="hidden", timeout=3000)
        saved = js(f"() => JSON.parse(localStorage.getItem('{PROFILE_KEY}')).controls")
        ok = all(saved[f"d{d}.pad{k}"] == [f"note:{PAD_CHANNEL}:{pad_note(d, k)}"] for d in (1, 2) for k in range(1, 9))
        check(ok, "Relearn pads asks for all 16 pads and saves the HOT CUE messages (old ones gone)")
        check(saved["d1.play"] == profile["controls"]["d1.play"], "...and leaves every other control alone")
        pad(2, 1); pad(2, 1, False)
        check(deck(2, "d.hotCues[0]") is not None, "deck 2 pad 1 now sets a hot cue")
        js("() => window.djTrainer.engine.deck(2).deleteHotCue(0)")

        # ---- 1. Hot cues ----
        print("Hot cues")
        js("() => window.djTrainer.engine.deck(1).seek(10.3)")
        pad(1, 1); pad(1, 1, False)
        expected = 0.25 + round((10.3 - 0.25) / beat) * beat
        check(abs(deck(1, "d.hotCues[0]") - expected) < 0.001, f"empty pad 1 saves a hot cue on the nearest beat ({deck(1, 'd.hotCues[0]'):.3f} s)")
        page.wait_for_timeout(50)
        check(lit("d1.pad1") and not lit("d1.pad2"), "pad 1 lights up on the drawing, pad 2 doesn't")

        js("() => window.djTrainer.engine.deck(1).seek(30.1)")
        tap("d1.play")
        page.wait_for_timeout(400)
        before = deck(1, "d.beatAt(d.position()) % 1")
        pad(1, 1); pad(1, 1, False)
        after = deck(1, "{ pos: d.position(), frac: d.beatAt(d.position()) % 1 }")
        check(deck(1, "d.playing") and expected <= after["pos"] < expected + beat,
              f"pad 1 while playing jumps to the hot cue ({after['pos']:.3f} s) and keeps playing")
        check(abs(after["frac"] - before) < 0.03, f"...in step with the beat (was {before:.2f} of a beat, now {after['frac']:.2f})")

        tap("d1.play")  # pause
        js("() => window.djTrainer.engine.deck(1).seek(40)")
        pad(1, 1)
        page.wait_for_timeout(300)
        check(deck(1, "d.playing") and abs(deck(1, "d.cuePoint") - expected) < 0.001, "pad 1 while paused: plays from the hot cue while held")
        pad(1, 1, False)
        check(not deck(1, "d.playing") and abs(deck(1, "d.position()") - expected) < 0.001, "let go: back to the hot cue, paused")

        press("d1.shift")
        pad(1, 1, shift=True); pad(1, 1, False, shift=True)  # SHIFT + pad 1: the shifted message
        press("d1.shift", False)
        page.wait_for_timeout(50)
        check(deck(1, "d.hotCues[0]") is None and not lit("d1.pad1"), "SHIFT + pad 1 deletes the hot cue")
        pad(1, 3, shift=True); pad(1, 3, False, shift=True)  # the shifted message WITHOUT SHIFT held
        check(deck(1, "d.hotCues.every(c => c === null)"), "the shifted message without SHIFT held does nothing")

        # ---- 2. Loops ----
        print("Loops")
        js("() => window.djTrainer.engine.deck(1).seek(20)")
        tap("d1.play")
        page.wait_for_timeout(300)
        tap("d1.loop4")
        loop = deck(1, "{ ...d.loop, beats: d.loopBeats() }")
        check(loop["on"] and abs(loop["beats"] - 4) < 1e-6, "4 BEAT/EXIT starts a 4-beat loop")
        on_beat = deck(1, f"d.beatAt({loop['in']})")
        check(abs(on_beat - round(on_beat)) < 1e-6, f"...starting exactly on a beat (beat {on_beat:.6f})")
        page.wait_for_timeout(2500)  # longer than the loop (1.94 s)
        pos = deck(1, "d.position()")
        check(loop["in"] <= pos < loop["out"], f"after 2.5 s the track is still inside the loop ({pos:.2f} s)")
        page.wait_for_timeout(50)
        check(lit("d1.loop4"), "the loop buttons light up while looping")
        tap("d1.callLeft")
        check(abs(deck(1, "d.loopBeats()") - 2) < 1e-6, "◀ halves the loop: 2 beats")
        page.wait_for_timeout(50)
        check(page.inner_text('[data-deck="1"] .state-badge.loop') == "LOOP 2", "the deck strip shows LOOP 2")
        tap("d1.callRight"); tap("d1.callRight")
        check(abs(deck(1, "d.loopBeats()") - 8) < 1e-6, "▶ twice doubles it twice: 8 beats")
        for _ in range(7):
            tap("d1.callLeft")
        check(abs(deck(1, "d.loopBeats()") - 0.125) < 1e-6, "◀ stops at 1/8 beat")
        page.wait_for_timeout(300)
        pos = deck(1, "d.position()")
        check(loop["in"] <= pos < loop["in"] + beat / 8 + 0.01, f"a 1/8-beat loop keeps the track inside it ({pos - loop['in']:.3f} s past IN)")
        tap("d1.loop4")
        page.wait_for_timeout(600)
        check(not deck(1, "d.loop.on") and deck(1, "d.position()") > loop["in"] + 0.4, "4 BEAT/EXIT again: leaves the loop and plays on")

        tap("d1.loopIn")
        page.wait_for_timeout(1200)
        tap("d1.loopOut")
        loop = deck(1, "{ ...d.loop, beats: d.loopBeats() }")
        check(loop["on"] and abs(loop["beats"] - round(loop["beats"])) < 1e-6 and 2 <= round(loop["beats"]) <= 3,
              f"IN, then OUT 1.2 s later: a {loop['beats']:.0f}-beat loop, IN and OUT on beats")
        page.wait_for_timeout(1500)
        pos = deck(1, "d.position()")
        check(loop["in"] <= pos < loop["out"], "...and it loops")
        tap("d1.play")
        js("() => window.djTrainer.engine.deck(1).seek(50)")
        check(not deck(1, "d.loop.on"), "jumping outside the loop leaves it")

        gaps = js("""async () => {
          const { createEngine } = await import('./js/audio/engine.js');
          const { makeTestBeat } = await import('./js/audio/testbeats.js');
          const { analyzeTrack } = await import('./js/audio/analyze.js');
          // Render 6 s of a 124 BPM click track with a 4-beat loop on bar 1. If the loop is
          // seamless, the clicks stay exactly one beat apart, also where the loop jumps back.
          const ctx = new OfflineAudioContext(1, 44100 * 6, 44100);
          const e = createEngine(ctx);
          const clicks = makeTestBeat({ bpm: 124, style: 'click', bars: 8, sampleRate: 44100 });
          const d = e.deck(1);
          d.load(clicks, analyzeTrack(clicks), 'clicks');
          d.loop4();  // paused on bar 1: loop bar 1
          d.play();
          const x = (await ctx.startRendering()).getChannelData(0);
          const times = []; let quiet = 1e9;
          for (let i = 0; i < x.length; i++) {
            if (Math.abs(x[i]) > 0.05 && quiet > 4410) times.push(i / 44100);
            quiet = Math.abs(x[i]) > 0.05 ? 0 : quiet + 1;
          }
          return times.slice(1).map((t, i) => (t - times[i]) * 1000);
        }""")
        worst = max(abs(g - beat * 1000) for g in gaps)
        check(len(gaps) >= 11 and worst < 0.1,
              f"rendered loop: {len(gaps) + 1} clicks, all one beat apart across 3 loop jumps (worst {worst:.3f} ms off)")

        # ---- 3. The jog wheel ----
        print("Jog wheel")
        js("() => window.djTrainer.engine.deck(1).seek(20)")
        jog_edge("d1.jog", 65, 40)
        moved = deck(1, "d.position()") - 20
        check(abs(moved - 0.1) < 0.001, f"paused: 40 ticks forward move the track {moved * 1000:.0f} ms")
        jog_edge("d1.jog", 63, 40)
        check(abs(deck(1, "d.position()") - 20) < 0.001, "40 ticks back move it back")
        tap("d1.play")
        page.wait_for_timeout(200)
        ch, n = numbers(index["d1.jog"])
        # Turn the edge forwards (3 ticks per message) 12 times, 15 ms apart, then let go.
        drift = js("""msg => new Promise((done) => {
          const d = window.djTrainer.engine.deck(1), ctx = d.ctx;
          const t0 = ctx.currentTime, p0 = d.position();
          let n = 0;
          const turn = () => {
            window.fakeSend(msg);
            if (++n < 12) { setTimeout(turn, 15); return; }
            const fast = d.nudge;
            // How far ahead of normal time the track got, once the wheel has stopped.
            setTimeout(() => setTimeout(() => setTimeout(() => {
              done({ ahead: d.position() - p0 - (ctx.currentTime - t0), fast, after: d.nudge });
            }, 30), 30), 30);
          };
          turn();
        })""", [0xB0 + ch, n + 64, 67])
        check(drift["fast"] > 0.01, f"playing: turning the edge speeds the track up ({drift['fast'] * 100:.1f}% faster)")
        check(drift["ahead"] > 0.005, f"...so it moves ahead of normal time ({drift['ahead'] * 1000:.0f} ms)")
        check(drift["after"] == 0, "the wheel stops: back to normal speed")
        tap("d1.play")

        # Scratching: the TOP of the jog (touch note + turning) while playing.
        def jog_top(value, times):
            for _ in range(times):
                send([0xB0 + ch, n, value])  # the pretend jog's top is on number n

        tap("d1.play")
        page.wait_for_timeout(200)
        send([0x90 + ch, n, 127])  # touch the top
        p0 = deck(1, "d.position()")
        page.wait_for_timeout(200)
        check(not deck(1, "d.playing") and deck(1, "d.position()") == p0 and deck(1, "d.scratch !== null"),
              "touching the top while playing stops the track under your hand")
        jog_top(63, 40)  # 40 ticks backwards
        state = deck(1, "{ pos: d.position(), backwards: d.source?.buffer === d.reversedBuffer, rate: d.source?.playbackRate.value }")
        check(abs(state["pos"] - (p0 - 0.1)) < 0.001, f"turning the top backwards moves the track back ({(state['pos'] - p0) * 1000:.0f} ms)")
        check(state["backwards"] and state["rate"] and state["rate"] > 0, "...and plays the reversed copy, so you hear it backwards")
        reversed_ok = deck(1, "d.reversedBuffer.getChannelData(0)[1000] === d.buffer.getChannelData(0)[d.buffer.length - 1001]")
        check(reversed_ok, "the reversed copy really is the track backwards")
        jog_top(65, 20)
        check(deck(1, "d.source?.buffer === d.buffer"), "turning forwards again plays the track forwards")
        page.wait_for_timeout(200)
        check(deck(1, "d.source === null"), "hand still on the top but not moving: silence, like a held record")
        here = deck(1, "d.position()")
        send([0x90 + ch, n, 0])  # let go
        page.wait_for_timeout(300)
        after = deck(1, "{ playing: d.playing, pos: d.position() }")
        check(after["playing"] and here + 0.2 < after["pos"] < here + 0.45, "let go: it plays on from where your hand left it")
        tap("d1.play")
        stopped = deck(1, "d.position()")
        send([0x90 + ch, n, 127]); jog_top(65, 40); send([0x90 + ch, n, 0])
        page.wait_for_timeout(200)
        after = deck(1, "{ playing: d.playing, pos: d.position() }")
        check(not after["playing"] and abs(after["pos"] - stopped - 0.1) < 0.001, "scratching while paused: moves 100 ms and stays paused")

        # ---- 4. SYNC ----
        print("SYNC")
        phase_gap = """() => {
          // Both decks' beat positions for the SAME moment: how far apart, in beats.
          const e = window.djTrainer.engine, t = e.ctx.currentTime;
          const f = (d) => { const b = d.beatAt(d.positionAt(t)); return b - Math.floor(b); };
          let g = f(e.deck(2)) - f(e.deck(1));
          if (g > 0.5) g -= 1; if (g < -0.5) g += 1;
          return Math.abs(g);
        }"""
        js("() => { const e = window.djTrainer.engine; e.deck(1).seek(10); e.deck(2).seek(12.13); }")
        tap("d1.play"); tap("d2.play")
        page.wait_for_timeout(300)
        check(js(phase_gap) > 0.05, f"before SYNC the beats are apart ({js(phase_gap):.2f} beats)")
        tap("d2.sync")
        check(abs(deck(2, "d.effectiveBpm()") - 124) < 0.001 and deck(2, "d.synced"),
              f"SYNC on deck 2: 120 → {deck(2, 'd.effectiveBpm()'):.3f} BPM")
        page.wait_for_timeout(100)
        gap = js(phase_gap)
        check(gap < 0.005, f"...and the beats line up ({gap * beat * 1000:.2f} ms apart)")
        page.wait_for_timeout(50)
        check(lit("d2.sync") and page.is_visible('[data-deck="2"] .state-badge.sync'), "SYNC lights up on the drawing and the deck strip")
        page.wait_for_timeout(2000)
        gap = js(phase_gap)
        check(gap < 0.005, f"2 s later they're still lined up ({gap * beat * 1000:.2f} ms apart)")
        move("d1.tempo", 8192 - 2000)  # deck 1 a bit faster
        b1, b2 = deck(1, "d.effectiveBpm()"), deck(2, "d.effectiveBpm()")
        check(b1 > 124.5 and abs(b1 - b2) < 0.001, f"deck 1's tempo slider moves: deck 2 follows ({b1:.3f} / {b2:.3f} BPM)")
        page.wait_for_timeout(500)
        check(js(phase_gap) < 0.005, "...and stays lined up")
        move("d2.tempo", 8192)
        check(not deck(2, "d.synced"), "moving deck 2's own tempo slider turns its SYNC off")
        tap("d2.sync")
        tap("d2.play")  # pause deck 2 while synced ...
        js("() => window.djTrainer.engine.deck(2).seek(30.07)")
        tap("d2.play")  # ... and press PLAY again
        page.wait_for_timeout(100)
        gap = js(phase_gap)
        check(gap < 0.005, f"PLAY on a synced deck starts in step ({gap * beat * 1000:.2f} ms apart)")
        tap("d2.sync")
        check(not deck(2, "d.synced"), "pressing SYNC again turns it off")
        tap("d1.play"); tap("d2.play")

        # ---- 5. Locked for 32 bars (rendered offline) ----
        print("SYNC over 32 bars (rendered offline)")
        result = js("""async () => {
          const { createEngine } = await import('./js/audio/engine.js');
          const { makeTestBeat } = await import('./js/audio/testbeats.js');
          const { analyzeTrack } = await import('./js/audio/analyze.js');
          const rate = 44100, seconds = 74;
          // Render the same mix twice: once hearing only deck 1, once only deck 2.
          async function render(only) {
            const ctx = new OfflineAudioContext(1, rate * seconds, rate);
            const e = createEngine(ctx);
            const a = makeTestBeat({ bpm: 124, style: 'click', bars: 40, sampleRate: rate });
            const b = makeTestBeat({ bpm: 120, style: 'click', bars: 44, startAt: 0.4, sampleRate: rate });
            e.deck(1).load(a, analyzeTrack(a), 'A');
            e.deck(2).load(b, analyzeTrack(b), 'B');
            e.mixer.setFader(only === 1 ? 2 : 1, 0);
            e.deck(1).play();
            e.deck(2).seek(0.4 + 0.17);  // start deck 2 a bit off the beat
            e.deck(2).play();
            e.deck(2).toggleSync();
            return (await ctx.startRendering()).getChannelData(0);
          }
          const one = await render(1), two = await render(2);
          // Click times (in ms) between 64 s and 72 s: the first sample of each click.
          const clicks = (x) => {
            const out = []; let quiet = 0;
            for (let i = 64 * rate; i < 72 * rate; i++) {
              if (Math.abs(x[i]) > 0.05 && quiet > rate * 0.1) out.push(i / rate * 1000);
              quiet = Math.abs(x[i]) > 0.05 ? 0 : quiet + 1;
            }
            return out;
          };
          const c1 = clicks(one), c2 = clicks(two);
          const gaps = c1.map((t) => Math.min(...c2.map((u) => Math.abs(u - t))));
          return { n1: c1.length, n2: c2.length, worst: Math.max(...gaps) };
        }""")
        bars = 64 / (4 * 60 / 124)
        check(result["n1"] >= 15 and result["n1"] == result["n2"], f"found {result['n1']} and {result['n2']} clicks in the window (bars {bars:.0f} to {bars + 4:.0f})")
        check(result["worst"] < 1, f"after more than 32 bars the clicks still land together (worst gap {result['worst']:.2f} ms)")

        for e in errors:
            check(False, f"page error: {e}")
        browser.close()

    if failures:
        print(f"FAILED: {len(failures)} check(s)")
        sys.exit(1)
    print("PASSED: practice decks, stage 2")


if __name__ == "__main__":
    main()
