"""
fake_controller_test.py
Tests Milestone 1 without a real controller. It opens the app in a hidden
Chrome, replaces the browser's MIDI with a pretend "DDJ-FLX4", then:
  1. runs Learn for every control (each pretend control sends its own messages;
     the jog wheel is learned in two steps: top, then edge),
  2. checks every control was learned and lights up / moves on the drawing,
  3. reloads the page and checks the profile was saved,
  4. replays the two bugs found on the real FLX4 (2026-12-13):
     a. the jog edge's messages (values 63/65) leaking into the next button,
     b. a button staying lit after it was learned again.

Run it (with the app served on port 8000, see README):
    python3 tests/fake_controller_test.py
Needs: pip install playwright && python3 -m playwright install chromium
"""

import sys
from playwright.sync_api import sync_playwright

URL = "http://localhost:8000/index.html"
PROFILE_KEY = "djtrainer.profile.v1"

# This script runs inside the page before the app starts. It builds a pretend
# MIDI input and lets the test "send" messages with window.fakeSend([a, b, c]).
# It also shortens every timer, so Learn's listening windows take 30 ms, not seconds.
FAKE_MIDI = """
(() => {
  const input = { id: 'fake-1', name: 'DDJ-FLX4', onmidimessage: null };
  const access = { inputs: new Map([[input.id, input]]), onstatechange: null };
  navigator.requestMIDIAccess = async () => access;
  window.fakeSend = (data) => input.onmidimessage && input.onmidimessage({ data: new Uint8Array(data) });
  const t = window.setTimeout;
  window.setTimeout = (f, ms) => t(f, Math.min(ms, 30));
})();
"""


def numbers(i):
    # Numbers 0-29 per channel, so the "fine" messages (number + 32) never clash.
    return i // 30, i % 30


def messages_for(control, i):
    """The messages one pretend control sends when touched (for the jog: its TOP)."""
    ch, n = numbers(i)
    if control["type"] in ("button", "pad"):
        return [[0x90 + ch, n, 127], [0x80 + ch, n, 0]]  # press, then release
    if control["type"] == "jog":
        return [[0x90 + ch, n, 127], [0xB0 + ch, n, 66], [0xB0 + ch, n, 62]]  # touch + turn
    # knobs and faders: 14-bit, coarse on number n, fine on n + 32
    return [[0xB0 + ch, n, 100], [0xB0 + ch, n + 32, 5]]


def jog_edge_messages(i):
    """The jog's EDGE turns on its own CC number, with values just above/below 64."""
    ch, n = numbers(i)
    return [[0xB0 + ch, n + 64, 65], [0xB0 + ch, n + 64, 63]]


def key(m):
    return f"{'note' if m[0] < 0xB0 else 'cc'}:{(m[0] & 15) + 1}:{m[1]}"


def expected_keys(control, i):
    msgs = messages_for(control, i) + (jog_edge_messages(i) if control["type"] == "jog" else [])
    return sorted({key(m) for m in msgs})


