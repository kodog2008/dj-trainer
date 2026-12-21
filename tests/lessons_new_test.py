"""
lessons_new_test.py
Lessons 2, 4, 5, 6 and 7, "Unlock all lessons", and the recorded narration.

  1. Unlock all lessons (Settings): every lesson opens; switched off, they lock again.
  2. Each new lesson, start to finish with a pretend FLX4, every move on time: 3 stars.
     The steps are done from the lesson's own data (so this follows the data files).
     Plus what each lesson is about: SHIFT taps too early are ignored (L2), the filters
     really filter (L5), deck 1 really loops (L6), Echo really goes on and off (L7).
  3. Practising one step puts things where earlier steps left them: L6's loop, L7's Echo.
  4. Each new lesson's demo plays to the end with no errors (and really loops / echoes).
  5. Narration: no robot voice ever; record a line with a (fake) microphone, hear it in the
     demo; voice off = silent; "Download all" gives a .zip with the files + manifest.json;
     the project's own recordings (audio/narration/manifest.json) are played too.

Run with the local server going: python3 -m http.server 8000
"""

import io
import json
import sys
import zipfile

from playwright.sync_api import sync_playwright

from fake_controller_test import FAKE_MIDI
from lesson_helpers import Checker, FakeFlx4

URL = "http://localhost:8000/index.html#learn"
NEW = ["counting-phrases", "eq-blend", "filter-fade", "loop-outro", "echo-out"]

# Count calls to the browser's robot voice and every sound file played.
SPY = """
window.__spoken = 0;
window.__played = [];
if (window.speechSynthesis) speechSynthesis.speak = () => { window.__spoken++; };
const realPlay = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function () { window.__played.push(this.src); return realPlay.call(this); };
"""


