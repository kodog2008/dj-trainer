// Hand-picked YouTube clips of each technique, shown in "Watch real DJs" on the plan screen.
// Each one starts at the moment the move is shown (start = seconds into the video), using the video's own
// chapter list. They play in YouTube's own player (embedded), so nothing is downloaded or copied, and no
// YouTube key or search is needed.
//
// To change one: find a video on YouTube, note the time the move starts, and edit a line:
//   { technique: 'bassSwap', videoId: 'abc123XYZ_0', start: 754, title: "The video's title", channel: 'Channel name' },
// (videoId is the part after "watch?v=" in the address; start 754 = 12:34.)
// technique is one of: bassSwap, filterFade, echoOut. Picked Dec 22, 2026; each was checked to exist and be embeddable.

export const CLIPS = [
  // Bass swap: both times are from the creator's own chapter list.
  { technique: 'bassSwap', videoId: 'XZ4BIcGq4Qs', start: 262, title: 'Why Your DJ Mixes Sound Muddy (And 2 Easy Ways To Fix It)', channel: 'Digital DJ Tips' }, // "04:22 The bass swap"
  { technique: 'bassSwap', videoId: 'CTiFony36zs', start: 161, title: 'HOW TO DJ with House Music - 3 Mixing Techniques', channel: 'Crossfader' }, // "02:41 EQ Swap"

  // Echo out: both times are from the creator's own chapter list.
  { technique: 'echoOut', videoId: 'hAWc4PQG6gM', start: 96, title: "You're Doing The Echo Out Wrong (This Forgotten Button Fixes It)", channel: 'Digital DJ Tips' }, // "1:36 Demo" (filmed on an FLX4)
  { technique: 'echoOut', videoId: 'QEeIvsEN9uc', start: 25, title: '5 Easiest Ways to Transition for DJs (Beginner to Pro)', channel: 'BPM Supreme' }, // "0:25 Echo Out"

  // Filter fade: these times are from YouTube's automatic chapters (not the creator's), so check them by eye.
  { technique: 'filterFade', videoId: 'atVnTF4ZaTY', start: 176, title: 'How to Mix with the High/Low Pass Filter for DJing on a Serato Controller [DJ Mixing Tutorial]', channel: 'Complete DJ Method' }, // "2:56 Executing the mix"
  { technique: 'filterFade', videoId: 'hbk79GwonXI', start: 81, title: 'The Fastest Way To Sound Good On Your DDJ-FLX4', channel: 'DJ Blakey' }, // "1:21 CFX demonstrations" (FLX4)
];
