"""Tests the Playground's Dec 22 additions:
  1. album covers from Apple's iTunes Search (built-in list ready-made, others looked up 3 s apart), each next to an
     Apple Music badge linking to the song; initials when there's no cover
  2. "Learn this transition": the pair as a lesson (lessons/mix.js) on practice tracks at the songs' tempos and keys,
     watched, then a full run to the end; and the same lesson on your own two files
  3. "Do it in rekordbox": hot cue A's place, and the coach window that counts moves in and checks them on the FLX4
No network: Apple, its pictures and the badge are made up.

Run it (with the app served at http://localhost:8000, from the repo's top folder):
    python3 -m http.server 8000 &
    python3 tests/playground_learn_test.py
"""
import json
import math
import struct
import sys
import time
import wave
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fake_controller_test import FAKE_MIDI  # noqa: E402
from lesson_helpers import FakeFlx4, Checker  # noqa: E402

BASE = "http://localhost:8000/"
TMP = Path(__file__).resolve().parent / "_tmp_songs"
PNG = bytes.fromhex("89504e470d0a1a0a0000000d4948445200000001000000010806000000"
                    "1f15c4890000000d49444154789c6360f8cff01f0005000201a0f1f6"
                    "a20000000049454e44ae426082")
SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="140" height="41"><rect width="140" height="41"/></svg>'

itunes_calls = []


def fake_itunes(route):
    """Apple's search: a cover for 'Prayer' by Prospa, nothing for anything else."""
    q = parse_qs(urlparse(route.request.url).query)
    itunes_calls.append((q.get("term", [""])[0], time.time()))
    results = []
    if "Prayer" in q.get("term", [""])[0]:
        results = [{"kind": "song", "trackName": "Prayer (Extended Mix)", "artistName": "Prospa", "collectionName": "Prayer"},
                   {"kind": "song", "trackName": "Prayer", "artistName": "Prospa", "collectionName": "Prayer - Single",
                    "artworkUrl100": "https://is1-ssl.mzstatic.com/image/thumb/x/100x100bb.jpg",
                    "trackViewUrl": "https://music.apple.com/us/album/prayer/1?i=2", "trackTimeMillis": 300000}]
    route.fulfill(status=200, content_type="application/json", body=json.dumps({"resultCount": len(results), "results": results}))


def click_song(bpm, bars, path):
    """A WAV file of clicks: a strong one on each bar's first beat (8 kHz mono, small)."""
    rate = 8000
    beat = 60 / bpm
    n = int((bars * 4 * beat + 1) * rate)
    data = bytearray(n * 2)
    for k in range(bars * 4):
        start = int((0.5 + k * beat) * rate)
        loud = 30000 if k % 4 == 0 else 18000
        for i in range(int(0.03 * rate)):
            if start + i < n:
                v = int(loud * math.exp(-i / 60) * math.sin(i * 0.9))
                struct.pack_into("<h", data, (start + i) * 2, v)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(bytes(data))


