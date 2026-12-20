"""Tests Playground Part A: the rules (match.js), the lookup rules (lookup.js), the three screens, My songs,
the built-in song list, YouTube's display rules, 1001Tracklists, the GetSongBPM backlink, and the YouTube
server function. No network: GetSongBPM, YouTube and the built-in list (catalog.js) are made up.

Run it (with the app served at http://localhost:8000, from the repo's top folder):
    python3 -m http.server 8000 &
    python3 tests/playground_test.py
"""
import json
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

BASE = "http://localhost:8000/"
ROOT = Path(__file__).resolve().parent.parent
failures = []


def check(ok, what):
    print(("  ok    " if ok else "  FAIL  ") + what)
    if not ok:
        failures.append(what)


def artist(name, genres):
    return {"name": name, "genres": genres}


# ---- A pretend GetSongBPM ----
# The searched song: 128 BPM, 8A (Open Key 1m = A minor).
SEED = {"id": "S1", "title": "Seed Song", "uri": "https://getsongbpm.com/song/seed/S1", "tempo": 128,
        "key_of": "Am", "open_key": "1m", "artist": artist("Seed Artist", ["electronic", "pop"])}
# Songs in the lists: (id, title, artist, genres, bpm, key_of, mode). 8A = A minor (9,0); 9A = E minor (4,0);
# 7A = D minor (2,0); 8B = C major (0,1).
SONGS = [
    ("K1", "Same Same", "Ann", ["electronic"], 128, 9, 0),      # keep: same tempo, same key
    ("K2", "Swap Song", "Bob", ["pop"], 129, 0, 1),            # keep: A/B swap
    ("B1", "Up One", "Cat", ["electronic"], 128, 4, 0),        # build: one step up
    ("B2", "Faster", "Dan", ["rock"], 134, 9, 0),              # build: 4.7% faster
    ("D1", "Down One", "Eve", ["electronic"], 127, 2, 0),      # down: one step down
    ("D2", "Slower", "Fay", ["rock"], 121, 9, 0),              # down: 5.5% slower
    ("X1", "Too Fast", "Gus", ["electronic"], 140, 9, 0),       # 9.4% faster: never
    ("X2", "Seed Song (Remix)", "Hal", ["electronic"], 128, 9, 0),  # same title as the seed: never
    ("K3", "Also Ann", "Ann", ["electronic"], 128, 9, 0),      # same artist as K1: only one of them
]


def fake_songbpm(route):
    q = {k: v[0] for k, v in parse_qs(urlparse(route.request.url).query).items()}
    calls.append(q)
    mode = q.get("mode")
    if mode == "search":
        body = {"search": [SEED, {"id": "S2", "title": "<i>No BPM</i>", "tempo": None, "open_key": None,
                                  "artist": artist("Nobody", [])}]}
    elif mode == "key":
        ko, md = int(q["key_of"]), int(q["key_mode"])
        body = {"key_of": [{"song_id": i, "song_title": t, "song_uri": f"https://getsongbpm.com/song/x/{i}",
                            "music_key": {"raw": f"{k},{m}"}, "artist": artist(a, g)}
                           for (i, t, a, g, b, k, m) in SONGS if (k, m) == (ko, md)]}
    elif mode == "tempo":
        bpm = int(q["bpm"])
        body = {"tempo": [{"song_id": i, "song_title": t, "tempo": b, "artist": artist(a, g)}
                          for (i, t, a, g, b, k, m) in SONGS if b == bpm]}
    else:
        body = {"error": "?"}
    if mode == "search" and q.get("q") in MINE:  # a song for My songs
        i, a, b, ok = MINE[q["q"]]
        body = {"search": [] if q.get("artist") not in (None, a) else
                [{"id": i, "title": q["q"], "tempo": b, "open_key": ok, "artist": artist(a, ["electronic"])},
                 {"id": i + "r", "title": q["q"] + " (Club Remix)", "tempo": 140, "open_key": "5d", "artist": artist(a, [])}]}
    route.fulfill(status=200, content_type="application/json", body=json.dumps(body))


# Songs GetSongBPM "knows" for My songs: title → (id, artist, bpm, open key). 1m = 8A.
MINE = {"My Banger": ("M1", "Me", 129, "1m"), "My Slow One": ("M2", "Me Too", 100, "1m"),
        "Half Time": ("M3", "Half Artist", 64, "1m")}

