# DJ Trainer: Project Plan

This file (CLAUDE.md) describes the project for Claude Code, which reads it automatically at the start of every session. Keep it in the top folder of the project. Update it when decisions change. The session-by-session log lives in PROGRESS.md.

## Status

- **Whole-app UI redesign (Dec 20), after the owner asked for "one polished product"; only looks and navigation changed.** index.html is now one page with views chosen by the address (`js/nav.js`): home (no hash: four big choices Learn / Practice / Playground / Controller tour), `#learn` (lesson map), `#practice` (decks + drawing + side column with tour bar/card, learn bar, Beat FX status, tour button, tips; fills 100vh exactly, waveforms `clamp(46px, 9vh - 16px, 76px)`), `#settings` (learn buttons, controller input select, sound output, export/import/reset, checklist, MIDI log; fills 100vh, lists scroll inside), `#tour` (= practice + clicks #tour-start-btn, then address becomes #practice). Each part has `data-views="..."`; CSS hides the rest via `body[data-view]`. **Every element id was kept** (the code finds things by id), so features are unchanged; nav.js also switches to practice when the tour or learning starts (.tour-start, .learn-go, #learn-new-btn, #tour-relearn). Same top bar (`.topbar`, sticky, 60px = `--topbar`) on index.html, playground.html and privacy.html (static links to index.html#learn etc.). One set of colours in style.css `:root` (bg #0b0d13 + the violet radial gradient, --violet, --gold, --d1, --d2, --card). "Sound is off" is a floating toast. The lesson stage is unchanged (still covers everything, top bar included). Gotcha: a `display:` rule on a side-column panel beats `[hidden]`, so `.practice-side [hidden], .settings [hidden] { display:none !important }`. Tests point at their view (URL `index.html#practice` / `#learn` / `#settings`); new tests/nav_test.py (29: choices, top bar on all pages, Back, settings-only tools, same style, fit at 1280x800/1440x900/1512x982). 13 test files, 574 checks pass. Screenshots: screenshots/app-*.png.
- **Playground redesigned (Dec 20), after the owner: "Playground works, but it looks bad."** Same dark look as the lesson stage (`body.pg`, css/playground.css rewritten). **Song cards** (cover, title, artist, BPM badge, key badge in its wheel colour, genre); **GetSongBPM has no album art**, so `cover()` in app.js makes one from the artist's name (two hues from a hash + initials). **Camelot wheel** (`js/playground/wheel.js`, SVG; outer ring B, inner A; 12 at the top; seed outlined white, matching keys bright, others dimmed; `highlight()` outlines the hovered card's key; `keyColour` also colours the key badges). **Smart search** (`js/playground/fuzzy.js`): every word typed must match a title/artist word as a prefix or within 1 typo (3-6 letters) / 2 (7+), swaps count as one; runs on each key press over My songs + catalog (<1 ms); GetSongBPM is asked only on Enter or 800 ms after typing stops, cached per search; arrow keys/Enter pick. **Filters** (behind "Filters"): genre, artist (allows several songs by that artist), tempo range (starts at ±6% via `tempoRange`, can widen; so `state.candidates` are key-only matches, `keyRelation` in match.js), key close/exact; genre counts follow the other filters; an empty tab names the tabs that have songs. **Every catalog song has a `genre`** (tools/songlist.txt lines are now "Artist - Title | Genre", 9 genres set by artist; build_catalog.mjs saves it). Titles hide "(radio edit)"/"(original mix)". Versions of the searched song are left out of the candidates. Fits 1280x800, 1440x900, 1512x982 (wheel + 5 cards, no sideways scroll; tested). tests/playground_test.py 108 checks; all 12 files pass (545). Screenshots: screenshots/playground-*.png.
- **Playground suggestions rebuilt (Dec 20), no paid AI.** The owner: GetSongBPM's BPM lists are mostly old rock, so suggestions were weak. Now: **a built-in list** (`tools/songlist.txt`, 503 "Artist - Title" lines of well-known house, dance, dance-pop, EDM and disco, in the style of the owner's songs) → `node tools/build_catalog.mjs` looks each up through the live /api/songbpm and writes `js/playground/catalog.js` (**310 found**, with date; rerun to refresh or after adding songs; tools/ is in .vercelignore). GetSongBPM's data is **CC BY 4.0** (its About page), so saving it is allowed with credit; the Playground footer says "Song data from GetSongBPM.com (CC BY 4.0)". No caching rule was found on the pages we could read (the terms page blocks automated readers). Suggestions = **My songs first, then the built-in list**, by the same Camelot/6%/energy rules; picking a song makes no GetSongBPM requests (the old /tempo/ and /key/ approach was removed from the app). **GetSongBPM barely knows tech house after ~2015** (Prospa, Cloonee, Fisher, Dom Dolla, John Summit, Mau P, Fred again.., Marlon Hoffstadt: "no result"), so the list leans 2000s/2010s, and **My songs** (`js/playground/lookup.js` + the panel on screen 1) accepts the BPM and key typed at the end of a line ("Prospa - Prayer 125 8A", Camelot or Am/F#m) or a pasted rekordbox playlist's BPM and Key columns, used without a lookup. Lookup rules: "Artist - Title" tried both ways, title + artist must match, never a remix unless asked ("radio edit"/"original mix" count as the original), BPM < 80 doubled and > 190 halved. My songs saved in localStorage djtrainer.playground.mine.v1 (max 500); searching no longer adds to it. tests/playground_test.py 81 checks (incl. the real list: I Gotta Feeling → Feel So Close first). Live check with the owner's songs: 6 of 7 found (It's That Time isn't on GetSongBPM).
- **Playground Part A built (Dec 20, no AI), needs the owner's try.** The owner confirmed GetSongBPM works and is "generally close" to rekordbox. `playground.html` (button "🎧 Playground" in the main page header) + `js/playground/match.js` (all the rules: Camelot ↔ Open Key ↔ GetSongBPM's key_of/mode, compatible keys, BPM range, energy, reasons, ranking, technique, 32-bar outro timing, rekordbox steps) + `js/playground/app.js` (the three screens) + `js/playground/clips.js` (hand-picked clips with start times; empty until the owner adds some) + `css/playground.css` + `privacy.html` (privacy and terms; YouTube requires it) + `api/youtube.js` (env YOUTUBE_API_KEY; only the three technique searches; 3 embeddable, safe-search results; cached a day). api/songbpm.js gained `artist` (GetSongBPM "both" search) and `mode=song`. Real GetSongBPM facts (seen with the key): search gives tempo, open_key, key_of, danceability, acousticness, artist genres, but **no song length**; `/tempo/?bpm=` and `/key/?key_of=&mode=` (mode 1 major, 0 minor) each return up to 250 songs; the tempo list has no keys and the key list no tempos (key in music_key.raw "7,1"), so a match must be in both lists (about 170 per song from 4 key + 15 BPM lists = ~20 requests). Those lists are mostly older rock/pop, so ranking favours shared dance genres, a close fit, and the user's own earlier picks (localStorage djtrainer.playground.mine.v1). tests/playground_test.py 61 checks; songbpm_test 22. **Waiting on the owner:** a YouTube Data API key in Vercel (YOUTUBE_API_KEY) or hand-picked clips; check the 1001Tracklists button works from his browser.
- **Dec 20, 2026: lessons PAUSED; Playground mode (Milestone 6) started, moved ahead of Milestones 4, 4b and 5.** Step 1 (checking the data sources) done: see "Playground data sources" under Milestone 6. Built: `api/songbpm.js` (Vercel server function; holds the GetSongBPM key in the env var GETSONGBPM_API_KEY, sent as the X-API-KEY header; modes search / tempo / key; refuses anything else; caches good answers a day) and a hidden test page `lab/songbpm.html` (+ `lab/songbpm.js`: Open Key → Camelot, reading GetSongBPM's answer; noindex, not linked from the app; shows the GetSongBPM backlink and the raw answer). tests/songbpm_test.py 20 checks (no network: fake replies). **Waiting on the owner:** get a GetSongBPM key and add it in Vercel; then confirm the tempo/key options and field names from the raw answer.
- **Dec 13, 2026: Milestone 1 done and live** at https://dj-trainer-sigma.vercel.app. Code on GitHub at https://github.com/kodog2008/dj-trainer (private for now; make public before applying). Commits use GitHub's private no-reply email. CLAUDE.md, PROGRESS.md and the test files are kept off the live site with .vercelignore.
- Built with plain HTML, CSS and JavaScript, no framework. Learn mode with Back, Skip and click-to-relearn; the jog wheel and browse knob are learned in two steps. The setup is saved in the browser and can be exported/imported as a file. Live drawing, a "working" checklist and a raw MIDI message log.
- **Tested on the real FLX4 from the live site:** the original 51 controls all work, and the app works with rekordbox open and playing audio.
- **Bugs found in real-hardware testing, now fixed:** (1) Deck 2's jog wheel edge (CC 33 ch 2, values 63/65) was learned as Deck 2 Cue, because learn mode's 3-second window closed between the top and edge messages. Fixed with two-step jog learning, and buttons now refuse in-between values. (2) Deck 2 CUE stayed lit after relearning; relearned controls now reset their display. The pretend-controller test replays both bugs.
- **Layout redo done (Dec 13):** the drawing matches the real FLX4 (owner confirmed every button is in the right place). 26 controls added (77 total). The 26 new controls were learned on the real FLX4 on Dec 18 and work.
- **Big decision (Dec 13): the trainer plays the music itself, using built-in "practice decks."** See "Why practice decks" below.
- **Practice decks stage 1 done (Dec 13), checked on the real FLX4 Dec 18 (everything works):** load your own music file (stays on your computer) or a practice beat the app generates; automatic BPM and beat grid with manual fixes (bar 1 now within 1 ms on house beats, down from up to 85 ms); scrolling waveforms with phrase lines; PLAY, CUE and tempo slider; full mixer (trim, EQ, filter, channel faders, crossfader). The practice decks test checks 41 things and passes. Testing steps are in the README under "Practice decks check."
- **Practice decks stage 2 built and checked on the real FLX4 (Dec 18, owner: "it all works and is functional").** The first try found two problems, both fixed the same day: deck 2's hot cue pads had been learned in another pad mode (MIDI log said "(not learned)"), fixed with a "Relearn pads" button; and the jog couldn't go backwards while playing, fixed by adding scratching. Stage 2 has: 8 hot cues per deck (SHIFT + pad deletes), loops (IN/OUT, 4 BEAT/EXIT, ◀ ▶ halve/double), jog wheel (top = vinyl scratch, edge = nudge when playing / scrub when paused), SYNC (BPM + beats, follows the other deck's tempo). Everything snaps to the beat grid. tests/practice_decks_stage2_test.py: 52 checks pass, including SYNC rendered offline for 32+ bars (worst gap 0.02 ms). Testing steps: README, "Practice decks check (stage 2)".
- **Built-in practice tracks built (Dec 18). The owner listened: "decent but way too similar", so each became its own style of house (same day), waiting for him to listen again:** Night Shift (deep house, 122 BPM, 8A), Copper Lines (disco house, 124, 9A), Low Tide (tech house, 126, 7A), Open Window (piano house, 128, 8B), each with its own kit, patterns, swing and pump, made in code in the browser (js/audio/housetracks.js, 0.3 to 0.9 s each). Intro (drums only) → Groove → Breakdown (no kick) → Drop → Outro (drums only), 3:35 to 4:02. Both decks start with Night Shift and Copper Lines; a menu on each deck picks another; a note explains why Spotify songs can't load. Grid exact (bar 1 at 0.1 s). tests/practice_tracks_test.py: 57 checks pass, including a rhythm fingerprint showing the four differ (pairs 0.81 to 0.95; the first version was 0.99). EQ kills: LOW takes the bass down 18 to 24 dB, HI the highs 18 to 22 dB, MID the chords 13 to 17 dB (the mixer's MID is one wide filter at 1 kHz).
- **Milestone 2 done (Dec 18): all three stages checked on the real FLX4** (the owner: Echo works; the four practice track styles sound better).
- **Lesson engine + Lessons 1 and 3 built (Dec 20), work on the real FLX4 (owner, Dec 20).** js/lessons/runner.js is the engine every lesson uses; each lesson is a data file (lesson1.js, lesson3.js) listed in js/lessons/index.js. Screens: lesson card (what / why / you need) → setup check that ticks itself off from the app's view of the FLX4 (mixer.state[ch].pos holds every knob/fader position 0..1; SYNC; connected; pads learned), with the controls to fix pulsing and dashed goal needles on the drawing → your turn (big BAR · BEAT counter of the step's deck, "Next: in X beats" countdown, the move's bar shaded on that deck's waveform, the step's control pulsing, goal needles that turn green when matched, step list) → done (each step's note; △ = something to work on). Practice mode only: no score. During a lesson the controller drawing moves next to the lesson so everything fits on one screen. Step actions: setHotCue (exact bar, via deck.onEvent), playFrom, play, startOnPhrase (compares the two decks' beat counts; off-phrase → "press CUE, start on bar 89"), move (goals for knobs/faders, timed on a deck's bar ± slack or by a deadline; optional smooth check for fades). Lesson 1 (Copper Lines on deck 1): hot cue 1 on bar 1, play from it, hot cues 2 and 3 on bars 17 and 33 (early/late explained; replaced the Dec 18 version with 5 section cues and "Watch it first"). Lesson 3 bass swap: deck 1 Night Shift from bar 73, deck 2 Copper Lines; setup SYNC on deck 2, deck 2 LOW down, its fader down; start deck 2 on deck 1's bar 81 (or 89), fader up, swap LOWs on deck 2's bar 17 (= its groove, = deck 1's outro), fade deck 1 out before its bar 113. Progress saved in localStorage (djtrainer.lessons.v1). tests/lesson1_test.py 31 checks, tests/lesson3_test.py 31 checks, shared tests/lesson_helpers.py.
- **Lesson screen redesigned (Dec 20, after the owner tested the new flow: "they work, but the screen is cluttered, it looks basic, and it's hard to see what to do"). Watch / practice / full run kept.** Lesson mode is a full-screen stage (`#lesson.stage`, position fixed; `body.in-lesson > :not(.stage)` hidden, so no MIDI log, checklist or deck strips; deckstrip.js skips drawing while hidden): top bar (title, thin Watch → Practice → Full run progress bar `.lesson-phase .fill`, combo, ⚙ options popover incl. new "sfx", ✕), the **move highway** (js/lessons/highway.js: canvas, one lane per deck with its waveform, blocks "LOW ↓ Deck 1" / "PLAY Deck 2" in deck colours (deck 1 #36c5f0, deck 2 #f05fa6) at their main-deck beat, long blocks for `by` fades = the plan's glide, hit line at 20% width flashing on beats; a deck not started yet is drawn where it will be: laneOffset), the coach (left) and the **focus view** (js/lessons/focus.js: the #controller SVG moves in and its viewBox zooms to the step's controls plus a mixer knob's channel fader, min 420 wide, leaving a top strip for the corner map; glides 450 ms; corner map = a clone with `.map-on` and `.map-box`, hidden when the whole controller shows). **Scoring** (js/lessons/score.js): PERFECT within 0.25 beat (0.5 for knob moves) / GOOD within the step's slack / LATE (or EARLY) / MISS; a retry caps at GOOD; full-run misses are done for you (doForYou) so the run continues, including when a deck reaches its track end; combo; stars: 3 at 90% of the points, 2 at 60%, else 1; best stars saved in djtrainer.lessons.v1 (`stars`); **2 stars unlock the next lesson** (ORDER of built lessons: Lesson 3 needs Lesson 1). Main page: the lesson list is now a **lesson map** (nodes with stars, locks, "soon"). The demo reports its step via `{ step }` script items (onStep) and `progress`. Rating pop-ups are also recorded in `state.popped` (the FAKE_MIDI test script shortens all setTimeouts to 30 ms, so pop-ups vanish in tests). Tests: tests/lesson_stage_test.py 21 checks (fits 1280x800, 1440x900, 1512x982; highway; focus; miss, combo, stars), `FakeFlx4.unlock()` in lesson_helpers; all ten test files pass (415). Screenshots in screenshots/ (kept off the site). Needs the FLX4 check.
- **Lesson flow redone (Dec 20, after the owner tried Lessons 1 and 3: "they work, but a beginner would find it hard to know what to do").** Every lesson now runs: lesson card → 1. **Watch it first** (js/lessons/demo.js plays a script on the practice decks through main.js's `perform` = the same path as the FLX4, so the drawing and sound match; captions from each step's `watch` text and the lesson's `watchStart`; spoken narration via speechSynthesis; pause, replay, half speed = deck.speed, not tempo) → 2. **Step by step** (demo of one step → "Get ready" check of where the knobs should be before it, with arrows → auto-start with the music rewound 4 bars before the step, earlier hot cues set and decks started for you → retry until right) → 3. **Full run** (setup check → your turn, optional "Do it with me" ghost via diagram.setGhost) → done. "Skip to the full run". Big 4-3-2-1-NOW countdown (optional click through the mixer's master), brighter pulse, arrows via diagram.setArrow. js/lessons/plan.js works it all out from the steps (timeline in main-deck beats, `before` goals per step, rewind points, demo scripts, ghost values; `demoBars` sets a by-deadline move's demo length). Options saved in djtrainer.lessonOptions.v1. Exiting a lesson stops its music. tests/lesson_flow_test.py 47 checks; all nine test files pass (384). Needs the FLX4 check.
- **Controller tour redone (Dec 20), needs the FLX4 check.** The Dec 18 version (a "try every control" checklist with 32 shared cards) was replaced after the owner said "that one sucks". Now: js/cards.js has a card for each of the 77 controls (title, what, why, tryIt, works; deck/channel cards written once with {deck}/{ch} filled in; each pad has its own card; 59 work in the trainer, 18 say they don't yet). Touching any control on the FLX4 or clicking it on the drawing shows its card (switch "Show a card when I touch a control" on the card; saved). js/tour.js: a "Controller tour" button (under the decks, and "New to the FLX4? Start with the controller tour" above them) walks through 13 steps in order: PLAY, CUE, SYNC, tempo, HI, MID, LOW, filter, faders, crossfader, hot cues, loops, Beat FX. Each step lights the control(s), shows the card, ticks off when touched on the FLX4 (either deck); Back/Next always work; the tour bar and card stick to the top of the screen while touring; progress saved (djtrainer.tour.v2); finishing offers Lesson 1. tests/tour_test.py: 29 checks pass.
- **Echo built (Dec 18), works on the FLX4:** js/audio/echo.js. BEAT ◀ ▶ = 1/4, 1/2, 3/4, 1, 2, 4 beats (starts at 1); LEVEL/DEPTH = echo volume and how long it repeats; ON/OFF stops new sound going in but lets echoes fade out; channel switch 1 / 2 / 1&2 (position order assumed from the drawing, unverified; starts on channel 1 until moved); FX SELECT says only Echo so far. Taken after the channel fader and crossfader, so "echo out" works. Built from 10 separate delayed copies, not a feedback loop: Chrome makes a feedback loop 128 samples (2.9 ms) late per repeat. Status line under the decks. tests/echo_test.py: 28 checks pass (echoes within 0.2 ms of the beat at every length and tempo).
- **Big finding (Dec 18): most beginners mix from Spotify inside rekordbox and have no music files.** Rekordbox plays Spotify through a special partnership; the trainer can't (Spotify's developer rules ban mixing, and its audio is locked against EQ and effects). Beginners won't buy tracks to try a free app. Plan changes: built-in practice tracks the app creates itself (stage 3), and "Coach over rekordbox" moves from optional to planned. See "Music sources" below.
- **Setup:** code is written in Claude Code on the Mac Studio (~/Desktop/dj-trainer); DJing and testing happen on the MacBook with the FLX4, from the Vercel link. Courses (AI Fluency, Claude 101) completed.

## What this is

A free web app that teaches beginner DJs how to perform transitions on their controller. It has two practice decks that play built-in practice tracks (or the user's own music files), shows both tracks with waveforms above a drawing of the controller, tells the user which control to touch and when, watches what they actually do, and grades the transition. An AI coach explains each step and gives feedback. A Playground mode suggests songs that mix well with a song you like and teaches you a transition between them.

Built by a DJ with a few months' experience who kept having to learn transitions from YouTube videos that never showed which buttons to press, or when. It's also a portfolio project for the Claude Corps fellowship application (deadline February 28, 2027).

## Who it's for

- Beginner DJs, mostly playing house music.
- First controller: Pioneer DDJ-FLX4, on a Mac. The owner normally DJs in rekordbox.
- Testers will be found through social media (TikTok, Instagram, r/Beatmatch, r/DJs).

## Why practice decks (decided Dec 13)

The owner found it hard to keep rekordbox and the trainer open together. Rekordbox has no official way to share what it's playing, so the trainer can't link to it. Options compared:

1. **Practice decks (chosen):** the trainer plays the music. One window, real waveforms, exact beat timing (so grading is accurate), teaching tricks rekordbox can't do, the strongest demo, and easy for testers. Costs: effects sound close to rekordbox's but not identical, more to build first, no headphone cueing at first.
2. **Coach over rekordbox:** real rekordbox sound, less to build, but timing is a guess (typed BPM, pressing PLAY on bar 1), no waveforms, harder for testers.
3. **Both:** too much to build and test before February.

Plan: build practice decks now. "Coach over rekordbox" was first an optional extra; after the Spotify finding (below) it's planned for mid-January.

## Music sources (decided Dec 18)

Testing showed that most beginners stream from Spotify inside rekordbox (supported since late 2025 for Spotify Premium users) and own no music files. The trainer can't play Spotify: Spotify's Developer Policy says "Do not permit any device or system to segue, mix, re-mix, or overlap any Spotify Content with any other audio content," and its audio is locked so apps can't apply EQ or effects. So the app supports three sources:

1. **Built-in practice tracks (the default):** full house tracks the app creates in code: kick, bass line, hi-hats, chords, with real house structure (16-bar intro, breakdown, drop, outro), at several tempos and keys. Original, so fully legal; the app knows every phrase exactly, so grading is perfect; anyone can start immediately. Designed to teach (for example, a clear bass line so cutting the LOW is obvious), not to sound like hit songs.
2. **Coach over rekordbox (for Spotify users):** the user mixes their own Spotify songs in rekordbox while a small always-on-top trainer window shows the countdown and next step, using a typed-BPM beat clock. Less exact timing.
3. **Your own music files:** for DJs who buy music. Read in the browser, never uploaded.

**Learning path for a typical beginner:** learn a transition on the built-in practice tracks with exact grading → then do it in rekordbox with your own Spotify songs, with the floating coach.

The app should explain on screen why Spotify songs can't be loaded, and point to the practice tracks and the coach mode.

## How it works (the plain-words version)

1. Every time you move a knob, fader or button on the FLX4, it sends a small message called MIDI to the computer.
2. Chrome can read those MIDI messages inside a web page (the Web MIDI API).
3. Chrome also has a built-in sound engine (the Web Audio API). The trainer uses it to play two songs, and the FLX4 controls them: PLAY, CUE, EQ, faders, effects.
4. The user's songs are read from their own computer inside the browser. They are never uploaded anywhere.
5. Because the trainer plays the music, it knows exactly where every beat and bar is. Each lesson is a timeline of steps ("on bar 17, swap the bass"), and the app compares the user's real moves to it.
6. The AI coach (Claude) turns the score into plain advice for the next attempt.
7. Close rekordbox while practicing, so both programs don't react to the controller at once.

## Design: what the user sees

- **Top:** two deck strips, one per deck, with track name, BPM, time, a scrolling waveform with beat and bar lines and 8/16-bar phrase markers, and an overview waveform of the whole track.
- **Below:** the controller drawing, laid out like the real FLX4, with coaching on top of it.
- **Controller tour (first thing a new user does):** touch any control on the FLX4, or click it on the drawing, and a short card explains what it does and why DJs use it, plus a "Try it" line. Lessons reuse these cards (an ⓘ on each step).
- **Two modes:**
  - **Learning mode:** the lessons.
  - **Playground mode:** pick a song you like, get suggested songs that mix well with it, get a suggested transition point and technique, and practice it. Free mixing also works.
- **How a lesson runs:** lesson card (what, why, what you need) → 1. watch it first (the app performs it with the music; the drawing moves like your hands should; captions, optional narration, pause, replay, half speed) → 2. step by step (watch one step, get ready, try just that step with the music rewound 4 to 8 bars, repeat until right) → 3. the full run (setup check, then start to finish, with optional "Do it with me" ghost; scored) → results (1 to 3 stars; 2 unlock the next lesson). "Skip to the full run" is always there. Lesson mode is a full-screen stage: the move highway on top (moves scroll to a hit line), the coach bottom left, the focus view (close-up of the needed controls plus a small map of the whole FLX4) bottom right; each move rated Perfect / Good / Late / Miss, with combos.
- **During "your turn":** bar and beat counter; the move's bar shaded on the waveform; a "Next" card with a beat countdown; knobs show a faint needle for the goal and a solid needle for the real position, turning green when they match; a step list that ticks off.
- **Three levels per lesson:** Guided → Hints only → Test (no help, graded). Passing Test is "proficient."
- **Sound:** spoken cues and a beat click are on/off settings. The on-screen countdown always shows.

## Technical choices

- A web app that runs in Chrome or Edge (Safari does not support Web MIDI).
- Keep the code simple and well commented. The owner is not a programmer and must be able to explain how each part works in an interview.
- Code lives on GitHub. The site is hosted for free on Vercel and redeploys automatically on every push.
- Saved progress is stored in the browser at first (no user accounts needed for version 1).
- The Claude API key must never be in the web page's code. AI calls go through a small server function on Vercel that holds the key. Set a monthly spending limit in the Anthropic Console.
- Do not copy Pioneer's logo, artwork or exact screen designs. The drawing is original, labeled "FLX4 layout," with the "not affiliated with Pioneer DJ" note. Give effects plain generic names (Echo, Delay, Reverb, Filter), not Pioneer's distinctive preset names.

## Legal guardrails (not legal advice; keep these as the app grows)

- Music files are loaded from the user's own computer and played in their browser only. **Never upload, store on a server, share or stream users' music.**
- The app doesn't include or download any copyrighted songs. Tests use generated sounds (for example a click track made in code). Any demo songs must be royalty-free with a license that allows it.
- The app doesn't help anyone rip music from YouTube, Spotify or anywhere else. Copy-protected files (for example from streaming services) won't play, and that's fine.
- The app never plays, streams or connects to Spotify audio (Spotify's Developer Policy bans mixing its content). Coach over rekordbox only watches the controller; rekordbox does the playing.
- Playground shows song names, BPM and key only (plus links back to GetSongBPM, as its rules require). Never links to ripped audio or downloads. YouTube clips only through YouTube's own embedded player (no downloading, no overlays); 1001Tracklists is only linked to, never fetched or scraped.
- **Don't download or scrape YouTube videos** (against YouTube's terms). A user can type in a timestamp they found themselves.
- Saying the app works with an FLX4 is fine as long as it doesn't look official or endorsed.
- Social media clips and the demo video: use music that's licensed for it (the platform's own sound library, royalty-free tracks, or original music).
- If the app ever collects user data on a server (accounts, emails), add a simple privacy note, and keep in mind some users may be under 18.

## Build order

### Milestone 1: Live controller mirror (done Dec 13)
- Web MIDI, learn mode, a live drawing laid out like the real FLX4, works alongside rekordbox.

### Milestone 2: Practice decks (in three stages)

**Stage 1 (done Dec 13, checked on the FLX4 Dec 18):**
- Load tracks: drag a file onto a deck or pick one, or load a generated practice beat. Read and decoded in the browser only.
- BPM and beat grid: detected automatically, with manual fixes and setting bar 1.
- Scrolling waveforms with beat, bar and 8/16-bar phrase lines, plus an overview.
- PLAY/PAUSE, CUE, tempo slider.
- Mixer: TRIM, 3-band EQ (−26 dB to +6 dB, matching the knob markings), CFX filter (left cuts highs, right cuts lows), channel faders, crossfader.

**Stage 2 (done Dec 18, checked on the FLX4 Dec 18):**
- 8 hot cues per deck (set and jump; SHIFT + pad deletes).
- Loop IN/OUT, 4-beat loop, CUE/LOOP CALL ◀ ▶ to halve or double a loop.
- Jog wheel: edge nudges the tempo while playing; top scrubs when paused. (Built Dec 18, changed the same day at the owner's request: touching the TOP is vinyl mode, scratching forwards and backwards with sound, using a reversed copy of the track because Chrome can't play backwards; the EDGE nudges while playing and scrubs while paused.)
- Built the FLX4 way: SHIFT + pad sends the pad's note one MIDI channel up, so the app recognises that while SHIFT is held. Hot cues, loops and CUE snap to the beat (quantize).
- SYNC: match the other deck's BPM and line up the beats, staying locked for 32+ bars.

**Stage 3 (done Dec 18, checked on the FLX4):**
- **Built-in practice tracks (built Dec 18, one per style of house after the owner found the first versions too similar; owner listening next):** upgrade the practice beat into full generated house tracks (kick, bass line, hi-hats, chords; intro, breakdown, drop, outro), at least 4 tracks across a few tempos (for example 122 to 128 BPM) and compatible keys, so two can be mixed together. Make them the default when a deck is empty, with a short note on why Spotify songs can't be loaded.
- Echo (built Dec 18), locked to the beat, using FX SELECT, BEAT ◀ ▶ (1/4 to 4 beats), LEVEL/DEPTH, ON/OFF and the channel switch.
- Choose where sound plays (laptop speakers, the FLX4's own output, headphones or another device), if not already done.
- Later: import the user's rekordbox library file (File → Export Collection in xml format; confirm on the owner's version) for BPM, beat grid and hot cues.

**Not in Milestone 2:** key lock (with SYNC, pitch shifts slightly, like rekordbox with Master Tempo off), headphone cueing, other effects.

**Done when:** the owner can load two house tracks, SYNC them, and do a bass swap with the FLX4, hearing it and seeing both waveforms, and timing stays locked for 32+ bars.

### Milestone 3: Controller tour and lessons (house music) (tour redone Dec 20; lesson engine, Lessons 1 and 3 built Dec 20)
- Each lesson is a data file listing its steps: which bar, which control, what to do, and how much timing slack is allowed.
- Lessons assume SYNC is on.
- **Order:** 0. Controller tour. 1. Prep your track with hot cues (bar 1, then phrase starts like bars 17 and 33). 2. Counting phrases (tap a pad when you hear a new section). 3. Bass swap. 4. EQ blend. 5. Filter fade. 6. Loop the outro. 7. Echo out.

### Milestone 4: Grading, progress and more effects
- Score timing, smoothness and completeness. Results screen: score, what went well, the one thing to fix.
- Guided → Hints only → Test levels; save attempts to show improvement; mark lessons "mastered" at a set score, or let the user mark themselves happy with it.
- More effects: Delay, Reverb, then Roll and Flanger/Phaser if time allows.

### Milestone 5: AI coach
- After each attempt, send the lesson and the score details (not audio) to Claude through the server function. Claude explains what to change next time, and users can ask questions.

### Milestone 6: Playground mode (started Dec 20; decisions made by the owner Dec 20)

**Decisions (Dec 20). Keep it very simple: three screens.**
1. **Search a song** (by name).
2. **5 songs that mix well with it**, with an energy filter: **keep / build / lower** energy. "Mix well" = BPM close (about 6%) and a compatible key on the Camelot wheel (same number, one step either side, or the A/B swap); the energy filter picks among them (e.g. build = a little faster or one step up the wheel).
3. **A transition plan card** for the pair: **when** (which bar / section to start the mix), **how** (the technique), **rekordbox steps** (what to press in rekordbox, in order), **YouTube clips of real DJs** doing transitions like it (embedded with YouTube's own player, optionally starting at a timestamp), and **links to 1001Tracklists** to find real sets that played the songs.
- **v1 gives rekordbox steps only: no coach mode yet** (no live checking, no lesson engine). The user mixes in rekordbox (Spotify works there) with the card beside them.
- **Look (Dec 20): the lesson stage's dark style; song cards with BPM/key badges; a Camelot wheel; search-as-you-type with typos (GetSongBPM only on Enter or a pause); Filters button (genre, artist, tempo range, key exact/close).**
- **Suggestions come from My songs (pasted by the user) and a built-in list of ~300 dance songs** (catalog.js, looked up on GetSongBPM in advance), not GetSongBPM's BPM/key lists (decided Dec 20: those lists are mostly old rock).
- **Part A (built Dec 20) has no AI.** Energy filter is worked out from BPM and key only (GetSongBPM's lists have no energy data): one point for faster than 2% or a step up the wheel, minus one for slower or a step down; above 0 = build up, below 0 = bring down, 0 = keep.
- **Technique rules (written Dec 20 for Part A):** tempos within 3% → **Bass swap** (16-bar blend, swap LOWs on the phrase); new song slower → **Echo out** (echo deck 1 out, start deck 2 on the "1", SYNC off); new song 3-6% faster → **Filter fade** (short blend, CFX filters). When to mix: the last 32 bars of song 1 (32 × 4 × 60 / BPM seconds before the end); the user types song 1's length from rekordbox for the exact time (GetSongBPM has no lengths).
- **YouTube in Part A:** nothing loads until "Show YouTube clips" (the terms and privacy links sit next to it, so pressing it is agreeing); hand-picked clips (clips.js) start at their timestamp; searched ones start at 0 with a "Start at" box. No key → a plain link to YouTube's search.
- The older plan below (your own library file, Claude picking the technique, opening the lesson engine) is for later versions.

**Playground data sources (checked Dec 20; details in PROGRESS.md):**
- **GetSongBPM** (song → BPM and key; songs at a BPM; songs in a key): free, needs an API key (sign up on getsongbpm.com/api). **Rule: a link back to getsongbpm.com is required wherever its data is shown, or the account is suspended without notice** (applies to private, educational and commercial use). API at https://api.getsong.co (api.getsongbpm.com forwards there): /search/, /tempo/ and /key/ exist (they ask for a key; made-up paths give 404); the key goes in an X-API-KEY header or api_key parameter. Their docs and terms pages refuse automated readers (403), so the rate limit, the tempo/key options and the field names are NOT yet confirmed: check them with the key. Keys are in "Open Key" notation (1d/1m...): Camelot = Open Key number + 7 (wrapping after 12), d → B, m → A.
- **YouTube Data API v3** (searching for DJ transition videos): free with a Google Cloud project + API key. Default quota 10,000 units a day, and search has its own bucket of **100 searches a day**; resets at midnight Pacific; more only by a quota extension request. Rules: show YouTube results unchanged and attributed; don't store API data more than 30 days; never download or cache videos; link to YouTube's Terms (https://www.youtube.com/t/terms) and state that using the feature means agreeing to them; have a privacy policy that links Google's (http://www.google.com/policies/privacy); never overlay or change the player; player at least 200×200 px; don't autoplay; don't share the key or put it in open-source code (so server function only, like the Claude key). **Embedding a video needs no key and no quota**: `https://www.youtube.com/embed/VIDEO_ID?start=SECONDS&end=SECONDS` starts (and stops) a mix at a timestamp (whole seconds; it jumps to the nearest keyframe, up to ~2 s early). Plan: hand-pick clips (video id + start time) where possible, and use search sparingly with results cached.
- **1001Tracklists:** no public API; no terms page found (only privacy and FAQ); its FAQ says it blocks data-centre IPs "to mitigate heavy scraping"; robots.txt doesn't block /search. **Never fetch or scrape it; only link.** Its search is a POST form (`/search/result.php`, field `main_search`, `search_selection` 2 = tracks, 1 = artists, 9 = tracklists), so a plain link can't pre-fill a search (a GET link shows "At least 2 characters are required"). v1: a link to a Google search limited to the site (`https://www.google.com/search?q=site:1001tracklists.com+"SONG"+"ARTIST"`), or a button that submits that form in the user's own browser (to test on the MacBook). Links to specific 1001Tracklists pages are fine when a person found them.

**Older plan (later versions):**
1. Pick a song you like, ideally from your rekordbox library file (read in the browser, never uploaded).
2. Suggested songs from your own library: BPM within about 6% and a compatible key on the Camelot wheel. Later, Claude can suggest new songs, with BPM and key checked against a music data service that allows it.
3. Suggested transition point from house structure (16 or 32-bar intros and outros), your hot cues and phrases. Or type a timestamp from a mix you liked.
4. Claude picks a technique that suits the two songs and explains why.
5. Opens the lesson engine with those songs and that bar.

### Milestone 4b: Coach over rekordbox (planned, mid-January)
For Spotify users. A small always-on-top Chrome window (test that Chrome's pop-out window works on the owner's MacBook first) that floats over rekordbox with the bar count, next step and countdown. The user types the BPM shown in rekordbox, and the clock starts at bar 1 when they press PLAY from a hot cue on the first beat. Reuses the lessons and controller tracking; grading is looser because timing is estimated. Rekordbox plays the music; the trainer only watches the controller.

## Schedule (target: submit by February 21, 2027, a week before the deadline)

| Dates | Goal |
|---|---|
| Dec 14 to 20 | ~~Practice decks stage 1~~ (done Dec 13). ~~Learn the 26 new controls~~ (done Dec 18). ~~Test stage 1 on the FLX4~~ (done Dec 18). ~~Build stage 2~~ (done and checked on the FLX4 Dec 18). Start a social account for the app. |
| Dec 21 to Jan 3 | Practice decks stage 3 (built-in practice tracks and Echo). Controller tour and Lessons 1 to 3. Rough drafts of both short answers. |
| Jan 4 to 17 | Grading and progress, remaining lessons, Delay and Reverb. Coach over rekordbox. |
| Jan 18 to 31 | AI coach. Post clips and find testers. Make the GitHub repo public. |
| Feb 1 to 14 | Playground (simple version first). Changes from tester feedback. Record a 1 to 2 minute demo video. |
| Feb 15 to 21 | Write and submit the application. |

If time runs short, Playground can ship as a simple first version and grow after the application.

## Keep notes for the application

Write these down in PROGRESS.md as we go:
- Problems hit and how they were solved with Claude. (First example: real-hardware testing caught the jog wheel being learned as a CUE button, which the pretend-controller test couldn't.)
- Kept a work email out of the public commit history before going public.
- Fixed the drawing to match the real controller so beginners can find each button.
- Made beat detection precise: bar 1 went from up to 85 ms off to within 1 ms.
- Design decisions made for real users: a controller tour; three help levels; switching to built-in practice decks after finding two windows too awkward, and comparing the options before deciding; staying legal by never uploading music or touching YouTube videos.
- Testing my own app, I realized most beginners mix from Spotify, which the app legally can't play, so I redesigned it around built-in practice tracks plus a coach mode that works alongside rekordbox.
- How many people tried it, and what they said.
- One change made because of tester feedback.

## Progress log: PROGRESS.md

All progress lives in **PROGRESS.md** (the only log). It's for the application, so it's kept off the live site by `.vercelignore`.

**At the end of every session, Claude must update PROGRESS.md:**
- Add a dated entry at the top of "Log", newest first (what was done, what went wrong and how it was fixed, what was learned, what's next). If an entry for the same day already exists, add to it instead of starting a second one.
- Update the "Application checklist", "Milestones" and "Numbers" tables to match.
- Add a row to "Problems solved with Claude" for each real problem, and to "Tester feedback" for any feedback.
- Facts only: from tests, git and the owner. Don't tick a box or change a number that hasn't actually happened.
