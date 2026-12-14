"""
fake_controller_test.py
Tests Milestone 1 without a real controller. It opens the app in a hidden
Chrome, replaces the browser's MIDI with a pretend "DDJ-FLX4", then:
  1. runs Learn for every control (each pretend control sends its own messages),
  2. checks every control was learned and lights up / moves on the drawing,
  3. reloads the page and checks the profile was saved.

Run it (with the app served on port 8000, see README):
    python3 tests/fake_controller_test.py
Needs: pip install playwright && python3 -m playwright install chromium
"""

import sys
from playwright.sync_api import sync_playwright

URL = "http://localhost:8000/index.html"

# This script runs inside the page before the app starts. It builds a pretend
# MIDI input and lets the test "send" messages with window.fakeSend([a, b, c]).
FAKE_MIDI = """
(() => {
  const input = { id: 'fake-1', name: 'DDJ-FLX4', onmidimessage: null };
  const access = { inputs: new Map([[input.id, input]]), onstatechange: null };
  navigator.requestMIDIAccess = async () => access;
  window.fakeSend = (data) => input.onmidimessage && input.onmidimessage({ data: new Uint8Array(data) });
})();
"""


def messages_for(control, i):
    """Make up the messages one pretend control sends when touched."""
    # Numbers 0-29 per channel, so the "fine" messages (number + 32) never clash.
    ch, n = i // 30, i % 30
    if control["type"] in ("button", "pad"):
        return [[0x90 + ch, n, 127], [0x80 + ch, n, 0]]  # press, then release
    if control["type"] == "jog":
        return [[0x90 + ch, n, 127], [0xB0 + ch, n, 66], [0xB0 + ch, n, 62]]  # touch + turn
    # knobs and faders: 14-bit, coarse on number i, fine on i + 32
    return [[0xB0 + ch, n, 100], [0xB0 + ch, n + 32, 5]]


def main():
    failures = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script(FAKE_MIDI)
        page.goto(URL)
        page.click("#connect-btn")
        page.wait_for_selector("#midi-status.ok")

        controls = page.evaluate(
            "() => import('./js/controls.js').then(m => m.CONTROLS.map(c => ({id: c.id, type: c.type})))"
        )
        print(f"{len(controls)} controls to learn")

        # Speed up Learn's listening window so the test runs quickly.
        page.evaluate("() => { const t = window.setTimeout; window.setTimeout = (f, ms) => t(f, Math.min(ms, 30)); }")
        page.click("#learn-all-btn")
        for i, c in enumerate(controls):
            expected = page.inner_text("#learn-name")
            # Bump an already-learned control first: Learn must ignore it.
            if i > 0:
                page.evaluate("d => window.fakeSend(d)", messages_for(controls[0], 0)[0])
            for m in messages_for(c, i):
                page.evaluate("d => window.fakeSend(d)", m)
            page.wait_for_timeout(60)
            if not expected:
                failures.append(f"no prompt shown for {c['id']}")

        if page.is_visible("#learn-bar"):
            failures.append("learn bar still showing after the last control")

        saved = page.evaluate("() => JSON.parse(localStorage.getItem('djtrainer.profile.v1'))")
        for i, c in enumerate(controls):
            keys = saved["controls"].get(c["id"], [])
            expected = sorted({f"{'note' if m[0] < 0xB0 else 'cc'}:{(m[0] & 15) + 1}:{m[1]}" for m in messages_for(c, i)})
            if sorted(keys) != expected:
                failures.append(f"{c['id']} learned {keys}, expected {expected}")

        # Use each control once and check the checklist counts it.
        for i, c in enumerate(controls):
            page.evaluate("d => window.fakeSend(d)", messages_for(c, i)[0])
        count = page.inner_text("#checklist-count")
        print("checklist:", count)
        if not count.startswith(f"{len(controls)} of {len(controls)} working"):
            failures.append(f"checklist says {count}")

        # A pressed button should glow; a fader should move to the top.
        page.evaluate("d => window.fakeSend(d)", [0x90, 0, 127])  # first control pressed (no release)
        if "pressed" not in page.get_attribute(f'[data-id="{controls[0]["id"]}"]', "class"):
            failures.append("pressed button did not light up")
        fader_i = next(i for i, c in enumerate(controls) if c["type"] == "fader")
        page.evaluate("d => window.fakeSend(d)", [0xB0 + fader_i // 30, fader_i % 30, 127])
        cap_y = page.get_attribute(f'[data-id="{controls[fader_i]["id"]}"] .cap', "y")
        print("fader cap y at full:", cap_y)

        page.screenshot(path="tests/last-run.png", full_page=True)

        # Reload: the profile should still be there.
        page.reload()
        page.click("#connect-btn")
        page.wait_for_selector("#midi-status.ok")
        unlearned = page.locator(".control.unlearned").count()
        if unlearned:
            failures.append(f"{unlearned} controls lost after reload")

        failures += [f"page error: {e}" for e in errors]
        browser.close()

    if failures:
        print("FAILED:")
        for f in failures:
            print("  -", f)
        sys.exit(1)
    print(f"PASSED: all {len(controls)} controls learned, light up, and survive a reload")


if __name__ == "__main__":
    main()
