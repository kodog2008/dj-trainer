"""
practice_tracks_test.py
Tests the built-in practice tracks (js/audio/housetracks.js): house tracks the app makes
in code, so beginners who only use Spotify have something to mix.

What it checks, for every track:
  1. The details: BPM (122, 124, 126, 128), a key that mixes with the others, an original name,
     and four different styles of house (deep, disco, tech, piano) that really sound different:
     each track's rhythm in the lows, mids and highs is compared with every other track's.
  2. Length: exactly the bars it's made of (3 to 4 minutes).
  3. Structure: Intro, Groove, Breakdown, Drop, Outro, each starting on an 8-bar phrase,
     with a 16 or 32-bar intro and outro and a 16-bar breakdown.
  4. The sound really follows the grid: the app's own BPM detector (which knows nothing
     about how the track was made) finds the same BPM and bar 1.
  5. The phrases are where the grid says, from the sound itself: the intro and outro are
     drums only (no bass or chords), the breakdown has no kick, the main parts have
     bass and chords, and the kick lands exactly on bar 1 of every section that has one.
  6. Built to teach the EQs: each part is played through the app's real mixer (rendered
     offline), and turning LOW, MID or HI fully down must remove its part and leave the others.
  7. In the app: both decks start with a practice track, the menu lists all four with BPM
     and key, picking one loads it with the exact grid, the Spotify note shows, nothing is
     downloaded, and making a track is quick.

Run it (with the app served at http://localhost:8000, from the repo's top folder):
    python3 -m http.server 8000 &
    python3 tests/practice_tracks_test.py
"""

import sys
from playwright.sync_api import sync_playwright
from fake_controller_test import FAKE_MIDI

URL = "http://localhost:8000/index.html#practice"  # the practice screen (decks + drawing)
EXPECTED = [("Night Shift", 122, "8A"), ("Copper Lines", 124, "9A"), ("Low Tide", 126, "7A"), ("Open Window", 128, "8B")]
STYLES = ["Deep house", "Disco house", "Tech house", "Piano house"]


def camelot_neighbours(a, b):
    """Keys mix well if they're the same, one number apart with the same letter, or the A/B swap."""
    na, la, nb, lb = int(a[:-1]), a[-1], int(b[:-1]), b[-1]
    if la == lb:
        return min((na - nb) % 12, (nb - na) % 12) <= 1
    return na == nb


