"""
fake_controller_test.py
Tests the app without a real controller. It opens the app in a hidden
Chrome, replaces the browser's MIDI with a pretend "DDJ-FLX4", then:
  1. runs Learn for every control (the jog wheel and the browse knob are learned
     in two steps each; some mixer controls send no MIDI at all, like on the real FLX4),
  2. checks every control was learned and lights up / moves on the drawing,
  3. reloads the page and checks the profile was saved,
  4. UPGRADE: starts from a setup saved before the 26 new controls were added
     (2026-12-13), and checks that only the new controls are asked for,
  5. replays the two bugs found on the real FLX4 (2026-12-13):
     a. the jog edge's messages (values 63/65) leaking into the next button,
     b. a button staying lit after it was learned again.

Run it (with the app served on port 8000, see README):
    python3 tests/fake_controller_test.py
Needs: pip install playwright && python3 -m playwright install chromium
"""

import sys
from playwright.sync_api import sync_playwright

URL = "http://localhost:8000/index.html#settings"  # learning controls starts in Settings
PROFILE_KEY = "djtrainer.profile.v1"

# The controls added on 2026-12-13 (layout redo). Every other control existed before.
NEW_IDS = [
    *[f"d{d}.{k}" for d in (1, 2) for k in
      ("callLeft", "callRight", "shift", "modeHotCue", "modePadFx", "modeBeatJump", "modeSampler")],
    "fx.channel", "fx.select", "mx.load1", "mx.load2", "mx.browse",
    "mx.hpMix", "mx.hpLevel", "mx.masterLevel", "mx.masterCue", "mx.smartCfx", "mx.smartFader", "mx.micLevel",
]
# On the pretend controller, these send nothing (like the real FLX4's analog
# controls). Smart CFX and Smart Fader DO send MIDI here, to test both paths.
SENDS_NOTHING = {"mx.micLevel", "mx.masterLevel", "mx.masterCue", "mx.hpMix", "mx.hpLevel"}
# This one is left to time out by itself; the others use the "Sends nothing" button.
TIMES_OUT = "mx.masterLevel"

# This script runs inside the page before the app starts. It builds a pretend
# MIDI input and lets the test "send" messages with window.fakeSend([a, b, c]).
# It also shortens timers: Learn's listening windows (3 s or less) take 30 ms,
# and the 8 s "does it send anything?" wait takes 300 ms.
FAKE_MIDI = """
(() => {
  const input = { id: 'fake-1', name: 'DDJ-FLX4', onmidimessage: null };
  const access = { inputs: new Map([[input.id, input]]), onstatechange: null };
  navigator.requestMIDIAccess = async () => access;
  window.fakeSend = (data) => input.onmidimessage && input.onmidimessage({ data: new Uint8Array(data) });
  const t = window.setTimeout;
  window.setTimeout = (f, ms) => t(f, ms > 3000 ? 300 : Math.min(ms, 30));
})();
"""


def numbers(i):
    # Numbers 0-29 per channel, so the "fine" messages (number + 32) never clash.
    return i // 30, i % 30


def messages_for(control, i):
    """The messages one pretend control sends when touched (two-step controls: the first step)."""
    ch, n = numbers(i)
    t = control["type"]
    if control["id"] in SENDS_NOTHING:
        return []
    if t in ("button", "pad"):
        return [[0x90 + ch, n, 127], [0x80 + ch, n, 0]]  # press, then release
    if t == "jog":
        return [[0x90 + ch, n, 127], [0xB0 + ch, n, 66], [0xB0 + ch, n, 62]]  # touch + turn
    if t == "encoder":
        return [[0xB0 + ch, n, 1], [0xB0 + ch, n, 1], [0xB0 + ch, n, 127]]  # 2 clicks forward, 1 back
    if t == "switch3":
        return [[0xB0 + ch, n, 0], [0xB0 + ch, n, 1], [0xB0 + ch, n, 2]]  # positions 1, 2, 1&2
    # knobs and faders: 14-bit, coarse on number n, fine on n + 32
    return [[0xB0 + ch, n, 100], [0xB0 + ch, n + 32, 5]]


def second_step(control, i):
    """The second step of a two-step control: the jog's EDGE, or the browse knob's PRESS."""
    ch, n = numbers(i)
    if control["type"] == "jog":
        return [[0xB0 + ch, n + 64, 65], [0xB0 + ch, n + 64, 63]]
    if control["type"] == "encoder":
        return [[0x90 + ch, n + 64, 127], [0x80 + ch, n + 64, 0]]
    return []


def key(m):
    return f"{'note' if m[0] < 0xB0 else 'cc'}:{(m[0] & 15) + 1}:{m[1]}"


def expected_keys(control, i):
    return sorted({key(m) for m in messages_for(control, i) + second_step(control, i)})


