"""
lesson_helpers.py
Shared set-up for the lesson tests: a pretend FLX4 with every control learned, and small
helpers to press buttons, pads, turn knobs and move faders the way the real one does.
"""

from fake_controller_test import PROFILE_KEY, SENDS_NOTHING, numbers, expected_keys

URL = "http://localhost:8000/index.html#learn"  # the lesson map
PAD_CHANNEL = 15  # the pretend pads send notes on channel 15, and channel 16 with SHIFT (like the FLX4)


class Checker:
    def __init__(self):
        self.failures = []

    def __call__(self, ok, text):
        print(("  ok   " if ok else "  FAIL ") + text)
        if not ok:
            self.failures.append(text)


class FakeFlx4:
    """Connects a pretend FLX4 to the page and plays it."""

    def __init__(self, page):
        self.page = page
        js = page.evaluate
        controls = js("() => import('./js/controls.js').then(m => m.CONTROLS.map(c => ({id: c.id, type: c.type})))")
        self.index = {c["id"]: i for i, c in enumerate(controls)}
        profile = {"version": 1, "name": "test", "inputName": "DDJ-FLX4", "createdAt": "2026-12-18T00:00:00Z",
                   "controls": {c["id"]: expected_keys(c, self.index[c["id"]]) for c in controls if c["id"] not in SENDS_NOTHING},
                   "noMidi": sorted(SENDS_NOTHING), "values": {"fx.channel": [0, 1, 2]}}
        for d in (1, 2):
            for k in range(1, 9):
                profile["controls"][f"d{d}.pad{k}"] = [f"note:{PAD_CHANNEL}:{self.pad_note(d, k)}"]
        js(f"p => localStorage.setItem('{PROFILE_KEY}', JSON.stringify(p))", profile)

    def unlock(self, stars=None):
        """Pretend Lessons 1 and 2 were done with 2 stars, so Lesson 3 is unlocked (before connect())."""
        progress = stars or {"hot-cue-prep": 2, "counting-phrases": 2}
        self.page.evaluate("p => localStorage.setItem('djtrainer.lessons.v1', JSON.stringify(p))",
                           {k: {"completed": True, "stars": v} for k, v in progress.items()})

    def connect(self):
        page = self.page
        page.reload()
        page.click("#connect-btn")
        page.wait_for_selector("#midi-status.ok")
        page.wait_for_function("window.djTrainer.engine.decks.every(d => d.loaded)", timeout=15000)

    @staticmethod
    def pad_note(d, k):
        return (d - 1) * 8 + (k - 1)

    def send(self, m):
        self.page.evaluate("d => window.fakeSend(d)", m)

    def press(self, cid, down=True):
        ch, n = numbers(self.index[cid])
        self.send([0x90 + ch, n, 127 if down else 0])

    def tap(self, cid):
        self.press(cid)
        self.press(cid, False)
        self.page.wait_for_timeout(40)

    def pad(self, k, deck=1, shift=False):
        if shift:
            self.press(f"d{deck}.shift")
        ch = 0x90 + PAD_CHANNEL - 1 + (1 if shift else 0)
        self.send([ch, self.pad_note(deck, k), 127])
        self.send([ch, self.pad_note(deck, k), 0])
        if shift:
            self.press(f"d{deck}.shift", False)
        self.page.wait_for_timeout(40)

    def move(self, cid, value):
        """Turn a knob or move a fader to a position from 0 to 127 (0 = left / down)."""
        ch, n = numbers(self.index[cid])
        self.send([0xB0 + ch, n, value])
        self.send([0xB0 + ch, n + 32, 0])
        self.page.wait_for_timeout(60)