def main():
    check = Checker()
    TMP.mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(m.text))
        page.add_init_script(FAKE_MIDI)
        ctx.route("https://itunes.apple.com/**", fake_itunes)
        ctx.route("https://is1-ssl.mzstatic.com/**", lambda rt: rt.fulfill(status=200, content_type="image/png", body=PNG))
        ctx.route("https://toolbox.marketingtools.apple.com/**", lambda rt: rt.fulfill(status=200, content_type="image/svg+xml", body=SVG))
        js = lambda *a: page.evaluate(*a)
        first_page = page

        # ---- 1. The rules (no screen) ----
        print("Rules")
        page.goto(BASE + "playground.html")
        r = js("""async () => {
          const art = await import('/js/playground/art.js');
          const mix = await import('/js/lessons/mix.js');
          const coach = await import('/js/playground/coach.js');
          const res = [{ kind: 'song', trackName: 'Feel So Close (Remix)', artistName: 'Calvin Harris', collectionName: 'x', artworkUrl100: 'a/100x100bb.jpg', trackViewUrl: 'r' },
                       { kind: 'song', trackName: 'Feel So Close (Radio Edit)', artistName: 'Calvin Harris', collectionName: 'y', artworkUrl100: 'b/100x100bb.jpg', trackViewUrl: 'o', trackTimeMillis: 207880 },
                       { kind: 'song', trackName: 'Feel So Close', artistName: 'Somebody Else', artworkUrl100: 'c/100x100bb.jpg' }];
          const L = mix.mixLesson({ tech: 'bassSwap', s1: { title: 'A', artist: 'x', bpm: 124, key: '5A' }, s2: { title: 'B', artist: 'y', bpm: 126, key: '6B' } });
          const own = mix.ownLesson({ tech: 'echoOut', s1: { title: 'A', artist: 'x', bpm: 124, key: '5A' }, s2: { title: 'B', artist: 'y', bpm: 120, key: '5A' } }, 150);
          return {
            pick: art.pickResult(res, 'Feel So Close (radio edit)', 'Calvin Harris'),
            none: art.pickResult(res, 'Summer', 'Calvin Harris'),
            parse: mix.parseMix(mix.mixHash('echoOut', { title: 'Sweet & Low', artist: 'Me', bpm: 124, key: '8A' }, { title: 'B', artist: 'You', bpm: 120.5, key: '12B' }, true)),
            bad: mix.parseMix('#mix?tech=nope&b1=124&k1=8A&b2=124&k2=8A'),
            tracks: [L.decks[1].track, L.decks[2].track].map((t) => [t.bpm, t.key, t.keyName, t.root]),
            label: [L.id, L.label, L.narration, L.steps.length],
            own: [own.decks[1].bar, own.decks[2].bar, own.steps.map((s) => s.bar || (s.bars && s.bars[0]) || (s.by && s.by.bar) || null), own.steps[1].do, own.narration],
            rate: [-0.5, 1.5, -3, 3].map(coach.rate),
            cue: coach.cuePoint(128, 300),
          };
        }""")
        check(r["pick"] == {"art": "b/100x100bb.jpg", "url": "o", "ms": 207880}, f"covers: the original version by the same artist, small size ({r['pick']})")
        check(r["none"] is None, "covers: a different song isn't used")
        check(r["parse"] and r["parse"]["s1"]["title"] == "Sweet & Low" and r["parse"]["s2"]["bpm"] == 120.5 and r["parse"]["own"] and r["parse"]["tech"] == "echoOut",
              "the lesson link carries the pair (and survives '&' in a title)")
        check(r["bad"] is None, "a broken lesson link is refused")
        check(r["tracks"] == [[124, "5A", "C minor", 60], [126, "6A", "G minor", 67]],
              f"practice tracks at the songs' tempos and keys (6B → its relative minor 6A, same notes) ({r['tracks']})")
        check(r["label"] == ["mix", "Your mix", "bass-swap", 5], f"the bass swap lesson's steps, with Lesson 3's narration ({r['label']})")
        # echo out on own files: song 1 has 150 bars (practice track 112: +38); deck 2 from its bar 1 (practice: 33 → -32)
        check(r["own"][0] == 123 and r["own"][1] == 1 and r["own"][2] == [None, 133, 134, 135, 5] and r["own"][3] == "Press Beat FX ON/OFF on bar 133" and r["own"][4] is None,
              f"own files: every deck 1 bar moves with song 1's length, deck 2 starts on its bar 1, the texts too ({r['own']})")
        check(r["rate"] == ["perfect", "good", "early", "late"], f"coach timing is looser than the lessons ({r['rate']})")
        check(round(r["cue"]["fromEnd"]) == 75 and round(r["cue"]["at"]) == 225, f"hot cue A: 40 bars before the end (75 s at 128 BPM) ({r['cue']})")

        # ---- 2. Covers ----
        print("Covers")
        # (A page without the pretend FLX4: its script shortens every timer, and the 3 s gap between Apple requests is checked here.)
        page = ctx.new_page()
        page.goto(BASE + "playground.html")
        page.fill("#pg-q", "feel so close")
        page.wait_for_timeout(400)
        first = page.locator("#pg-local li >> nth=0")
        check(first.locator(".pg-cover img").count() == 1 and first.locator(".pg-am").get_attribute("href", timeout=2000).startswith("https://music.apple.com/"),
              "a built-in song: its cover straight away, next to an Apple Music badge linking to the song")
        check(not [c for c in itunes_calls if "Feel So Close" in c[0]], "built-in covers need no request (made in advance)")
        check(first.locator(".pg-am img").get_attribute("src").startswith("https://toolbox.marketingtools.apple.com/api/badges/listen-on-apple-music/"),
              "the badge is Apple's own picture, unchanged")
        # My songs typed with BPM and key (no GetSongBPM lookup): covers looked up one at a time.
        page.click("#pg-mine summary")
        page.fill("#pg-mine-text", "Prospa - Prayer 125 8A\nNobody - Unknown Song 125 8A")
        page.click("#pg-mine-add")
        page.wait_for_function("document.querySelectorAll('#pg-mine-list li').length === 2")
        page.wait_for_function("[...document.querySelectorAll('#pg-mine-list li')].some(li => li.querySelector('.pg-cover.has-art'))", timeout=10000)
        page.wait_for_timeout(3600)
        items = js("""() => [...document.querySelectorAll('#pg-mine-list li')].map(li => [li.querySelector('b').textContent,
            !!li.querySelector('.pg-cover img'), li.querySelector('.pg-am').hidden, li.querySelector('.pg-am').getAttribute('href'),
            li.querySelector('.pg-cover').textContent])""")
        prayer = next(i for i in items if i[0] == "Prayer")
        unknown = next(i for i in items if i[0] == "Unknown Song")
        check(prayer[1] and not prayer[2] and prayer[3] == "https://music.apple.com/us/album/prayer/1?i=2", f"a song of yours: cover found, badge links to it ({prayer})")
        check(not unknown[1] and unknown[2] and unknown[4] == "N", f"no cover found: the initials stay, no badge ({unknown})")
        terms = [c for c in itunes_calls if "Prayer" in c[0] or "Unknown" in c[0]]
        check(len(terms) == 2 and terms[1][1] - terms[0][1] >= 2.9, f"Apple is asked at most every 3 s (20 a minute) ({[round(t[1] - terms[0][1], 1) for t in terms]})")
        saved = js("() => JSON.parse(localStorage.getItem('djtrainer.playground.covers.v1'))")
        check(set(saved) == {"prayer|prospa", "unknown song|nobody"} and saved["prayer|prospa"]["art"].endswith("100x100bb.jpg") and saved["unknown song|nobody"] == {"none": True},
              "only the picture's address and the Apple Music link are kept, in this browser")
        n = len(itunes_calls)
        page.reload()
        page.click("#pg-mine summary")
        page.wait_for_timeout(500)
        check(len(itunes_calls) == n and page.locator("#pg-mine-list .pg-cover img").count() == 1, "next visit: no new requests")
        check("Covers from Apple Music" in page.text_content(".site-footer"), "the footer says where covers come from")

        # ---- 3. The plan → Learn this transition ----
        print("Learn this transition")
        page.close()
        page = first_page
        page.goto(BASE + "playground.html")
        flx = FakeFlx4(page)
        page.fill("#pg-q", "feel so close")
        page.wait_for_timeout(400)
        page.click("#pg-local .pg-song-btn >> nth=0")
        page.click("[data-energy=keep]")
        page.click("#pg-match-list .pg-song-btn >> nth=0")
        pair = [page.text_content("#pg-deck1 b"), page.text_content("#pg-deck2 b"), page.text_content("#pg-tech-name")]
        dk = js("() => [document.querySelectorAll('#pg-deck1 .pg-cover img').length, document.querySelector('#pg-deck1 .pg-am').hidden]")
        check(dk == [1, False], f"plan: covers with badges ({pair}, {dk})")
        page.click("#pg-learn")
        page.wait_for_selector("#lesson-intro:not([hidden])", timeout=15000)
        js("() => document.getElementById('connect-btn').click()")  # (the pretend FLX4)
        page.wait_for_selector("#midi-status.ok", state="attached")
        st = js("() => window.djTrainer.lessons.state")
        decks = js("() => [1, 2].map(n => { const d = window.djTrainer.engine.deck(n); return [d.bpm, d.analysis.key, d.name]; })")
        mix = js("() => import('./js/lessons/mix.js').then(m => m.parseMix(location.hash))")
        check(st["lesson"] == "mix" and page.text_content("#lesson-label") == "Your mix" and pair[0][:10] in page.text_content("#lesson-title"),
              f"the lesson opens: 'Your mix', {page.text_content('#lesson-title')}")
        check(decks[0][0] == mix["s1"]["bpm"] and decks[1][0] == mix["s2"]["bpm"] and decks[0][1] == mix["s1"]["key"][:-1] + "A",
              f"deck 1 and 2: practice tracks at the songs' BPM and key ({decks}; songs {mix['s1']['bpm']} {mix['s1']['key']}, {mix['s2']['bpm']} {mix['s2']['key']})")
        check(page.is_visible("#lesson-own-btn") and not page.is_visible("#lesson-own-pick"), "'Have both songs as files? Use them' (folded)")
        # Watch it (8x), then a full run, done by the pretend FLX4.
        js("() => window.djTrainer.lessons.setDemoSpeed(8)")
        page.click("#lesson-watch-btn")
        page.wait_for_function("!window.djTrainer.lessons.state.demoRunning", timeout=90000)
        check(page.is_visible("#lesson-your-turn"), "the demo plays to the end")
        lesson = js("() => import('./js/lessons/mix.js').then(m => JSON.parse(JSON.stringify(m.mixLesson(m.parseMix(location.hash)))))")
        page.click("#lesson-skip-btn")
        page.wait_for_selector("#lesson-setup:not([hidden])")
        for c in lesson["setup"]:
            if c.get("sync"):
                if not js(f"() => window.djTrainer.engine.deck({c['sync']}).synced"):
                    flx.tap(f"d{c['sync']}.sync")
            elif c.get("control"):
                v = 127 if "min" in c else 0 if "max" in c else round(c["to"] * 127)
                flx.move(c["control"], 64 if c.get("to") == 0.5 else v)
        page.wait_for_timeout(200)
        if not page.is_visible("#lesson-start-btn"):
            print("    setup says:", page.inner_text("#lesson-setup-do"))
        page.click("#lesson-start-btn", timeout=5000)
        page.wait_for_timeout(150)
        beat = lambda n: js(f"() => {{ const d = window.djTrainer.engine.deck({n}); return d.beatAt(d.position()); }}")
        gap = {}

        def go(deck, b):
            # Deck `deck` to beat b, the other one in step with it (deck 1 always first: deck 2 is synced to it).
            where = {deck: b}
            if "g" in gap:
                where[2 if deck == 1 else 1] = b - gap["g"] if deck == 1 else b + gap["g"]
            for n in sorted(where):
                js(f"() => {{ const d = window.djTrainer.engine.deck({n}); d.seek(d.timeOfBeat({where[n]})); }}")
            page.wait_for_timeout(60)

        for s in lesson["steps"]:
            a = s["action"]
            if a == "play":
                flx.tap("d1.play")
            elif a == "startOnPhrase":
                go(1, (s["bars"][0] - 1) * 4 - 0.05)
                flx.tap("d2.play")
                page.wait_for_timeout(100)
                gap["g"] = beat(1) - beat(2)
            elif s.get("bar"):
                go(s["deck"], (s["bar"] - 1) * 4 + 0.1)
                for cid, v in s["goals"].items():
                    flx.move(cid, round(v * 127))
            else:
                end = (s["by"]["bar"] - 1) * 4
                for k, b in ((1, end - 28), (2, end - 16), (3, end - 4)) if s.get("smooth") else ((3, None),):
                    if b is not None:
                        go(s["by"]["deck"], b)
                    for cid, v in s["goals"].items():
                        flx.move(cid, round((0.5 + (v - 0.5) * k / 3 if cid.endswith("low") else (1 - v) + (v - (1 - v)) * k / 3) * 127))
            page.wait_for_timeout(150)
        page.wait_for_selector("#lesson-done:not([hidden])", timeout=10000)
        check(page.is_visible("#lesson-rb-btn") and page.get_attribute("#lesson-rb-btn", "href") == "playground.html#rekordbox"
              and page.text_content("#lesson-back-btn") == "Back to Playground" and not page.is_visible("#lesson-unlock"),
              f"done ({page.text_content('#lesson-done-head')}): next, 'Do it in rekordbox'; back goes to the Playground")
        check(js("() => JSON.parse(localStorage.getItem('djtrainer.lessons.v1') || '{}').mix") is None, "a Playground lesson isn't saved on the lesson map")

        # ---- 4. Do it in rekordbox ----
        print("Do it in rekordbox")
        page.click("#lesson-rb-btn")
        page.wait_for_selector("#pg-rb:not([hidden])")
        check(page.text_content("#pg-deck2 b") == pair[1] and page.text_content("#pg-rb-tech") == pair[2], "back in the Playground: the same pair, screen 4")
        length = page.input_value("#pg-rb-len")
        bpm = float(page.input_value("#pg-rb-bpm"))
        check(length == "3:28" and page.text_content("#pg-rb-at1").startswith("At "), f"song 1's length from Apple Music, hot cue A's time ({length}, {page.text_content('#pg-rb-at1')})")
        page.fill("#pg-rb-len", "4:00")
        want = 240 - 40 * 4 * 60 / bpm
        check(page.text_content("#pg-rb-at1") == f"At {int(round(want)) // 60}:{int(round(want)) % 60:02d}", f"typing a length moves hot cue A ({page.text_content('#pg-rb-at1')})")
        page.click("#pg-rb-open")
        page.wait_for_function("window.coach && window.coach.win")
        check(js("window.coach.mode") == "pip" and "Switch to rekordbox" in page.text_content("#pg-rb-status") and "connected" in page.text_content("#pg-rb-midi"),
              f"the coach opens in Chrome's always-on-top window ({js('window.coach.mode')}); FLX4 connected")
        win = lambda: js("() => window.coach.win.document.body.innerText")
        flx.move("m2.fader", 0)
        flx.move("m2.low", 0)
        page.wait_for_timeout(200)
        check("Start deck 1 from hot cue A" in win() and "✓ Deck 2's LOW fully left" in win() and "○ Channel 1 fader up" in win(),
              "before the start: the starting position, ticked off from the FLX4")
        flx.tap("d1.play")
        js("() => window.coach.run.startedBeatsAgo(30.5, performance.now())")  # bar 8, beat 3
        page.wait_for_timeout(150)
        check("BAR 8" in win() and "PLAY deck 2" in win() and "\n2\n" in win(), f"counts the next move in: {win()[:60]!r}")
        js("() => window.coach.run.startedBeatsAgo(32.2, performance.now())")
        flx.tap("d2.play")
        flx.move("m2.fader", 127)
        js("() => window.coach.run.startedBeatsAgo(64.3, performance.now())")
        flx.move("m1.low", 0)
        flx.move("m2.low", 64)
        js("() => window.coach.run.startedBeatsAgo(90, performance.now())")
        flx.move("m1.fader", 0)
        page.wait_for_timeout(200)
        res = js("() => window.coach.run.results.map(r => r && r.rating)")
        check(res == ["perfect", "perfect", "perfect", "perfect"] and "4 of 4 on time" in win(), f"each move checked from the FLX4 ({res})")
        js("() => window.coach.win.document.querySelector('.foot button').click()")
        flx.tap("d1.play")
        js("() => window.coach.run.startedBeatsAgo(28, performance.now())")  # a bar early
        flx.tap("d2.play")
        js("() => window.coach.run.startedBeatsAgo(80, performance.now())")  # the fader never came up
        page.wait_for_timeout(200)
        res = js("() => window.coach.run.results.map(r => r && r.rating)")
        check(res[0] == "early" and res[1] == "miss", f"Again: early, and a missed fade ({res})")
        check(not errors, f"no JavaScript errors ({errors})")

        # ---- 5. Learn it on your own files ----
        print("Your own files")
        click_song(124, 150, TMP / "song1.wav")
        click_song(124, 70, TMP / "song2.wav")
        page.goto(BASE + "index.html#mix?tech=bassSwap&t1=One&a1=A&b1=124&k1=8A&t2=Two&a2=B&b2=124&k2=8A&own=1")
        page.wait_for_selector("#lesson-intro:not([hidden])", timeout=15000)
        check(page.is_visible("#lesson-own-pick") and page.text_content("#lesson-own-name1") == "One", "'Learn it on them': the file pickers are open")
        page.set_input_files("#lesson-own-file1", str(TMP / "song1.wav"))
        page.set_input_files("#lesson-own-file2", str(TMP / "song2.wav"))
        page.click("#lesson-own-go")
        page.wait_for_function("window.djTrainer.engine.deck(1).name === 'song1' && document.getElementById('lesson-own').hidden", timeout=20000)
        d = js("() => { const d = window.djTrainer.engine.deck(1); return [d.bpm, Math.floor(d.beatAt(d.duration) / 4), d.beatAt(d.position()) / 4 + 1]; }")
        check(abs(d[0] - 124) < 0.2 and d[1] in (149, 150) and abs(d[2] - (73 + d[1] - 112)) < 0.01,
              f"your songs on the decks; deck 1 waits {d[1] - 112} bars later than on the practice track ({d})")
        check(js("() => window.djTrainer.engine.deck(2).name") == "song2", "deck 2: your song 2")
        browser.close()

    for f in TMP.glob("*"):
        f.unlink()
    TMP.rmdir()
    print("FAILED: %d check(s)" % len(check.failures) if check.failures else "PASSED: Playground covers, lesson and rekordbox coach")
    sys.exit(1 if check.failures else 0)


if __name__ == "__main__":
    main()
