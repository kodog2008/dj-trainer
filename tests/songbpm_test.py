"""Tests the GetSongBPM song lookup (Playground step 1): the hidden test page and its server function.

The real GetSongBPM isn't called (no key needed): the page's call to /api/songbpm is answered with a
made-up reply, and the server function is run in Node with a pretend `fetch`.

Run it (with the app served at http://localhost:8000, from the repo's top folder):
    python3 -m http.server 8000 &
    python3 tests/songbpm_test.py
"""
import json
import subprocess
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = "http://localhost:8000/lab/songbpm.html"
ROOT = Path(__file__).resolve().parent.parent
failures = []


def check(ok, what):
    print(("  ok    " if ok else "  FAIL  ") + what)
    if not ok:
        failures.append(what)


# A reply shaped like GetSongBPM's search answer (field names as its docs and clients use them).
FAKE = {"search": [
    {"id": "abc", "title": "Delilah (pull me out of this)", "uri": "https://getsongbpm.com/song/delilah/abc",
     "artist": {"name": "Fred again.."}, "tempo": "124", "key_of": "Am", "open_key": "1m"},
    {"id": "def", "title": "<b>Sneaky</b>", "uri": "javascript:alert(1)",
     "artist": {"name": "Someone"}, "tempo": "128", "key_of": "G", "open_key": "2d"},
]}

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page()
    asked = []

    def fake_api(route):
        asked.append(route.request.url)
        route.fulfill(status=200, content_type="application/json", body=json.dumps(FAKE))

    page.route("**/api/songbpm*", fake_api)
    page.goto(URL)

    # 1. Open Key -> Camelot, worked out by hand from the two wheels.
    cam = page.evaluate("""async () => {
      const { toCamelot } = await import('/lab/songbpm.js');
      return ['1d','1m','6d','12m','8m','13d','x', null].map(toCamelot);
    }""")
    check(cam == ["8B", "8A", "1B", "7A", "3A", None, None, None], f"Open Key to Camelot: 1d=8B, 1m=8A, 6d=1B, 12m=7A, 8m=3A ({cam})")

    # 2. Search: one request with mode=search, results in a table, the backlink shown.
    page.fill("#q", "delilah")
    page.click("#search button")
    page.wait_for_selector("#results:not([hidden])")
    check(len(asked) == 1 and "mode=search" in asked[0] and "q=delilah" in asked[0], f"asks /api/songbpm?mode=search&q=delilah ({asked})")
    rows = page.eval_on_selector_all("#results tbody tr", "rs => rs.map(r => [...r.cells].map(c => c.textContent))")
    check(rows[0][:5] == ["Delilah (pull me out of this)", "Fred again..", "124", "Am", "8A"], f"row 1: song, artist, BPM, key, Camelot ({rows[0]})")
    check(rows[1][0] == "<b>Sneaky</b>" and page.locator("#results b").count() == 0, "song names are shown as text, never as HTML")
    links = page.eval_on_selector_all("#results a", "as => as.map(a => a.href)")
    check(links == ["https://getsongbpm.com/song/delilah/abc"], f"only real getsongbpm.com links are linked ({links})")
    credit = page.get_attribute("#credit", "href")
    check(credit == "https://getsongbpm.com" and page.is_visible("#credit"), "the GetSongBPM backlink is on the page")
    check("Fred again" in page.text_content("#raw"), "the raw answer is shown for checking field names")

    # 3. The two "can it list songs?" buttons ask the tempo and key modes.
    page.click("#by-bpm")
    page.wait_for_function("document.getElementById('status').textContent.includes('song')")
    page.click("#by-key")
    page.wait_for_function("document.getElementById('status').textContent.includes('song')")
    check(any("mode=tempo" in u and "bpm=124" in u for u in asked), "Songs at this BPM asks mode=tempo&bpm=124")
    check(any("mode=key" in u and "key_of=9" in u and "key_mode=0" in u for u in asked), "Songs in A minor asks mode=key, key_of=9, key_mode=0")

    # 4. Errors from the function are shown in plain words.
    page.unroute("**/api/songbpm*")
    page.route("**/api/songbpm*", lambda r: r.fulfill(status=503, content_type="application/json", body=json.dumps({"error": "No GetSongBPM key yet."})))
    page.click("#search button")
    page.wait_for_function("document.getElementById('status').textContent.includes('No GetSongBPM key')")
    check(page.is_hidden("#results"), "with no key: a plain message, no table")
    browser.close()

