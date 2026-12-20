// Server function (runs on Vercel, not in the browser): finds YouTube videos of a DJ technique.
//
// The YouTube key lives in the Vercel environment variable YOUTUBE_API_KEY, never in the page.
// YouTube allows only 100 searches a day, so this function:
//  - only searches for the three techniques below (not anything a visitor types), and
//  - lets Vercel keep each answer for a day, so each technique costs at most about one search a day.
// The answer is passed on unchanged (YouTube's rules: don't change search results): video id, title, channel.
//
//   /api/youtube?technique=bassSwap

const SEARCHES = {
  bassSwap: 'bass swap transition DJ',
  filterFade: 'filter fade transition DJ',
  echoOut: 'echo out transition DJ',
};

module.exports = async (req, res) => {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return res.status(503).json({ error: 'No YouTube key yet.' });

  const q = SEARCHES[String((req.query || {}).technique || '')];
  if (!q) return res.status(400).json({ error: 'Unknown technique.' });

  const params = new URLSearchParams({
    part: 'snippet', type: 'video', maxResults: '3', q,
    videoEmbeddable: 'true', // only videos that may be shown in our page
    safeSearch: 'strict', // some users may be under 18
    key,
  });
  try {
    const r = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`);
    const data = await r.json();
    if (!r.ok) return res.status(r.status).json({ error: 'YouTube said no (the daily limit may be used up).' });
    const videos = (data.items || [])
      .filter((it) => it.id && it.id.videoId)
      .map((it) => ({ videoId: it.id.videoId, title: it.snippet.title, channel: it.snippet.channelTitle }));
    res.setHeader('Cache-Control', 's-maxage=86400'); // one day (YouTube allows keeping it up to 30)
    return res.status(200).json({ videos });
  } catch {
    return res.status(502).json({ error: 'Could not reach YouTube.' });
  }
};
