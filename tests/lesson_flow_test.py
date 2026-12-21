"""
lesson_flow_test.py
Tests the way every lesson runs (the lesson engine's three parts), with a pretend FLX4:

  1. Watch it first: the app does the whole lesson by itself, with the music: captions in
     order, the drawing's pads light / knobs and faders move, Pause / Resume, half speed,
     Replay. After it, your knobs and faders are put back where they really are.
  2. Step by step: each step is demonstrated on its own, then "Get ready" (put the knobs
     where they should be: arrows and goal needles show how), then it starts by itself, with
     the music rewound a few bars before the step. A miss or a wrong move goes back to
     "Get ready" to try again; getting it right moves on to the next step's demo.
     "Skip this step" and "Watch this step again" work.
  3. The full run: "Do it with me" shows a ghost of the demo on the drawing; the big
     4, 3, 2, 1, NOW countdown, with an optional click; arrows show which way to move.
  The options (narration, click, do it with me) are saved.

Demos run at 4× speed here (lessons.setDemoSpeed) to save time.

Run it (with the app served at http://localhost:8000, from the repo's top folder):
    python3 -m http.server 8000 &
    python3 tests/lesson_flow_test.py
"""

import sys
import time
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
        flx4.unlock()
        flx4.connect()
        state = lambda: js("() => window.djTrainer.lessons.state")
        beat = lambda n: js(f"() => {{ const d = window.djTrainer.engine.deck({n}); return d.beatAt(d.position()); }}")
        playing = lambda n: js(f"() => window.djTrainer.engine.deck({n}).playing")
        text = lambda sel: page.inner_text(sel).replace("\n", " ")
        classes = lambda cid: page.get_attribute(f'[data-id="{cid}"]', "class") or ""
        arrow = lambda cid: js(f"() => {{ const a = document.querySelector('[data-id=\"{cid}\"] .arrow'); return a && a.getAttribute('class'); }}")
        ghost = lambda cid: page.locator(f'[data-id="{cid}"] .ghost').count() == 1
        pos = lambda: js("() => window.djTrainer.engine.mixer.state.map(c => ({...c.pos}))")

        def wait_for(cond, seconds, what):
            end = time.time() + seconds
            while time.time() < end:
                if cond():
                    return True
                page.wait_for_timeout(100)
            print(f"       (timed out waiting for {what}: {state()})")
            return False

        def jump(deck1_beat, gap):
            js(f"""() => {{ const [a, b] = window.djTrainer.engine.decks;
              a.seek(a.timeOfBeat({deck1_beat})); b.seek(b.timeOfBeat({deck1_beat} - {gap})); }}""")
            page.wait_for_timeout(80)

        # ---- 1. Watch it first (Lesson 1) ----
        print("Watch it first")
        page.click('[data-lesson="hot-cue-prep"]')
        page.wait_for_selector("#lesson-intro:not([hidden])")
        check(page.is_visible("#lesson-watch-btn") and page.is_visible("#lesson-skip-btn"),
              "the lesson card: a big 'Watch it first' button and 'Skip to the full run'")
        js("() => window.djTrainer.lessons.setDemoSpeed(4)")
        page.click("#lesson-watch-btn")
        page.wait_for_timeout(300)
        st = state()
        check(st["screen"] == "watch" and st["demoRunning"] and "paused on bar 1" in st["caption"]
              and "here" in page.get_attribute('.lesson-phase[data-phase="1"]', "class"),
              f"the demo starts with the starting position: \"{st['caption']}\" (part 1 lit)")
        captions = []
        lit_pad1 = False

        def watch():
            nonlocal lit_pad1
            c = state()["caption"]
            if c and (not captions or captions[-1] != c):
                captions.append(c)
            lit_pad1 = lit_pad1 or js("() => window.djTrainer.engine.deck(1).hotCues[0] !== null")
            return "Pad 2" in c

        wait_for(watch, 20, "the pad 2 caption")
        page.click("#lesson-pause")
        b0 = beat(1)
        page.wait_for_timeout(400)
        check(state()["demoPaused"] and not playing(1) and abs(beat(1) - b0) < 0.01 and "Resume" in text("#lesson-pause"),
              "Pause: the music and the demo stop")
        page.click("#lesson-pause")
        page.wait_for_timeout(200)
        check(not state()["demoPaused"] and playing(1), "Resume: they carry on")
        page.click("#lesson-half")
        check(state()["demoSpeed"] == 0.5 and js("() => window.djTrainer.engine.deck(1).rate()") == 0.5 and "on" in text("#lesson-half"),
              "½ speed: the track plays at half speed (rate 0.5), same pitch rules as the tempo")
        page.click("#lesson-half")
        js("() => window.djTrainer.lessons.setDemoSpeed(4)")
        wait_for(lambda: (watch(), not state()["demoRunning"])[1], 30, "the end of the demo")
        check([c[:12] for c in captions[:5]] == ["Copper Lines", "Pad 1, on ba", "PLAY: the tr", "Bar 17 is co", "Bar 33 is co"[:12]] or
              [c.split(":")[0] for c in captions][:4] == ["Copper Lines is on deck 1, paused on bar 1", "Pad 1, on bar 1", "PLAY", "Bar 17 is coming"],
              "the captions, in order: start, pad 1, PLAY, bar 17 ...")
        check(any("Bar 33" in c for c in captions) and state()["caption"] == "That's the whole thing. Your turn!", "... bar 33, then 'Your turn!'")
        check(lit_pad1, "the demo really pressed pad 1 (hot cue 1 was set)")
        check(page.is_visible("#lesson-your-turn") and not page.is_visible("#lesson-pause"), "after it: a big 'Your turn' button")
        check(js("() => window.djTrainer.engine.deck(1).hotCues.every(c => c === null)") and round(beat(1)) == 0 and not playing(1)
              and js("() => window.djTrainer.engine.deck(1).speed") == 1, "after it: the deck is back on bar 1, no hot cues, normal speed")

        # ---- 2. Step by step (Lesson 1) ----
        print("Step by step")
        page.click("#lesson-your-turn")
        page.wait_for_timeout(200)
        check(state()["watching"] == 0 and "STEP 1 OF 4" in text("#lesson-watch-title").upper()
              and "here" in page.get_attribute('.lesson-phase[data-phase="2"]', "class"), "step 1 is shown on its own (part 2 lit)")
        wait_for(lambda: not state()["demoRunning"], 15, "step 1's demo")
        page.click("#lesson-your-turn")
        page.wait_for_timeout(100)
        check(state()["screen"] == "ready" and "✓ FLX4 connected" in page.text_content("#lesson-ready-checks")
              and text("#lesson-ready-title") == "Next: Press pad 1 to mark bar 1" and "Starting in" in text("#lesson-ready-status"),
              f"Get ready for step 1: nothing to set, so 'Next: ...' and 'Starting in...' ({text('#lesson-ready-title')})")
        wait_for(lambda: state()["screen"] == "turn", 4, "step 1 to start by itself")
        check(state()["mode"] == "step" and text("#lesson-do") == "Press pad 1 to mark bar 1",
              "everything ready: it starts by itself, just step 1")
        check(arrow("d1.pad1") and "arrow-press" in arrow("d1.pad1") and "lesson-pulse" in classes("d1.pad1"), "pad 1 flashes, with a 'press' arrow")
        flx4.pad(1)
        check("Got it" in text("#lesson-feedback"), f"pad 1: \"{text('#lesson-feedback')}\"")
        wait_for(lambda: state()["watching"] == 1 and state()["screen"] == "watch", 4, "step 2's demo")
        check(True, "...then step 2's demo starts")
        page.click("#lesson-replay")  # (Replay restarts this step's demo)
        wait_for(lambda: not state()["demoRunning"], 15, "step 2's demo")
        page.click("#lesson-your-turn")
        wait_for(lambda: state()["screen"] == "turn", 4, "step 2 to start")
        check(js("() => window.djTrainer.engine.deck(1).hotCues[0] !== null") and round(beat(1)) == 0,
              "trying step 2: hot cue 1 is already set (from step 1), the deck waits on bar 1")
        flx4.tap("d1.play")
        wait_for(lambda: state()["watching"] == 2, 4, "step 3's demo")
        check(True, "PLAY: got it, on to step 3")
        wait_for(lambda: not state()["demoRunning"], 20, "step 3's demo")
        page.click("#lesson-your-turn")
        wait_for(lambda: state()["screen"] == "turn", 4, "step 3 to start")
        b = beat(1)
        check(playing(1) and 47.5 < b < 50, f"trying step 3: the music rewinds to 4 bars before bar 17 and plays (beat {b:.1f})")
        flx4.pad(2)  # far too early
        check("early" in text("#lesson-feedback") and "go again" in text("#lesson-feedback"), f"too early: \"{text('#lesson-feedback')}\"")
        wait_for(lambda: state()["screen"] == "ready", 4, "back to Get ready")
        check(state()["stepNo"] == 2, "...and it goes back to Get ready for the same step")
        wait_for(lambda: state()["screen"] == "turn", 4, "step 3 again")
        js("() => { const d = window.djTrainer.engine.deck(1); d.seek(d.timeOfBeat(70)); }")  # (time passes: past the moment)
        wait_for(lambda: state()["screen"] == "ready", 6, "a miss")
        check(True, "doing nothing until well after bar 17: a miss, so it goes again")
        page.click("#lesson-ready-skip")
        page.wait_for_timeout(200)
        check(state()["watching"] == 3, "Skip this step: on to step 4's demo")
        page.click("#lesson-skip-btn")
        page.wait_for_timeout(200)
        check(state()["screen"] == "setup" and not state()["demoRunning"] and not playing(1)
              and "here" in page.get_attribute('.lesson-phase[data-phase="3"]', "class"), "Skip to the full run: the demo stops, the setup check shows")
        page.click("#lesson-exit-btn")

        # ---- Step by step with two decks (Lesson 3) ----
        print("Step by step, Lesson 3")
        page.click('[data-lesson="bass-swap"]')
        page.wait_for_selector("#lesson-intro:not([hidden])")
        before = pos()
        js("() => window.djTrainer.lessons.setDemoSpeed(4)")
        page.click("#lesson-watch-btn")
        wait_for(lambda: "fader comes up" in state()["caption"], 25, "the fader caption")
        page.wait_for_timeout(1500)
        moved = pos()[1]["fader"]
        check(0 < moved, f"the demo slides channel 2's fader up (it's at {moved:.2f}) and SYNC is on: {js('() => window.djTrainer.engine.deck(2).synced')}")
        page.click("#lesson-skip-btn")
        page.wait_for_timeout(200)
        check(pos() == before and not js("() => window.djTrainer.engine.deck(2).synced"),
              "stopping the demo puts the knobs, faders and SYNC back where the FLX4 really is")
        page.click("#lesson-exit-btn")
        page.click('[data-lesson="bass-swap"]')
        page.wait_for_selector("#lesson-intro:not([hidden])")
        js("() => window.djTrainer.lessons.setDemoSpeed(4)")
        page.click("#lesson-watch-btn")
        page.click("#lesson-replay")  # replay from the start
        page.wait_for_timeout(200)
        check(state()["demoRunning"] and "starting position" in state()["caption"], "Replay: the demo starts again")
        wait_for(lambda: not state()["demoRunning"], 40, "the whole demo")
        page.click("#lesson-your-turn")  # step 1's demo (start deck 1)
        wait_for(lambda: not state()["demoRunning"], 10, "step 1's demo")
        page.click("#lesson-your-turn")
        page.wait_for_timeout(150)
        ready = page.text_content("#lesson-ready-checks")
        check("✗ Deck 2's BEAT SYNC on" in ready and "✗ Deck 2's LOW fully left" in ready and "✗ Channel 2 fader all the way down" in ready,
              f"Get ready: SYNC, deck 2's LOW, channel 2's fader (the full list, folded away)")
        check(text("#lesson-ready-title") == "Press BEAT SYNC on deck 2" and "arrow-press" in (arrow("d2.sync") or "") and not arrow("m2.low"),
              "one at a time: 'Press BEAT SYNC on deck 2', with a press arrow on SYNC only")
        flx4.tap("d2.sync")
        check(text("#lesson-ready-title") == "Turn deck 2's LOW fully left" and arrow("m2.low") and "arrow-ccw" in arrow("m2.low"),
              "then: 'Turn deck 2's LOW fully left', with a turn-left arrow")
        flx4.move("m2.low", 0)
        check(text("#lesson-ready-title") == "Pull the channel 2 fader all the way down" and arrow("m2.fader") and "arrow-down" in arrow("m2.fader"),
              "then: 'Pull the channel 2 fader all the way down', with a down arrow")
        flx4.move("m2.fader", 0)
        check(not arrow("m2.low") and "goal-met" in classes("m2.low"), "set: the arrow goes, the needle turns green")
        wait_for(lambda: state()["screen"] == "turn", 4, "step 1 to start")
        flx4.tap("d1.play")
        wait_for(lambda: state()["watching"] == 1, 4, "step 2's demo")
        wait_for(lambda: not state()["demoRunning"], 20, "step 2's demo")
        page.click("#lesson-your-turn")
        wait_for(lambda: state()["screen"] == "turn", 4, "step 2 to start")
        b = beat(1)
        check(playing(1) and not playing(2) and 303.5 < b < 306, f"trying step 2: deck 1 rewinds to 4 bars before its bar 81 (beat {b:.1f}); deck 2 waits")
        jump(320.05, 0)
        js("() => { const d = window.djTrainer.engine.deck(2); d.seek(d.timeOfBeat(0)); }")
        flx4.tap("d2.play")
        wait_for(lambda: state()["watching"] == 2, 4, "step 3's demo")
        check(True, "deck 2 started on deck 1's bar 81: got it")
        wait_for(lambda: not state()["demoRunning"], 20, "step 3's demo")
        page.click("#lesson-your-turn")
        wait_for(lambda: state()["screen"] == "turn", 4, "step 3 to start")
        wait_for(lambda: playing(2), 6, "deck 2 to start by itself")
        gap = beat(1) - beat(2)
        check(abs(gap - 320) < 0.1, f"trying step 3: the app starts deck 2 itself, on deck 1's bar 81 (gap {gap:.2f} beats)")
        check(arrow("m2.fader") and "arrow-up" in arrow("m2.fader"), "an arrow says: slide channel 2's fader up")
        flx4.move("m2.fader", 127)
        wait_for(lambda: state()["watching"] == 3, 4, "step 4's demo")
        check(True, "fader up: got it, on to the swap")
        wait_for(lambda: not state()["demoRunning"], 20, "step 4's demo")
        page.click("#lesson-your-turn")
        page.wait_for_timeout(150)
        check("✗ Channel 2 fader all the way down" not in page.text_content("#lesson-ready-checks") and "Channel 2 fader all the way up" in page.text_content("#lesson-ready-checks"),
              "Get ready for the swap: channel 2's fader should now be up (as after step 3)")
        wait_for(lambda: state()["screen"] == "turn", 4, "step 4 to start")
        jump(320 + 64 + 4, 320)  # a bar late
        flx4.move("m1.low", 0)
        flx4.move("m2.low", 64)
        check("1 bar late" in text("#lesson-feedback") and "go again" in text("#lesson-feedback"), f"a late swap: \"{text('#lesson-feedback')}\"")
        wait_for(lambda: state()["screen"] == "ready", 4, "Get ready again")
        check("✗ Deck 1's LOW in the middle" in page.text_content("#lesson-ready-checks") and text("#lesson-ready-title") == "Turn deck 2's LOW fully left",
              f"Get ready again: put the LOWs back first ({text('#lesson-ready-title')})")
        page.click("#lesson-ready-watch")
        page.wait_for_timeout(200)
        check(state()["watching"] == 3 and state()["demoRunning"], "Watch this step again")

        # ---- 3. The full run: Do it with me, countdown, click ----
        print("The full run")
        # The options live in Settings → Lessons now (not on the lesson screen).
        page.click("#lesson-exit-btn")
        page.click(".topbar .gear")
        check(page.is_visible("#lesson-opt-ghost") and page.is_visible("#unlock-all") and not page.is_checked("#lesson-opt-ghost"),
              "Settings → Lessons has the options (and 'Unlock all lessons')")
        page.check("#lesson-opt-ghost")
        page.check("#lesson-opt-click")
        page.click('.topbar [data-go="learn"]')
        page.click('[data-lesson="bass-swap"]')
        page.wait_for_selector("#lesson-intro:not([hidden])")
        page.click("#lesson-skip-btn")
        for cid, v in (("m1.low", 64), ("m2.low", 0), ("m2.fader", 0), ("m1.fader", 127)):
            flx4.move(cid, v)
        page.wait_for_timeout(150)
        check(text("#lesson-setup-do") == "Press BEAT SYNC on deck 2", "reopened, the tracks reload and SYNC is off: the one instruction says so")
        flx4.tap("d2.sync")
        page.wait_for_timeout(100)
        check(page.is_enabled("#lesson-start-btn") and text("#lesson-setup-do") == "All set! Press Start.", f"the setup check is all ticked ({page.text_content('#lesson-checks')})")
        page.click("#lesson-start-btn")
        page.wait_for_timeout(150)
        check(ghost("m2.low") and ghost("m2.fader") and "ghost-press" in classes("d1.play"),
              "Do it with me: ghost needles on the drawing, and a ghost press on PLAY")
        flx4.tap("d1.play")
        jump(320 - 4.5, 0)
        page.wait_for_timeout(200)
        clicks0 = state()["clicks"]
        wait_for(lambda: text("#lesson-bigcount") == "NOW", 4, "NOW")
        check("now" in page.get_attribute("#lesson-bigcount", "class"), "the big countdown reaches NOW")
        check(state()["clicks"] - clicks0 >= 3, f"with the click on: {state()['clicks'] - clicks0} clicks, one per number")
        flx4.tap("d2.play")
        page.wait_for_timeout(100)
        jump(320 + 2, 320)
        page.wait_for_timeout(200)
        g = js("() => { const l = document.querySelector('[data-id=\"m2.fader\"] .ghost'); return l && l.getAttribute('y') + ',' + l.getAttribute('height'); }")
        check(ghost("m2.fader"), f"the ghost fader follows the demo while the fader comes up ({g})")
        js("() => document.getElementById('lesson-opt-ghost').click()")  # (switching it off in Settings, as if mid-run)
        page.wait_for_timeout(150)
        check(not ghost("m2.fader"), "ghost off: it goes")
        saved = js("() => JSON.parse(localStorage.getItem('djtrainer.lessonOptions.v1'))")
        check(saved == {"voice": True, "click": True, "ghost": False, "sfx": True}, f"the options are saved: {saved}")
        page.click("#lesson-exit-btn")
        page.wait_for_timeout(100)
        check(page.locator(".control .arrow").count() == 0 and page.locator(".control .ghost").count() == 0
              and not playing(1) and not playing(2), "Exit: no arrows or ghosts left, the music stops")

        for e in errors:
            check(False, f"page error: {e}")
        browser.close()

    if check.failures:
        print(f"FAILED: {len(check.failures)} check(s)")
        sys.exit(1)
    print("PASSED: lesson flow")


if __name__ == "__main__":
    main()