# The built-in list, made from SONGS: GetSongBPM's (key_of, mode) → Camelot.
CAMELOT = {(9, 0): (8, "A"), (4, 0): (9, "A"), (2, 0): (7, "A"), (0, 1): (8, "B")}
FAKE_CATALOG = "export const CATALOG_DATE = '2026-12-20';\nexport const CATALOG = " + json.dumps([
    {"id": i, "title": t, "artist": a, "genres": g, "bpm": b, "camelot": {"n": CAMELOT[(k, m)][0], "ab": CAMELOT[(k, m)][1]}}
    for (i, t, a, g, b, k, m) in SONGS]) + ";"


VIDEOS = {"videos": [{"videoId": "vid_AAAAAAA", "title": "Bass swap &amp; more", "channel": "DJ School"}]}

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    calls = []

    # ---- 1. The rules (match.js) ----
    page.goto(BASE + "playground.html")
    r = page.evaluate("""async () => {
      const m = await import('/js/playground/match.js');
      const c = (s) => ({ n: parseInt(s), ab: s.slice(-1) });
      return {
        open: ['1d','1m','2d','12m'].map((k) => m.camelotText(m.openKeyToCamelot(k))),
        toKey: ['8B','8A','9B','10A','1B'].map((s) => m.camelotToKey(c(s)).name),
        back: [[0,1],[9,0],[7,1],[11,0],[11,1]].map(([k,md]) => m.camelotText(m.keyToCamelot(k, md))),
        compat: m.compatibleKeys(c('12A')).map((k) => m.camelotText(k.c) + ':' + k.rel),
        range: m.bpmRange(128),
        energy: [m.energyOf(128,128,'same'), m.energyOf(128,128,'up'), m.energyOf(128,124,'same'), m.energyOf(128,135,'down'), m.energyOf(128,128,'swap')],
        tech: [m.techniqueFor(128,130), m.techniqueFor(128,134), m.techniqueFor(128,122)],
        reasons: [m.reasonFor(128,128,'same'), m.reasonFor(128,130,'up'), m.reasonFor(128,121,'same'), m.reasonFor(128,135,'down'), m.reasonFor(128,128,'swap')],
        point: m.mixPoint(128, 225), pointNoLen: m.mixPoint(128), fmt: [m.formatTime(59.5), m.formatTime(165)],
        parse: ['3:45', '12:05', '3:7', 'abc'].map(m.parseTime),
        stepsBass: m.rekordboxSteps('bassSwap', {title:'A', bpm:128}, {title:'B', bpm:128}, 225),
        stepsEcho: m.rekordboxSteps('echoOut', {title:'A', bpm:128}, {title:'B', bpm:122}),
        stepsFilter: m.rekordboxSteps('filterFade', {title:'A', bpm:128}, {title:'B', bpm:134}),
      };
    }""")
    check(r["open"] == ["8B", "8A", "9B", "7A"], f"Open Key → Camelot ({r['open']})")
    check(r["toKey"] == ["C major", "A minor", "G major", "B minor", "B major"], f"Camelot → key for GetSongBPM's key list ({r['toKey']})")
    check(r["back"] == ["8B", "8A", "9B", "10A", "1B"], f"key → Camelot, the way back ({r['back']})")
    check(r["compat"] == ["12A:same", "1A:up", "11A:down", "12B:swap"], f"compatible keys wrap round the wheel: 12A → 12A, 1A, 11A, 12B ({r['compat']})")
    check(r["range"][0] == 121 and r["range"][-1] == 135 and len(r["range"]) == 15, f"BPMs within 6% of 128: 121 to 135 ({r['range'][0]}..{r['range'][-1]})")
    check(r["energy"] == ["keep", "build", "down", "keep", "keep"], f"energy: same=keep, step up=build, slower=down, faster+step down=keep ({r['energy']})")
    check(r["tech"] == ["bassSwap", "filterFade", "echoOut"], f"technique: within 3% bass swap, faster filter fade, slower echo out ({r['tech']})")
    check(r["reasons"][0] == "Same tempo, same key: easy blend.", f"reason: '{r['reasons'][0]}'")
    check(r["reasons"][1] == "2 BPM faster, one step up the key wheel: lifts the energy.", f"reason: '{r['reasons'][1]}'")
    check(r["reasons"][2] == "7 BPM slower, same key: brings the energy down.", f"reason: '{r['reasons'][2]}'")
    check(r["reasons"][3].endswith("about the same energy.") and "easy" not in r["reasons"][3], f"a mixed pair isn't called an easy blend ('{r['reasons'][3]}')")
    check("A/B swap" in r["reasons"][4], f"reason: '{r['reasons'][4]}'")
    check(abs(r["point"]["outroSec"] - 60) < 0.01 and abs(r["point"]["startSec"] - 165) < 0.01 and r["pointNoLen"]["startSec"] is None,
          "32-bar outro at 128 BPM = 60 s; a 3:45 song → start at 2:45; no length → no start time")
    check(r["fmt"] == ["1:00", "2:45"], f"times: 59.5 s → 1:00 (not 0:60) ({r['fmt']})")
    check(r["parse"] == [225, 725, None, None], f"length typing: 3:45 and 12:05 read, junk refused ({r['parse']})")
    check(any("2:45" in s for s in r["stepsBass"]) and any("BEAT SYNC" in s for s in r["stepsBass"]) and any("LOW" in s for s in r["stepsBass"]),
          "bass swap steps: SYNC, LOWs, start at 2:45")
    check(any("Echo" in s for s in r["stepsEcho"]) and any("BEAT SYNC off" in s for s in r["stepsEcho"]) and any("1:00 left" in s for s in r["stepsEcho"]),
          "echo out steps: Echo FX, SYNC off, 'about 1:00 left' without a length")
    check(any("CFX" in s for s in r["stepsFilter"]), "filter fade steps use the CFX knob")

    # ---- 2. Screen 1: search ----
    # The lookup rules (lookup.js).
    lk = page.evaluate("""async () => {
      const l = await import('/js/playground/lookup.js');
      const res = (title, name, tempo = 128, ok = '1m') => ({ id: title + name, title, tempo, open_key: ok, artist: { name, genres: [] } });
      return {
        norm: [l.norm('Feel So Close (Radio Edit)'), l.norm('Beyoncé'), l.norm('Hey Mama (feat. Nicki Minaj)'), l.norm('Girl$')],
        parse: [l.parseLine('Calvin Harris - Feel So Close'), l.parseLine('12. Prayer by Prospa'), l.parseLine('Sandstorm')],
        paste: l.splitPaste('#\\tTrack Title\\tArtist\\tBPM\\n1\\tFeel So Close\\tCalvin Harris\\t128\\n2\\tLosing It\\tFisher\\t125'),
        plain: l.splitPaste('Calvin Harris - Feel So Close\\n\\n# a note\\nFisher - Losing It'),
        original: l.bestMatch([res('Feel So Close (Butch Clancy Remix)', 'Calvin Harris', 127), res('Feel So Close (radio edit)', 'Calvin Harris', 129)], 'Feel So Close', 'Calvin Harris'),
        theBand: l.bestMatch([res('I Gotta Feeling', 'The Black Eyed Peas')], 'I Gotta Feeling', 'Black Eyed Peas'),
        wrongArtist: l.bestMatch([res('Losing It', 'Rush')], 'Losing It', 'Fisher'),
        noKey: l.bestMatch([res('Sandstorm', 'Darude', 136, null)], 'Sandstorm', 'Darude'),
        half: l.toSong(res('Slow', 'X', 63)).bpm,
        double: l.toSong(res('Fast', 'X', 198)).bpm,
        keys: ['8A', '12b', 'Am', 'F#m', 'Bbm', 'C', 'Eb maj', 'H'].map((k) => { const c = l.keyTextToCamelot(k); return c ? c.n + c.ab : null; }),
        given: [l.givenBpmKey('Prospa - Prayer 125 8A'), l.givenBpmKey('Fisher - Losing It | 125.00 | F#m'), l.givenBpmKey('Daft Punk - One More Time'), l.givenBpmKey('Tiësto - 10:35')],
        rbx: l.splitPaste('#\\tTrack Title\\tArtist\\tBPM\\tKey\\n1\\tPrayer\\tProspa\\t125.00\\t8A'),
        noAsk: await l.lookupLine(() => { throw new Error('asked'); }, 'Prospa - Prayer 125 8A'),
      };
    }""")
    check(lk["norm"] == ["feel so close", "beyonce", "hey mama", "girl$"], f"names compared without versions, accents or 'feat.' ({lk['norm']})")
    check(lk["parse"][0]["a"] == "Calvin Harris" and lk["parse"][0]["b"] == "Feel So Close" and lk["parse"][1]["a"] == "Prospa"
          and lk["parse"][1]["b"] == "Prayer" and lk["parse"][2]["a"] is None, "pasted lines: 'Artist - Title', '12. Title by Artist', 'Title'")
    check(lk["paste"] == ["Calvin Harris - Feel So Close", "Fisher - Losing It"], f"a rekordbox playlist pasted as text: its Title and Artist columns ({lk['paste']})")
    check(lk["plain"] == ["Calvin Harris - Feel So Close", "Fisher - Losing It"], "plain lines: blanks and # notes skipped")
    check(lk["original"] and lk["original"]["bpm"] == 129, "the original version wins over a remix")
    check(lk["theBand"] and lk["theBand"]["artist"] == "The Black Eyed Peas", "'Black Eyed Peas' finds 'The Black Eyed Peas'")
    check(lk["wrongArtist"] is None and lk["noKey"] is None, "a song by another artist, or with no key, isn't used")
    check(lk["half"] == 126 and lk["double"] == 99, f"BPMs under 80 doubled, over 190 halved ({lk['half']}, {lk['double']})")
    check(lk["keys"] == ["8A", "12B", "8A", "11A", "3A", "8B", "5B", None], f"keys as rekordbox shows them → Camelot ({lk['keys']})")
    g = lk["given"]
    check(g[0] and g[0]["bpm"] == 125 and g[0]["camelot"] == {"n": 8, "ab": "A"} and g[0]["name"] == "Prospa - Prayer"
          and g[1] and g[1]["camelot"] == {"n": 11, "ab": "A"} and g[2] is None and g[3] is None,
          "a typed BPM and key at the end of a line is read ('125 8A', '| 125.00 | F#m'); titles alone aren't")
    check(lk["rbx"] == ["Prospa - Prayer | 125.00 | 8A"], f"a rekordbox paste with BPM and Key columns keeps them ({lk['rbx']})")
    nk = lk["noAsk"]
    check(nk and nk["title"] == "Prayer" and nk["artist"] == "Prospa" and nk["bpm"] == 125 and nk["given"],
          "a song with its BPM and key typed in is added without asking GetSongBPM (it doesn't know newer tech house)")

    # The real built-in list (catalog.js, made by tools/build_catalog.mjs).
    cat = page.evaluate("""async () => {
      const { CATALOG } = await import('/js/playground/catalog.js');
      const m = await import('/js/playground/match.js');
      const seed = CATALOG.find((s) => s.title === 'I Gotta Feeling');
      const cands = CATALOG.filter((s) => s.id !== seed.id).map((s) => ({ ...s, rel: m.relationTo(seed, s) })).filter((s) => s.rel);
      return { n: CATALOG.length, ids: new Set(CATALOG.map((s) => s.id)).size,
        ok: CATALOG.every((s) => s.bpm >= 80 && s.bpm <= 190 && s.camelot && s.camelot.n >= 1 && s.camelot.n <= 12 && /^[AB]$/.test(s.camelot.ab) && s.title && s.artist),
        keep: m.pickMatches(seed, cands, 'keep').map((s) => s.title), fits: cands.length };
    }""")
    check(cat["n"] >= 300 and cat["ids"] == cat["n"] and cat["ok"], f"built-in list: {cat['n']} songs, each once, every one with a BPM (80-190) and a Camelot key")
    check(cat["keep"] and cat["keep"][0].startswith("Feel So Close"), f"I Gotta Feeling → Feel So Close first ({cat['keep']}; {cat['fits']} songs fit)")

    page.evaluate("localStorage.clear()")
    page.route("**/js/playground/catalog.js", lambda rt: rt.fulfill(status=200, content_type="text/javascript", body=FAKE_CATALOG))
    page.route("**/api/songbpm*", fake_songbpm)
    page.route("**/api/youtube*", lambda rt: rt.fulfill(status=200, content_type="application/json", body=json.dumps(VIDEOS)))
    page.reload()
    check(page.is_visible("#pg-search") and page.text_content(".pg-ask") == "What song are you playing?", "screen 1: 'What song are you playing?'")
    page.fill("#pg-q", "Seed - Seed Artist")
    page.click("#pg-form button")
    page.wait_for_selector("#pg-results .pg-song-btn")
    check(calls[-1] == {"mode": "search", "q": "Seed", "artist": "Seed Artist"}, f"'Song - Artist' searches for both ({calls[-1]})")
    rows = page.eval_on_selector_all("#pg-results .pg-song-btn", "bs => bs.map(b => [b.textContent, b.disabled])")
    check("≈128 BPM · key 8A" in rows[0][0] and not rows[0][1], f"result shows ≈BPM and Camelot key ({rows[0][0]})")
    check(rows[1][1] and "<i>No BPM</i>" in rows[1][0] and page.locator("#pg-results i").count() == 0, "a song with no BPM can't be picked; names are text, not HTML")
    check("approximate" in page.text_content("#pg-search-status"), "marked approximate")

    # ---- 3. Screen 2: matches ----
    calls.clear()
    page.click("#pg-results .pg-song-btn >> nth=0")
    page.wait_for_selector("#pg-match-list .pg-song-btn")
    check(calls == [], f"suggestions come from the built-in list: no GetSongBPM requests ({len(calls)})")
    titles = lambda: page.eval_on_selector_all("#pg-match-list b", "bs => bs.map(b => b.textContent)")
    check(page.get_attribute("[data-energy=keep]", "class") == "on" and titles()[0] in ("Same Same", "Also Ann") and titles()[1:] == ["Swap Song"], f"keep: same key first, then the A/B swap; one song per artist ({titles()})")
    reasons = page.eval_on_selector_all("#pg-match-list .pg-reason", "s => s.map(x => x.textContent)")
    check(reasons[0] == "Same tempo, same key: easy blend.", f"each song has a one-line reason ({reasons[0]})")
    page.click("[data-energy=build]")
    check(titles() == ["Up One", "Faster"], f"build it up ({titles()})")
    page.click("[data-energy=down]")
    check(titles() == ["Down One", "Slower"], f"bring it down ({titles()})")
    all_titles = page.evaluate("playground.candidates.map(s => s.title)")
    check("Too Fast" not in all_titles, "a song 9% faster is never suggested")
    page.click("[data-energy=keep]")
    check("Seed Song (Remix)" not in titles(), "the searched song (or its remix) isn't suggested")
    check(page.is_visible(".site-footer a[href='https://getsongbpm.com']"), "GetSongBPM backlink on the Playground page")

    # ---- 4. Screen 3: the plan ----
    page.click("#pg-match-list .pg-song-btn >> nth=0")
    check(page.is_visible("#pg-plan") and page.text_content("#pg-tech-name") == "Bass swap", "plan card: Same Same → Bass swap")
    check("1:00 before deck 1 ends" in page.text_content("#pg-when"), f"when, without a length: {page.text_content('#pg-when')}")
    page.fill("#pg-length", "3:45")
    check("Start deck 2 at 2:45" in page.text_content("#pg-when"), f"when, with 3:45: {page.text_content('#pg-when')}")
    steps = page.eval_on_selector_all("#pg-steps li", "ls => ls.map(l => l.textContent)")
    check(len(steps) >= 6 and 'LOAD 2' in steps[0] and any("2:45" in s for s in steps), f"numbered rekordbox steps ({len(steps)})")
    f1 = page.evaluate("[...new FormData(document.getElementById('pg-1001-1')).entries()]")
    action = page.get_attribute("#pg-1001-1", "action")
    check(action == "https://www.1001tracklists.com/search/result.php" and ["main_search", "Seed Artist Seed Song"] in f1 and ["search_selection", "2"] in f1
          and page.get_attribute("#pg-1001-1", "method") == "post" and page.get_attribute("#pg-1001-1", "target") == "_blank",
          "1001Tracklists button sends its own search form, in a new tab")
    g = page.get_attribute("#pg-1001-google", "href")
    check(g.startswith("https://www.google.com/search?q=site%3A1001tracklists.com"), "Google fallback for 1001Tracklists")

    # YouTube: nothing loads until asked; terms + privacy shown; YouTube's player; no autoplay; title as given.
    check(page.locator("#pg-clips iframe").count() == 0 and page.is_visible("#pg-yt-btn"), "no YouTube player or search until you ask")
    terms = page.eval_on_selector_all("#pg-yt-ask a", "as => as.map(a => a.href)")
    check("https://www.youtube.com/t/terms" in terms and "http://www.google.com/policies/privacy" in terms and BASE + "privacy.html" in terms,
          "YouTube Terms, our privacy page and Google's Privacy Policy linked next to the button")
    page.click("#pg-yt-btn")
    page.wait_for_selector("#pg-clips iframe")
    src = page.get_attribute("#pg-clips iframe", "src")
    check(src == "https://www.youtube.com/embed/vid_AAAAAAA" and "autoplay" not in src, f"YouTube's own player, no autoplay ({src})")
    box = page.locator("#pg-clips iframe").bounding_box()
    check(box["width"] >= 200 and box["height"] >= 200, f"player at least 200×200 ({int(box['width'])}×{int(box['height'])})")
    check(page.text_content("#pg-clips figcaption a") == "Bass swap & more" and "DJ School" in page.text_content("#pg-clips figcaption"),
          "title and channel shown as YouTube gave them")
    page.fill("#pg-clips .pg-jump input", "1:05")
    page.press("#pg-clips .pg-jump input", "Enter")
    check(page.get_attribute("#pg-clips iframe", "src").endswith("?start=65"), "'Start at 1:05' starts the player at 65 s")
    over = page.evaluate("""() => { const f = document.querySelector('#pg-clips iframe').getBoundingClientRect();
      const e = document.elementFromPoint(f.x + f.width / 2, f.y + f.height / 2); return e && e.tagName; }""")
    check(over == "IFRAME", "nothing covers the player")

    # No YouTube key: a plain link to YouTube's search instead.
    page.unroute("**/api/youtube*")
    page.route("**/api/youtube*", lambda rt: rt.fulfill(status=503, content_type="application/json", body=json.dumps({"error": "No YouTube key yet."})))
    page.click("#pg-plan .pg-back")
    page.click("[data-energy=build]")
    page.click("#pg-match-list .pg-song-btn >> nth=1")  # Faster: 134 → filter fade
    check(page.text_content("#pg-tech-name") == "Filter fade" and page.input_value("#pg-length") == "3:45", "Faster → Filter fade; the length typed for the same song 1 is kept")
    page.click("#pg-yt-btn")
    page.wait_for_selector("#pg-yt-status a")
    check(page.get_attribute("#pg-yt-status a", "href") == "https://www.youtube.com/results?search_query=filter%20fade%20transition%20DJ",
          "no YouTube key: a link to search YouTube instead")

    # My songs: paste a list, look each up, suggest them first.
    page.click("#pg-plan .pg-back")
    page.click("#pg-matches .pg-back")
    check(page.evaluate("localStorage.getItem('djtrainer.playground.mine.v1')") is None, "searching a song doesn't add it to My songs")
    page.click("#pg-mine summary")
    page.fill("#pg-mine-text", "Me - My Banger\nMy Slow One - Me Too\nHalf Artist - Half Time\nNobody Knows This")
    page.click("#pg-mine-add")
    page.wait_for_function("document.getElementById('pg-mine-status').textContent.startsWith('Added')")
    mine = page.evaluate("JSON.parse(localStorage.getItem('djtrainer.playground.mine.v1'))")
    check(sorted(m["title"] for m in mine) == ["Half Time", "My Banger", "My Slow One"], f"3 songs added, either way round ({[m['title'] for m in mine]})")
    check(page.input_value("#pg-mine-text") == "Nobody Knows This" and "1 not found" in page.text_content("#pg-mine-status") and "125 8A" in page.text_content("#pg-mine-status"),
          "a song GetSongBPM doesn't know is left in the box, and listed")
    check(next(m for m in mine if m["title"] == "Half Time")["bpm"] == 128 and next(m for m in mine if m["title"] == "My Banger")["bpm"] == 129,
          "the original version is used (not the remix), half-speed BPMs doubled")
    check(page.text_content("#pg-mine-count") == "(3)" and page.locator("#pg-mine-list li").count() == 3, "My songs list shows 3")
    page.click("#pg-results .pg-song-btn >> nth=0")
    check(sorted(titles()[:2]) == ["Half Time", "My Banger"] and "One of your songs" in page.text_content("#pg-match-list .pg-reason"), f"My songs come first when they fit ({titles()})")
    check("My Slow One" not in page.evaluate("playground.candidates.map(s => s.title)"), "my songs that don't fit (100 BPM) aren't suggested")
    page.click("#pg-matches .pg-back")
    page.click("#pg-mine-list li:has-text('Half Time') .pg-mine-del")
    check(page.locator("#pg-mine-list li").count() == 2 and page.text_content("#pg-mine-count") == "(2)", "✕ removes a song from My songs")
    page.click("#pg-mine-list li:has-text('My Banger') .pg-mine-pick")
    check(page.is_visible("#pg-matches") and page.text_content("#pg-seed b") == "My Banger", "clicking one of My songs mixes from it")
    check(page.is_visible(".site-footer a[href='https://creativecommons.org/licenses/by/4.0/']"), "credit says CC BY 4.0")
    check(not errors, f"no JavaScript errors ({errors})")

    # ---- 5. The main page and the privacy page ----
    page.goto(BASE + "index.html")
    check(page.is_visible("#playground-btn") and page.get_attribute("#playground-btn", "href") == "playground.html", "a Playground button on the main page")
    check(page.is_visible(".site-footer a[href='https://getsongbpm.com']") and page.locator("meta[name=robots]").count() == 0, "main page: backlink, not noindex")
    page.goto(BASE + "privacy.html")
    hrefs = page.eval_on_selector_all("a", "as => as.map(a => a.href)")
    text = page.text_content("body")
    check("YouTube API Services" in text and "http://www.google.com/policies/privacy" in hrefs and "https://www.youtube.com/t/terms" in hrefs,
          "privacy page: says it uses YouTube API Services, links Google's Privacy Policy and YouTube's Terms")
    browser.close()