def main():
    failures = []

    def check(ok, text):
        print(("  ok   " if ok else "  FAIL ") + text)
        if not ok:
            failures.append(text)

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script(FAKE_MIDI)

        send = lambda m: page.evaluate("d => window.fakeSend(d)", m)
        def send_all(msgs, wait=60):
            for m in msgs:
                send(m)
            page.wait_for_timeout(wait)
        saved = lambda: page.evaluate(f"() => JSON.parse(localStorage.getItem('{PROFILE_KEY}'))")
        classes = lambda cid: page.get_attribute(f'[data-id="{cid}"]', "class")
        def connect():
            page.click("#connect-btn")
            page.wait_for_selector("#midi-status.ok")

        page.goto(URL)
        connect()
        controls = page.evaluate(
            "() => import('./js/controls.js').then(m => m.CONTROLS.map(c => ({id: c.id, type: c.type})))"
        )
        index = {c["id"]: i for i, c in enumerate(controls)}
        print(f"{len(controls)} controls to learn")

        # ---- 1. Learn everything ----
        page.click("#learn-all-btn")
        for i, c in enumerate(controls):
            if i > 0:  # bump an already-learned control first: Learn must ignore it
                send(messages_for(controls[0], 0)[0])
            send_all(messages_for(c, i))
            if c["type"] == "jog":
                check("OUTER EDGE" in page.inner_text("#learn-hint"), f"{c['id']}: asks for the edge as a second step")
                send(messages_for(c, i)[0])  # touching the top again during the edge step is fine
                send_all(jog_edge_messages(i))
        check(not page.is_visible("#learn-bar"), "learn bar closes after the last step")

        profile = saved()
        wrong = [c["id"] for i, c in enumerate(controls)
                 if sorted(profile["controls"].get(c["id"], [])) != expected_keys(c, i)]
        check(not wrong, f"every control learned exactly its own messages {wrong or ''}")

        # ---- 2. Everything lights up / moves ----
        for i, c in enumerate(controls):
            send(messages_for(c, i)[0])
        count = page.inner_text("#checklist-count")
        check(count.startswith(f"{len(controls)} of {len(controls)} working"), f"checklist: {count}")
        jog2 = index["d2.jog"]
        send(jog_edge_messages(jog2)[0])
        page.wait_for_timeout(20)
        transform = page.get_attribute('[data-id="d2.jog"] .jog-marker', "transform") or ""
        check("rotate" in transform, f"jog edge turns the jog marker ({transform})")
        page.screenshot(path="tests/last-run.png", full_page=True)

        # ---- 3. Saved across a reload ----
        page.reload()
        connect()
        check(page.locator(".control.unlearned").count() == 0, "profile survives a reload")

        # ---- 4a. Bug: jog edge leaking into Deck 2 Cue ----
        # Learn the Deck 2 jog, Skip its edge step, then keep turning the edge
        # while the app asks for Cue. Cue must refuse the 63/65 messages.
        cue2 = index["d2.cue"]
        profile = saved()
        profile["controls"]["d2.jog"] = []
        page.evaluate(f"p => localStorage.setItem('{PROFILE_KEY}', JSON.stringify(p))", profile)
        page.reload()
        connect()
        page.click('[data-id="d2.jog"]')
        send_all(messages_for(controls[jog2], jog2))  # top step
        page.click("#learn-skip-btn")  # edge step skipped
        page.click('[data-id="d2.cue"]')
        send_all(jog_edge_messages(jog2), wait=10)  # edge still turning
        check("can't be this button" in page.inner_text("#learn-last"), "Cue step explains why it refused 63/65")
        send_all(messages_for(controls[cue2], cue2))  # then the real Cue press
        check(sorted(saved()["controls"]["d2.cue"]) == expected_keys(controls[cue2], cue2),
              f"Cue learned only its own note, not the jog edge ({saved()['controls']['d2.cue']})")

        # ---- 4b. Bug: Cue stayed lit. Recreate the real broken profile from the
        # report (jog edge stuck on Cue), light Cue up with it, then relearn the jog.
        profile = saved()
        edge_key = key(jog_edge_messages(jog2)[0])
        profile["controls"]["d2.cue"].append(edge_key)
        profile["controls"]["d2.jog"] = [key(m) for m in messages_for(controls[jog2], jog2)]
        page.evaluate(f"p => localStorage.setItem('{PROFILE_KEY}', JSON.stringify(p))", profile)
        page.reload()
        connect()
        send(jog_edge_messages(jog2)[0])
        check("pressed" in classes("d2.cue"), "(setup) the broken profile lights Cue from the jog edge")
        page.click('[data-id="d2.jog"]')
        send_all(messages_for(controls[jog2], jog2))  # top
        send_all(jog_edge_messages(jog2))  # edge: owned by Cue by mistake, so taken back
        profile = saved()
        check(edge_key in profile["controls"]["d2.jog"], "relearning the jog takes the edge message back from Cue")
        check(edge_key not in profile["controls"]["d2.cue"], "Cue no longer has the jog edge message")
        check("pressed" not in classes("d2.cue"), "Cue is no longer lit")

        # And plainly: a lit button goes dark when it is learned again.
        send([0x90 + numbers(cue2)[0], numbers(cue2)[1], 127])  # Cue pressed, never released
        check("pressed" in classes("d2.cue"), "(setup) Cue held down is lit")
        page.click('[data-id="d2.cue"]')
        send_all([[0x90 + numbers(cue2)[0], numbers(cue2)[1], 127]])  # learn sees a press only
        check("pressed" not in classes("d2.cue"), "relearned Cue is reset (not stuck lit)")

        for e in errors:
            check(False, f"page error: {e}")
        browser.close()

    if failures:
        print(f"FAILED: {len(failures)} check(s)")
        sys.exit(1)
    print(f"PASSED: all {len(controls)} controls, plus both FLX4 bug replays")


if __name__ == "__main__":
    main()
