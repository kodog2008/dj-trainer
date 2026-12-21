"""
lesson_stage_test.py
Tests the lesson stage (the full-screen lesson mode) with Lesson 3 and a pretend FLX4:

  1. It fits on a MacBook screen (13", 14" and 15" sizes): the top bar, the move highway,
     the coach and the focus view are all on screen, nothing scrolls.
  2. The move highway: the right blocks, on the right deck's lane, at the right beats
     ("PLAY Deck 2" on deck 1's bar 81; the fader fade a long block; the swap on both lanes),
     scrolling with the music.
  3. The focus view zooms in on the controls for each step (PLAY on deck 2; then the two LOW
     knobs and the channel faders), with the small map showing where.
  4. Scoring: a MISS (the app does it for you, so the run goes on), PERFECTs and a combo,
     a missed fade at the end of the track, and the stars (2 of 3).
  5. The progress bar fills as the lesson goes.

Run it (with the app served at http://localhost:8000, from the repo's top folder):
    python3 -m http.server 8000 &
    python3 tests/lesson_stage_test.py
"""

import sys
from playwright.sync_api import sync_playwright
from fake_controller_test import FAKE_MIDI
from lesson_helpers import URL, Checker, FakeFlx4

MACBOOKS = [(1280, 800), (1440, 900), (1512, 982)]  # browser window sizes on 13", 14" and 15" MacBooks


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
        blocks = lambda: {b["label"]: b for b in state()["blocks"]}
        text = lambda sel: page.inner_text(sel).replace("\n", " ")
        raw = lambda sel: page.text_content(sel)  # (also reads folded-away parts)

        def jump(deck1_beat, gap=None):
            js(f"""() => {{ const [a, b] = window.djTrainer.engine.decks;
              a.seek(a.timeOfBeat({deck1_beat})); if ({'true' if gap is not None else 'false'}) b.seek(b.timeOfBeat({deck1_beat} - {gap or 0})); }}""")
            page.wait_for_timeout(100)

        def in_view(cid):  # is this control inside the focus view's close-up?
            return js(f"""() => {{ const v = window.djTrainer.lessons.state.focus;
              const r = document.querySelector('[data-id="{cid}"]').getBBox();
              return r.x >= v.x - 1 && r.y >= v.y - 1 && r.x + r.width <= v.x + v.w + 1 && r.y + r.height <= v.y + v.h + 1; }}""")

        # ---- 1. Fits on a MacBook screen ----
        print("Fits on a MacBook screen")
        page.click('[data-lesson="bass-swap"]')
        page.wait_for_selector("#lesson-intro:not([hidden])")
        for w, h in MACBOOKS:
            page.set_viewport_size({"width": w, "height": h})
            page.wait_for_timeout(250)
            boxes = js("""() => ['.stage-top', '.stage-highway', '.coach', '.focus'].map(s => {
              const r = document.querySelector(s).getBoundingClientRect(); return [s, r.left, r.top, r.right, r.bottom, r.height]; })""")
            ok = all(b[1] >= 0 and b[2] >= 0 and b[3] <= w and b[4] <= h for b in boxes)
            tall = {b[0]: round(b[5]) for b in boxes}
            check(ok and tall[".stage-highway"] >= 170 and tall[".focus"] >= 250 and js("() => document.scrollingElement.scrollHeight") <= h,
                  f"{w}×{h}: everything on screen, nothing scrolls (highway {tall['.stage-highway']}px, focus {tall['.focus']}px tall)")
        page.set_viewport_size({"width": 1440, "height": 900})
        check(js("() => document.querySelector('#lesson-highway').width") > 0 and page.locator(".focus-map svg .map-box").count() == 1,
              "the highway is drawn, and the focus view has its small map")

        # ---- 2. The highway, 3. the focus view ----
        print("The move highway and the focus view")
        page.click("#lesson-skip-btn")
        flx4.tap("d2.sync")
        flx4.move("m2.low", 0)
        flx4.move("m2.fader", 0)
        page.wait_for_timeout(100)
        page.click("#lesson-start-btn")
        page.wait_for_timeout(150)
        b = blocks()
        check(b["PLAY Deck 1"]["state"] == "next" and abs(b["PLAY Deck 1"]["b0"] - 288) < 0.01
              and all(x["state"] == "later" and x["b0"] > 288 for k, x in b.items() if k != "PLAY Deck 1"),
              f"before deck 1 plays: 'PLAY Deck 1' waits on the hit line; the rest are further along ({list(b)})")
        flx4.tap("d1.play")
        page.wait_for_timeout(150)
        b = blocks()
        check(set(b) == {"PLAY Deck 2", "FADER ↑ Deck 2", "LOW ↓ Deck 1", "LOW ↑ Deck 2", "FADER ↓ Deck 1"},
              f"the moves ahead: {list(b)}")
        check(b["PLAY Deck 2"]["deck"] == 2 and round(b["PLAY Deck 2"]["b0"]) == 320 and b["PLAY Deck 2"]["state"] == "next",
              "'PLAY Deck 2' on deck 2's lane, at deck 1's bar 81 (beat 320), next")
        check(round(b["FADER ↑ Deck 2"]["b1"] - b["FADER ↑ Deck 2"]["b0"]) == 16 and round(b["FADER ↓ Deck 1"]["b1"] - b["FADER ↓ Deck 1"]["b0"]) == 32,
              "the fades are long blocks (4 bars up, 8 bars down)")
        check(b["LOW ↓ Deck 1"]["deck"] == 1 and b["LOW ↑ Deck 2"]["deck"] == 2 and round(b["LOW ↓ Deck 1"]["b0"]) == round(b["LOW ↑ Deck 2"]["b0"]) == 384,
              "the swap: LOW ↓ on deck 1's lane and LOW ↑ on deck 2's, together at deck 2's bar 17 (beat 384 on deck 1)")
        b1 = beat(1)
        page.wait_for_timeout(500)
        check(beat(1) > b1 + 0.5 and round(blocks()["PLAY Deck 2"]["b0"]) == 320, "the music plays and the blocks stay on their beats (they scroll towards the line)")
        check(in_view("d2.play") and state()["focus"]["w"] < 700, f"the focus view: a close-up around deck 2's PLAY ({round(state()['focus']['w'])} of 1236 wide)")
        check(js("() => !!document.querySelector('.focus-map [data-id=\"d2.play\"].map-on')"), "the small map lights deck 2's PLAY")

        # ---- 4. Scoring ----
        print("Scoring")
        jump(88 * 4 + 5)  # past deck 1's bar 89 (the last chance) without starting deck 2
        page.wait_for_timeout(200)
        st = state()
        check(st["steps"][1]["rating"] == "miss" and st["popped"][-1] == "MISS" and st["combo"] == 0, "deck 2 never started: MISS")
        gap = beat(1) - beat(2)
        check(js("() => window.djTrainer.engine.deck(2).playing") and abs(gap - 352) < 0.1,
              f"...and the app started deck 2 for you, in line with deck 1's bar 89 (gap {gap:.2f} beats), so the run goes on")
        flx4.move("m2.fader", 127)
        page.wait_for_timeout(100)
        check(state()["popped"][-1] == "PERFECT" and state()["combo"] == 1, "fader up in time: PERFECT")
        jump(352 + 64 - 4, gap=352)
        page.wait_for_timeout(100)
        check(in_view("m1.low") and in_view("m2.low") and in_view("m1.fader") and in_view("m2.fader"),
              "the focus view moves to the two LOW knobs and the channel faders")
        jump(352 + 64 + 0.1, gap=352)
        flx4.move("m1.low", 0)
        flx4.move("m2.low", 64)
        page.wait_for_timeout(100)
        check(state()["popped"][-1] == "PERFECT" and state()["combo"] == 2 and "×2 combo" in text("#lesson-combo"), "the swap on the 1: PERFECT, ×2 combo")
        js("() => { const d = window.djTrainer.engine.deck(1); d.seek(d.duration - 1); }")  # deck 1 runs out without a fade
        page.wait_for_function("window.djTrainer.lessons.state.screen === 'done'", timeout=8000)
        st = state()
        check([s["rating"] for s in st["steps"]] == ["perfect", "miss", "perfect", "perfect", "miss"],
              f"no fade before the track ended: MISS ({[s['rating'] for s in st['steps']]})")
        check(js("() => document.getElementById('lesson-stars').dataset.stars") == "2" and "60%" in raw("#lesson-tally") and "2 MISS" in raw("#lesson-tally"),
              f"9 of 15 points: 2 stars (\"{raw('#lesson-tally')}\")")
        check(st["bestCombo"] == 2, "best combo: 2")

        # ---- 5. The progress bar ----
        fills = js("() => [...document.querySelectorAll('.lesson-phase .fill')].map(f => f.style.width)")
        check(fills == ["100%", "100%", "100%"] and "here" in page.get_attribute('.lesson-phase[data-phase="3"]', "class"), f"the progress bar is full: {fills}")
        page.screenshot(path="tests/last-run.png")

        for e in errors:
            check(False, f"page error: {e}")
        browser.close()

    if check.failures:
        print(f"FAILED: {len(check.failures)} check(s)")
        sys.exit(1)
    print("PASSED: lesson stage")


if __name__ == "__main__":
    main()
