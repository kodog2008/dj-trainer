// Server function (runs on Vercel, NOT in the browser): asks GetSongBPM for a song's BPM and key.
//
// Why a server function? GetSongBPM needs an API key. If the key were in the web page, anyone could
// copy it. Here it lives in a Vercel "environment variable" called GETSONGBPM_API_KEY that only this
// function can read. The page calls /api/songbpm?... and this function adds the key and asks GetSongBPM.
//
// Three kinds of question (the `mode` in the address):
//   /api/songbpm?mode=search&q=delilah   find songs by name (GetSongBPM's /search/)
//   /api/songbpm?mode=tempo&bpm=124      songs at a BPM      (GetSongBPM's /tempo/)
//   /api/songbpm?mode=key&key_of=0&key_mode=1   songs in a key (GetSongBPM's /key/)
//   /api/songbpm?mode=song&id=Q16WQ9     one song's details  (GetSongBPM's /song/)
// The tempo and key ones are for checking whether GetSongBPM can list songs that mix well (Playground).
// Their exact options aren't published where we can read them yet, so the answer is passed back as is.
//
// Rule from GetSongBPM: every page that shows their data must link back to getsongbpm.com.

const BASE = 'https://api.getsong.co'; // (api.getsongbpm.com now forwards here)

module.exports = async (req, res) => {
  const key = process.env.GETSONGBPM_API_KEY;
  if (!key) {
    // The owner hasn't added the key in Vercel yet.
    return res.status(503).json({ error: 'No GetSongBPM key yet. Add GETSONGBPM_API_KEY in Vercel (see the README).' });
  }

  const q = req.query || {};
  const mode = String(q.mode || 'search');
  const params = new URLSearchParams();
  let path;

  if (mode === 'search') {
    const text = String(q.q || '').trim().slice(0, 100); // keep requests small and sensible
    if (text.length < 2) return res.status(400).json({ error: 'Type at least 2 letters.' });
    path = '/search/';
    const artist = String(q.artist || '').trim().slice(0, 100);
    if (artist) {
      // Song AND artist ("Feel So Close" by "Calvin Harris"): GetSongBPM's "both" search.
      params.set('type', 'both');
      params.set('lookup', `song:${text} artist:${artist}`);
    } else {
      params.set('type', 'song');
      params.set('lookup', text);
    }
  } else if (mode === 'tempo') {
    const bpm = Number(q.bpm);
    if (!(bpm >= 40 && bpm <= 220)) return res.status(400).json({ error: 'BPM must be between 40 and 220.' });
    path = '/tempo/';
    params.set('bpm', String(Math.round(bpm)));
  } else if (mode === 'key') {
    path = '/key/';
    params.set('key_of', String(parseInt(q.key_of, 10) || 0));
    params.set('mode', String(parseInt(q.key_mode, 10) || 0));
  } else if (mode === 'song') {
    const id = String(q.id || '');
    if (!/^[A-Za-z0-9]{1,16}$/.test(id)) return res.status(400).json({ error: 'Bad song id.' });
    path = '/song/';
    params.set('id', id);
  } else {
    return res.status(400).json({ error: 'Unknown mode.' });
  }
  if (q.limit) params.set('limit', String(Math.min(50, parseInt(q.limit, 10) || 10)));

  try {
    // The key goes in a header (X-API-KEY), so it never shows up in an address or a log of addresses.
    const r = await fetch(`${BASE}${path}?${params}`, { headers: { 'X-API-KEY': key } });
    const text = await r.text();
    let data;
    try { data = JSON.parse(text); } catch { data = { error: 'GetSongBPM sent something that is not JSON.', raw: text.slice(0, 300) }; }
    // Let Vercel reuse a good answer for a day: fewer requests to GetSongBPM. (Errors aren't kept.)
    if (r.ok) res.setHeader('Cache-Control', 's-maxage=86400');
    return res.status(r.status).json(data);
  } catch (e) {
    return res.status(502).json({ error: 'Could not reach GetSongBPM.' });
  }
};
