"""
tour_test.py
Tests the controller tour (Milestone 3, step 0) with a pretend FLX4.

  1. Every one of the 77 controls has a card, and every card says what it does, why DJs
     use it, and something to try. Cards for controls the trainer doesn't use say so.
  2. A first-time visitor is offered the tour; "Not now" hides the offer for good.
  3. During the tour, touching a control on the FLX4 shows its card and counts as tried
     (both decks share a card, so deck 1's PLAY and deck 2's PLAY count once). Clicking
     a control on the drawing shows its card but doesn't count.
  4. The drawing outlines what's left to try; the "still to try" buttons open their cards.
  5. Progress is saved; trying every control finishes the tour.
  6. Outside the tour, touching controls shows no cards, but clicking still does, and the
     card's "Learn this control again" button starts Learn for that control.

Run it (with the app served at http://localhost:8000, from the repo's top folder):
    python3 -m http.server 8000 &
    python3 tests/tour_test.py
"""

import sys
from playwright.sync_api import sync_playwright
from fake_controller_test import FAKE_MIDI, PROFILE_KEY, SENDS_NOTHING, numbers, expected_keys, messages_for

URL = "http://localhost:8000/index.html"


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

        # ---- 1. The cards ----
        print("The cards")
        cards = js("""async () => {
          const { CARDS, CORE_KEYS, cardKey } = await import('./js/cards.js');
          const { CONTROLS } = await import('./js/controls.js');
          return {
            missing: CONTROLS.filter((c) => !CARDS[cardKey(c.id)]).map((c) => c.id),
            incomplete: Object.entries(CARDS).filter(([, c]) => !(c.title && c.what && c.why && c.tryIt)).map(([k]) => k),
            unused: Object.keys(CARDS).filter((k) => !CONTROLS.some((c) => cardKey(c.id) === k)),
            core: CORE_KEYS.length, all: Object.keys(CARDS).length,
            pioneer: Object.values(CARDS).some((c) => /pioneer/i.test(JSON.stringify(c))),
          };
        }""")
        check(not cards["missing"], f"all 77 controls have a card ({cards['all']} cards; {cards['core']} for controls the trainer uses)"
              + (f"; missing: {cards['missing']}" if cards["missing"] else ""))
        check(not cards["incomplete"] and not cards["unused"], "every card has what / why / try it, and belongs to a control")
        check(not cards["pioneer"], "no Pioneer names in the cards (generic names only)")

        # A saved setup for the pretend FLX4, so the app recognises every control.
        controls = js("() => import('./js/controls.js').then(m => m.CONTROLS.map(c => ({id: c.id, type: c.type})))")
        index = {c["id"]: i for i, c in enumerate(controls)}
        by_id = {c["id"]: c for c in controls}
        profile = {"version": 1, "name": "test", "inputName": "DDJ-FLX4", "createdAt": "2026-12-18T00:00:00Z",
                   "controls": {c["id"]: expected_keys(c, index[c["id"]]) for c in controls if c["id"] not in SENDS_NOTHING},
                   "noMidi": sorted(SENDS_NOTHING), "values": {"fx.channel": [0, 1, 2]}}
        js(f"p => localStorage.setItem('{PROFILE_KEY}', JSON.stringify(p))", profile)
        page.reload()
        page.click("#connect-btn")
        page.wait_for_selector("#midi-status.ok")
        send = lambda m: js("d => window.fakeSend(d)", m)

        def touch(cid):
            for m in messages_for(by_id[cid], index[cid])[:2]:
                send(m)
            page.wait_for_timeout(30)

        classes = lambda cid: page.get_attribute(f'[data-id="{cid}"]', "class") or ""
        count = lambda: page.inner_text("#tour-count")
        title = lambda: page.inner_text("#tour-card-title")

        # ---- 2. The offer ----
        print("First visit")
        check(page.is_visible("#tour-offer") and "controller tour" in page.inner_text("#tour-offer"),
              "a first-time visitor is offered the controller tour")
        touch("d1.play")
        check(not page.is_visible("#tour-card"), "before starting, touching a control shows no card")
        page.click("#tour-offer-start")
        check(not page.is_visible("#tour-offer") and page.is_visible("#tour-progress")
              and count() == f"Tried on your FLX4: 0 of {cards['core']}", f"Start the tour: \"{count()}\"")
        check("tour-todo" in classes("d1.play") and "tour-todo" in classes("m2.low") and "tour-todo" not in classes("mx.micLevel"),
              "the drawing outlines what's left to try (not the controls the trainer doesn't use)")

        # ---- 3. Touching and clicking ----
        print("During the tour")
        touch("d1.play")
        check(title() == "PLAY / PAUSE" and page.inner_text("#tour-card-control") == "Deck 1 · Play/Pause"
              and "first beat" in page.inner_text("#tour-card-why") and page.inner_text("#tour-card-try"),
              f"touching PLAY on deck 1 shows its card: \"{title()}\" with what / why / try it")
        check(count().startswith("Tried on your FLX4: 1 of") and page.is_visible("#tour-card-tried"), "PLAY counts as tried (✓ tried)")
        check("tour-done" in classes("d1.play") and "tour-done" in classes("d2.play") and "tour-current" in classes("d2.play"),
              "both decks' PLAY turn green and are outlined (they share a card)")
        touch("d2.play")
        check(count().startswith("Tried on your FLX4: 1 of"), "deck 2's PLAY doesn't count twice")
        touch("d2.pad6")
        check(title() == "Pads (HOT CUE mode)" and count().startswith("Tried on your FLX4: 2 of")
              and all("tour-current" in classes(f"d{d}.pad{k}") for d in (1, 2) for k in range(1, 9)),
              "a pad shows the pads card and outlines all 16 pads")
        touch("m1.low")
        check(title() == "LOW (low EQ)" and "bass swap" in page.inner_text("#tour-card-why"), "the LOW knob's card mentions the bass swap")
        page.click('[data-id="fx.on"]')
        check(title() == "BEAT FX ON/OFF" and count().startswith("Tried on your FLX4: 3 of") and not page.is_visible("#tour-card-tried"),
              "clicking ON/OFF on the drawing shows its card but doesn't count as tried")
        touch("mx.load1")
        check(title() == "BROWSE and LOAD" and "menu" in page.inner_text("#tour-card-try") and count().startswith("Tried on your FLX4: 3 of"),
              "LOAD 1: a card that says to use the deck menu instead, and it doesn't count")
        check("Pads (HOT CUE mode)" not in page.inner_text("#tour-left") and "TRIM" in page.inner_text("#tour-left"),
              "the 'still to try' list drops what you've tried")
        page.click('#tour-left .chip[data-key="sync"]')
        check(title() == "BEAT SYNC", "clicking a 'still to try' button opens its card")

        # ---- 5. Saved, and finishing ----
        print("Progress")
        page.reload()
        page.click("#connect-btn")
        page.wait_for_selector("#midi-status.ok")
        check(not page.is_visible("#tour-offer") and not page.is_visible("#tour-progress"),
              "after a reload: no offer again (you've started), the tour is off until you press Controller tour")
        page.click("#tour-start-btn")
        check(count().startswith("Tried on your FLX4: 3 of"), "...and it picks up where you left off (3 tried)")
        core_controls = js("""async () => {
          const { CORE_KEYS, cardKey } = await import('./js/cards.js');
          const { CONTROLS } = await import('./js/controls.js');
          return CORE_KEYS.map((k) => CONTROLS.find((c) => c.id.startsWith('d1') && cardKey(c.id) === k || !c.id.startsWith('d') && cardKey(c.id) === k).id);
        }""")
        for cid in core_controls:
            touch(cid)
        check(count() == f"Tried on your FLX4: {cards['core']} of {cards['core']}" and page.is_visible("#tour-finished")
              and page.inner_text("#tour-left") == "", "touching every control finishes the tour")
        page.screenshot(path="tests/last-run.png")
        page.click("#tour-reset-btn")
        check(count() == f"Tried on your FLX4: 0 of {cards['core']}", "Start again resets it")

        # ---- 6. Outside the tour ----
        print("Outside the tour")
        page.click("#tour-end-btn")
        check(not page.is_visible("#tour-card") and "tour-todo" not in classes("d1.play"), "End the tour: card and outlines gone")
        touch("d1.cue")
        check(not page.is_visible("#tour-card"), "touching controls while mixing shows no cards")
        page.click('[data-id="d2.cue"]')
        check(title() == "CUE" and page.is_visible("#tour-relearn"), "clicking a control still shows its card")
        page.click("#tour-relearn")
        check(page.is_visible("#learn-bar") and "Deck 2 · Cue" in page.inner_text("#learn-name"),
              "'Learn this control again' starts Learn for that control")
        page.click("#learn-stop-btn")

        page.goto(URL)
        js("() => localStorage.clear()")
        page.reload()
        page.click("#tour-offer-later")
        page.reload()
        check(not page.is_visible("#tour-offer") and page.is_visible("#tour-start-btn"),
              "'Not now' hides the offer for good; the Controller tour button stays")

        for e in errors:
            check(False, f"page error: {e}")
        browser.close()

    if failures:
        print(f"FAILED: {len(failures)} check(s)")
        sys.exit(1)
    print("PASSED: controller tour")


if __name__ == "__main__":
    main()
