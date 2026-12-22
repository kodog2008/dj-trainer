# DJ Trainer

A free web app that teaches beginner DJs transitions on their controller. See `CLAUDE.md` for the full plan (Claude Code reads it automatically).

**Current state:** Milestone 1 (live controller mirror) is done: 51 of 51 controls work on a real FLX4,
with rekordbox running and playing audio at the same time. The drawing was then redone to match a photo
of the real controller, adding 26 more controls (77 in all), all learned and working on the real FLX4 (Dec 18).

**Plan change (Dec 13):** the trainer now plays the music itself on two built-in **practice decks**,
instead of running next to rekordbox. Milestone 2 (practice decks v1) was built in three stages, all checked on the real FLX4:
1. **Done:** loading tracks, BPM and beat grid, waveforms, PLAY/PAUSE, CUE, tempo, the full mixer, sound output.
2. **Done:** hot cues, loops, jog wheel (with scratching), SYNC. Both stages checked on the real FLX4.
3. **Done:** built-in practice tracks (four styles of house) and the Echo effect (BEAT FX).

**Milestone 3 (started Dec 18):** the **controller tour** (redone Dec 20: a card for every control, and a
step-by-step tour of the main ones), the **lesson engine** and **all 7 lessons** (Dec 20): 1. Prep your
track with hot cues, 2. Counting phrases, 3. Bass swap, 4. EQ blend, 5. Filter fade, 6. Loop the outro,
7. Echo out. Every lesson runs in three parts: **1. Watch** (the app does it by itself, with the music, and
the drawing moves like your hands should), **2. Step by step** (watch one step, then try it until you get
it), **3. The full run** (scored, with "Do it with me" as optional help). Since a beginner found them hard to
follow, every lesson screen shows **one instruction at a time** in big plain words, with at most one big button.