def main():
    failures = []

    def check(ok, text):
        print(("  ok   " if ok else "  FAIL ") + text)
        if not ok:
            failures.append(text)

    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        page = browser.new_page(viewport={"width": 1300, "height": 1000})
        errors, requests = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script(FAKE_MIDI)
        page.goto(URL)
        page.wait_for_function("window.djTrainer.engine.decks.every(d => d.loaded)", timeout=15000)
        js = page.evaluate

        # ---- 1 to 5: every track, measured from its sound ----
        report = js("""async () => {
          const { PRACTICE_TRACKS, makePracticeTrack, BANDS, BAR1 } = await import('./js/audio/housetracks.js');
          const { analyzeTrack, findAttack } = await import('./js/audio/analyze.js');
          const sampleRate = 44100;
          // Loudness (RMS) of a stem between two times, in dB.
          const rmsDb = (buffer, from, to) => {
            const x = buffer.getChannelData(0), y = buffer.getChannelData(1);
            const a = Math.max(0, Math.round(from * sampleRate)), b = Math.min(x.length, Math.round(to * sampleRate));
            let sum = 0;
            for (let i = a; i < b; i++) sum += x[i] * x[i] + y[i] * y[i];
            return 10 * Math.log10(sum / Math.max(1, 2 * (b - a)) + 1e-20);
          };
          return PRACTICE_TRACKS.map((t) => {
            const t0 = performance.now();
            const full = makePracticeTrack(t, { sampleRate });
            const ms = performance.now() - t0;
            const beat = 60 / t.bpm, bar = 4 * beat;
            const bars = full.sections.reduce((n, s) => n + s.bars, 0);
            const detected = analyzeTrack(full.buffer);
            // Stems: the same track with only some layers playing.
            const kick = makePracticeTrack(t, { sampleRate, only: BANDS.kick }).buffer;
            const music = makePracticeTrack(t, { sampleRate, only: [...BANDS.bass, ...BANDS.music] }).buffer;
            const problems = [];
            let kickOff = 0;
            for (const s of full.sections) {
              for (let b = s.startBar; b < s.startBar + s.bars; b++) {
                const start = BAR1 + b * bar;
                // Tails (an echo, a ringing chord) may spill into the first 2 beats of a new section.
                const from = b === s.startBar ? start + 2 * beat : start;
                const musicDb = rmsDb(music, from, start + bar);
                const kickDb = rmsDb(kick, b === s.startBar ? start + beat : start, start + bar);
                if (s.name === 'Intro' || s.name === 'Outro') {
                  if (musicDb > -80) problems.push(`${s.name} bar ${b + 1} has bass or chords (${musicDb.toFixed(0)} dB)`);
                } else if (musicDb < -40) problems.push(`${s.name} bar ${b + 1} has no bass or chords`);
                if (s.name === 'Breakdown') {
                  if (kickDb > -80) problems.push(`Breakdown bar ${b + 1} has a kick`);
                } else if (kickDb < -30) problems.push(`${s.name} bar ${b + 1} has no kick`);
              }
              // The kick lands exactly on bar 1 of the section.
              if (s.name !== 'Breakdown') kickOff = Math.max(kickOff, Math.abs(findAttack(kick, s.time) - s.time) * 1000);
            }
            return {
              name: t.name, bpm: t.bpm, key: t.key, ms,
              duration: full.buffer.duration, expectedDuration: BAR1 + bars * bar + 2,
              bars, sections: full.sections.map((s) => [s.name, s.startBar, s.bars, s.time, BAR1 + s.startBar * bar]),
              detectedBpm: detected.bpm, bar1Error: Math.abs(detected.bar1 - BAR1) * 1000,
              problems, kickOff,
            };
          });
        }""")

        print("The tracks")
        names = [r["name"] for r in report]
        check([(r["name"], r["bpm"], r["key"]) for r in report] == EXPECTED,
              "4 tracks: " + ", ".join(f"{r['name']} ({r['bpm']} BPM, {r['key']})" for r in report))
        check(len(set(names)) == len(names), "every track has its own name")
        check(all(camelot_neighbours(r["key"], "8A") for r in report),
              "every key is 8A or next to it on the Camelot wheel, so they mix together")

        # How alike are they? For 8 bars of each drop, measure how loud each of the 16 steps is in
        # the lows, mids and highs: that's the track's rhythm "fingerprint". Then compare every pair
        # (1.00 = the same pattern). The first version of these tracks scored 0.99 for every pair.
        styles = js("""async () => {
          const { PRACTICE_TRACKS, makePracticeTrack } = await import('./js/audio/housetracks.js');
          const sr = 44100;
          const prints = PRACTICE_TRACKS.map((t) => {
            const m = makePracticeTrack(t, { sampleRate: sr });
            const drop = m.sections.find((s) => s.name === 'Drop');
            const x = m.buffer.getChannelData(0), step = 60 / t.bpm / 4;
            const a = Math.round(drop.time * sr), n = Math.round(8 * 16 * step * sr);
            const bands = [new Float64Array(16), new Float64Array(16), new Float64Array(16)];
            const k1 = 1 - Math.exp(-2 * Math.PI * 200 / sr), k2 = 1 - Math.exp(-2 * Math.PI * 2500 / sr);
            let lo = 0, below = 0;
            for (let i = a; i < a + n; i++) {
              lo += (x[i] - lo) * k1; below += (x[i] - below) * k2; // simple low-pass filters
              const st = Math.floor((i - a) / sr / step) % 16;
              bands[0][st] += lo * lo; bands[1][st] += (below - lo) ** 2; bands[2][st] += (x[i] - below) ** 2;
            }
            return bands.map((v) => { const len = Math.hypot(...v); return [...v].map((q) => q / len); });
          });
          const same = (p, q) => p.reduce((sum, band, b) => sum + band.reduce((s2, v, i) => s2 + v * q[b][i], 0), 0) / 3;
          const pairs = [];
          for (let i = 0; i < prints.length; i++)
            for (let j = i + 1; j < prints.length; j++)
              pairs.push([PRACTICE_TRACKS[i].name, PRACTICE_TRACKS[j].name, same(prints[i], prints[j])]);
          return { styles: PRACTICE_TRACKS.map((t) => t.style), pairs };
        }""")
        check(styles["styles"] == STYLES, "four styles: " + ", ".join(styles["styles"]))
        worst = max(styles["pairs"], key=lambda q: q[2])
        check(worst[2] < 0.97, "every pair has a different rhythm (1.00 = identical; the first version scored 0.99): "
              + ", ".join(f"{a.split()[0]}/{b.split()[0]} {v:.2f}" for a, b, v in styles["pairs"]))

        for r in report:
            print(r["name"])
            minutes = r["duration"] / 60
            check(abs(r["duration"] - r["expectedDuration"]) < 1 / 44100 * 2 and 3 <= minutes <= 4.1,
                  f"length {int(minutes)}:{r['duration'] % 60:04.1f} = exactly {r['bars']} bars (+2 s for the last hit to ring out)")
            order = [s[0] for s in r["sections"]]
            sizes = {s[0]: s[2] for s in r["sections"]}
            check(order == ["Intro", "Groove", "Breakdown", "Drop", "Outro"],
                  "sections: " + ", ".join(f"{s[0]} bar {s[1] + 1} ({s[2]} bars)" for s in r["sections"]))
            check(sizes["Intro"] in (16, 32) and sizes["Outro"] in (16, 32) and sizes["Breakdown"] == 16
                  and all(s[1] % 8 == 0 for s in r["sections"]),
                  "16/32-bar intro and outro, 16-bar breakdown, every section starts on an 8-bar phrase")
            check(all(abs(s[3] - s[4]) < 1e-9 for s in r["sections"]), "section times match the beat grid exactly")
            check(abs(r["detectedBpm"] - r["bpm"]) < 0.01 and r["bar1Error"] < 1,
                  f"the BPM detector agrees: {r['detectedBpm']} BPM, bar 1 off by {r['bar1Error']:.2f} ms")
            check(not r["problems"], "drums-only intro and outro, no kick in the breakdown, bass and chords in the rest"
                  + ("" if not r["problems"] else ": " + "; ".join(r["problems"][:4])))
            check(r["kickOff"] < 1, f"the kick lands on bar 1 of every section (worst {r['kickOff']:.2f} ms off)")
            check(r["ms"] < 3000, f"made in {r['ms']:.0f} ms")

        # ---- 6. The EQ knobs remove their part ----
        print("EQ (each part played through the app's mixer, 4 seconds from the drop)")
        eq = js("""async () => {
          const { PRACTICE_TRACKS, makePracticeTrack, BANDS } = await import('./js/audio/housetracks.js');
          const { createEngine } = await import('./js/audio/engine.js');
          const { measureSlices } = await import('./js/audio/analyze.js');
          const sampleRate = 44100;
          const out = {};
          for (const t of PRACTICE_TRACKS) {
            const drop = t.sections.findIndex((s) => s.name === 'Drop');
            const parts = { bass: BANDS.bass, mids: BANDS.music, highs: BANDS.highs };
            out[t.name] = {};
            for (const [part, layers] of Object.entries(parts)) {
              const made = makePracticeTrack(t, { sampleRate, only: layers });
              const start = made.sections[drop].time + 8 * 4 * 60 / t.bpm; // bar 9 of the drop (every track's lead plays by then)
              const level = async (knob) => {
                const ctx = new OfflineAudioContext(2, sampleRate * 4, sampleRate);
                const e = createEngine(ctx);
                e.deck(1).load(made.buffer, { ...measureSlices(made.buffer), bpm: t.bpm, bar1: made.bar1 }, t.name);
                if (knob) e.mixer.setEq(1, knob, 0); // fully down: −26 dB
                e.deck(1).seek(start);
                e.deck(1).play();
                const r = await ctx.startRendering();
                const x = r.getChannelData(0);
                let sum = 0;
                for (let i = 22050; i < x.length; i++) sum += x[i] * x[i]; // skip the mixer's 10 ms fades
                return 10 * Math.log10(sum / (x.length - 22050) + 1e-20);
              };
              const normal = await level(null);
              out[t.name][part] = { low: normal - await level('low'), mid: normal - await level('mid'), hi: normal - await level('hi') };
            }
          }
          return out;
        }""")
        for name, parts in eq.items():
            b, m, h = parts["bass"], parts["mids"], parts["highs"]
            check(b["low"] > 15 and b["mid"] < 3 and b["hi"] < 1,
                  f"{name}: LOW removes the bass ({b['low']:.0f} dB quieter); MID/HI barely touch it ({b['mid']:.1f}, {b['hi']:.1f} dB)")
            check(m["mid"] > 11 and m["low"] < 3 and m["hi"] < 6,
                  f"{name}: MID removes the chords and melody ({m['mid']:.0f} dB); LOW/HI barely touch them ({m['low']:.1f}, {m['hi']:.1f} dB)")
            check(h["hi"] > 12 and h["low"] < 1 and h["mid"] < 6,
                  f"{name}: HI removes the hats, claps and cymbals ({h['hi']:.0f} dB); LOW/MID barely touch them ({h['low']:.1f}, {h['mid']:.1f} dB)")

        # ---- 7. In the app ----
        print("In the app")
        decks = js("() => window.djTrainer.engine.decks.map(d => [d.name, d.bpm, d.bar1, d.analysis.key, d.analysis.sections.length])")
        check(decks[0][:4] == ["Night Shift", 122, 0.1, "8A"] and decks[1][:4] == ["Copper Lines", 124, 0.1, "9A"],
              f"both decks start with a practice track that mixes with the other: {decks[0][:4]}, {decks[1][:4]}")
        page.wait_for_timeout(100)  # one screen redraw
        check(page.inner_text('[data-deck="1"] .key') == "8A" and page.inner_text('[data-deck="2"] .bpm') == "124.00",
              "the deck shows the key (8A) and the BPM (124.00)")
        options = js("() => [...document.querySelectorAll('[data-deck=\"1\"] .track-pick option')].map(o => o.textContent)")
        check(all(any(n in o and f"{bpm} BPM" in o and key in o and st in o for o in options) for (n, bpm, key), st in zip(EXPECTED, STYLES)),
              "the menu lists all 4 tracks with style, BPM and key: " + " | ".join(o for o in options if "·" in o and "beat" not in o))
        page.click(".note-spotify summary")  # "Why can't I load my Spotify songs?" opens the note
        note = page.inner_text(".note-music")
        check(page.is_visible(".note-music") and "Spotify" in note and "rules" in note, "the note explains why Spotify songs can't be loaded")

        page.on("request", lambda r: requests.append(r.url))
        took = js("""async () => {
          const t0 = performance.now();
          const pick = document.querySelector('[data-deck="2"] .track-pick');
          pick.value = 'open-window';
          pick.dispatchEvent(new Event('change'));
          await new Promise((done) => { const wait = () => window.djTrainer.engine.deck(2).name === 'Open Window' ? done() : setTimeout(wait, 5); wait(); });
          return performance.now() - t0;
        }""")
        page.wait_for_timeout(100)
        d2 = js("() => { const d = window.djTrainer.engine.deck(2); return [d.bpm, d.bar1, d.analysis.key, d.analysis.sections.map(s => s.name)]; }")
        check(d2[0] == 128 and d2[1] == 0.1 and d2[2] == "8B" and len(d2[3]) == 5,
              f"choosing Open Window loads it with its own grid: {d2[0]} BPM, bar 1 at {d2[1]} s, key {d2[2]}, sections {', '.join(d2[3])} ({took:.0f} ms)")
        check(page.inner_text('[data-deck="2"] .bpm') == "128.00" and page.inner_text('[data-deck="2"] .key') == "8B",
              "the deck strip shows 128.00 BPM and 8B")
        check(not requests, f"nothing was downloaded while making the track ({len(requests)} requests)")
        page.select_option('[data-deck="2"] .track-pick', 'beat-1')
        check(js("() => window.djTrainer.engine.deck(2).name").startswith("Practice beat B"), "the simple practice beat is still in the menu")
        page.screenshot(path="tests/last-run.png")

        for e in errors:
            check(False, f"page error: {e}")
        browser.close()

    if failures:
        print(f"FAILED: {len(failures)} check(s)")
        sys.exit(1)
    print("PASSED: built-in practice tracks")


if __name__ == "__main__":
    main()