def main():
    check = Checker()
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required",
                                          "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"])
        page = browser.new_page(viewport={"width": 1440, "height": 900}, accept_downloads=True)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: m.type == "error" and errors.append(m.text))
        page.add_init_script(FAKE_MIDI)
        page.add_init_script(SPY)
        page.goto(URL)
        js = page.evaluate
        flx4 = FakeFlx4(page)
        flx4.connect()
        state = lambda: js("() => window.djTrainer.lessons.state")
        text = lambda sel: page.inner_text(sel).replace("\n", " ")
        beat = lambda n: js(f"() => {{ const d = window.djTrainer.engine.deck({n}); return d.beatAt(d.position()); }}")
        playing = lambda n: js(f"() => window.djTrainer.engine.deck({n}).playing")
        looping = lambda n: js(f"() => !!window.djTrainer.engine.deck({n}).loop?.on")
        echo_on = lambda: js("() => window.djTrainer.engine.fx.on")
        posof = lambda cid: js(f"() => {{ const [p, n] = '{cid}'.split('.'); return window.djTrainer.engine.mixer.state[Number(p[1]) - 1].pos[n]; }}")
        nodes = lambda: js("() => [...document.querySelectorAll('.map-node')].map(n => n.className.replace('map-node ', '').replace(' reached', ''))")

        def wait_for(fn, seconds, what):
            for _ in range(int(seconds * 20)):
                if fn():
                    return True
                page.wait_for_timeout(50)
            check(False, f"timed out waiting for {what}")
            return False

        # ---- 1. Unlock all lessons ----
        print("Unlock all lessons")
        check(nodes() == ["open"] + ["locked"] * 6, f"a new user: only Lesson 1 is open ({nodes()})")
        page.click(".topbar .gear")
        check(page.is_visible("#unlock-all") and not page.is_checked("#unlock-all"), "Settings → Lessons: 'Unlock all lessons', off")
        page.check("#unlock-all")
        page.click('.topbar [data-go="learn"]')
        check(nodes() == ["open"] * 7 and all(page.is_enabled(f'[data-lesson="{i}"]') for i in NEW),
              f"switched on: all 7 lessons open ({nodes()})")
        check(js("() => localStorage.getItem('djtrainer.unlockAll.v1')") == "1", "...and it's remembered")
        page.click(".topbar .gear")
        page.uncheck("#unlock-all")
        page.click('.topbar [data-go="learn"]')
        check(nodes() == ["open"] + ["locked"] * 6, "switched off: locked again")
        page.click(".topbar .gear")
        page.check("#unlock-all")
        page.click('.topbar [data-go="learn"]')

        # ---- 2. Each new lesson, start to finish ----
        def lesson_data(lid):
            return js(f"() => import('./js/lessons/index.js').then(m => JSON.parse(JSON.stringify(m.LESSONS.find(l => l.id === '{lid}'))))")

        def set_up(lesson):
            """Put the pretend FLX4 where the lesson's setup check wants it."""
            for c in lesson["setup"]:
                if c.get("sync"):
                    if not js(f"() => window.djTrainer.engine.deck({c['sync']}).synced"):
                        flx4.tap(f"d{c['sync']}.sync")
                elif c.get("control"):
                    v = 127 if "min" in c else 0 if "max" in c else round(c["to"] * 127)
                    if c["control"] == "mx.crossfader" or c.get("to") == 0.5:
                        v = 64
                    flx4.move(c["control"], v)
            page.wait_for_timeout(150)

        gap = {}  # how far deck 1 is ahead of deck 2, once both play

        def go(deck, b):
            """Put deck `deck` at beat b, and the other deck in step with it (unless it's looping).
            Deck 1 always moves first: deck 2 is synced to it."""
            other = 2 if deck == 1 else 1
            g = gap.get("g")
            where = {deck: b}
            if g is not None and playing(other) and not looping(other):
                where[other] = b - g if other == 2 else b + g
            for n in sorted(where):
                js(f"() => {{ const d = window.djTrainer.engine.deck({n}); d.seek(d.timeOfBeat({where[n]})); }}")
            page.wait_for_timeout(60)

        def do_step(lesson, s):
            a = s["action"]
            if a == "play":
                flx4.tap(f"d{s['deck']}.play")
            elif a == "startOnPhrase":
                go(s["with"], (s["bars"][0] - 1) * 4 - 0.05)
                start = (lesson["decks"][str(s["deck"])]["bar"] - 1) * 4
                js(f"() => {{ const d = window.djTrainer.engine.deck({s['deck']}); d.seek(d.timeOfBeat({start})); }}")
                flx4.tap(f"d{s['deck']}.play")
                page.wait_for_timeout(100)
                gap["g"] = beat(1) - beat(2)
            elif a == "press":
                if s.get("bar"):
                    go(s["deck"], (s["bar"] - 1) * 4 + 0.05)
                flx4.tap(s["control"])
            elif a == "move":
                goals = s["goals"]
                if s.get("bar"):
                    go(s["deck"], (s["bar"] - 1) * 4 + 0.1)
                    for cid, v in goals.items():
                        flx4.move(cid, round(v * 127))
                else:
                    by = s["by"]
                    end = (by["bar"] - 1) * 4
                    if s.get("smooth"):
                        # In three moves over 6 bars, finishing a bar before the deadline.
                        cur = {cid: posof(cid) for cid in goals}
                        for k, b in ((1, end - 28), (2, end - 16), (3, end - 4)):
                            go(by["deck"], b)
                            for cid, v in goals.items():
                                flx4.move(cid, round((cur[cid] + (v - cur[cid]) * k / 3) * 127))
                    else:
                        for cid, v in goals.items():
                            flx4.move(cid, round(v * 127))
            page.wait_for_timeout(120)

        for lid in NEW:
            lesson = lesson_data(lid)
            print(f"Lesson {lesson['number']}: {lesson['title']}")
            gap.clear()
            page.click(f'[data-lesson="{lid}"]')
            page.wait_for_selector("#lesson-intro:not([hidden])")
            check(text("#lesson-goal") == lesson["goal"] and page.is_visible("#lesson-watch-btn") and not page.is_visible("#lesson-what"),
                  f"the card: one big goal and Start (\"{lesson['goal'][:50]}...\")")
            page.click("#lesson-skip-btn")
            page.wait_for_selector("#lesson-setup:not([hidden])")
            first = text("#lesson-setup-do")
            set_up(lesson)
            check(page.is_visible("#lesson-start-btn") and text("#lesson-setup-do") == "All set! Press Start.",
                  f"setup, one thing at a time (first: \"{first}\"), then 'All set!'")
            page.click("#lesson-start-btn")
            page.wait_for_timeout(150)
            for i, s in enumerate(lesson["steps"]):
                shown = text("#lesson-do")
                want = s["do"].replace("{bar}", str(s["bars"][0] if s["action"] == "startOnPhrase" else s.get("bar", "")))
                if shown != want:
                    check(False, f"step {i + 1}: the big instruction is \"{shown}\", expected \"{want}\"")
                if lid == "counting-phrases" and i == 1:
                    go(1, 7 * 4 - 4)  # a whole bar early: ignored
                    flx4.tap("d1.shift")
                    page.wait_for_timeout(120)
                    check(not state()["steps"][1]["done"] and "too early" in text("#lesson-feedback"),
                          f"a SHIFT tap a bar early is ignored: \"{text('#lesson-feedback')}\"")
                do_step(lesson, s)
                if lid == "loop-outro" and s["action"] == "press":
                    lp = js("() => { const d = window.djTrainer.engine.deck(1); return [d.loop.on, Math.round(d.beatAt(d.loop.in)), Math.round(d.beatAt(d.loop.out))]; }")
                    check(lp == [True, 432, 436], f"4 BEAT on bar 109: deck 1 loops bar 109 ({lp})")
                    b0 = beat(1)
                    page.wait_for_timeout(2200)  # more than one bar at 122 BPM (1.97 s)
                    check(432 <= beat(1) < 436 and playing(1), f"...and keeps looping: still in bar 109 a bar later ({b0:.1f} → {beat(1):.1f})")
                if lid == "echo-out" and s.get("expect") == "echoOn":
                    check(echo_on() and js("() => [window.djTrainer.engine.fx.beats, window.djTrainer.engine.fx.channels.join()]") == [1, "1"],
                          "Echo ON on bar 95: on, 1 beat, channel 1")
            page.wait_for_timeout(200)
            st = state()
            ratings = [s["rating"] for s in st["steps"]]
            check(st["screen"] == "done" and all(r == "perfect" for r in ratings) and js("() => document.getElementById('lesson-stars').dataset.stars") == "3",
                  f"every move on time: all PERFECT, 3 stars ({ratings}; {page.text_content('#lesson-summary')[:300] if st['screen'] == 'done' else st['screen']})")
            if lid == "filter-fade":
                f = js("() => window.djTrainer.engine.mixer.state.map(c => Math.round(c.highPass))")
                check(f[0] > 4000 and f[1] < 30, f"the filters: deck 1 thinned right out (high-pass {f[0]} Hz), deck 2 open ({f[1]} Hz)")
            if lid == "echo-out":
                check(not echo_on() and playing(2), "Echo is off again at the end, deck 2 playing")
            if lid == "eq-blend":
                eq = js("() => window.djTrainer.engine.mixer.state.map(c => [c.pos.hi, c.pos.mid, c.pos.low].map(v => Math.round(v * 2) / 2))")
                check(eq == [[0.5, 0.5, 0], [0.5, 0.5, 0.5]], f"the EQs at the end: deck 2 fully in, deck 1's bass out ({eq})")
            page.click("#lesson-exit-btn")
            check(not looping(1) and not looping(2) and not echo_on(), "Exit: no loop or Echo left running for the practice decks")

        # ---- 3. Practising one step: what earlier steps left behind ----
        print("Practising one step")
        js("() => window.djTrainer.lessons.open('loop-outro')")
        page.wait_for_selector("#lesson-intro:not([hidden])")
        js("() => window.djTrainer.lessons.practise(4)")  # the swap, after the loop
        page.wait_for_timeout(150)
        lp = js("() => { const d = window.djTrainer.engine.deck(1); return d.loop && [d.loop.on, Math.round(d.beatAt(d.loop.in))]; }")
        check(state()["screen"] == "ready" and lp == [True, 432], f"L6, practising the swap: deck 1 is already looping bar 109 ({lp})")
        page.click("#lesson-exit-btn")
        js("() => window.djTrainer.lessons.open('echo-out')")
        page.wait_for_selector("#lesson-intro:not([hidden])")
        check(not echo_on(), "L7 opens with Echo off")
        js("() => window.djTrainer.lessons.practise(2)")  # the fader cut, after Echo on
        page.wait_for_timeout(150)
        check(echo_on() and "LEVEL/DEPTH" in page.text_content("#lesson-ready-checks"), "L7, practising the cut: Echo is already on")
        page.click("#lesson-exit-btn")
        check(not echo_on(), "Exit: Echo off again")

        # ---- 4. The demos ----
        print("The demos")
        for lid in NEW:
            js(f"() => window.djTrainer.lessons.open('{lid}')")
            page.wait_for_selector("#lesson-intro:not([hidden])")
            js("() => window.djTrainer.lessons.setDemoSpeed(8)")
            page.click("#lesson-watch-btn")
            seen = {"loop": False, "echo": False, "steps": set()}

            def watching():
                st = state()
                seen["steps"].add(st["demoStep"])
                seen["loop"] = seen["loop"] or looping(1)
                seen["echo"] = seen["echo"] or echo_on()
                return not st["demoRunning"]

            n = len(lesson_data(lid)["steps"])
            wait_for(watching, 90, f"{lid}'s demo")
            extra = {"loop-outro": seen["loop"], "echo-out": seen["echo"]}.get(lid, True)
            check(seen["steps"] == set(range(n)) and page.is_visible("#lesson-your-turn") and extra,
                  f"{lid}: the demo shows all {n} steps and ends with 'Now you' ({sorted(seen['steps'])}; loop {seen['loop']}, echo {seen['echo']})")
            page.click("#lesson-exit-btn")

        # ---- 5. Narration ----
        print("Narration")
        check(js("() => window.__spoken") == 0, "the robot voice was never used")
        page.click(".topbar .gear")
        check(page.is_checked("#lesson-opt-voice"), "'Play the recorded narration' is on by default (silent until something is recorded)")
        page.click("#narration-open")
        check(page.is_visible("#narration-dialog"), "Record narration opens")
        page.select_option("#narration-lesson", "bass-swap")
        page.wait_for_timeout(200)
        rows = js("() => [...document.querySelectorAll('#narration-lines li')].map(li => [li.dataset.clip, li.querySelector('.nl-text').textContent])")
        check([r[0] for r in rows] == ["intro", "start", "step-1", "step-2", "step-3", "step-4", "step-5", "end"]
              and "bar 81" in rows[3][1], f"Lesson 3 has 8 lines to record, each with its words ({[r[0] for r in rows]})")
        row = '#narration-lines li[data-clip="start"]'
        page.click(f"{row} .nl-rec")
        page.wait_for_timeout(1200)
        check("Stop" in page.inner_text(f"{row} .nl-rec"), "Record: the button becomes Stop while recording")
        page.click(f"{row} .nl-rec")
        page.wait_for_selector(f"{row}.has", timeout=5000)
        check("Recorded" in page.inner_text(f"{row} .nl-state") and page.is_enabled(f"{row} .nl-play"), f"Stop: saved ({page.inner_text(row + ' .nl-state')})")
        with page.expect_download() as dl:
            page.click("#narration-download")
        z = zipfile.ZipFile(io.BytesIO(open(dl.value.path(), "rb").read()))
        names = z.namelist()
        manifest = json.loads(z.read("manifest.json"))
        check(manifest == {"bass-swap/start": "bass-swap/start.webm"} and "bass-swap/start.webm" in names and z.testzip() is None
              and len(z.read("bass-swap/start.webm")) > 1000, f"Download all: a good .zip with the recording and manifest.json ({names})")
        page.click("#narration-close")

        page.click('.topbar [data-go="learn"]')
        js("() => { window.__played = []; window.djTrainer.lessons.open('bass-swap'); }")
        page.wait_for_selector("#lesson-intro:not([hidden])")
        js("() => window.djTrainer.lessons.setDemoSpeed(4)")
        page.click("#lesson-watch-btn")
        page.wait_for_timeout(500)
        played = js("() => window.__played")
        check(any(s.startswith("blob:") for s in played), f"the demo plays my recording of the 'start' line ({played})")
        page.click("#lesson-exit-btn")

        page.click(".topbar .gear")
        page.uncheck("#lesson-opt-voice")
        page.click('.topbar [data-go="learn"]')
        js("() => { window.__played = []; window.djTrainer.lessons.open('bass-swap'); }")
        page.wait_for_selector("#lesson-intro:not([hidden])")
        page.click("#lesson-watch-btn")
        page.wait_for_timeout(500)
        check(js("() => window.__played") == [], "voice switched off: silent")
        page.click("#lesson-exit-btn")
        page.click(".topbar .gear")
        page.check("#lesson-opt-voice")
        page.click('.topbar [data-go="learn"]')

        # The project's own recordings: audio/narration/manifest.json lists them.
        audio = z.read("bass-swap/start.webm")
        page.route("**/audio/narration/manifest.json", lambda r: r.fulfill(json={"counting-phrases/intro": "counting-phrases/intro.webm"}))
        page.route("**/audio/narration/counting-phrases/intro.webm", lambda r: r.fulfill(body=audio, content_type="audio/webm"))
        page.reload()
        page.wait_for_function("window.djTrainer.engine.decks.every(d => d.loaded)", timeout=15000)
        js("() => { window.__played = []; window.djTrainer.lessons.open('counting-phrases'); }")
        page.wait_for_selector("#lesson-intro:not([hidden])")
        page.wait_for_timeout(500)
        played = js("() => window.__played")
        check(any(s.endswith("audio/narration/counting-phrases/intro.webm") for s in played),
              f"a recording in the project (audio/narration/) plays for everyone: the lesson card's intro ({played})")
        check(js("() => window.__spoken") == 0, "still no robot voice")
        page.screenshot(path="tests/last-run.png")

        for e in errors:
            check(False, f"page error: {e}")
        browser.close()

    if check.failures:
        print(f"FAILED: {len(check.failures)} check(s)")
        sys.exit(1)
    print("PASSED: new lessons, unlock all, narration")


if __name__ == "__main__":
    main()
