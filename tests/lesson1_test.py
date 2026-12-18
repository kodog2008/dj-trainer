"""
lesson1_test.py
Tests Lesson 1 (prep your track with hot cues) with a pretend FLX4, making the mistakes
a beginner makes: pressing a beat early, a bar late, and the wrong pad.

  1. The lesson list, and the intro: what / why / you need, and a setup check that ticks
     itself off (connected, pads learned, fader up, crossfader) and blocks Start until it's ok.
  2. "Watch it first" plays each spot (intro, groove, breakdown, drop, outro) with its pad lit.
  3. Your turn: each hot cue is checked against the bar its section starts on. Early and
     late presses are explained (by how much), SHIFT + pad deletes, the wrong pad is caught,
     a countdown runs while the track plays towards the next spot.
  4. The jump step only counts while playing. The results show the score and one thing to
     fix, and the lesson is marked done (saved). Try again starts clean; Exit tidies up.

Run it (with the app served at http://localhost:8000, from the repo's top folder):
    python3 -m http.server 8000 &
    python3 tests/lesson1_test.py
"""

import sys
from playwright.sync_api import sync_playwright
from fake_controller_test import FAKE_MIDI, PROFILE_KEY, SENDS_NOTHING, numbers, expected_keys

URL = "http://localhost:8000/index.html"
PAD_CHANNEL = 15  # the pretend pads send notes on channel 15, and channel 16 with SHIFT (like the FLX4)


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
        state = lambda: js("() => window.djTrainer.lessons.state")
        deck = lambda expr: js(f"() => {{ const d = window.djTrainer.engine.deck(1); return {expr}; }}")
        checks = lambda: page.inner_text("#lesson-checks")
        feedback = lambda: page.inner_text("#lesson-feedback")
        classes = lambda cid: page.get_attribute(f'[data-id="{cid}"]', "class") or ""

        # ---- 1. The list and the intro ----
        print("The lesson list and intro")
        check(page.inner_text('[data-lesson="hot-cue-prep"]') == "1. Prep your track with hot cues"
              and page.locator(".lesson-soon").count() == 6, "Lessons: 1 to try, 2 to 7 coming soon")
        page.click('[data-lesson="hot-cue-prep"]')
        page.wait_for_selector("#lesson-intro:not([hidden])")
        page.wait_for_timeout(100)
        check(deck("[d.name, d.hotCues.every(c => c === null)]") == ["Night Shift", True],
              "opening the lesson puts Night Shift on deck 1, with no hot cues")
        check("Mark where each part" in page.inner_text("#lesson-what") and "8, 16 or 32 bars" in page.inner_text("#lesson-why")
              and "HOT CUE mode" in page.inner_text("#lesson-need"), "the intro says what you'll learn, why, and what you need")
        check("✗ FLX4 connected" in checks() and page.is_disabled("#lesson-start-btn"),
              "setup check: not connected yet, so Start is off")
        check(not page.is_visible(".notes"), "the notes at the top are hidden during a lesson")

        # Connect a pretend FLX4 with every control learned (pads on channel 15).
        controls = js("() => import('./js/controls.js').then(m => m.CONTROLS.map(c => ({id: c.id, type: c.type})))")
        index = {c["id"]: i for i, c in enumerate(controls)}
        profile = {"version": 1, "name": "test", "inputName": "DDJ-FLX4", "createdAt": "2026-12-18T00:00:00Z",
                   "controls": {c["id"]: expected_keys(c, index[c["id"]]) for c in controls if c["id"] not in SENDS_NOTHING},
                   "noMidi": sorted(SENDS_NOTHING), "values": {"fx.channel": [0, 1, 2]}}
        pad_note = lambda d, k: (d - 1) * 8 + (k - 1)
        for d in (1, 2):
            for k in range(1, 9):
                profile["controls"][f"d{d}.pad{k}"] = [f"note:{PAD_CHANNEL}:{pad_note(d, k)}"]
        js(f"p => localStorage.setItem('{PROFILE_KEY}', JSON.stringify(p))", profile)
        page.reload()
        page.click("#connect-btn")
        page.wait_for_selector("#midi-status.ok")
        page.wait_for_function("window.djTrainer.engine.decks.every(d => d.loaded)", timeout=15000)

        def press(cid, down=True):
            ch, n = numbers(index[cid])
            send([0x90 + ch, n, 127 if down else 0])

        def pad(k, shift=False):
            if shift:
                press("d1.shift")
            ch = 0x90 + PAD_CHANNEL - 1 + (1 if shift else 0)
            send([ch, pad_note(1, k), 127]); send([ch, pad_note(1, k), 0])
            if shift:
                press("d1.shift", False)
            page.wait_for_timeout(30)

        def fader(cid, value):
            ch, n = numbers(index[cid])
            send([0xB0 + ch, n, value]); send([0xB0 + ch, n + 32, 0])
            page.wait_for_timeout(50)

        def go_to_beat(beat):  # pause the deck there (like turning the jog edge to the spot)
            js(f"() => {{ const d = window.djTrainer.engine.deck(1); d.pause(); d.seek(d.timeOfBeat({beat})); }}")

        page.click('[data-lesson="hot-cue-prep"]')
        page.wait_for_selector("#lesson-intro:not([hidden])")
        page.wait_for_timeout(100)
        check("✓ FLX4 connected" in checks() and "✓ Deck 1's pads learned" in checks() and page.is_enabled("#lesson-start-btn"),
              "connected and pads learned: ticked, Start is on")
        fader("m1.fader", 0)
        check("✗ Channel 1 fader up" in checks() and page.is_disabled("#lesson-start-btn"), "channel 1 fader down: the check catches it")
        fader("m1.fader", 127)
        check("✓ Channel 1 fader up" in checks() and page.is_enabled("#lesson-start-btn"), "...and ticks itself off when it goes back up")

        # ---- 2. Watch it first ----
        print("Watch it first")
        page.click("#lesson-watch-btn")
        check(page.is_visible("#lesson-watch") and "lesson-target" in classes("d1.pad1") and "intro" in page.inner_text("#lesson-watch-text"),
              "it starts at bar 1 with pad 1 lit on the drawing")
        page.wait_for_function("!window.djTrainer.lessons.state.demoPlaying", timeout=10000)
        check(state()["demo"] == ["Intro", "Groove", "Breakdown", "Drop", "Outro"] and page.is_visible("#lesson-intro")
              and deck("[d.playing, Math.round(d.beatAt(d.position()))]") == [False, 0],
              f"it plays each spot ({', '.join(state()['demo'])}), then goes back to the start, paused on bar 1")

        # ---- 3. Your turn ----
        print("Your turn")
        page.click("#lesson-start-btn")
        check(page.is_visible("#lesson-turn") and "Set hot cue 1 on bar 1" in page.inner_text("#lesson-do")
              and deck("d.guides.length") == 1 and "lesson-target" in classes("d1.pad1"),
              "step 1: set hot cue 1, with a purple guide on the waveform and pad 1 lit")
        pad(1)
        check(state()["steps"][0]["done"] and "right on bar 1" in feedback(), f"pad 1 on bar 1: \"{feedback()}\"")
        check("bar 33" in page.inner_text("#lesson-do") and "lesson-target" in classes("d1.pad2"), "step 2: the groove, bar 33, pad 2")

        go_to_beat(32 * 4 - 1)  # one beat before the groove
        pad(2)
        check(not state()["steps"][1]["done"] and state()["steps"][1]["misses"] == [-1]
              and "bar 32, beat 4: 1 beat early" in feedback() and "SHIFT" in feedback(),
              f"one beat early: \"{feedback()}\"")
        pad(2, shift=True)
        check(deck("d.hotCues[1]") is None and "deleted" in feedback(), "SHIFT + pad 2 deletes it")
        go_to_beat(32 * 4 + 0.3)  # a little after the "1": quantize snaps it onto the beat
        pad(2)
        check(state()["steps"][1]["done"] and "bar 33" in feedback(), "pad 2 on bar 33 (pressed a little late, snapped to the beat): right")

        pad(7)
        check("pads 1 to 5" in feedback(), f"the wrong pad: \"{feedback()}\"")
        pad(7, shift=True)

        go_to_beat(48 * 4 + 4)  # a whole bar after the breakdown starts
        pad(3)
        check(state()["steps"][2]["misses"] == [4] and "1 bar late" in feedback(), f"a bar late: \"{feedback()}\"")
        pad(3, shift=True)
        go_to_beat(48 * 4)
        pad(3)
        check(state()["steps"][2]["done"], "pad 3 on bar 49 (the breakdown): right")

        # Countdown: play from 6 beats before the drop.
        js("() => { const d = window.djTrainer.engine.deck(1); d.seek(d.timeOfBeat(64 * 4 - 6)); d.play(); }")
        page.wait_for_timeout(400)
        countdown = page.inner_text("#lesson-countdown")
        check("Drop in" in countdown and any(str(n) in countdown for n in range(1, 7)), f"a countdown while it plays towards the drop: \"{countdown}\"")
        go_to_beat(64 * 4)
        page.wait_for_timeout(100)  # one screen redraw
        check("You're at bar 65, beat 1" in page.inner_text("#lesson-countdown"), f"paused: it says where you are (\"{page.inner_text('#lesson-countdown')}\")")
        pad(4)
        go_to_beat(96 * 4)
        pad(5)
        check(all(s["done"] for s in state()["steps"][:5]) and "Jump to the drop" in page.inner_text("#lesson-do"),
              "all 5 hot cues set; last step: jump to the drop")
        steps_text = page.inner_text("#lesson-steps")
        check(steps_text.count("✓") == 5, "the step list ticks off 5 of 6")

        # ---- 4. The jump, and the results ----
        print("The jump and the results")
        pad(4)
        check(not state()["steps"][5]["done"] and "Press PLAY first" in feedback(), "pad 4 while paused: 'Press PLAY first'")
        go_to_beat(10 * 4)
        press("d1.play"); press("d1.play", False)
        page.wait_for_timeout(100)
        pad(4)
        page.wait_for_timeout(100)
        check(page.is_visible("#lesson-done"), "pad 4 while playing: jumps to the drop and the lesson is complete")
        check(abs(deck("d.beatAt(d.position())") - 256) < 4, "...and the deck really is at the drop")
        score = page.inner_text("#lesson-score")
        check("right first time: 3 of 5" in score, f"results: \"{score}\"")
        check("a whole bar" in page.inner_text("#lesson-fix"), f"one thing to fix: \"{page.inner_text('#lesson-fix')}\"")
        js("() => window.djTrainer.engine.deck(1).pause()")
        saved = js("() => JSON.parse(localStorage.getItem('djtrainer.lessons.v1'))")
        check(saved["hot-cue-prep"]["completed"] and saved["hot-cue-prep"]["bestFirstTime"] == 3, "the result is saved (best: 3 of 5)")
        page.screenshot(path="tests/last-run.png")

        page.click("#lesson-again-btn")
        check(page.is_visible("#lesson-turn") and deck("d.hotCues.every(c => c === null)") and not any(s["done"] for s in state()["steps"]),
              "Try again: a clean start (no hot cues, nothing ticked)")
        pad(1)
        page.click("#lesson-exit-btn")
        check(not page.is_visible("#lesson") and page.is_visible(".notes") and deck("d.guides.length") == 0
              and "lesson-target" not in classes("d1.pad2"), "Exit: the lesson closes and tidies up (guides and lit pads gone)")
        check(page.inner_text('[data-lesson="hot-cue-prep"]').startswith("✓"), "the list shows Lesson 1 done")
        pad(2)
        check(state()["screen"] == "closed", "after Exit, pads no longer count for the lesson")

        for e in errors:
            check(False, f"page error: {e}")
        browser.close()

    if failures:
        print(f"FAILED: {len(failures)} check(s)")
        sys.exit(1)
    print("PASSED: lesson 1")


if __name__ == "__main__":
    main()
