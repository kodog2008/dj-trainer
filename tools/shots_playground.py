"""Screenshots of the Playground's Dec 22 screens (for the owner and PROGRESS.md): screenshots/pg-*.png.
Run with the app served at http://localhost:8000:  python3 tools/shots_playground.py
Uses the real Apple covers (needs the internet) and a pretend FLX4 for the coach."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tests"))
from fake_controller_test import FAKE_MIDI  # noqa: E402
from lesson_helpers import FakeFlx4  # noqa: E402

OUT = ROOT / "screenshots"
BASE = "http://localhost:8000/"

with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in ((1440, 900), (1280, 800)):
        tag = "" if w == 1440 else f"-{w}x{h}"
        ctx = b.new_context(viewport={"width": w, "height": h})
        page = ctx.new_page()
        page.add_init_script(FAKE_MIDI)
        page.goto(BASE + "playground.html")
        flx = FakeFlx4(page)
        page.fill("#pg-q", "feel so close")
        page.wait_for_timeout(1200)
        page.screenshot(path=str(OUT / f"pg-1-search-covers{tag}.png"))
        page.click("#pg-local .pg-song-btn >> nth=0")
        page.wait_for_timeout(1500)
        page.screenshot(path=str(OUT / f"pg-2-matches-covers{tag}.png"))
        page.click("#pg-match-list .pg-song-btn >> nth=0")
        page.wait_for_timeout(1500)
        page.screenshot(path=str(OUT / f"pg-3-plan{tag}.png"))
        page.click("#pg-yt-btn")
        page.wait_for_timeout(2500)
        page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        page.screenshot(path=str(OUT / f"pg-3b-clips{tag}.png"))
        page.click("#pg-rb-btn")
        page.wait_for_timeout(600)
        page.screenshot(path=str(OUT / f"pg-4-rekordbox{tag}.png"))
        if w == 1440:
            page.click("#pg-rb-open")
            page.wait_for_function("window.coach && window.coach.win")
            pip = ctx.pages[-1]
            pip.set_viewport_size({"width": 360, "height": 380})
            pip.wait_for_timeout(300)
            pip.screenshot(path=str(OUT / "pg-5-coach-ready.png"))
            flx.tap("d1.play")
            page.evaluate("() => window.coach.run.startedBeatsAgo(30.3, performance.now())")
            pip.wait_for_timeout(250)
            pip.screenshot(path=str(OUT / "pg-5-coach-countin.png"))
            page.evaluate("() => window.coach.run.startedBeatsAgo(32.1, performance.now())")
            flx.tap("d2.play")
            pip.wait_for_timeout(250)
            pip.screenshot(path=str(OUT / "pg-5-coach-rated.png"))
            page.bring_to_front()
            page.click("#pg-rb .pg-back")
            page.click("#pg-learn")
            page.wait_for_selector("#lesson-intro:not([hidden])", timeout=15000)
            page.wait_for_timeout(500)
            page.screenshot(path=str(OUT / "pg-6-lesson-card.png"))
            page.click("#lesson-own-btn")
            page.screenshot(path=str(OUT / "pg-6b-lesson-own-files.png"))
            page.evaluate("() => window.djTrainer.lessons.setDemoSpeed(1)")
            page.click("#lesson-watch-btn")
            page.wait_for_timeout(6000)
            page.screenshot(path=str(OUT / "pg-7-lesson-watch.png"))
        ctx.close()
    b.close()
print("saved screenshots/pg-*.png")
