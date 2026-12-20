"""
tour_test.py
Tests the control cards and the controller tour (Milestone 3) with a pretend FLX4.

  1. The cards: all 77 controls have their own card with a name, what it does, why DJs use
     it and a "Try it". Deck 2's cards talk about deck 2. Each pad has its own card.
     Cards for controls the trainer doesn't use say so. No Pioneer names.
  2. Touching a control on the FLX4 shows its card, and the practice decks still work
     (PLAY still plays). The "Show a card when I touch a control" switch turns that off;
     clicking the drawing still shows a card.
  3. The tour walks through PLAY, CUE, SYNC, tempo, HI, MID, LOW, filter, faders,
     crossfader, hot cues, loops and Beat FX in that order. Each step lights the control,
     shows its card, and ticks off when you touch it on the FLX4. The wrong control shows
     its own card with a way back. Back and Next work; a step can be skipped.
  4. The tour is saved and picks up where you left off; finishing offers Lesson 1.
  5. The card's "Learn this control again" button starts Learn for that control.

Run it (with the app served at http://localhost:8000, from the repo's top folder):
    python3 -m http.server 8000 &
    python3 tests/tour_test.py
"""

import sys
from playwright.sync_api import sync_playwright
from fake_controller_test import FAKE_MIDI, PROFILE_KEY, SENDS_NOTHING, expected_keys, messages_for

URL = "http://localhost:8000/index.html#practice"  # the practice screen (decks + drawing)

