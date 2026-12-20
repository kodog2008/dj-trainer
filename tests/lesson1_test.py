"""
lesson1_test.py
Tests the lesson engine with Lesson 1 (prep your track with hot cues), using a pretend FLX4
and making the mistakes a beginner makes: a beat early, a bar late, the wrong pad.

  1. The lesson list (1 and 3 ready, the others "soon"), the lesson card, and the setup
     check that ticks itself off (connected, pads learned, fader up) and blocks Start.
  2. Your turn: a big bar and beat counter, the move's bar shaded on the waveform, the pad
     pulsing on the drawing, a "Next: in X beats" countdown, a step list that ticks off.
  3. Hot cue 1 on bar 1, play from it, hot cues 2 and 3 on bars 17 and 33: each is checked,
     and early / late presses are explained; SHIFT + pad deletes; the wrong pad is caught.
  4. Done: how each step went; saved; Try again starts clean; Exit tidies up.

Run it (with the app served at http://localhost:8000, from the repo's top folder):
    python3 -m http.server 8000 &
    python3 tests/lesson1_test.py
"""

import sys
from playwright.sync_api import sync_playwright
from fake_controller_test import FAKE_MIDI
from lesson_helpers import URL, Checker, FakeFlx4


def main():
    check = Checker()
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script(FAKE_MIDI)
        page.goto(URL)
        js = page.evaluate
        state = lambda: js("() => window.djTrainer.lessons.state")
        deck = lambda expr: js(f"() => {{ const d = window.djTrainer.engine.deck(1); return {expr}; }}")
        text = lambda sel: page.inner_text(sel)
        classes = lambda cid: page.get_attribute(f'[data-id="{cid}"]', "class") or ""
        pulsing = lambda cid: "lesson-pulse" in classes(cid)

        def go_to_beat(beat, play=False):  # put deck 1 there (like turning the jog edge to the spot)
            js(f"() => {{ const d = window.djTrainer.engine.deck(1); d.pause(); d.seek(d.timeOfBeat({beat})); {'d.play();' if play else ''} }}")
            page.wait_for_timeout(80)

        # ---- 1. The list, the card and the setup check ----
        print("The lesson list, card and setup check")
        check(text("#lesson-list").split("\n")[0:2] == ["1. Prep your track with hot cues", "2. Counting phrases · soon"]
              and page.locator(".lesson-pick").count() == 2 and page.locator(".lesson-soon").count() == 5,
              "the list: Lessons 1 and 3 ready, 2, 4, 5, 6 and 7 'soon', in order")
        page.click('[data-lesson="hot-cue-prep"]')
        page.wait_for_selector("#lesson-intro:not([hidden])")
        page.wait_for_timeout(150)
        check(deck("[d.name, d.hotCues.every(c => c === null), Math.round(d.beatAt(d.position())), d.playing]") == ["Copper Lines", True, 0, False],
              "opening it puts Copper Lines on deck 1: no hot cues, paused on bar 1")
        check("bars 17 and 33" in text("#lesson-what") and "16 bars" in text("#lesson-why") and "HOT CUE mode" in text("#lesson-need"),
              "the card says what you'll learn, why, and what you need")
        page.click("#lesson-skip-btn")  # (the watch-it-first and step-by-step parts are tested in lesson_flow_test.py)
        page.wait_for_selector("#lesson-setup:not([hidden])")
        page.wait_for_timeout(150)
        check("✗ FLX4 connected" in text("#lesson-checks") and page.is_disabled("#lesson-start-btn"), "not connected: Start is off")
        check(js("() => document.querySelector('main').parentElement.id") == "lesson-area", "the drawing moves next to the lesson")

        flx4 = FakeFlx4(page)
        flx4.connect()
        page.click('[data-lesson="hot-cue-prep"]')
        page.wait_for_selector("#lesson-intro:not([hidden])")
        page.click("#lesson-skip-btn")
        page.wait_for_timeout(150)
        check("✓ FLX4 connected" in text("#lesson-checks") and "✓ Deck 1's pads learned" in text("#lesson-checks")
              and page.is_enabled("#lesson-start-btn"), "connected, pads learned: ticked, Start is on")
        flx4.move("m1.fader", 0)
        check("✗ Channel 1 fader up" in text("#lesson-checks") and page.is_disabled("#lesson-start-btn") and pulsing("m1.fader")
              and page.locator('[data-id="m1.fader"] .goal').count() == 1,
              "fader down: the check catches it, and the fader pulses on the drawing with a goal line")
        flx4.move("m1.fader", 127)
        check("✓ Channel 1 fader up" in text("#lesson-checks") and page.is_enabled("#lesson-start-btn") and not pulsing("m1.fader"),
              "...and ticks itself off when it goes back up")

        # ---- 2. Your turn: the screen ----
        print("Your turn")
        page.click("#lesson-start-btn")
        page.wait_for_timeout(100)
        check(page.is_visible("#lesson-turn") and text("#lesson-do") == "Set hot cue 1 on bar 1", "step 1: set hot cue 1 on bar 1")
        check("BAR 1 · BEAT 1" in text("#lesson-counter").replace("\n", " ") and "DECK 1" in text("#lesson-counter").upper(),
              f"the big counter: \"{text('#lesson-counter')}\"")
        guide = deck("d.guides[0] && [d.beatAt(d.guides[0].time), d.beatAt(d.guides[0].until), d.guides[0].label]")
        check(guide == [0, 4, "PAD 1 · BAR 1"], f"bar 1 is shaded on the waveform ({guide})")
        check(pulsing("d1.pad1") and not pulsing("d1.pad2"), "pad 1 pulses on the drawing")

        # ---- 3. The steps ----
        flx4.pad(1)
        check(state()["steps"][0]["done"] and "right on bar 1" in text("#lesson-feedback"), f"pad 1 on bar 1: \"{text('#lesson-feedback')}\"")
        check(text("#lesson-do") == "Play from hot cue 1" and pulsing("d1.play"), "step 2: play from hot cue 1 (PLAY pulses)")
        flx4.tap("d1.play")
        page.wait_for_timeout(100)
        check(state()["steps"][1]["done"] and deck("d.playing"), "PLAY: it plays from hot cue 1, and the step ticks off")
        check(text("#lesson-do") == "Set hot cue 2 on bar 17" and pulsing("d1.pad2"), "step 3: hot cue 2 on bar 17")

        go_to_beat(64 - 6, play=True)
        countdown = text("#lesson-countdown")
        check("Next: in" in countdown and any(f" {n} beat" in countdown.replace("\n", " ") for n in (5, 6)), f"a countdown while it plays: \"{countdown}\"")
        go_to_beat(63)  # one beat before bar 17
        flx4.pad(2)
        check(not state()["steps"][2]["done"] and "bar 16, beat 4: 1 beat early" in text("#lesson-feedback")
              and "SHIFT" in text("#lesson-feedback"), f"a beat early: \"{text('#lesson-feedback')}\"")
        flx4.pad(2, shift=True)
        check(deck("d.hotCues[1]") is None, "SHIFT + pad 2 deletes it")
        go_to_beat(64.3)  # a little after the "1": it snaps onto the beat
        flx4.pad(2)
        check(state()["steps"][2]["done"] and "right on bar 17" in text("#lesson-feedback"), "pad 2 on bar 17: right")

        flx4.pad(7)
        check("doesn't use it" in text("#lesson-feedback"), f"the wrong pad: \"{text('#lesson-feedback')}\"")
        flx4.pad(7, shift=True)

        go_to_beat(128 + 4)  # a whole bar after bar 33
        flx4.pad(3)
        check("bar 34, beat 1: 1 bar late" in text("#lesson-feedback"), f"a bar late: \"{text('#lesson-feedback')}\"")
        flx4.pad(3, shift=True)
        check(text("#lesson-steps").count("✓") == 3, "the step list ticks off 3 of 4")
        go_to_beat(128)
        flx4.pad(3)
        page.wait_for_timeout(100)

        # ---- 4. Done ----
        print("Done")
        check(page.is_visible("#lesson-done") and "2 things to work on" in text("#lesson-done-head"), f"done: \"{text('#lesson-done-head')}\"")
        summary = text("#lesson-summary")
        check(summary.count("✓") == 2 and summary.count("△") == 2 and "right on bar 17 (on try 2)" in summary,
              "the summary: two right first time, two that took a second try")
        check(js("() => JSON.parse(localStorage.getItem('djtrainer.lessons.v1'))['hot-cue-prep'].completed"), "it's saved as done")
        check(deck("d.guides.length") == 0 and not pulsing("d1.pad3"), "the guides and pulsing stop")
        page.screenshot(path="tests/last-run.png")

        page.click("#lesson-again-btn")
        page.click("#lesson-start-btn")
        page.wait_for_timeout(100)
        check(deck("d.hotCues.every(c => c === null)") and not any(s["done"] for s in state()["steps"]),
              "Try again: a clean start (no hot cues, nothing ticked)")
        page.click("#lesson-exit-btn")
        check(not page.is_visible("#lesson") and js("() => document.querySelector('main').previousElementSibling.id") == "tour"
              and deck("d.guides.length") == 0 and not pulsing("d1.pad1"), "Exit: the lesson closes, and the drawing goes back")
        check(text('[data-lesson="hot-cue-prep"]').startswith("✓"), "the list shows Lesson 1 done")
        flx4.pad(1)
        check(state()["screen"] == "closed" and state()["steps"][0]["done"] is False, "after Exit, pads no longer count")

        for e in errors:
            check(False, f"page error: {e}")
        browser.close()

    if check.failures:
        print(f"FAILED: {len(check.failures)} check(s)")
        sys.exit(1)
    print("PASSED: lesson 1")


if __name__ == "__main__":
    main()