def main():
    failures = []

    def check(ok, text):
        print(("  ok   " if ok else "  FAIL ") + text)
        if not ok:
            failures.append(text)

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1300, "height": 900})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script(FAKE_MIDI)

        send = lambda m: page.evaluate("d => window.fakeSend(d)", m)
        def send_all(msgs, wait=60):
            for m in msgs:
                send(m)
            page.wait_for_timeout(wait)
        saved = lambda: page.evaluate(f"() => JSON.parse(localStorage.getItem('{PROFILE_KEY}'))")
        def store(profile):
            page.evaluate(f"p => localStorage.setItem('{PROFILE_KEY}', JSON.stringify(p))", profile)
        classes = lambda cid: page.get_attribute(f'[data-id="{cid}"]', "class")
        def connect():
            page.click("#connect-btn")
            page.wait_for_selector("#midi-status.ok")

        page.goto(URL)
        connect()
        controls = page.evaluate(
            "() => import('./js/controls.js').then(m => m.CONTROLS.map(c => ({id: c.id, type: c.type, optional: !!c.optional})))"
        )
        index = {c["id"]: i for i, c in enumerate(controls)}
        by_id = {c["id"]: c for c in controls}
        old_ids = [c["id"] for c in controls if c["id"] not in NEW_IDS]
        check(len(controls) == 77 and len(old_ids) == 51 and all(n in index for n in NEW_IDS),
              f"{len(controls)} controls: the original 51 plus {len(NEW_IDS)} new ones")

        def learn(cid):
            """Do whatever the prompt for this control asks, like a person would."""
            c, i = by_id[cid], index[cid]
            if cid in SENDS_NOTHING:
                check(page.is_visible("#learn-nothing-btn"), f"{cid}: offers 'Sends nothing'")
                if cid == TIMES_OUT:
                    page.wait_for_timeout(450)  # just wait: Learn should decide by itself
                else:
                    page.click("#learn-nothing-btn")
                    page.wait_for_timeout(20)
                return
            send_all(messages_for(c, i))
            if c["type"] in ("jog", "encoder"):
                word = "OUTER EDGE" if c["type"] == "jog" else "PRESS"
                check(word in page.inner_text("#learn-hint"), f"{cid}: asks for the second step ({word})")
                send(messages_for(c, i)[0])  # the first-step message again: must be ignored
                send_all(second_step(c, i))

        # ---- 1. Learn everything ----
        page.click("#learn-all-btn")
        for i, c in enumerate(controls):
            if i > 0:  # bump an already-learned control first: Learn must ignore it
                send(messages_for(controls[0], 0)[0])
            check(page.inner_text("#learn-name") == page.evaluate(
                "id => import('./js/controls.js').then(m => m.CONTROLS_BY_ID[id].name)", c["id"]),
                f"prompt shows {c['id']}") if c["id"] in NEW_IDS else None
            learn(c["id"])
        check(not page.is_visible("#learn-bar"), "learn bar closes after the last step")

        profile = saved()
        wrong = [c["id"] for i, c in enumerate(controls)
                 if c["id"] not in SENDS_NOTHING and sorted(profile["controls"].get(c["id"], [])) != expected_keys(c, i)]
        check(not wrong, f"every control learned exactly its own messages {wrong or ''}")
        check(sorted(profile["noMidi"]) == sorted(SENDS_NOTHING), f"saved as 'sends no MIDI': {sorted(profile['noMidi'])}")
        check(profile["values"].get("fx.channel") == [0, 1, 2], f"switch positions saved: {profile['values'].get('fx.channel')}")

        # ---- 2. Everything lights up / moves ----
        for i, c in enumerate(controls):
            if messages_for(c, i):
                send(messages_for(c, i)[0])
        counted = len(controls) - len(SENDS_NOTHING)
        count = page.inner_text("#checklist-count")
        check(count.startswith(f"{counted} of {counted} working"), f"checklist leaves out no-MIDI controls: {count}")
        for cid in SENDS_NOTHING:
            check("nomidi" in classes(cid), f"{cid} drawn as a label only")
        jog2 = index["d2.jog"]
        send(second_step(controls[jog2], jog2)[0])
        page.wait_for_timeout(20)
        check("rotate" in (page.get_attribute('[data-id="d2.jog"] .jog-marker', "transform") or ""), "jog edge turns the jog marker")
        b = index["mx.browse"]
        angle = lambda: float((page.get_attribute('[data-id="mx.browse"] .dot', "transform") or "rotate(0 ").split("(")[1].split()[0])
        start = angle()
        send([0xB0 + numbers(b)[0], numbers(b)[1], 1])  # one click forward
        one = angle()
        send([0xB0 + numbers(b)[0], numbers(b)[1], 127])  # one click back
        check(one - start == 15 and angle() == start, f"browse knob: one click turns its dot 15° and back ({start} -> {one} -> {angle()})")
        sw = index["fx.channel"]
        send([0xB0 + numbers(sw)[0], numbers(sw)[1], 1])
        lit = page.evaluate("() => [...document.querySelectorAll('[data-id=\"fx.channel\"] .segment')].map(s => s.classList.contains('on'))")
        check(lit == [False, True, False], f"channel switch shows position 2: {lit}")
        page.screenshot(path="tests/last-run.png", full_page=True)

        # ---- 3. Saved across a reload ----
        page.reload()
        connect()
        check(page.locator(".control.unlearned").count() == 0, "profile survives a reload")
        check(not page.is_visible("#new-controls"), "no 'controls to learn' notice when everything is learned")

        # ---- 4. Upgrade: a setup saved before the new controls existed ----
        before = {"version": 1, "name": "My DDJ-FLX4", "inputName": "DDJ-FLX4", "createdAt": "2026-12-13T00:00:00Z",
                  "controls": {cid: expected_keys(by_id[cid], index[cid]) for cid in old_ids}}
        store(before)
        page.reload()
        connect()
        check(page.is_visible("#new-controls") and page.inner_text("#new-controls-count") == str(len(NEW_IDS)),
              f"notice offers to learn only the {len(NEW_IDS)} new controls")
        page.click("#learn-new-btn")
        steps = page.inner_text("#learn-step")
        check(steps == f"Step 1 of {len(NEW_IDS) + 1}", f"only new controls asked for ({steps}; browse is 2 steps)")
        asked = []
        while page.is_visible("#learn-bar"):
            name = page.inner_text("#learn-name")
            cid = next(c["id"] for c in controls if page.evaluate(
                "id => import('./js/controls.js').then(m => m.CONTROLS_BY_ID[id].name)", c["id"]) == name)
            if cid in old_ids:
                check(False, f"asked for an old control again: {cid}")
                break
            asked.append(cid)
            learn(cid)
        check(sorted(set(asked)) == sorted(NEW_IDS), "asked for every new control, and nothing else")
        after = saved()
        check(all(after["controls"][cid] == before["controls"][cid] for cid in old_ids), "all 51 old controls kept exactly as saved")
        check(not page.is_visible("#new-controls"), "notice goes away once the new controls are learned")

        # Relearn one control: click it on the drawing, then "Learn this control again" on its card.
        def relearn(cid):
            page.click(f'[data-id="{cid}"]')
            page.click("#tour-relearn")

        # ---- 5a. Bug: jog edge leaking into Deck 2 Cue ----
        cue2 = index["d2.cue"]
        profile = saved()
        profile["controls"]["d2.jog"] = []
        store(profile)
        page.reload()
        connect()
        relearn("d2.jog")
        send_all(messages_for(controls[jog2], jog2))  # top step
        page.click("#learn-skip-btn")  # edge step skipped
        relearn("d2.cue")
        send_all(second_step(controls[jog2], jog2), wait=10)  # edge still turning
        check("can't be this button" in page.inner_text("#learn-last"), "Cue step explains why it refused 63/65")
        send_all(messages_for(controls[cue2], cue2))  # then the real Cue press
        check(sorted(saved()["controls"]["d2.cue"]) == expected_keys(controls[cue2], cue2),
              f"Cue learned only its own note, not the jog edge ({saved()['controls']['d2.cue']})")

        # ---- 5b. Bug: Cue stayed lit. Recreate the broken profile from the report.
        profile = saved()
        edge_key = key(second_step(controls[jog2], jog2)[0])
        profile["controls"]["d2.cue"].append(edge_key)
        profile["controls"]["d2.jog"] = [key(m) for m in messages_for(controls[jog2], jog2)]
        store(profile)
        page.reload()
        connect()
        send(second_step(controls[jog2], jog2)[0])
        check("pressed" in classes("d2.cue"), "(setup) the broken profile lights Cue from the jog edge")
        relearn("d2.jog")
        send_all(messages_for(controls[jog2], jog2))
        send_all(second_step(controls[jog2], jog2))
        profile = saved()
        check(edge_key in profile["controls"]["d2.jog"], "relearning the jog takes the edge message back from Cue")
        check(edge_key not in profile["controls"]["d2.cue"], "Cue no longer has the jog edge message")
        check("pressed" not in classes("d2.cue"), "Cue is no longer lit")
        send([0x90 + numbers(cue2)[0], numbers(cue2)[1], 127])
        check("pressed" in classes("d2.cue"), "(setup) Cue held down is lit")
        relearn("d2.cue")
        send_all([[0x90 + numbers(cue2)[0], numbers(cue2)[1], 127]])
        check("pressed" not in classes("d2.cue"), "relearned Cue is reset (not stuck lit)")

        for e in errors:
            check(False, f"page error: {e}")
        browser.close()

    if failures:
        print(f"FAILED: {len(failures)} check(s)")
        sys.exit(1)
    print(f"PASSED: all {len(controls)} controls, the upgrade path, and both FLX4 bug replays")


if __name__ == "__main__":
    main()