# The tour's order, as the cards' titles.
ORDER = ["PLAY / PAUSE", "CUE", "BEAT SYNC", "TEMPO slider", "HI (high EQ)", "MID (middle EQ)", "LOW (low EQ)",
         "CFX (filter)", "Channel fader", "Crossfader", "Pad 1", "4 BEAT / EXIT", "BEAT FX ON/OFF"]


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
          const { CARDS } = await import('./js/cards.js');
          const { CONTROLS } = await import('./js/controls.js');
          const text = (c) => [c.title, c.what, c.why, c.tryIt].join(' | ');
          const notDeck2 = CONTROLS.filter((c) => !c.id.startsWith('d2') && !c.id.startsWith('m2')).map((c) => CARDS[c.id]);
          return {
            count: Object.keys(CARDS).length, controls: CONTROLS.length,
            incomplete: CONTROLS.filter((c) => { const k = CARDS[c.id]; return !(k && k.title && k.what && k.why && k.tryIt && typeof k.works === 'boolean'); }).map((c) => c.id),
            unfilled: Object.keys(CARDS).filter((id) => /\\{\\w+\\}/.test(text(CARDS[id]))),
            distinct: new Set(notDeck2.map(text)).size, distinctOf: notDeck2.length,
            wrongDeck: CONTROLS.filter((c) => c.id.startsWith('d2') && /deck 2/i.test(JSON.stringify(CARDS[c.id.replace('d2', 'd1')])) === false
                                        && /deck 1/i.test(JSON.stringify(CARDS[c.id]))).map((c) => c.id),
            deck2play: CARDS['d2.play'].tryIt, pad3: CARDS['d1.pad3'], works: Object.values(CARDS).filter((c) => c.works).length,
            workingButNothing: Object.keys(CARDS).filter((id) => CARDS[id].works && /nothing to try/i.test(CARDS[id].tryIt)),
            unusedSaySo: Object.keys(CARDS).filter((id) => !CARDS[id].works && !/nothing to try|instead|in rekordbox|does nothing/i.test(text(CARDS[id]))),
            pioneer: Object.values(CARDS).some((c) => /pioneer/i.test(JSON.stringify(c))),
          };
        }""")
        check(cards["count"] == cards["controls"] == 77 and not cards["incomplete"],
              f"all 77 controls have their own card with what / why / try it ({cards['works']} do something in the trainer)"
              + (f"; incomplete: {cards['incomplete']}" if cards["incomplete"] else ""))
        check(not cards["unfilled"], "no {deck} / {ch} left unfilled in any card")
        check(cards["distinct"] == cards["distinctOf"], f"deck 1, the mixer and Beat FX: {cards['distinct']} cards, all different")
        check("deck 2" in cards["deck2play"] and not cards["wrongDeck"], f"deck 2's cards talk about deck 2: \"{cards['deck2play']}\"")
        check(cards["pad3"]["title"] == "Pad 3" and "breakdown" in cards["pad3"]["why"], "each pad has its own card (pad 3: the breakdown)")
        check(not cards["workingButNothing"] and not cards["unusedSaySo"], "working controls have something to try; unused ones say so")
        check(not cards["pioneer"], "no Pioneer names in the cards")

        # A saved setup for the pretend FLX4, so the app recognises every control.
        controls = js("() => import('./js/controls.js').then(m => m.CONTROLS.map(c => ({id: c.id, type: c.type})))")
        index = {c["id"]: i for i, c in enumerate(controls)}
        by_id = {c["id"]: c for c in controls}
        profile = {"version": 1, "name": "test", "inputName": "DDJ-FLX4", "createdAt": "2026-12-18T00:00:00Z",
                   "controls": {c["id"]: expected_keys(c, index[c["id"]]) for c in controls if c["id"] not in SENDS_NOTHING},
                   "noMidi": sorted(SENDS_NOTHING), "values": {"fx.channel": [0, 1, 2]}}
        js(f"p => localStorage.setItem('{PROFILE_KEY}', JSON.stringify(p))", profile)

        def connect():
            page.reload()
            page.click("#connect-btn")
            page.wait_for_selector("#midi-status.ok")
            page.wait_for_function("window.djTrainer.engine.decks.every(d => d.loaded)", timeout=15000)

        connect()
        send = lambda m: js("d => window.fakeSend(d)", m)

        def touch(cid):
            for m in messages_for(by_id[cid], index[cid])[:2]:
                send(m)
            page.wait_for_timeout(40)

        classes = lambda cid: page.get_attribute(f'[data-id="{cid}"]', "class") or ""
        title = lambda: page.inner_text("#tour-card-title")
        state = lambda: js("() => window.djTrainer.tour.state")
        lit = lambda cid: "tour-current" in classes(cid)

        # ---- 2. Touch a control, see its card ----
        print("Cards when you touch a control")
        check(not page.is_visible("#tour-card") and not page.is_visible("#tour-bar"), f"no card and no tour to start with ({page.is_visible('#tour-card')}, {page.is_visible('#tour-bar')}, {page.evaluate('location.hash')})")
        touch("d1.play")
        check(title() == "PLAY / PAUSE" and page.inner_text("#tour-card-control") == "Deck 1 · Play/Pause"
              and "deck 1" in page.inner_text("#tour-card-try") and lit("d1.play"),
              "touching deck 1's PLAY shows its card, and outlines it on the drawing")
        check(js("() => window.djTrainer.engine.deck(1).playing"), "...and deck 1 really plays (the practice decks still work)")
        touch("d1.play")
        check(not js("() => window.djTrainer.engine.deck(1).playing"), "...and pauses again")
        touch("d2.pad3")
        check(title() == "Pad 3" and "breakdown" in page.inner_text("#tour-card-why") and lit("d2.pad3") and not lit("d1.play"),
              "touching deck 2's pad 3 shows the Pad 3 card")
        touch("mx.load1")
        check(title() == "LOAD 1" and "menu" in page.inner_text("#tour-card-try") and "doesn't use" in page.inner_text("#tour-card-note"),
              "LOAD 1: says to use the deck menu, and that the trainer doesn't use it yet")
        page.uncheck("#tour-cards-on")  # (the switch is on the card)
        page.click("#tour-close")
        touch("d1.cue")
        check(not page.is_visible("#tour-card"), "with \"Show a card when I touch a control\" off, touching shows nothing")
        page.click('[data-id="m2.low"]')
        check(title() == "LOW (low EQ)" and "channel 2" in page.inner_text("#tour-card-what") and "bass swap" in page.inner_text("#tour-card-why"),
              "...but clicking the drawing still does (channel 2's LOW)")
        page.click("#tour-relearn")
        check(page.is_visible("#learn-bar") and "Channel 2 Low" in page.inner_text("#learn-name"),
              f"'Learn this control again' starts Learn for it ({page.inner_text('#learn-name')})")
        page.click("#learn-stop-btn")
        page.click("#tour-close")

        # ---- 3. The tour ----
        print("The tour")
        page.click(".topbar [data-go=learn]")  # the lesson map's "Start with the controller tour" link
        page.click("#tour-start-top")
        check(page.is_visible("#tour-bar") and page.inner_text("#tour-step") == "Step 1 of 13: PLAY" and title() == "PLAY / PAUSE"
              and lit("d1.play") and lit("d2.play"), "Start: step 1 of 13, PLAY, lit on both decks")
        check("Find it on your FLX4" in page.inner_text("#tour-status") and page.is_disabled("#tour-back"),
              "it asks you to find it on the FLX4; Back is off on step 1")
        touch("d1.cue")
        check(title() == "CUE" and page.is_visible("#tour-back-to-step") and state()["done"] == [],
              "touching the wrong control shows its card, with a way back, and doesn't count")
        page.click("#tour-back-to-step")
        check(title() == "PLAY / PAUSE" and not page.is_visible("#tour-back-to-step"), "'Back to the tour step' returns to PLAY")
        touch("d2.play")
        touch("d2.play")  # (and pause it again)
        check(state()["done"] == [0] and "✓ Found it" in page.inner_text("#tour-status")
              and "primary" in (page.get_attribute("#tour-next", "class") or ""), "touching deck 2's PLAY ticks step 1 off")

        titles = [title()]
        skipped = 7  # skip the filter step on purpose
        for i in range(1, 13):
            page.click("#tour-next")
            titles.append(title())
            step_ids = js(f"() => import('./js/tour.js').then(m => m.STEPS[{i}].ids)")
            check_lit = all(lit(c) for c in step_ids)
            if i != skipped:
                touch(step_ids[0])
            if i == 5:  # halfway: reload the page, and the tour picks up where it was
                connect()
                page.click("#tour-start-btn")
                check(page.inner_text("#tour-step") == "Step 6 of 13: MID EQ" and title() == "MID (middle EQ)",
                      "after a reload, the tour carries on from step 6")
            if not check_lit:
                check(False, f"step {i + 1}: its controls aren't all lit")
        check(titles == ORDER, "the steps go PLAY, CUE, SYNC, tempo, HI, MID, LOW, filter, fader, crossfader, hot cues, loops, Beat FX")
        check(state()["done"] == [i for i in range(13) if i != skipped], "every step ticked off except the skipped filter step")
        page.click("#tour-back")
        check(page.inner_text("#tour-step") == "Step 12 of 13: Loops", "Back goes to the step before")
        page.click("#tour-next")
        check(page.inner_text("#tour-next") == "Finish", "the last step's button says Finish")
        page.click("#tour-next")
        check(page.is_visible("#tour-finished") and "12 of 13" in page.inner_text("#tour-finished")
              and not page.is_visible("#tour-bar") and not page.is_visible("#tour-card") and not lit("fx.on"),
              f"Finish: \"{page.inner_text('#tour-finished')}\" (and the outlines are gone)")
        page.screenshot(path="tests/last-run.png")
        page.click("#tour-to-lesson")
        page.wait_for_selector("#lesson-intro:not([hidden])")
        check(page.inner_text("#lesson-title") == "Prep your track with hot cues", "'Start Lesson 1' opens Lesson 1")
        check("Pad 1" in page.inner_text("#lesson-info-btn"), "Lesson 1's ⓘ uses the Pad 1 card")
        page.click("#lesson-exit-btn")

        for e in errors:
            check(False, f"page error: {e}")
        browser.close()

    if failures:
        print(f"FAILED: {len(failures)} check(s)")
        sys.exit(1)
    print("PASSED: controller tour")


if __name__ == "__main__":
    main()
