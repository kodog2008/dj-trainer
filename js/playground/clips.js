// Hand-picked YouTube clips of real DJs, shown first in "Watch real DJs" (before any YouTube search).
// Each one starts at the moment the transition happens (start = seconds into the video).
// They play in YouTube's own player, so nothing is downloaded or copied.
//
// To add one: find a video on YouTube, note the time the transition starts, and add a line like:
//   { technique: 'bassSwap', videoId: 'abc123XYZ_0', start: 754, title: 'The video's title', channel: 'Channel name' },
// (videoId is the part after "watch?v=" in the address; start 754 = 12:34.)
// technique is one of: bassSwap, filterFade, echoOut.

export const CLIPS = [
  // (none yet: the owner adds favourites here)
];
