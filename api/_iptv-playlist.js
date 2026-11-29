// GET /api/iptv?f=playlist&pin=1234[&url=...][&vod=1]
// Laeb M3U playlisti serveris (CORS-i ja http/https probleemide vältimiseks),
// teeb sellest kompaktse JSON-i ja pakib gzip-iga.
// Allikas: ?url=... → Verceli IPTV_M3U_URL → oma nimekiri (_kanalid.js) + võti IPTV_AUTH.
import { gzipSync } from 'zlib';
import { UA, checkPin, safeUrl, parseM3U, ADULT, adultOk } from './_iptv.js';
import TEMPLATE from './_kanalid.js';

export default async function handler(req, res) {
  if (!checkPin(req, res)) return;
  const raw = (req.query.url || process.env.IPTV_M3U_URL || '').trim();
  let text;
  if (!raw) {
    const auth = (process.env.IPTV_AUTH || '').trim().replace(/^\?/, '');
    if (!auth) return res.status(400).json({ error: 'nourl' });
    text = TEMPLATE.split('{AUTH}').join(auth);
  } else try {
    const u = safeUrl(raw);
    if (!u) return res.status(400).json({ error: 'badurl' });
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 25000);
    const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: ctrl.signal, redirect: 'follow' });
    clearTimeout(t);
    if (!r.ok) return res.status(502).json({ error: 'upstream', status: r.status });
    text = await r.text();
  } catch (e) {
    return res.status(502).json({ error: 'fetch', detail: String(e && e.message || e) });
  }
  if (!text.includes('#EXTINF')) return res.status(502).json({ error: 'notm3u' });

  let ch = parseM3U(text, { includeVod: req.query.vod === '1' });
  // Täiskasvanute grupp ainult õige koodiga; muidu ainult teade, et lukus grupp on olemas
  const hasAdult = ch.some(c => ADULT.test(c[2]));
  const unlocked = hasAdult && adultOk(req);
  if (hasAdult && !unlocked) ch = ch.filter(c => !ADULT.test(c[2]));
  if (req.query.apin && !unlocked) res.setHeader('X-Adult', 'wrong');
  const body = gzipSync(Buffer.from(JSON.stringify({ n: ch.length, ch, locked: hasAdult && !unlocked, adult: unlocked })));
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Encoding', 'gzip');
  res.setHeader('Cache-Control', 'private, max-age=600');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.status(200).end(body);
}