# ---- 6. The YouTube server function, in Node with a pretend fetch ----
NODE = r"""
const fn = require(process.argv[1]);
const calls = [];
let reply = { ok: true, status: 200, body: { items: [{ id: { videoId: 'v1' }, snippet: { title: 'T &amp; t', channelTitle: 'C', description: 'x' } }, { id: { channelId: 'c' }, snippet: {} }] } };
global.fetch = async (url) => { calls.push(url); return { ok: reply.ok, status: reply.status, json: async () => reply.body }; };
const run = (query) => new Promise((done) => { const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; },
  status(c) { this.code = c; return this; }, json(b) { done({ code: this.code, body: b, headers: this.headers }); } }; fn({ query }, res); });
(async () => {
  const out = {};
  delete process.env.YOUTUBE_API_KEY;
  out.noKey = await run({ technique: 'bassSwap' });
  process.env.YOUTUBE_API_KEY = 'YTKEY';
  out.ok = await run({ technique: 'bassSwap' });
  out.free = await run({ technique: 'anything I like' });
  reply = { ok: false, status: 403, body: { error: {} } };
  out.quota = await run({ technique: 'echoOut' });
  out.calls = calls;
  console.log(JSON.stringify(out));
})();
"""
r = subprocess.run(["node", "-e", NODE, str(ROOT / "api" / "youtube.js")], capture_output=True, text=True)
out = json.loads(r.stdout) if r.returncode == 0 else {}
if r.returncode:
    print(r.stderr)
