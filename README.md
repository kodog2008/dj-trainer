# DJ Trainer

A free web app that teaches beginner DJs transitions on their controller. See `CLAUDE.md` for the full plan (Claude Code reads it automatically).

**Current state:** Milestone 1 (live controller mirror) is done: 51 of 51 controls work on a real FLX4,
with rekordbox running and playing audio at the same time. The drawing was then redone to match a photo
of the real controller, adding 26 more controls (77 in all); those new ones still need trying on the real FLX4.

## Run it on your Mac

1. Open Terminal and go to this folder: `cd ~/Desktop/dj-trainer`
2. Start a tiny local web server: `python3 -m http.server 8000`
3. In **Chrome** (or Edge, not Safari), open <http://localhost:8000>
4. Click **Connect controller** and allow MIDI when Chrome asks.

Stop the server with `Ctrl+C` in Terminal.

Why a server and not just double-clicking `index.html`? Browsers won't load the app's
JavaScript files from a double-clicked file, and Web MIDI only runs on "secure" pages
(`localhost` counts as one).

## Milestone 1 check (with the real FLX4)

1. Plug in the FLX4. rekordbox can stay open; both can listen at once.
2. Set both decks' pads to **HOT CUE** mode. Don't hold **SHIFT** during setup.
3. Click **Learn all controls** and touch each control when the app asks.
   Already have a saved setup? Click **Learn these controls** in the orange notice instead: it only asks for
   controls your setup doesn't have yet. Some mixer knobs (like MASTER) send no MIDI: wait a few seconds or
   press **Sends nothing**, and they're shown as a label only.
   Made a mistake? Press **Back**, or later click that control on the drawing to learn it again.
4. Click **Export profile** to keep a backup copy of what it learned.
5. Touch every control. The checklist says "X of X working" when everything is seen
   (controls that send no MIDI are left out of the count).
   Watch the drawing: does each control light up and move the right way?

## How it works (one file at a time)

| File | What it does |
|---|---|
| `index.html` | The page: buttons, the drawing area, the checklist and the message log. |
| `css/style.css` | Colours and layout. Blue glow = just moved; orange = held down; dashed = not learned yet. |
| `js/main.js` | Connects the pieces. Every MIDI message goes through `onMidiMessage` here. |
| `js/midi.js` | Asks Chrome for MIDI access, finds the FLX4, and turns raw messages (three numbers) into readable ones. |
| `js/controls.js` | The list of the 77 controls and where each one is drawn, measured from a photo of the real FLX4. |
| `js/learn.js` | Setup mode: records which messages each control sends. |
| `js/profile.js` | Saves that record in the browser and lets you export it to, or import it from, a file. |
| `js/diagram.js` | Draws the controller (SVG shapes) and moves or lights the parts. |
| `tests/fake_controller_test.py` | Tests the app in a hidden Chrome with a pretend FLX4. |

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

## Run the test

```
pip3 install playwright && python3 -m playwright install chromium   # once
python3 -m http.server 8000 &                                          # app must be running
python3 tests/fake_controller_test.py
```
