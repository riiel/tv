// GET /api/iptv-playlist?pin=1234[&url=...][&vod=1]
// Laeb M3U playlisti serveris (CORS-i ja http/https probleemide vältimiseks),
// teeb sellest kompaktse JSON-i ja pakib gzip-iga.
// Kui url puudub, kasutatakse Verceli keskkonnamuutujat IPTV_M3U_URL.
import { gzipSync } from 'zlib';
import { UA, checkPin, safeUrl, parseM3U } from './_iptv.js';

export default async function handler(req, res) {
  if (!checkPin(req, res)) return;
  const raw = (req.query.url || process.env.IPTV_M3U_URL || '').trim();
  if (!raw) return res.status(400).json({ error: 'nourl' });
  const u = safeUrl(raw);
  if (!u) return res.status(400).json({ error: 'badurl' });

  let text;
  try {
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

  const ch = parseM3U(text, { includeVod: req.query.vod === '1' });
  const body = gzipSync(Buffer.from(JSON.stringify({ n: ch.length, ch })));
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Encoding', 'gzip');
  res.setHeader('Cache-Control', 'private, max-age=600');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.status(200).end(body);
}