calls_ = out.get("calls", [])
check(out.get("noKey", {}).get("code") == 503 and not any("bassSwap" in c for c in calls_[:0]), "youtube: no key → 503 'No YouTube key yet'")
check(out.get("ok", {}).get("body") == {"videos": [{"videoId": "v1", "title": "T &amp; t", "channel": "C"}]}, "youtube: passes on video id, title and channel unchanged (skips non-videos)")
q = parse_qs(urlparse(calls_[0]).query) if calls_ else {}
check(q.get("q") == ["bass swap transition DJ"] and q.get("videoEmbeddable") == ["true"] and q.get("safeSearch") == ["strict"] and q.get("maxResults") == ["3"],
      "youtube: searches the technique only, embeddable, safe search, 3 results")
check(out.get("free", {}).get("code") == 400 and len(calls_) == 2, "youtube: refuses searches other than the three techniques (no quota spent)")
check(out.get("ok", {}).get("headers", {}).get("Cache-Control") == "s-maxage=86400" and "Cache-Control" not in out.get("quota", {}).get("headers", {}),
      "youtube: answers kept for a day; errors not kept")
check("YTKEY" not in json.dumps({k: v for k, v in out.items() if k != "calls"}), "youtube: the key never goes back to the page")
page_code = "".join((ROOT / f).read_text() for f in ["playground.html", "js/playground/app.js", "js/playground/match.js", "js/playground/clips.js"])
check("YOUTUBE_API_KEY" not in page_code and "GETSONGBPM_API_KEY" not in page_code, "no keys in the page's code")

print("FAILED: %d check(s)" % len(failures) if failures else "PASSED: Playground Part A")
sys.exit(1 if failures else 0)
