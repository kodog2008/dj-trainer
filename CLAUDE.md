# DJ Trainer: Project Plan

This file (CLAUDE.md) describes the project for Claude Code, which reads it automatically at the start of every session. Keep it in the top folder of the project. Update it when decisions change.

## What this is

A free web app that teaches beginner DJs how to perform transitions on their controller. It shows the controller on screen, lights up which control to touch and when, watches what the user actually does, and grades the transition. An AI coach explains each step and gives feedback after every attempt.

Built by a DJ with a few months' experience who kept having to learn transitions from YouTube videos that never showed which buttons to press, or when. It's also a portfolio project for the Claude Corps fellowship application (deadline February 28, 2027).

## Who it's for

- Beginner DJs, mostly playing house music.
- First controller: Pioneer DDJ-FLX4, on a Mac, with rekordbox.
- Testers will be found through social media (TikTok, Instagram, r/Beatmatch, r/DJs).

## How it works (the plain-words version)

1. Every time you move a knob, fader or button on the FLX4, it sends a small message called MIDI to the computer.
2. Chrome can read those MIDI messages inside a web page (this is called the Web MIDI API).
3. On a Mac, rekordbox and the web page can both listen to the controller at once. The user mixes in rekordbox as normal, with real audio, while the app watches.
4. Each lesson is a timeline of steps ("on bar 17, start cutting the bass on deck 1"). The app compares the user's real moves to that timeline and scores them.
5. The AI coach (Claude) turns the score into plain advice for the next attempt.

## Technical choices

- A web app that runs in Chrome or Edge (Safari does not support Web MIDI).
- Keep the code simple and well commented. The owner is not a programmer and must be able to explain how each part works in an interview.
- Code lives on GitHub. The site is hosted for free on Vercel.
- Saved progress is stored in the browser at first (no user accounts needed for version 1).
- The Claude API key must never be in the web page's code. AI calls go through a small server function on Vercel that holds the key. Set a monthly spending limit in the Anthropic Console.
- Do not include or download any copyrighted audio. Do not copy Pioneer's logo or artwork. Draw the controller as a simple, original diagram labeled "FLX4 layout."

## Build order

### Milestone 1: Live controller mirror
- Ask the browser for MIDI access and find the FLX4.
- **Setup mode ("Learn"):** the app asks the user to touch each control once, and records which MIDI message each control sends. Save this as a controller profile. This avoids relying on a spec sheet and makes adding other controllers easy later.
- A simple on-screen diagram of the FLX4 that lights up and moves live as the user plays.
- Controls to include: per deck: play/pause, cue, beat sync, tempo slider, jog wheel, the 8 performance pads, loop in/out, 4-beat loop. Mixer: trim, high/mid/low EQ, the CFX (filter) knob, channel faders, crossfader, headphone cue buttons. Beat FX: on/off, level/depth, beat select.
- Done when: every control in the list lights up correctly on the owner's FLX4.

### Milestone 2: Lessons (house music)
Each lesson has a short explanation, then a step-by-step "press this now" guide tied to bars and beats.
1. Counting phrases: start the incoming track on the "1" of a 16 or 32-bar phrase.
2. Bass swap: cut the low EQ on the incoming track, then swap lows on the phrase change.
3. EQ blend: a long blend using high and mid EQs.
4. Filter fade: bring a track in or out with the CFX knob.
5. Loop the outro: loop the last bars to buy more time.
6. Echo out: a quick exit using Beat FX echo when two tracks don't fit.

**Timing:** rekordbox doesn't send its beat position to other apps through the controller, so the app sets its own beat clock. The user enters the track BPM (most house is 120 to 128) and the clock starts when they press play on the incoming deck. Test early whether this is accurate enough. If not, explore a "tap the beat" button.

### Milestone 3: Grading and progress
- Score each attempt on: timing (did each move land on the right bar), smoothness (did faders and EQs move gradually or jump), and completeness (were any steps skipped).
- Show a simple results screen: score, what went well, the one thing to fix.
- Save each attempt so users can see their improvement over time.
- Mark a lesson as "mastered" at a set score, or let the user mark themselves happy with it.

### Milestone 4: AI coach
- After each attempt, send the lesson and the score details (not audio) to Claude through the server function.
- Claude explains, in friendly plain language, what to change next time.
- Users can ask the coach questions about the lesson.

### Milestone 5: Song-based transitions
- The user enters two songs they want to mix (title, BPM, key, or looks them up with a music data service that allows it).
- The AI suggests which technique fits those two tracks and why, then opens that lesson with notes for those songs.

## Schedule (target: submit by February 21, 2027, a week before the deadline)

| Dates | Goal |
|---|---|
| Dec 14 to 20 | Finish the AI Fluency and Claude 101 courses. Create GitHub and Vercel accounts. Milestone 1. |
| Dec 21 to Jan 3 | Milestone 2, first three lessons. |
| Jan 4 to 17 | Milestone 3. Put the site online. Remaining lessons. |
| Jan 18 to 31 | Milestone 4. Start posting clips and finding testers. |
| Feb 1 to 14 | Milestone 5. Make changes based on tester feedback. Record a 1 to 2 minute demo video. |
| Feb 15 to 21 | Write and submit the application. |

## Keep notes for the application

Write down as we go:
- Problems hit and how they were solved with Claude.
- How many people tried it, and what they said.
- One change made because of tester feedback.

## Progress log

- **2026-12-13: Milestone 1 built.** Plain HTML, CSS and JavaScript with no framework and no build step, so every file is easy to explain (see README.md, "How it works"). Learn mode records *every* new message a control sends within a short window (0.7 s for buttons, 1.2 s for knobs and faders, 3 s for the jog wheel), which handles button press and release, 14-bit faders, and the jog wheel's top and edge. Messages that already belong to another control are ignored. Tested with a pretend FLX4 (`tests/fake_controller_test.py`): all 51 controls learn, light up, and survive a reload. **Still to do:** the real-FLX4 check on the owner's controller (README, "Milestone 1 check").
- **2026-12-13: Real-FLX4 check passed: 51 of 51**, with rekordbox running and playing audio. Two bugs found and fixed: (1) the Deck 2 jog wheel's edge (`CC 33 ch 2`, values 63/65) was learned as Deck 2 Cue, because Learn's 3-second window closed before the edge was turned. Fix: the jog is learned in two steps (top, then edge); buttons refuse in-between values (a button only sends 127 or 0); and relearning the jog takes back a message that was stuck on a button by mistake. (2) Deck 2 Cue stayed lit after relearning. Fix: a control's drawing is reset whenever it is learned again. The test now replays both bugs; it fails 11 checks on the old code and passes on the new.