# 5. The server function itself, run in Node with a pretend fetch (no network, no real key).
NODE = r"""
const fn = require(process.argv[1]);
const calls = [];
let reply = { ok: true, status: 200, body: { search: [{ title: 'X' }] } };
global.fetch = async (url, opts) => { calls.push({ url, key: opts.headers['X-API-KEY'] });
  return { ok: reply.ok, status: reply.status, text: async () => JSON.stringify(reply.body) }; };
function run(query) {
  return new Promise((done) => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; },
      status(c) { this.code = c; return this; }, json(b) { done({ code: this.code, body: b, headers: this.headers }); } };
    fn({ query }, res);
  });
}
(async () => {
  const out = {};
  delete process.env.GETSONGBPM_API_KEY;
  out.noKey = await run({ mode: 'search', q: 'delilah' });
  process.env.GETSONGBPM_API_KEY = 'SECRET123';
  out.search = await run({ mode: 'search', q: 'delilah' });
  out.short = await run({ mode: 'search', q: 'a' });
  out.both = await run({ mode: 'search', q: 'Feel So Close', artist: 'Calvin Harris' });
  out.song = await run({ mode: 'song', id: 'Q16WQ9' });
  out.badId = await run({ mode: 'song', id: '../x' });
  out.tempo = await run({ mode: 'tempo', bpm: '124' });
  out.badBpm = await run({ mode: 'tempo', bpm: '999' });
  out.key = await run({ mode: 'key', key_of: '9', key_mode: '0' });
  out.other = await run({ mode: 'lyrics', id: '1' });
  reply = { ok: false, status: 401, body: { error: 'API Key is invalid.' } };
  out.bad = await run({ mode: 'search', q: 'zzz' });
  out.calls = calls;
  console.log(JSON.stringify(out));
})();
"""
r = subprocess.run(["node", "-e", NODE, str(ROOT / "api" / "songbpm.js")], capture_output=True, text=True)
out = json.loads(r.stdout or "{}") if r.returncode == 0 else {}
if r.returncode:
    print(r.stderr)
calls = out.get("calls", [])
check(out.get("noKey", {}).get("code") == 503, "server: with no key set, answers 503 'no key yet' and calls nothing")
check(out.get("search", {}).get("code") == 200 and out["search"]["body"] == {"search": [{"title": "X"}]}, "server: passes GetSongBPM's answer back")
check(calls and calls[0]["url"] == "https://api.getsong.co/search/?type=song&lookup=delilah", f"server: asks api.getsong.co/search/ ({calls[:1]})")
check(all(c["key"] == "SECRET123" for c in calls) and not any("SECRET123" in c["url"] for c in calls), "server: the key goes in the X-API-KEY header, never in the address")
check("SECRET123" not in json.dumps({k: v for k, v in out.items() if k != "calls"}), "server: the key is never sent back to the page")
check(out.get("short", {}).get("code") == 400 and out.get("badBpm", {}).get("code") == 400 and out.get("other", {}).get("code") == 400, "server: refuses 1-letter searches, silly BPMs and unknown modes")
check(any(c["url"] == "https://api.getsong.co/tempo/?bpm=124" for c in calls) and any(c["url"] == "https://api.getsong.co/key/?key_of=9&mode=0" for c in calls), "server: tempo and key modes ask /tempo/ and /key/")
check(out.get("search", {}).get("headers", {}).get("Cache-Control") == "s-maxage=86400", "server: answers are cached for a day (fewer requests)")
check(any(c["url"] == "https://api.getsong.co/search/?type=both&lookup=song%3AFeel+So+Close+artist%3ACalvin+Harris" for c in calls), "server: song + artist uses GetSongBPM's 'both' search")
check(any(c["url"] == "https://api.getsong.co/song/?id=Q16WQ9" for c in calls) and out.get("badId", {}).get("code") == 400, "server: one song by id; odd ids refused")
check(out.get("bad", {}).get("code") == 401 and "Cache-Control" not in out["bad"].get("headers", {}), "server: GetSongBPM's errors are passed on but never cached")
check("GETSONGBPM" not in (ROOT / "lab" / "songbpm.html").read_text() + (ROOT / "lab" / "songbpm.js").read_text(), "the page's own code holds no key")

print("FAILED: %d check(s)" % len(failures) if failures else "PASSED: song lookup (GetSongBPM)")
sys.exit(1 if failures else 0)