**Music (Dec 18):** most beginners mix Spotify songs inside rekordbox, which this app can't play
(Spotify's rules ban mixing its songs). So the app makes its own **practice tracks**, and both decks
start with one. Your own music files work too, and they never leave your computer.

## Run it on your Mac

1. Open Terminal and go to this folder: `cd ~/Desktop/dj-trainer`
2. Start a tiny local web server: `python3 -m http.server 8000`
3. In **Chrome** (or Edge, not Safari), open <http://localhost:8000>
4. Click **Connect controller** and allow MIDI when Chrome asks.

Stop the server with `Ctrl+C` in Terminal.

Why a server and not just double-clicking `index.html`? Browsers won't load the app's
JavaScript files from a double-clicked file, and Web MIDI only runs on "secure" pages
(`localhost` counts as one).

## Getting around (redesigned Dec 20)

Every page has the same **top bar**: **DJ Trainer** (home), **Learn**, **Practice**, **Playground**,
**Controller tour**, then **Connect controller** and **⚙ Settings** on the right.

- **Home** (<https://dj-trainer-sigma.vercel.app>): four big choices: Learn, Practice, Playground, Controller tour.
- **Learn** (`#learn`): the lesson map. A lesson fills the whole screen; ✕ brings you back here.
- **Practice** (`#practice`): the two decks on top, the controller drawing below, and a side column with the
  echo status, the controller tour button and tips. A card about any control you touch appears in the side column.
- **Controller tour** (`#tour`): the practice screen with the tour running in the side column.
- **⚙ Settings** (`#settings`): the technical things: learning the controls, choosing the controller and where
  sound plays, export/import/reset of your setup, the checklist and the MIDI message log.
  Learning controls opens the practice screen, so you can see the drawing.

Every screen fits a MacBook screen (1280×800 and up) without scrolling. The browser's Back button works.
Screenshots: `screenshots/app-*.png`.

## Milestone 1 check (with the real FLX4)

1. Plug in the FLX4 and **close rekordbox** (the trainer plays the music itself now).
2. Set both decks' pads to **HOT CUE** mode. Don't hold **SHIFT** during setup.
3. Open **⚙ Settings**, click **Learn all controls** and touch each control when the app asks.
   Already have a saved setup? Click **Learn these controls** in the orange notice instead: it only asks for
   controls your setup doesn't have yet. Some mixer knobs (like MASTER) send no MIDI: wait a few seconds or
   press **Sends nothing**, and they're shown as a label only.
   Made a mistake? Press **Back**, or later click that control on the drawing to learn it again.
4. Click **Export profile** to keep a backup copy of what it learned.
5. Touch every control. The checklist (in **⚙ Settings**) says "X of X working" when everything is seen
   (controls that send no MIDI are left out of the count).
   Watch the drawing: does each control light up and move the right way?

## Practice decks check (stage 1, with the real FLX4)

1. Close rekordbox. Open the site in Chrome and connect the controller.
2. In **⚙ Settings**, under **Sound**, pick where to listen (for speakers plugged into the FLX4, choose the FLX4). Then open **Practice**.
3. Each deck starts with a practice track. To change it, pick one from the menu on the deck, or drag a music file onto the deck strip.
4. Check the BPM and the beat lines. If they're off: type the BPM, use ×2 / ÷2 or **Tap**,
   and use **Set bar 1** then click where bar 1 starts.
5. Try PLAY/PAUSE, CUE, the tempo slider, TRIM, the EQs, CFX, the channel faders and the crossfader.

## Practice tracks check (listen on the MacBook)

Four tracks, each a different style of house:

| Track | Style | BPM | Key | What to listen for |
|---|---|---|---|---|
| **Night Shift** (deck 1) | Deep house | 122 | 8A | soft kick, lazy swing, electric piano with long echoes, smooth sub bass, breathy flute in the drop |
| **Copper Lines** (deck 2) | Disco house | 124 | 9A | octave-jumping bass, pumping strings, funky muted guitar, tambourine, congas |
| **Low Tide** | Tech house | 126 | 7A | heavy kick, rolling bass between the kicks, one dark echoing stab, chopped "oh/ah" vocal sounds, shaker |
| **Open Window** | Piano house | 128 | 8B | 90s piano riff, organ bass, big clap, ride cymbal, piano melody in the drop |

Each track is: drums-only **Intro** → **Groove** (bass and chords) → **Breakdown** (no kick) → **Drop** → drums-only **Outro**.
The section names show on the overview and on the waveform where each one starts.

1. **Listen to each track from the start:** does each one sound like its style, and different from the others? Kick punchy, offbeat open hat, groovy bass?
   Anything harsh, too quiet, too loud, clicking or out of tune? Note the track, bar number and what you hear.
2. **Phrasing:** click the overview just before each section line. Does the change land right on the section line, and
   do you hear a crash every 16 bars?
3. **EQs:** in the Groove or Drop, turn each EQ fully down: **LOW** should take away the kick and bass,
   **MID** the chords and melody, **HI** the hats, claps and cymbals. Which ones don't feel clear enough?
4. **Mix two:** play Night Shift's outro and bring in Copper Lines' intro with SYNC. Swap the bass with the LOW knobs.

## The lesson screen (redesigned Dec 20, then made simpler the same day)

![Your turn in Lesson 4: one big instruction, the countdown on the highway, PLAY flashing](screenshots/lessons-5-yourturn-1440.png)

A lesson fills the whole screen, so only what you need shows (no MIDI log, checklist or deck details):

- **One instruction at a time:** the coach shows one big sentence ("Press BEAT SYNC on deck 2"), with a
  violet bar (green once everything is set), and at most one big button. **Get ready** shows only the *next*
  thing to set, and only that control flashes. The Start button appears only when everything is set. Longer
  texts are folded away: **How?**, **More about this lesson**, **Everything to set**, **How each step went**.
- **Top:** the lesson, a thin progress bar (**Watch → Step by step → Full run**), your combo, **Skip to the
  full run** and ✕ to leave. (The options are in ⚙ Settings → Lessons.)
- **The move highway** (the main thing to watch): one lane per deck with its waveform. The moves coming
  up are coloured blocks ("LOW ↓ Deck 1", "PLAY Deck 2"; blue for deck 1, pink for deck 2) scrolling
  towards the hit line in time with the music. Do the move when its block reaches the line. Fades are long
  blocks. The line flashes on every beat (brighter on the 1), and a big 4, 3, 2, 1, NOW counts you in.
- **The coach** (bottom left): the one instruction, and the button.
- **The focus view** (bottom right): a close-up of just the controls you need (for the swap: both LOW
  knobs and the channel faders), flashing, with an arrow and a goal needle. A small map of the whole FLX4
  in the corner shows where you are; the close-up glides from one part to the next.
- **Scoring (full run):** each move is rated **PERFECT / GOOD / LATE / MISS** as it happens, with a sound;
  moves in a row make a combo. A miss is done for you so the run carries on. At the end: 1 to 3 stars
  (90% of the points = 3, 60% = 2). **2 stars unlock the next lesson** on the **lesson map** (main page).

More screenshots: `screenshots/lessons-*.png` (lesson card, watch, get ready, your turn, Settings → Lessons, Record narration; 1440x900 and 1280x800).

## Settings → Lessons, and recording narration

- **Unlock all lessons (for testing):** opens every lesson without needing 2 stars on the one before.
- **Play the recorded narration** (on), **Click on the countdown**, **"Do it with me" ghost**, **Sounds for
  Perfect / Good / Late / Miss**.
- **🎙 Record narration:** pick a lesson. Each line (the lesson card, the start of the demo, each step, the
  end) shows the words on screen at that moment. Press **Record**, say it, press **Stop**; **Play** to listen,
  **Delete** to redo. Recordings stay in this browser, and the lessons play them straight away (with no
  recording a line is silent: there's no robot voice any more).
- **To let everyone hear them:** **Download all (.zip)** saves `narration.zip` (one file per line plus
  `manifest.json`). Unzip it into `audio/narration/` in the project and commit (or ask Claude to). A recording
  in your own browser wins over the project's copy, so you can re-record and compare.

## The new lessons (check with the real FLX4; Settings → Unlock all lessons to jump around)

1. **Lesson 2, Counting phrases:** press PLAY, then tap **SHIFT** on the "1" of bars 9, 17, 25 and 33 (where
   something new comes in). Is it clear when to tap?
2. **Lesson 4, EQ blend:** deck 2 starts on bar 89 with its fader up and all three EQ knobs down. Bring in its
   HI, then its MID slowly, swap the LOWs on deck 2's bar 17, fade deck 1 out.
3. **Lesson 5, Filter fade:** deck 2 starts with its FILTER turned right (thin). Fader up, open its filter
   slowly, then turn deck 1's filter slowly all the way right. Does it sound smooth?
4. **Lesson 6, Loop the outro:** start deck 2 on bar 97, fader up, then **4 BEAT/EXIT** on deck 1's bar 109:
   deck 1 repeats that bar. Swap the LOWs on deck 2's bar 17 and fade the loop out.
5. **Lesson 7, Echo out:** set the BEAT FX channel switch to 1 and LEVEL/DEPTH past halfway. Echo **ON/OFF**
   on bar 95, channel 1 fader down fast on bar 96, PLAY deck 2 on bar 97, then Echo off.

## How every lesson runs (check this with Lesson 1 or 3)

1. **Watch it first:** press the big button. The app does the whole lesson by itself with the music: on the
   drawing the pads light up, knobs turn and faders slide as your hands should, and a caption explains each
   move. Try **Pause**, **Replay** and **½ speed** (small buttons at the bottom). If you've recorded narration, it plays.
   Your FLX4 does nothing during the demo; afterwards the drawing goes back to where your real knobs are.
2. **Your turn: step by step.** Each step is shown on its own, then **Get ready** says the first thing to set
   (an arrow on the drawing shows which way to turn or slide), then the next. When everything is set it starts by itself,
   with the music rewound a few bars before the step. Get it wrong (or miss it) and it goes back to Get ready
   to try again; get it right and the next step's demo plays. **Watch this step again** and **Skip this step**
   are there too.
3. **The full run:** the whole thing, start to finish. Tick **Do it with me** to see a faint ghost of the demo
   on the drawing (Settings → Lessons). Tick **Click on the countdown** to hear the 4, 3, 2, 1, NOW.
4. **Skip to the full run** (top right) jumps straight to part 3.
5. Questions: can you tell what to do from the highway alone? Is the close-up the right size? Do the
   ratings feel fair (too strict, too easy)? Does everything fit on your MacBook screen?
6. Each lesson starts locked until the one before has 2 stars (or switch on Settings → Unlock all lessons).

## Lesson 1 check (with the real FLX4)

1. Under **Lessons**, press **1. Prep your track with hot cues**. Copper Lines loads on deck 1, and the
   lesson screen fills the window.
2. Press HOT CUE on deck 1 so the pads set hot cues. Watch it first, then do the steps (above).
3. In the full run: pad 1 flashes on the drawing and bar 1 is shaded purple on the waveform. Press pad 1.
4. Press PLAY: it plays from hot cue 1. Watch the big BAR · BEAT counter and the "Next: in X beats"
   countdown, and press pad 2 right on bar 17 (the bass and chords come in), then pad 3 on bar 33 (a crash).
5. Make a mistake on purpose (press a pad a beat early): does the message make sense? Delete it with SHIFT + pad.
6. At the end: is the summary useful? Is anything confusing or too wordy?

## Lesson 3 check (bass swap, with the real FLX4)

1. Press **3. Bass swap**. Night Shift loads on deck 1 (at bar 73) and Copper Lines on deck 2.
2. Setup check: press SYNC on deck 2, turn deck 2's LOW fully left, pull channel 2's fader down, and nudge
   the other knobs and faders it lists. On the drawing, a dashed needle shows where each should go, and the
   real needle turns green when it gets there.
3. (After watching it and the steps:) **Start**, then PLAY on deck 1. When the counter reaches deck 1's bar 81, press PLAY on deck 2.
4. Bring channel 2's fader up. On deck 2's bar 17 (the counter switches to deck 2), turn deck 1's LOW down
   and deck 2's LOW up together. Then fade deck 1 out over its last bars.
5. Does the swap sound clean? Were the countdown and the needles easy to follow?

## Controller tour check (with the real FLX4)

1. Touch any control on the FLX4: a card shows above the drawing with its name, what it does, why DJs use it,
   and one thing to try. Try a pad, a knob, the jog wheel and a Beat FX button. Is any card wrong, unclear or too long?
2. On the card, untick **Show a card when I touch a control**: touching no longer shows cards (clicking the
   drawing still does). Tick it again.
3. Press **New to the FLX4? Start with the controller tour** (above the decks) or **Controller tour** (under them).
   It goes through PLAY, CUE, SYNC, tempo, HI, MID, LOW, filter, faders, crossfader, hot cues, loops and Beat FX.
4. On each step, the control is lit on the drawing. Touch it on the FLX4: the step ticks off (green dot). Do the
   "Try it", then press **Next**. Skipping with Next, and going back with **Back**, also work.
5. At the end, **Start Lesson 1** opens the first lesson.

## Echo check (stage 3, with the real FLX4)

The line under the decks shows Echo's settings: "BEAT FX: ECHO · 1 beat (492 ms at 122.0 BPM) · channel 1 · level 50% · OFF".

1. **Channel switch first:** move the BEAT FX channel switch to each position. The line should say
   channel 1, channel 2 and channel 1&2 to match the switch. (The app only knows where the switch is once
   you've moved it, and starts on channel 1.) If they don't match, tell me what it says for each.
2. **ON/OFF:** play deck 1 and press ON/OFF: it lights up on the drawing, and you hear echoes on the beat.
3. **BEAT ◀ ▶:** try 1/2, 1 and 2 beats: the echoes should stay locked to the kick at every length.
4. **LEVEL/DEPTH:** turned up, the echoes get louder and keep going longer; fully down, no echoes.
5. **Echo out:** with Echo on (1 beat), pull deck 1's channel fader down on a "1": the track should
   fade away in echoes. Then press ON/OFF: the echoes already playing die out by themselves.
6. **Tempo:** move the tempo slider while echoing: the echoes follow the new tempo.
7. **FX SELECT:** the line says only Echo is available so far.

## Practice decks check (stage 2, with the real FLX4)

Put the pads in **HOT CUE** mode first (each deck has its own HOT CUE button). Load a track or practice beat on both decks.
If a pad shows "(not learned)" in the MIDI log, press **Relearn pads** and press HOT CUE on each deck before its pads.

1. **Hot cues:** press an empty pad: a green numbered flag appears on the waveform and the pad
   lights on the drawing. While playing, press it again: the track jumps there and stays on the beat.
   While paused, hold it: it plays while held and jumps back when you let go (PLAY while holding
   keeps it playing).
2. **Delete a hot cue:** hold **SHIFT** and press the pad. The flag disappears.
   (The FLX4 sends a different message for SHIFT + pad. If nothing happens, send a screenshot of the MIDI log.)
3. **4 BEAT/EXIT:** while playing, press it: a 4-beat loop (shaded yellow, "LOOP 4" badge). Press again to leave it.
4. **◀ ▶ (CUE/LOOP CALL):** during a loop, ◀ halves it and ▶ doubles it. Listen for a clean, gapless loop.
5. **IN / OUT:** press IN, wait a bar or two, press OUT: it loops between them, both on the beat.
6. **Jog wheel, paused:** turning it moves through the track. Check one full turn feels about right.
7. **Scratching (vinyl mode):** while playing, put your hand on the TOP of the jog: the track stops.
   Turn it back and forth: you hear it go backwards and forwards. Let go: it plays on.
8. **Jog wheel, playing:** turning the edge speeds the track up or slows it down a little, then it
   goes back to normal when you stop. Check the nudge isn't too strong or too weak.
9. **SYNC:** play both decks, then press SYNC on deck 2: its BPM jumps to deck 1's, the beats line
   up (listen: the kicks should hit together), SYNC lights, and it stays together for at least 32 bars.
   Move deck 1's tempo slider: deck 2 follows. Move deck 2's own slider: SYNC turns off.

## Playground check (Part A)

Open the live site and press **Playground** (top bar, or the home screen), or go to
**https://dj-trainer-sigma.vercel.app/playground.html**. No controller needed.

1. **What song are you playing?** Start typing: songs appear instantly, typos are fine (try *feel so cloes*).
   Press **Enter** to also search GetSongBPM (add the artist after a dash if the right one isn't listed,
   e.g. *Feel So Close - Calvin Harris*). Pick a song with a click, or the arrow keys and Enter.
   BPM and key are approximate (from GetSongBPM).
2. **Next song:** up to 5 songs that mix well, each with a one-line reason. Try **Keep the energy**,
   **Build it up** and **Bring it down**. They come from **My songs** first ("One of your songs"), then a
   built-in list of about 300 well-known dance songs. The **Camelot wheel** on the left shows your song's key
   and lights the keys that mix with it; point at a song to see its key on the wheel. **Filters** (top right):
   genre, artist, tempo range, and "same key only".
   - Covers come from Apple Music (each one has a "Listen on Apple Music" badge: Apple's rule). Songs Apple
     doesn't have keep a cover made from the artist's initials.
   - **My songs** (bottom of the first screen): paste your songs, one per line (*Calvin Harris - Feel So Close*),
     and press **Add my songs**. For songs GetSongBPM doesn't know (most newer tech house), add rekordbox's BPM
     and key at the end: *Prospa - Prayer 125 8A*.
3. **The plan:** the two songs, the technique in one line, and two big buttons.
   - **▶ Learn this transition** opens it as a lesson (watch → step by step → full run) on practice tracks made at
     your two songs' tempos and keys. **Have both songs as files? Learn it on them** runs it on your own two
     files instead (they stay on your computer).
   - **Watch real DJs:** press **Show 2 clips**: each starts at the move. **Search YouTube for these two songs**
     and the **1001Tracklists** buttons find real mixes.
4. **Do it in rekordbox** (also at the end of the lesson):
   - Set **hot cue A** on song 1 where the screen says (40 bars before the end) and on song 2's first beat.
   - Check song 1's BPM (as rekordbox shows it) and its length.
   - **Open the coach**: **first check that the little window stays on top when you click into rekordbox**
     (Chrome's "picture-in-picture" window). If it doesn't, tell Claude.
   - Set the starting position (the coach ticks it off), start deck 1 from hot cue A, and follow the coach:
     it counts each move in (4, 3, 2, 1, NOW) and rates it from your FLX4. Rekordbox plays the music.
5. Questions: are the suggested songs any use? Do the clips start at the right moment (the filter fade ones
   especially)? Does the coach's count stay in time with rekordbox?

To change the clips, edit `js/playground/clips.js` (video id + start second). The built-in list's covers are
looked up by `node tools/build_covers.mjs` (about 16 minutes; run it after changing the song list).

## Song lookup test (Playground step 1, hidden page)

A hidden page (not linked from the app) for checking GetSongBPM before Playground is built:
**https://dj-trainer-sigma.vercel.app/lab/songbpm.html**. Type a song and press **Look up** to see its BPM,
key and Camelot key. **Songs at this BPM** and **Songs in A minor** check whether GetSongBPM can list songs
that mix well. "What GetSongBPM actually sent" shows the raw answer.

It needs a GetSongBPM key first (until then it says "No GetSongBPM key yet"):
1. Sign up at https://getsongbpm.com/api (free). Their rule: the site must link back to getsongbpm.com
   (the main page's footer has "Song data from GetSongBPM.com"). Give the main page,
   https://dj-trainer-sigma.vercel.app, as the backlink address (the hidden test page was rejected).
2. In Vercel: the dj-trainer project → **Settings → Environment Variables** → add
   `GETSONGBPM_API_KEY` = your key (Production), then **Deployments → Redeploy** the latest one.
3. Open the page and look up a song (e.g. "Delilah"). Never put the key in the code or a commit.

## How it works (one file at a time)

| File | What it does |
|---|---|
| `index.html` | The main page: the top bar and four views (home, learn, practice, settings), plus the lesson stage. Each part says which views it shows in (`data-views`). |
| `js/nav.js` | Getting around: switches the views from the address (`#learn`, `#practice`, `#settings`, `#tour`), lights up the top bar, makes the Back button work, and opens the practice screen when the tour or learning starts. Changes nothing about how a feature works. |
| `css/style.css` | One look for the whole app (the colours at the top are shared by every page), the top bar, the views, and the controller drawing. Blue glow = just moved; orange = held down; dashed = not learned yet. |
| `js/main.js` | Connects the pieces. Every MIDI message goes through `onMidiMessage` here. |
| `js/midi.js` | Asks Chrome for MIDI access, finds the FLX4, and turns raw messages (three numbers) into readable ones. |
| `js/controls.js` | The list of the 77 controls and where each one is drawn, measured from a photo of the real FLX4. |
| `js/learn.js` | Setup mode: records which messages each control sends. |
| `js/profile.js` | Saves that record in the browser and lets you export it to, or import it from, a file. |
| `js/diagram.js` | Draws the controller (SVG shapes) and moves or lights the parts. |
| `js/actions.js` | What each FLX4 control *does* to the practice decks ("PLAY pressed → play deck 1"). |
| `js/audio/engine.js` | The sound engine: the browser's AudioContext with two decks plugged into the mixer. Loads files (on your computer only) and picks the sound output. |
| `js/audio/deck.js` | One practice deck: plays a track faster or slower, PLAY/PAUSE, CUE (the CDJ way), the beat grid (BPM + bar 1), hot cues, loops, the jog wheel and SYNC. |
| `js/audio/mixer.js` | The mixer: TRIM → HI/MID/LOW EQ (−26 to +6 dB) → CFX filter → channel fader → crossfader → master. |
| `js/audio/analyze.js` | Works out the waveform, the BPM and where the beats are, from the sound itself. |
| `js/audio/housetracks.js` | Makes the four built-in practice tracks in code, one per style of house (deep, disco, tech, piano), each with its own sounds, patterns and swing; real structure (intro, groove, breakdown, drop, outro), each part kept in one EQ band. No samples, no downloads. |
| `js/lessons/lesson1.js` | Lesson 1 as data: what, why, what you need, the practice track, the setup check, and the steps (hot cue 1 on bar 1, play from it, hot cues 2 and 3 on bars 17 and 33). |
| `js/lessons/lesson2.js` | Lesson 2 (counting phrases) as data: tap SHIFT on the "1" of bars 9, 17, 25 and 33 of Copper Lines. |
| `js/lessons/lesson4.js` | Lesson 4 (EQ blend): deck 2 in with all EQ down, then its HI, its MID, the bass swap and deck 1's fade. |
| `js/lessons/lesson5.js` | Lesson 5 (filter fade): deck 2 starts thin (FILTER right), opens up; deck 1's filter turns right until it's gone. |
| `js/lessons/lesson6.js` | Lesson 6 (loop the outro): a 4 BEAT loop on deck 1's bar 109 keeps it going for the swap on deck 2's bar 17. |
| `js/lessons/lesson7.js` | Lesson 7 (echo out): Echo on (1 beat, channel 1), fader cut, deck 2 in on the next phrase, Echo off. |
| `js/lessons/narration.js` | The owner's recorded voice: the lines of each lesson, keeping recordings in the browser (IndexedDB), playing them (this browser's first, then `audio/narration/`), recording from the microphone, and "Download all" as a .zip. |
| `js/lessons/recorder.js` | Settings → Record narration: the list of lines with Record / Play / Delete, and Download all. |
| `audio/narration/` | Recorded narration for everyone: one file per line and `manifest.json` (empty until recordings are added). |
| `js/lessons/lesson3.js` | Lesson 3 (bass swap) as data: two practice tracks, the setup check (SYNC, deck 2's LOW down...), and the steps with their bars and timing slack. |
| `js/lessons/runner.js` | The lesson engine every lesson uses: lesson card, then 1. watch it first, 2. step by step (watch a step, get ready, try it until right), 3. the full run (setup check, your turn, "Do it with me"), and the stars. It runs the full-screen lesson stage (highway, coach, focus view), rates each move, keeps the combo, saves the best stars and unlocks the next lesson on the lesson map. Each kind of step (set a hot cue, start on a phrase, move knobs to a goal...) knows how to check itself. |
| `js/lessons/plan.js` | Works out a lesson's timeline from its steps: when each move happens (on which deck's beat), where every knob should be before each step, where to rewind the music to practise one step, and the demo's script. So every lesson gets a demo, step-by-step practice and "Do it with me" without writing them by hand. |
| `js/lessons/highway.js` | The move highway: draws each deck's lane, its waveform and bar numbers, the move blocks and the flashing hit line on a canvas, many times a second. Time is counted in the main deck's beats, so deck 2's moves sit where they'll be heard. |
| `js/lessons/focus.js` | The focus view: zooms the controller drawing (by changing its SVG viewBox) onto the controls needed now, glides between them, and draws the small map. |
| `js/lessons/score.js` | Scoring: PERFECT / GOOD / LATE / MISS from how many beats off a move was, the stars (1 to 3), unlocking at 2 stars, and the short rating sounds (made in code). |
| `js/lessons/demo.js` | Plays a demo script: presses buttons, slides faders and turns knobs on the practice decks and the drawing at the right beats, shows the captions and plays their recorded lines; pause, resume and half speed. |
| `js/lessons/index.js` | The list of lessons (all 7). |
| `js/cards.js` | A card for each of the 77 controls: what it does, why DJs use it, and one thing to try. Deck 1 and deck 2 share wording, with the deck number filled in. |
| `js/tour.js` | Shows a control's card when you touch or click it, and runs the step-by-step tour (13 steps, PLAY to Beat FX), ticking each step off when you touch that control on the FLX4. |
| `js/audio/echo.js` | Beat FX: Echo, locked to the beat. BEAT ◀ ▶ sets 1/4 to 4 beats, LEVEL/DEPTH the volume and length, the channel switch which deck is echoed. |
| `js/audio/testbeats.js` | Makes simple practice beats and click tracks in code, so no copyrighted music is ever needed. |
| `js/ui/deckstrip.js` | The deck strips: scrolling waveform with beat, bar and phrase lines, the whole-track overview, and the BPM tools. |
| `tests/fake_controller_test.py` | Tests the controller drawing and Learn mode in a hidden Chrome with a pretend FLX4. |
| `tests/practice_decks_test.py` | Tests the practice decks: BPM detection, loading files, the FLX4 controls, and the mixer's actual sound. |
| `tests/practice_decks_stage2_test.py` | Tests hot cues, loops, the jog wheel and SYNC, including 32+ bars of SYNC rendered offline. |
| `tests/lesson1_test.py` | Tests the lesson engine with Lesson 1 and a pretend FLX4, making beginner mistakes (a beat early, a bar late, the wrong pad). |
| `tests/lesson3_test.py` | Tests Lesson 3 (bass swap): the setup check and needles, a late start on deck 2, the swap on deck 2's bar 17, smooth and sudden fades. |
| `tests/lessons_new_test.py` | Tests Lessons 2, 4, 5, 6 and 7 start to finish (3 stars when every move is on time; the loop, filters and Echo really work), Unlock all lessons, and narration (record with a fake microphone, hear it in the demo, voice off, the .zip, no robot voice). |
| `tests/lesson_flow_test.py` | Tests the three parts every lesson has: the demo (captions, pause, half speed, replay, knobs put back after), step by step (rewinding, retrying a miss, skipping), Do it with me, arrows, the countdown and its click. |
| `playground.html`, `css/playground.css` | The Playground page: search a song → songs that mix well → the transition plan card. |
| `js/playground/match.js` | The Playground's rules: the Camelot key wheel, which songs mix well (BPM within 6%, matching key), energy, the one-line reasons and the technique. |
| `js/playground/app.js` | The Playground's four screens: search, songs that mix well, the plan (Learn this transition, clips, real mixes) and Do it in rekordbox. |
| `js/playground/art.js`, `js/playground/covers.js` | Album covers from Apple's iTunes Search (small, with the Apple Music badge; looked up at most every 3 seconds, remembered in your browser), and the built-in list's covers made in advance. |
| `tools/build_covers.mjs` | Looks up a cover for every built-in song and writes covers.js (about 16 minutes). Kept off the website. |
| `js/lessons/mix.js` | Turns a Playground pair into a lesson: the lesson for the technique (3, 5 or 7) with practice tracks re-made at the songs' tempos and keys, or on your own two files. |
| `js/playground/coach.js`, `js/playground/coachwin.js` | The coach over rekordbox: its beat clock, the moves for each technique and how they're rated; and the small always-on-top window that shows them, listening to the FLX4. |
| `tests/playground_learn_test.py` | Tests covers (made-up Apple answers), the lesson from the Playground start to finish, the own-files version, the rekordbox screen and the coach window. |
| `js/playground/catalog.js` | The built-in song list: about 300 well-known dance songs with BPM and key from GetSongBPM (made by `tools/build_catalog.mjs`; don't edit by hand). |
| `js/playground/fuzzy.js` | The search-as-you-type: finds songs from the built-in list and My songs on every key press, allowing typos (it counts the letters that are wrong, missing or swapped). No internet needed. |
| `js/playground/wheel.js` | Draws the Camelot wheel (24 keys, your key in the middle, the keys that mix lit up) and gives each key its colour. |
| `js/playground/lookup.js` | Turns a song name into one GetSongBPM song: reads "Artist - Title" lines (or a rekordbox paste), picks the original version, fixes half/double BPMs, and uses a BPM and key you typed instead of looking it up. |
| `tools/songlist.txt`, `tools/build_catalog.mjs` | The built-in list's song names and genres ("Artist - Title | Genre"), and the script that looks them up and writes catalog.js. Add songs to the list, then run `node tools/build_catalog.mjs` (a few minutes). Kept off the website. |
| `js/playground/clips.js` | Hand-picked YouTube clips, 2 per technique, each starting at the move. |
| `privacy.html` | Privacy and terms: what stays on your computer, what the Playground sends, Apple's covers, YouTube's and Google's terms. |
| `tests/playground_test.py` | Tests the Playground: the key wheel and rules, the screens with made-up GetSongBPM answers, the plan's buttons and links, YouTube's display rules, 1001Tracklists and the backlink. |
| `api/songbpm.js` | A server function on Vercel (not in the page): adds the secret GetSongBPM key and asks GetSongBPM for a song's BPM and key (or songs at a BPM, or in a key). The key never reaches the browser. |
| `lab/songbpm.html`, `lab/songbpm.js` | The hidden song lookup test page, and its helpers: turning GetSongBPM's answer into a table and its "Open Key" into Camelot (1m = 8A). |
| `tests/songbpm_test.py` | Tests the song lookup page with made-up answers, and the server function in Node with a pretend GetSongBPM: the key stays in a header, never in the page or an address; bad requests refused; errors not cached. |
| `tests/lesson_stage_test.py` | Tests the lesson screen: it fits on 13", 14" and 15" MacBook screens; the highway's blocks (labels, lanes, beats, long fades); the focus view's close-ups and map; ratings, a miss done for you, combos and stars. |
| `tests/lesson_helpers.py` | Shared set-up for the lesson tests: a pretend FLX4 with every control learned. |
| `tests/tour_test.py` | Tests the cards (all 77, deck 2's say deck 2) and the tour: the order, ticking off, wrong control, skip, Back, saved progress, and that PLAY still plays. |
| `tests/echo_test.py` | Tests Echo: echoes rendered offline land exactly on the beat at every length and tempo; LEVEL, channel switch, OFF and "echo out"; and the FLX4's BEAT FX controls. |
| `tests/practice_tracks_test.py` | Tests the practice tracks: BPM, key, style (and that the four really differ), length, sections on 8-bar phrases, drums-only intro and outro, no kick in the breakdown, and each EQ knob removing its part. |

### The key idea: a MIDI message is three numbers

For example, `[144, 11, 127]` means:
- **144**: "a button was pressed, on channel 1". The type of message and the channel are packed into one number.
- **11**: which button. Every control has its own number.
- **127**: the value. For a button, 127 = pressed and 0 = released. For a knob or fader, it's the position from 0 to 127.

The app names each control by "type + channel + number", for example `note:1:11`. Learn mode
just watches which names each control sends and remembers them.

### Things that surprised us
- **Faders and knobs can send two messages.** For extra precision, the FLX4 can send a
  coarse position on number N and a fine adjustment on N + 32. The app keeps both
  in the profile but uses only the coarse one to draw the control.
- **The jog wheel doesn't send a position.** It sends *how far it just moved*: 64 means
  still, above 64 means clockwise, below 64 means backwards. So the drawing adds up the moves.
- **The pads send different messages in each pad mode.** That's why setup asks for HOT CUE mode.
- **Some controls send nothing.** Knobs like MASTER LEVEL and the headphone knobs change the sound inside the
  controller itself, so the computer never hears about them. The app shows those as labels only.
- **The jog wheel's top and edge are different controls in MIDI.** Turning the edge sent
  `CC 33 ch 2` with values 63/65, and at first Learn stopped listening before the edge was turned,
  so those messages got learned as the *next* control (Deck 2 Cue). Now the jog is learned in two
  steps (top, then edge), and buttons refuse in-between values: a button only ever sends 127 or 0.

### How the practice decks work
- **Playing a track:** the file is decoded into raw sound inside the browser. A Web Audio "source"
  plays it; making it faster also makes it higher, like a record (key lock comes later).
- **Knowing where the track is:** the deck notes "at this moment the track was here, moving at this
  speed" and works the position out from the clock. Every tempo change notes a new moment.
- **Finding the BPM:** cut the sound into 5 ms slices, mark every sudden jump in loudness (a drum hit),
  find the gap that repeats most, then fine-tune until the hits line up with an even grid.
- **Quantize:** hot cues, loops and CUE snap to the nearest beat, like rekordbox with QUANTIZE on.
  A hot cue pressed while playing keeps the same place in the beat, so the music never stumbles.
- **Loops without gaps:** the Web Audio source has a built-in loop that repeats the exact same
  samples. The deck only has to keep its idea of "where am I" in step: past OUT, it's back after IN.
- **The jog wheel:** paused, each tick moves 2.5 ms (a full turn is about 1.8 s, like a record).
  Touching the TOP grabs the track like vinyl: it follows your hand, forwards or backwards. Chrome
  can't play sound backwards, so the first scratch makes a reversed copy of the track, and going
  backwards plays that copy from the matching spot. Playing, the EDGE bends the speed while it turns (the faster you turn, the bigger the nudge, up to 15%).
- **SYNC:** sets this deck's tempo so its BPM equals the other deck's, then restarts it a fraction of a
  beat earlier or later so the beats line up. Both decks are worked out for the same moment 10 ms
  ahead, and the sound is scheduled for exactly then, so the beats land together to within a sample.
  Both decks run on the same audio clock, so once matched they can't drift apart.
- **SHIFT + pad:** SHIFT makes the FLX4's pads send the same note one MIDI channel up. Learn doesn't
  record those, so while SHIFT is held the app recognises that pattern.
- **Practice tracks:** a track is a list of sections, each saying which layers play (kick, clap, hats,
  bass, chords...). Each layer has a 16-step pattern per bar, like a drum machine. Every sound is made
  once from sine waves, saw waves and noise, run through filters, then copied wherever the pattern
  says, so a whole track takes about a second. Each style has its own "kit": the electric piano uses
  FM (one sine wave wobbling another), the guitar is a plucked-string trick (noise fed round a short
  loop), and the vocal sounds are a buzzy tone shaped like a mouth saying "ah" or "oh". Because the app places every beat itself, the beat grid
  is exact (bar 1 at 0.1 s) with no detection needed. Bass and chords "duck" on every kick (sidechain),
  which gives house its pumping feel. Bass is kept below ~300 Hz (LOW), chords and melody between
  ~450 Hz and ~3 kHz (MID), hats, claps and cymbals above ~1.5 kHz (HI).
- **Echo:** the sound is copied 10 times, and copy k comes out k echo-lengths later, each quieter
  than the one before (a DelayNode plays sound a set time later). Echo length = beats × the length of
  one beat at the deck's current speed, so it follows the tempo slider and SYNC. Most echo effects
  feed their output back in instead, but in Chrome that loop makes every repeat 2.9 ms late, so the
  echoes drift off the beat; separate copies land exactly on it. The echo takes its sound after the
  channel fader, so pulling the fader down leaves the echoes ringing: the "echo out".
- **Lessons:** each lesson is a data file: a list of steps, each saying what to do, which control, on
  which deck's bar, and how many beats off still counts. Many times a second the lesson engine looks at the
  decks (playing? which beat?) and the mixer (where is each knob?) and checks the current step. Because the
  practice tracks know exactly where every bar is, "deck 2's bar 17" is exact. To check deck 2 started
  on a phrase, it compares the two decks' beat counts: started on deck 1's bar 81, deck 1 is exactly 320
  beats (80 bars) ahead.
- **Demos and step-by-step:** the app works out the demo from the same steps (plan.js): "move the fader up by
  bar 17" becomes "slide it up over 4 bars, starting just after deck 2 comes in". The demo uses the same
  code path as the FLX4 (a pretend "press" or "move"), so the sound and the drawing do exactly what your
  hands would. Half speed slows the decks down (not the tempo, so SYNC isn't affected). To practise one step,
  it sets up everything the earlier steps would have done (hot cues, which decks are playing and how far
  apart) and rewinds the music 4 bars before the step.
- **Faders in high detail:** the FLX4 sends each fader position as a coarse and a fine number.
  Together they give about 16,000 steps, so the tempo slider can move by hundredths of a BPM.

## Run the tests

```
pip3 install playwright && python3 -m playwright install chromium   # once
python3 -m http.server 8000 &                                          # app must be running
python3 tests/fake_controller_test.py
python3 tests/practice_decks_test.py
python3 tests/practice_decks_stage2_test.py
python3 tests/practice_tracks_test.py
python3 tests/echo_test.py
python3 tests/tour_test.py
python3 tests/lesson1_test.py
python3 tests/lesson3_test.py
python3 tests/lesson_flow_test.py
python3 tests/lesson_stage_test.py
python3 tests/lessons_new_test.py
python3 tests/songbpm_test.py
python3 tests/playground_test.py
python3 tests/playground_learn_test.py
python3 tests/nav_test.py
```
