"""
lesson3_test.py
Tests Lesson 3 (bass swap) with a pretend FLX4, using the real practice tracks:
deck 1 = Night Shift from bar 73, deck 2 = Copper Lines from bar 1.

  1. The setup check: SYNC on deck 2, deck 2's LOW down, channel 2's fader down (and the rest),
     with goal needles on the drawing that turn green when the real needle gets there.
  2. Start deck 1; start deck 2 on a phrase: a beat late is caught and explained (press CUE,
     try bar 89), right on bar 89 counts, and the two tracks' bars really do line up.
  3. Fader up before deck 2's bar 17; the swap (deck 1's LOW down, deck 2's LOW up) timed on
     deck 2's bar 17, with the counter, countdown, shaded bar and both knobs pulsing.
  4. Fade deck 1 out: a smooth fade over bars is praised; a sudden one gets a tip.
  5. Done: a summary of every step.

To save time, the test jumps both decks forward together instead of waiting for the music.

Run it (with the app served at http://localhost:8000, from the repo's top folder):
    python3 -m http.server 8000 &
    python3 tests/lesson3_test.py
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
        flx4 = FakeFlx4(page)
        flx4.unlock()  # (Lesson 3 opens after 2 stars on Lesson 1)
        flx4.connect()
        state = lambda: js("() => window.djTrainer.lessons.state")
        beat = lambda n: js(f"() => {{ const d = window.djTrainer.engine.deck({n}); return d.beatAt(d.position()); }}")
        text = lambda sel: page.inner_text(sel).replace("\n", " ")
        classes = lambda cid: page.get_attribute(f'[data-id="{cid}"]', "class") or ""
        pulsing = lambda cid: "lesson-pulse" in classes(cid)
        green = lambda cid: "goal-met" in classes(cid)
        has_goal = lambda cid: page.locator(f'[data-id="{cid}"] .goal').count() == 1
        checks = lambda: page.text_content("#lesson-checks")  # (the full list is folded away: one instruction shows)

        def jump(deck1_beat, gap=None):
            """Move deck 1 to a beat (playing). If deck 2 is playing too, keep it `gap` beats behind."""
            js(f"""() => {{
              const [a, b] = window.djTrainer.engine.decks;
              a.seek(a.timeOfBeat({deck1_beat}));
              if ({'true' if gap is not None else 'false'}) b.seek(b.timeOfBeat({deck1_beat} - {gap or 0}));
            }}""")
            page.wait_for_timeout(80)

        # ---- 1. Setup ----
        print("Setup check")
        page.click('[data-lesson="bass-swap"]')
        page.wait_for_selector("#lesson-intro:not([hidden])")
        page.click("#lesson-skip-btn")  # straight to the full run (the demo is tested in lesson_flow_test.py)
        page.wait_for_timeout(150)
        names = js("() => window.djTrainer.engine.decks.map(d => d.name)")
        check(names == ["Night Shift", "Copper Lines"] and round(beat(1)) == 72 * 4 and round(beat(2)) == 0,
              "deck 1: Night Shift at bar 73; deck 2: Copper Lines at bar 1")
        check("✗ Deck 2's BEAT SYNC on" in checks() and "✗ Deck 2's LOW turned fully left" in checks()
              and "✗ Channel 2 fader all the way down" in checks() and page.is_disabled("#lesson-start-btn"),
              "the setup check: SYNC, deck 2's LOW and channel 2's fader still to do; Start is off")
        check(text("#lesson-setup-do") == "Press BEAT SYNC on deck 2" and pulsing("d2.sync") and not pulsing("m2.low")
              and has_goal("m2.low") and not green("m2.low") and green("m1.low"),
              "one thing at a time: 'Press BEAT SYNC on deck 2' and only SYNC pulses; deck 2's LOW has its goal needle; deck 1's LOW is green")
        check("Then 2 more things to set" in text("#lesson-setup-left"), f"how many are left: \"{text('#lesson-setup-left')}\"")
        flx4.tap("d2.sync")
        check(text("#lesson-setup-do") == "Turn deck 2's LOW fully left" and pulsing("m2.low") and not pulsing("d2.sync"),
              "SYNC on: the next instruction is deck 2's LOW, and now it pulses")
        flx4.move("m2.low", 0)
        check("✓ Deck 2's LOW turned fully left" in checks() and green("m2.low") and not pulsing("m2.low")
              and text("#lesson-setup-do") == "Pull the channel 2 fader all the way down" and "Last thing" in text("#lesson-setup-left"),
              "turning deck 2's LOW fully left ticks it off (green), and the last thing to do is shown")
        flx4.move("m2.fader", 0)
        check("✗" not in checks() and page.is_enabled("#lesson-start-btn"), "SYNC on and fader down: everything ticked, Start is on")
        flx4.move("m1.low", 20)
        check("✗ Deck 1's LOW in the middle" in checks() and page.is_disabled("#lesson-start-btn"), "nudging deck 1's LOW off the middle is caught")
        flx4.move("m1.low", 64)

        # ---- 2. Start deck 1, then deck 2 on a phrase ----
        print("Starting the decks")
        page.click("#lesson-start-btn")
        page.wait_for_timeout(100)
        check(text("#lesson-do") == "Press PLAY on deck 1" and pulsing("d1.play"), "step 1: start deck 1 (PLAY pulses)")
        flx4.tap("d1.play")
        page.wait_for_timeout(100)
        check(state()["steps"][0]["done"] and text("#lesson-do") == "Press PLAY on deck 2 on deck 1's bar 81" and pulsing("d2.play"),
              "step 2: start deck 2 on deck 1's bar 81")
        jump(80 * 4 - 3)
        check(text("#lesson-bigcount") in ("3", "2"), f"the big countdown: \"{text('#lesson-bigcount')}\"")
        guide = js("() => { const d = window.djTrainer.engine.deck(1); const g = d.guides[0]; return [d.beatAt(g.time), d.beatAt(g.until), g.label]; }")
        check([round(guide[0]), round(guide[1]), guide[2]] == [320, 324, "START DECK 2"], "deck 1's bar 81 is shaded: START DECK 2")

        jump(80 * 4 + 1)  # one beat late
        flx4.tap("d2.play")
        page.wait_for_timeout(100)
        check(not state()["steps"][1]["done"] and "1 beat late for deck 1's bar 81" in text("#lesson-feedback")
              and "Press CUE on deck 2" in text("#lesson-feedback") and "bar 89" in text("#lesson-feedback"),
              f"a beat late: \"{text('#lesson-feedback')}\"")
        flx4.press("d2.cue")
        flx4.press("d2.cue", False)
        page.wait_for_timeout(80)
        check(not js("() => window.djTrainer.engine.deck(2).playing") and round(beat(2)) == 0, "CUE: deck 2 jumps back to bar 1 and stops")
        check("bar 89" in text("#lesson-do"), "...and the step now says bar 89")

        jump(88 * 4 - 0.1)
        flx4.tap("d2.play")
        page.wait_for_timeout(150)
        check(state()["steps"][1]["done"] and "right on deck 1's bar 89" in text("#lesson-feedback"), f"on bar 89: \"{text('#lesson-feedback')}\"")
        gap = beat(1) - beat(2)
        check(abs(gap - 352) < 0.05, f"the bars really line up: deck 1 is {gap:.2f} beats ahead of deck 2 (88 bars = 352)")
        check(js("() => window.djTrainer.engine.deck(2).effectiveBpm()") == 122, "deck 2 plays at deck 1's 122 BPM (SYNC)")

        # ---- 3. Fader up, then the swap ----
        print("Fader and swap")
        check(text("#lesson-do") == "Slowly push the channel 2 fader up" and pulsing("m2.fader") and has_goal("m2.fader")
              and "Before deck 2's bar 17" in text("#lesson-countdown"), "step 3: bring channel 2's fader up (before deck 2's bar 17)")
        flx4.move("m2.fader", 127)
        check(state()["steps"][2]["done"] and "before deck 2's bar 17" in text("#lesson-feedback"), "fader up in time")

        jump(352 + 64 - 8, gap=352)  # 2 bars before deck 2's bar 17
        check(text("#lesson-do") == "On bar 17: deck 1's LOW down, deck 2's LOW up" and pulsing("m1.low") and pulsing("m2.low")
              and has_goal("m1.low") and has_goal("m2.low"), "step 4: the swap: both LOW knobs pulse, with goal needles")
        check("DECK 2" in text("#lesson-counter").upper() and "BAR 15" in text("#lesson-counter") and "Next: in 8 beats" in text("#lesson-countdown"),
              f"the counter follows deck 2: \"{text('#lesson-counter')}\" · \"{text('#lesson-countdown')}\"")
        check(js("() => window.djTrainer.engine.deck(2).guides[0].label") == "SWAP · BAR 17", "deck 2's bar 17 is shaded: SWAP")
        flx4.move("m1.low", 0)
        check(not state()["steps"][3]["done"] and green("m1.low") and not green("m2.low"), "only deck 1's LOW turned: not done yet (one needle green)")
        jump(352 + 64 + 0.2, gap=352)
        flx4.move("m2.low", 64)
        check(state()["steps"][3]["done"] and "Right on deck 2's bar 17" in text("#lesson-feedback"), f"the swap on bar 17: \"{text('#lesson-feedback')}\"")
        check(js("() => window.djTrainer.engine.mixer.state.map(c => Math.round(c.low))") == [-26, 0],
              "the sound: deck 1's bass is off (−26 dB), deck 2's is back (0 dB)")

        # ---- 4. Fade deck 1 out ----
        print("Fade out")
        check(text("#lesson-do") == "Slowly pull the channel 1 fader down" and pulsing("m1.fader") and "Before deck 1's bar 113" in text("#lesson-countdown"),
              "step 5: fade deck 1 out (before deck 1's bar 113)")
        flx4.move("m1.fader", 90)  # start the fade...
        jump(352 + 64 + 12, gap=352)  # ...3 bars later...
        flx4.move("m1.fader", 40)
        jump(352 + 64 + 24, gap=352)  # ...6 bars later
        flx4.move("m1.fader", 0)
        page.wait_for_timeout(100)

        # ---- 5. Done ----
        print("Done")
        check(page.is_visible("#lesson-done") and "Everything was on time" in text("#lesson-done-head"), f"done: \"{text('#lesson-done-head')}\"")
        summary = page.text_content("#lesson-summary")
        check(summary.count("✓") == 5 and ("Faded over 5.8 bars: smooth" in summary or "Faded over 6 bars: smooth" in summary),
              f"the summary: all 5 steps ✓, 'Faded over about 6 bars: smooth' ({summary})")
        ratings = [s["rating"] for s in state()["steps"]]
        check(ratings == ["perfect", "good", "perfect", "perfect", "perfect"] and page.locator("#lesson-stars .star.on").count() == 3,
              f"ratings {ratings}: deck 2's start was a second try (GOOD); 3 stars")
        check(page.is_visible("#lesson-next-btn") and "Lesson 4" in text("#lesson-next-btn") and not page.is_visible("#lesson-need-more"),
              "3 stars: the big button is 'Next: Lesson 4'")
        page.screenshot(path="tests/last-run.png")

        # A second go, quickly, to see a sudden fade and a late swap.
        print("A second go: a late swap and a sudden fade")
        page.click("#lesson-again-btn")
        for cid, v in (("m1.low", 64), ("m1.fader", 127), ("m2.low", 0), ("m2.fader", 0)):
            flx4.move(cid, v)
        check(page.is_enabled("#lesson-start-btn"), "Try again: back to the setup check (SYNC stays on)")
        page.click("#lesson-start-btn")
        flx4.tap("d1.play")
        jump(80 * 4)
        flx4.tap("d2.play")
        page.wait_for_timeout(100)
        flx4.move("m2.fader", 127)
        jump(320 + 64 + 8, gap=320)  # 2 bars after deck 2's bar 17
        flx4.move("m1.low", 0)
        flx4.move("m2.low", 64)
        check("2 bars late" in text("#lesson-feedback"), f"a late swap: \"{text('#lesson-feedback')}\"")
        flx4.move("m1.fader", 0)  # all at once
        page.wait_for_timeout(100)
        summary = page.text_content("#lesson-summary")
        check("quite suddenly" in summary and "2 things to work on" in text("#lesson-done-head"),
              f"a sudden fade gets a tip: \"{text('#lesson-done-head')}\"")
        page.click("#lesson-back-btn")
        node = js("() => document.querySelectorAll('.map-node')[2].className")
        check(not page.is_visible("#lesson") and "done" in node, f"Lesson map: Lesson 3 shows done ({node})")

        for e in errors:
            check(False, f"page error: {e}")
        browser.close()

    if check.failures:
        print(f"FAILED: {len(check.failures)} check(s)")
        sys.exit(1)
    print("PASSED: lesson 3")


if __name__ == "__main__":
    main()
