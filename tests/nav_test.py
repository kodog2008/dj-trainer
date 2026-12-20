"""Tests getting around the app (js/nav.js and the page layout): the home screen's four choices, the top bar on
every page, the Back button, where things live (MIDI log and checklist only in Settings), and that every screen
fits a MacBook screen without scrolling.

Run it (with the app served at http://localhost:8000, from the repo's top folder):
    python3 -m http.server 8000 &
    python3 tests/nav_test.py
"""
import sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:8000/"
failures = []


def check(ok, what):
    print(("  ok    " if ok else "  FAIL  ") + what)
    if not ok:
        failures.append(what)


with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    view = lambda: page.evaluate("document.body.dataset.view")
    here = lambda: page.eval_on_selector_all(".topbar .here", "as => as.map(a => a.textContent.trim())")

    # ---- Home ----
    page.goto(BASE + "index.html")
    choices = page.eval_on_selector_all(".choice b", "bs => bs.map(b => b.textContent)")
    check(view() == "home" and choices == ["Learn", "Practice", "Playground", "Controller tour"], f"home: four big choices ({choices})")
    texts = page.eval_on_selector_all(".choice .choice-text", "ps => ps.map(p => p.textContent)")
    check(len(texts) == 4 and all(10 < len(t) < 90 for t in texts), "each choice has a one-line description")
    check(not page.is_visible("#decks") and not page.is_visible("#midi-log") and not page.is_visible("#checklist") and not page.is_visible("#lesson-list"),
          "home shows only the choices (no decks, MIDI log, checklist or lesson map)")
    check(page.is_visible(".site-footer a[href='https://getsongbpm.com']"), "home keeps the GetSongBPM link")

    # ---- Each choice goes to its screen ----
    page.click(".choice.c-learn")
    check(view() == "learn" and page.is_visible("#lesson-list .map-node") and page.evaluate("location.hash") == "#learn" and here() == ["Learn"],
          "Learn → the lesson map (#learn), 'Learn' lit in the top bar")
    page.click(".topbar .brand")
    check(view() == "home", "the DJ Trainer name in the top bar goes home")
    page.click(".choice.c-practice")
    check(view() == "practice" and page.is_visible("#decks") and page.is_visible("#controller") and not page.is_visible("#tour-bar"),
          "Practice → the decks and the drawing (no tour running)")
    page.go_back()
    check(view() == "home", "the browser's Back button goes back home")
    page.go_forward()
    check(view() == "practice", "...and Forward goes to Practice again")
    page.click(".topbar [data-go=home]")
    page.click(".choice.c-tour")
    check(view() == "practice" and page.is_visible("#tour-bar") and here() == ["Controller tour"], "Controller tour → the practice screen with the tour started")
    page.click("#tour-end")
    check(page.is_hidden("#tour-bar") and here() == ["Practice"], "ending the tour: back to plain Practice")
    page.click(".topbar [data-go=home]")
    check(page.get_attribute(".choice.c-playground", "href") == "playground.html", "Playground → the Playground page")

    # ---- Settings / Advanced ----
    page.click(".topbar .gear")
    check(view() == "settings" and page.is_visible("#midi-log") and page.is_visible("#checklist") and page.is_visible("#learn-all-btn")
          and page.is_visible("#export-btn"), "Settings: learning the controller, profile, checklist, MIDI messages")
    page.click(".topbar [data-go=practice]")
    check(not page.is_visible("#midi-log") and not page.is_visible("#checklist") and not page.is_visible("#learn-all-btn"),
          "the MIDI log, checklist and learn tools are hidden on the practice screen")
    check(page.is_visible("#connect-btn") and page.is_visible("#midi-status"), "Connect controller is in the top bar on every screen")

    # Opening the address of a screen directly works too (bookmarks, reloads).
    for h, v in [("#learn", "learn"), ("#settings", "settings"), ("#practice", "practice"), ("#nonsense", "home")]:
        page.goto(BASE + "index.html" + h)
        check(view() == v, f"{h} opens {v}")

    # ---- The other pages have the same top bar ----
    for url, lit in [("playground.html", ["Playground"]), ("privacy.html", [])]:
        page.goto(BASE + url)
        links = page.eval_on_selector_all(".topbar .topnav a", "as => as.map(a => a.getAttribute('href'))")
        check(links == ["index.html#learn", "index.html#practice", "playground.html", "index.html#tour"] and page.get_attribute(".topbar .brand", "href") == "./"
              and here() == lit and page.get_attribute(".topbar .gear", "href") == "index.html#settings", f"{url}: the same top bar, with a way home")
    page.goto(BASE + "playground.html")
    page.click(".topbar a[href='index.html#learn']")
    check(view() == "learn", "from Playground, 'Learn' opens the lesson map")

    # ---- One style: the same colours and fonts on every page ----
    looks = []
    for url in ["index.html", "index.html#practice", "playground.html", "privacy.html"]:
        page.goto(BASE + url)
        looks.append(page.evaluate("""() => { const b = getComputedStyle(document.body);
          return [b.backgroundColor, b.fontFamily, getComputedStyle(document.querySelector('.topbar')).height]; }"""))
    check(all(l == looks[0] for l in looks), f"same background, font and top bar on every page ({looks[0]})")

    # ---- Every screen fits a MacBook screen ----
    for w, h in [(1280, 800), (1440, 900), (1512, 982)]:
        page.set_viewport_size({"width": w, "height": h})
        sizes = {}
        for v in ["", "#learn", "#practice", "#settings", "#tour"]:
            page.goto(BASE + "index.html" + v)
            page.wait_for_timeout(250)
            sizes[v or "home"] = page.evaluate("[document.documentElement.scrollWidth, document.documentElement.scrollHeight]")
        bad = {k: s for k, s in sizes.items() if s[0] > w or s[1] > h}
        draw = page.evaluate("document.getElementById('controller').getBoundingClientRect().height")  # (on the tour screen)
        check(not bad and draw >= 300, f"{w}x{h}: home, learn, practice, settings and the tour fit with no scrolling; drawing {int(draw)} px tall"
              + (f"; too big: {bad}" if bad else ""))

    # ---- A lesson still covers everything, top bar included ----
    page.set_viewport_size({"width": 1440, "height": 900})
    page.goto(BASE + "index.html#learn")
    page.click(".map-node.open .lesson-pick")
    page.wait_for_selector("#lesson:not([hidden])")
    check(not page.is_visible(".topbar") and page.is_visible("#lesson-exit-btn"), "a lesson is full screen (no top bar); ✕ exits")
    page.click("#lesson-exit-btn")
    check(view() == "learn" and page.is_visible(".topbar") and page.is_visible("#lesson-list"), "after a lesson: back on the lesson map")
    check(not errors, f"no JavaScript errors ({errors})")
    browser.close()

print("FAILED: %d check(s)" % len(failures) if failures else "PASSED: getting around the app")
sys.exit(1 if failures else 0)
