"""
practice_decks_test.py
Tests the practice decks (Milestone 2) without a real controller or any real music.
All sound is generated in code (see js/audio/testbeats.js).

It checks:
  1. BPM detection and bar 1 on practice beats and click tracks at several tempos.
  2. Loading: a practice beat, and a music FILE dropped onto a deck (and that
     nothing is uploaded while the file is read).
  3. The FLX4 controls through the pretend controller: PLAY, CUE, tempo slider,
     and every mixer control.
  4. The mixer really changes the SOUND: the app's audio is rendered offline
     (computed faster than real time) and measured.
  5. Fixing the beat grid: setting bar 1 by clicking the waveform, and tap tempo.

Run it (with the app served on port 8000, see README):
    python3 tests/practice_decks_test.py
"""

import sys
from playwright.sync_api import sync_playwright
from fake_controller_test import FAKE_MIDI, PROFILE_KEY, SENDS_NOTHING, numbers, expected_keys

URL = "http://localhost:8000/index.html#practice"  # the practice screen (decks + drawing)


def main():
    failures = []

    def check(ok, text):
        print(("  ok   " if ok else "  FAIL ") + text)
        if not ok:
            failures.append(text)

    with sync_playwright() as p:
        # Headless Chrome is allowed to play sound without a click first.
        browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        page = browser.new_page(viewport={"width": 1300, "height": 1000})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script(FAKE_MIDI)
        page.goto(URL)
        js = page.evaluate
        send = lambda m: js("d => window.fakeSend(d)", m)

        # ---- 1. BPM detection ----
        print("BPM detection")
        results = js("""async () => {
          const { makeTestBeat } = await import('./js/audio/testbeats.js');
          const { analyzeTrack } = await import('./js/audio/analyze.js');
          const cases = [[124,'house',0.25,0],[120,'house',0.25,1],[128,'house',0.37,0],[122.5,'house',0.4,1],
                         [95,'house',0.2,0],[124,'click',0.3,0],[174,'click',0.1,0]];
          return cases.map(([bpm, style, startAt, variant]) => {
            const a = analyzeTrack(makeTestBeat({ bpm, style, startAt, variant, bars: 64 }));
            return { bpm, style, got: a.bpm, bar1Error: Math.abs(a.bar1 - startAt) * 1000 };
          });
        }""")
        for r in results:
            check(abs(r["got"] - r["bpm"]) < 0.01 and r["bar1Error"] < 1,
                  f"{r['style']} {r['bpm']} BPM: detected {r['got']}, bar 1 off by {r['bar1Error']:.2f} ms")

        # ---- 2. Loading ----
        print("Loading")
        check(page.is_visible(".note-rekordbox"), "the 'close rekordbox' note is shown")
        page.select_option('[data-deck="1"] .track-pick', 'beat-0')
        page.select_option('[data-deck="2"] .track-pick', 'beat-1')
        page.wait_for_timeout(300)
        page.wait_for_timeout(100)  # one screen redraw
        check(page.inner_text('[data-deck="1"] .bpm') == "124.00" and page.inner_text('[data-deck="2"] .bpm') == "120.00",
              "practice beats load on both decks with the right BPM")
        # Drop a WAV file (made in the page) onto deck 2, and watch for any network use.
        requests = []
        page.on("request", lambda r: requests.append(r.url))
        js("""async () => {
          const { makeTestBeat } = await import('./js/audio/testbeats.js');
          const buffer = makeTestBeat({ bpm: 126, bars: 16, variant: 1, startAt: 0.5 });
          // Turn the sound into a WAV file: a small header, then the samples as 16-bit numbers.
          const data = buffer.getChannelData(0), n = data.length;
          const bytes = new DataView(new ArrayBuffer(44 + n * 2));
          const text = (o, s) => [...s].forEach((c, i) => bytes.setUint8(o + i, c.charCodeAt(0)));
          text(0, 'RIFF'); bytes.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt ');
          bytes.setUint32(16, 16, true); bytes.setUint16(20, 1, true); bytes.setUint16(22, 1, true);
          bytes.setUint32(24, buffer.sampleRate, true); bytes.setUint32(28, buffer.sampleRate * 2, true);
          bytes.setUint16(32, 2, true); bytes.setUint16(34, 16, true); text(36, 'data'); bytes.setUint32(40, n * 2, true);
          for (let i = 0; i < n; i++) bytes.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i])) * 32767, true);
          const file = new File([bytes.buffer], 'my test track.wav', { type: 'audio/wav' });
          const drop = new DataTransfer(); drop.items.add(file);
          document.querySelector('[data-deck="2"]').dispatchEvent(new DragEvent('drop', { dataTransfer: drop, bubbles: true, cancelable: true }));
        }""")
        page.wait_for_function("() => document.querySelector('[data-deck=\"2\"] .track-name').textContent === 'my test track'", timeout=10000)
        d2 = js("() => { const d = window.djTrainer.engine.deck(2); return { bpm: d.bpm, bar1: d.bar1 }; }")
        check(abs(d2["bpm"] - 126) < 0.01 and abs(d2["bar1"] - 0.5) < 0.002, f"dropped WAV file loads: {d2['bpm']} BPM, bar 1 at {d2['bar1']:.4f} s")
        check(not requests, f"nothing was sent over the network while reading the file {requests or ''}")
        page.select_option('[data-deck="2"] .track-pick', 'beat-1')  # back to practice beat B
        page.wait_for_timeout(200)

        # ---- 3. The FLX4 controls ----
        print("FLX4 controls")
        controls = js("() => import('./js/controls.js').then(m => m.CONTROLS.map(c => ({id: c.id, type: c.type})))")
        index = {c["id"]: i for i, c in enumerate(controls)}
        by_id = {c["id"]: c for c in controls}
        profile = {"version": 1, "name": "test", "inputName": "DDJ-FLX4", "createdAt": "2026-12-13T00:00:00Z",
                   "controls": {c["id"]: expected_keys(c, index[c["id"]]) for c in controls if c["id"] not in SENDS_NOTHING},
                   "noMidi": sorted(SENDS_NOTHING), "values": {"fx.channel": [0, 1, 2]}}
        js(f"p => localStorage.setItem('{PROFILE_KEY}', JSON.stringify(p))", profile)
        page.reload()
        page.click("#connect-btn")
        page.wait_for_selector("#midi-status.ok")
        page.select_option('[data-deck="1"] .track-pick', 'beat-0')
        page.select_option('[data-deck="2"] .track-pick', 'beat-1')
        page.wait_for_timeout(300)

        def press(cid, down=True):
            ch, n = numbers(index[cid])
            send([0x90 + ch, n, 127 if down else 0])

        def move(cid, value14):
            """Move a knob/fader: coarse then fine message, like the FLX4 (value 0-16383)."""
            ch, n = numbers(index[cid])
            send([0xB0 + ch, n, value14 >> 7])
            send([0xB0 + ch, n + 32, value14 & 127])

        deck = lambda n, expr: js(f"() => {{ const d = window.djTrainer.engine.deck({n}); return {expr}; }}")

        press("d1.play"); press("d1.play", False)
        page.wait_for_timeout(1000)
        pos = deck(1, "d.position() - d.bar1")
        check(deck(1, "d.playing") and 0.8 < pos < 1.3, f"PLAY starts deck 1 (moved {pos:.2f} s in 1 s)")

        move("d1.tempo", 16383)  # slider at the back end ("−")
        check(abs(deck(1, "d.effectiveBpm()") - 111.6) < 0.01, f"tempo slider at '−' end: {deck(1, 'd.effectiveBpm()'):.2f} BPM (124 − 10%)")
        move("d1.tempo", 0)  # front end ("+")
        check(abs(deck(1, "d.effectiveBpm()") - 136.4) < 0.01, f"tempo slider at '+' end: {deck(1, 'd.effectiveBpm()'):.2f} BPM (124 + 10%)")
        move("d1.tempo", 8192 - 300)  # a little towards "+"
        bpm = deck(1, "d.effectiveBpm()")
        check(124 < bpm < 124.5, f"fine tempo steps work (14-bit): {bpm:.3f} BPM")
        before = deck(1, "d.position()")
        move("d1.tempo", 8192)  # middle
        jump = abs(deck(1, "d.position()") - before)
        check(deck(1, "d.effectiveBpm()") == 124 and jump < 0.05, f"tempo middle = exactly 124.00, and the track didn't jump ({jump * 1000:.0f} ms)")
        # The strip's text is updated on the next screen redraw, so give it a moment.
        try:
            page.wait_for_function("() => document.querySelector('[data-deck=\"1\"] .bpm').textContent === '124.00'", timeout=2000)
            shown = True
        except Exception:
            shown = False
        check(shown, "the deck strip shows the BPM")

        press("d1.cue"); press("d1.cue", False)
        check(not deck(1, "d.playing") and deck(1, "d.position() === d.cuePoint"), "CUE while playing: back to the cue point, paused")
        press("d1.cue")
        page.wait_for_timeout(300)
        check(deck(1, "d.playing"), "CUE held on the cue point: plays while held")
        press("d1.cue", False)
        check(not deck(1, "d.playing") and deck(1, "d.position() === d.cuePoint"), "CUE let go: back to the cue point")
        press("d1.cue")
        press("d1.play"); press("d1.play", False)  # PLAY while holding CUE
        press("d1.cue", False)
        check(deck(1, "d.playing"), "PLAY while holding CUE: keeps playing after CUE is let go")
        press("d1.play"); press("d1.play", False)
        js("() => window.djTrainer.engine.deck(1).seek(10.3)")
        press("d1.cue"); press("d1.cue", False)
        cue = deck(1, "d.cuePoint")
        expected = 0.25 + round((10.3 - 0.25) / (60 / 124)) * (60 / 124)
        check(abs(cue - expected) < 0.001, f"CUE while paused elsewhere: new cue point snapped to the nearest beat ({cue:.3f} s)")

        state = lambda expr: js(f"() => {{ const m = window.djTrainer.engine.mixer; return {expr}; }}")
        move("m1.low", 0)
        check(state("m.state[0].low") == -26, "LOW EQ fully left = −26 dB")
        move("m1.low", 16383)
        check(state("m.state[0].low") == 6, "LOW EQ fully right = +6 dB")
        move("m1.low", 8192)
        check(state("m.state[0].low") == 0, "LOW EQ in the middle = 0 dB")
        move("m2.hi", 0); move("m2.mid", 16383)
        check(state("[m.state[1].hi, m.state[1].mid]") == [-26, 6], "HI and MID EQ on channel 2")
        move("m1.trim", 0)
        check(state("m.state[0].trim") == 0, "TRIM fully left = silent")
        move("m1.trim", 16383)
        check(abs(state("20 * Math.log10(m.state[0].trim)") - 9) < 0.01, "TRIM fully right = +9 dB")
        move("m1.cfx", 0)
        check(round(state("m.state[0].lowPass")) == 150, "CFX left: cuts the highs (low-pass at 150 Hz)")
        move("m1.cfx", 16383)
        check(round(state("m.state[0].highPass")) == 6000, "CFX right: cuts the lows (high-pass at 6000 Hz)")
        move("m1.cfx", 8192)
        check(state("[m.state[0].lowPass, m.state[0].highPass]") == [20000, 10], "CFX middle: filter off")
        move("m1.fader", 0)
        check(state("m.state[0].fader") == 0, "channel fader down = silent")
        move("mx.crossfader", 0)
        page.wait_for_timeout(150)
        gains = state("[m.channels[0].cross.gain.value, m.channels[1].cross.gain.value]")
        check(gains[0] > 0.99 and gains[1] < 0.01, f"crossfader left: only deck 1 ({gains[0]:.2f}, {gains[1]:.2f})")

        # ---- 4. The mixer changes the actual sound ----
        print("Sound (rendered offline)")
        levels = js("""async () => {
          const { createEngine } = await import('./js/audio/engine.js');
          // Render 4 seconds of practice beat A through the mixer, with some settings.
          async function render(settings) {
            const ctx = new OfflineAudioContext(2, 44100 * 4, 44100);
            const e = createEngine(ctx);
            e.loadPracticeBeat(1, 0);
            settings(e.mixer);
            e.deck(1).play();
            const out = await ctx.startRendering();
            const x = out.getChannelData(0);
            // "bass" = the wave smoothed so only the lows remain.
            // "highs" = how much the wave changes from one sample to the next: slow bass waves
            // hardly change, hi-hats and claps change a lot, so this measures the treble.
            // Measure from 0.5 s on: the mixer fades every change in over ~10 ms on purpose
            // (so moving a knob doesn't crackle), and that fade shouldn't count.
            let lp = 0, bass = 0, highs = 0, all = 0, count = 0;
            for (let i = 0; i < x.length; i++) {
              lp += (x[i] - lp) * 0.02;
              if (i < 22050) continue;
              bass += lp * lp; highs += (x[i] - x[i - 1]) ** 2; all += x[i] * x[i]; count++;
            }
            const db = (v) => 10 * Math.log10(v / count + 1e-12);
            return { bassDb: db(bass), highsDb: db(highs), allDb: db(all) };
          }
          return {
            normal: await render(() => {}),
            lowCut: await render((m) => m.setEq(1, 'low', 0)),
            faderDown: await render((m) => m.setFader(1, 0)),
            crossRight: await render((m) => m.setCrossfader(1)),
            filterLeft: await render((m) => m.setCfx(1, 0.1)),
          };
        }""")
        n, cut = levels["normal"], levels["lowCut"]
        check(n["bassDb"] - cut["bassDb"] > 18, f"LOW EQ cut removes the bass: {n['bassDb'] - cut['bassDb']:.1f} dB quieter")
        check(levels["faderDown"]["allDb"] < -90, f"channel fader down: silence ({levels['faderDown']['allDb']:.0f} dB)")
        check(levels["crossRight"]["allDb"] < -90, f"crossfader to deck 2: deck 1 silent ({levels['crossRight']['allDb']:.0f} dB)")
        f = levels["filterLeft"]
        check(n["highsDb"] - f["highsDb"] > 15 and abs(n["bassDb"] - f["bassDb"]) < 3,
              f"CFX left cuts the highs ({n['highsDb'] - f['highsDb']:.1f} dB) but keeps the bass ({n['bassDb'] - f['bassDb']:+.1f} dB)")

        # ---- 5. Fixing the beat grid ----
        print("Beat grid")
        page.click('[data-deck="2"] .set-bar1')
        width = js("() => document.querySelector('[data-deck=\"2\"] .wave').clientWidth")
        per_px = 16 * 0.5 / width  # 16 beats across, 0.5 s per beat at 120 BPM
        # Deck 2 is paused at bar 1 (0.25 s), in the middle. Click ~4 px after the next beat.
        page.click('[data-deck="2"] .wave', position={"x": width / 2 + 0.5 / per_px + 4, "y": 40})
        bar1 = deck(2, "d.bar1")
        check(abs(bar1 - 0.75) < 0.001, f"clicking near a beat sets bar 1 exactly on it ({bar1:.4f} s, expected 0.75)")
        # Tap 6 times, exactly 500 ms apart (timed inside the page, so it's precise).
        js("""() => new Promise((done) => {
          let taps = 0;
          const tap = () => { document.querySelector('[data-deck="2"] .tap').click(); if (++taps < 6) setTimeout(tap, 500); else done(); };
          tap();
        })""")
        tapped = deck(2, "d.bpm")
        check(abs(tapped - 120) < 0.5, f"tap tempo at 120 BPM: {tapped}")
        page.fill('[data-deck="2"] .bpm-edit input', "121.5")
        page.dispatch_event('[data-deck="2"] .bpm-edit input', "change")
        page.click('[data-deck="2"] .double')
        check(deck(2, "d.bpm") == 243, "typing a BPM and ×2 work")

        for e in errors:
            check(False, f"page error: {e}")
        browser.close()

    if failures:
        print(f"FAILED: {len(failures)} check(s)")
        sys.exit(1)
    print("PASSED: practice decks, stage 1")


if __name__ == "__main__":
    main()
