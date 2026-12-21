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
        raw = lambda sel: page.text_content(sel)  # (also reads folded-away parts, e.g. the full list of checks)
        classes = lambda cid: page.get_attribute(f'[data-id="{cid}"]', "class") or ""
        pulsing = lambda cid: "lesson-pulse" in classes(cid)

        def go_to_beat(beat, play=False):  # put deck 1 there (like turning the jog edge to the spot)
            js(f"() => {{ const d = window.djTrainer.engine.deck(1); d.pause(); d.seek(d.timeOfBeat({beat})); {'d.play();' if play else ''} }}")
            page.wait_for_timeout(80)

        # ---- 1. The list, the card and the setup check ----
        print("The lesson list, card and setup check")
        nodes = js("() => [...document.querySelectorAll('.map-node')].map(n => [n.className.replace('map-node ', '').replace(' reached', ''), n.querySelector('.map-title').textContent, n.querySelector('.map-stars').textContent])")
        check([n[0] for n in nodes] == ["open"] + ["locked"] * 6 and nodes[0][1] == "Prep your track with hot cues"
              and [n[1] for n in nodes][1:] == ["Counting phrases", "Bass swap", "EQ blend", "Filter fade", "Loop the outro", "Echo out"],
              f"the lesson map: all 7 lessons built, in order; 1 open, the rest locked ({[n[0] for n in nodes]})")
        check(nodes[1][2] == "2 ★ on Lesson 1" and page.is_disabled('[data-lesson="counting-phrases"]'), "Lesson 2 is locked until Lesson 1 has 2 stars")
        page.click('[data-lesson="hot-cue-prep"]')
        page.wait_for_selector("#lesson-intro:not([hidden])")
        page.wait_for_timeout(150)
        check(deck("[d.name, d.hotCues.every(c => c === null), Math.round(d.beatAt(d.position())), d.playing]") == ["Copper Lines", True, 0, False],
              "opening it puts Copper Lines on deck 1: no hot cues, paused on bar 1")
        check("bars 17 and 33" in raw("#lesson-what") and "16 bars" in raw("#lesson-why") and "HOT CUE mode" in text("#lesson-need"),
              "the card says what you'll learn, why (folded away), and what you need")
        check(text("#lesson-goal").startswith("Mark the start") and page.is_visible("#lesson-watch-btn") and not page.is_visible("#lesson-what"),
              "the card: one big goal and one big Start button; the details are folded away")
        page.click("#lesson-skip-btn")  # (the watch-it-first and step-by-step parts are tested in lesson_flow_test.py)
        page.wait_for_selector("#lesson-setup:not([hidden])")
        page.wait_for_timeout(150)
        check("✗ FLX4 connected" in raw("#lesson-checks") and page.is_disabled("#lesson-start-btn") and not page.is_visible("#lesson-start-btn")
              and text("#lesson-setup-do").startswith("Connect your FLX4"), "not connected: one big instruction (connect), and no Start button yet")
        check(js("() => document.getElementById('controller').parentElement.id") == "lesson-focus", "the drawing moves into the focus view")
        check(page.is_visible("#lesson-highway") and not page.is_visible("#midi-log") and not page.is_visible("#decks"),
              "lesson mode: the highway shows; the MIDI log and the deck strips are hidden")

        flx4 = FakeFlx4(page)
        flx4.connect()
        page.click('[data-lesson="hot-cue-prep"]')
        page.wait_for_selector("#lesson-intro:not([hidden])")
        page.click("#lesson-skip-btn")
        page.wait_for_timeout(150)
        check("✓ FLX4 connected" in raw("#lesson-checks") and "✓ Deck 1's pads learned" in raw("#lesson-checks")
              and page.is_visible("#lesson-start-btn") and page.is_enabled("#lesson-start-btn") and "All set" in text("#lesson-setup-do"),
              "connected, pads learned: ticked, 'All set!' and the Start button appears")
        check("HOT CUE" in text("#lesson-setup-remind"), f"the reminder the app can't check: \"{text('#lesson-setup-remind')}\"")
        flx4.move("m1.fader", 0)
        check("✗ Channel 1 fader up" in raw("#lesson-checks") and page.is_disabled("#lesson-start-btn") and pulsing("m1.fader")
              and text("#lesson-setup-do") == "Push the channel 1 fader all the way up"
              and page.locator('[data-id="m1.fader"] .goal').count() == 1,
              "fader down: the check catches it, and the fader pulses on the drawing with a goal line")
        flx4.move("m1.fader", 127)
        check("✓ Channel 1 fader up" in raw("#lesson-checks") and page.is_enabled("#lesson-start-btn") and not pulsing("m1.fader"),
              "...and ticks itself off when it goes back up")

        # ---- 2. Your turn: the screen ----
        print("Your turn")
        page.click("#lesson-start-btn")
        page.wait_for_timeout(100)
        check(page.is_visible("#lesson-turn") and text("#lesson-do") == "Press pad 1 to mark bar 1", "step 1: press pad 1 to mark bar 1")
        check("BAR 1 · BEAT 1" in text("#lesson-counter").replace("\n", " ") and "DECK 1" in text("#lesson-counter").upper(),
              f"the big counter: \"{text('#lesson-counter')}\"")
        guide = deck("d.guides[0] && [d.beatAt(d.guides[0].time), d.beatAt(d.guides[0].until), d.guides[0].label]")
        check(guide == [0, 4, "PAD 1 · BAR 1"], f"bar 1 is shaded on the waveform ({guide})")
        check(pulsing("d1.pad1") and not pulsing("d1.pad2"), "pad 1 pulses on the drawing")

        # ---- 3. The steps ----
        flx4.pad(1)
        check(state()["steps"][0]["done"] and "right on bar 1" in text("#lesson-feedback"), f"pad 1 on bar 1: \"{text('#lesson-feedback')}\"")
        check(state()["steps"][0]["rating"] == "perfect" and state()["popped"][-1] == "PERFECT", "rated PERFECT, with a pop-up over the hit line")
        check(text("#lesson-do") == "Press PLAY" and pulsing("d1.play"), "step 2: play from hot cue 1 (PLAY pulses)")
        flx4.tap("d1.play")
        page.wait_for_timeout(100)
        check(state()["steps"][1]["done"] and deck("d.playing"), "PLAY: it plays from hot cue 1, and the step ticks off")
        check(text("#lesson-do") == "Press pad 2 on bar 17" and pulsing("d1.pad2"), "step 3: hot cue 2 on bar 17")

        go_to_beat(64 - 6, play=True)
        countdown = text("#lesson-countdown")
        check("Next: in" in countdown and any(f" {n} beat" in countdown.replace("\n", " ") for n in (5, 6)), f"a countdown while it plays: \"{countdown}\"")
        go_to_beat(63)  # one beat before bar 17
        flx4.pad(2)
        check(not state()["steps"][2]["done"] and "bar 16, beat 4: 1 beat early" in text("#lesson-feedback")
              and "SHIFT" in text("#lesson-feedback"), f"a beat early: \"{text('#lesson-feedback')}\"")
        check(state()["popped"][-1] == "EARLY" and state()["combo"] == 0, "the early press pops up EARLY and breaks the combo")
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
        check(sum(s["done"] for s in state()["steps"]) == 3 and js("() => document.querySelector('.lesson-phase[data-phase=\"3\"] .fill').style.width") == "75%",
              "3 of 4 done: the Full run bar is 75% full")
        go_to_beat(128)
        flx4.pad(3)
        page.wait_for_timeout(100)

        # ---- 4. Done ----
        print("Done")
        check(page.is_visible("#lesson-done") and "2 things to work on" in text("#lesson-done-head"), f"done: \"{text('#lesson-done-head')}\"")
        summary = raw("#lesson-summary")
        check(summary.count("✓") == 2 and summary.count("△") == 2 and "right on bar 17 (on try 2)" in summary,
              "the summary: two right first time, two that took a second try")
        ratings = [s["rating"] for s in state()["steps"]]
        check(ratings == ["perfect", "perfect", "good", "good"], f"the ratings: {ratings} (a second try is at best GOOD)")
        check(js("() => document.getElementById('lesson-stars').dataset.stars") == "2" and page.locator("#lesson-stars .star.on").count() == 2,
              "83% of the points: 2 stars")
        check(page.is_visible("#lesson-unlock") and "Lesson 2 unlocked" in text("#lesson-unlock") and "Lesson 2" in text("#lesson-next-btn"),
              f"2 stars unlock the next lesson: \"{text('#lesson-unlock')}\"")
        check("2" in raw("#lesson-tally") and "PERFECT" in raw("#lesson-tally"), f"the tally: \"{raw('#lesson-tally')}\"")
        check(js("() => JSON.parse(localStorage.getItem('djtrainer.lessons.v1'))['hot-cue-prep'].completed"), "it's saved as done")
        check(deck("d.guides.length") == 0 and not pulsing("d1.pad3"), "the guides and pulsing stop")
        page.screenshot(path="tests/last-run.png")

        page.click("#lesson-again-btn")
        page.click("#lesson-start-btn")
        page.wait_for_timeout(100)
        check(deck("d.hotCues.every(c => c === null)") and not any(s["done"] for s in state()["steps"]),
              "Try again: a clean start (no hot cues, nothing ticked)")
        page.click("#lesson-exit-btn")
        check(not page.is_visible("#lesson") and js("() => document.getElementById('controller').parentElement.tagName") == "MAIN"
              and deck("d.guides.length") == 0 and not pulsing("d1.pad1"), "Exit: the lesson closes, and the drawing goes back")
        nodes = js("() => [...document.querySelectorAll('.map-node')].map(n => [n.className.replace('map-node ', '').replace(' reached', ''), n.querySelector('.map-stars').textContent])")
        check(nodes[0] == ["done", "★★☆"] and nodes[1][0] == "open" and page.is_enabled('[data-lesson="counting-phrases"]')
              and nodes[2][0] == "locked", f"the map: Lesson 1 done with 2 stars, Lesson 2 unlocked ({nodes[0]}, {nodes[1]})")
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
