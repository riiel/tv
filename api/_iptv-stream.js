// GET /api/iptv?f=stream&u=<voo aadress>&pin=1234
// HLS-proksi veebilehe jaoks: https-lehel ei tohi brauser laadida http-voogu
// ja paljud IPTV serverid ei luba CORS-i. Playlistid (.m3u8) kirjutatakse ümber nii,
// et ka segmendid tulevad läbi selle proksi.
// NB! Kogu video läbib Verceli — tasuta paketis on liiklus piiratud (vt README).
import { UA, checkPin, safeUrl } from './_iptv.js';

const isManifest = (url, ct) =>
  /mpegurl/i.test(ct || '') || /\.m3u8?(\?|$)/i.test(url);

function rewrite(text, base, pin) {
  const p = pin ? '&pin=' + encodeURIComponent(pin) : '';
  const wrap = (ref) => {
    let abs;
    try { abs = new URL(ref, base).href; } catch { return ref; }
    return '/api/iptv?f=stream&u=' + encodeURIComponent(abs) + p;
  };
  return text.split(/\r?\n/).map((line) => {
    const t = line.trim();
    if (!t) return line;
    if (t.startsWith('#')) return line.replace(/URI="([^"]+)"/g, (_, ref) => `URI="${wrap(ref)}"`);
    return wrap(t);
  }).join('\n');
}

export default async function handler(req, res) {
  if (!checkPin(req, res)) return;
  const u = safeUrl(req.query.u || '');
  if (!u) return res.status(400).send('bad url');

  let r;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 20000);
    r = await fetch(u, { headers: { 'User-Agent': UA }, signal: ctrl.signal, redirect: 'follow' });
    clearTimeout(t);
  } catch (e) {
    return res.status(502).send('fetch failed');
  }
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  if (!r.ok) return res.status(r.status).send('upstream ' + r.status);

  const ct = r.headers.get('content-type') || '';
  const finalUrl = r.url || u.href;
  if (isManifest(finalUrl, ct)) {
    const text = await r.text();
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    return res.status(200).send(rewrite(text, finalUrl, req.query.pin));
  }
  // Segment (.ts / .aac / .mp4 jne) — Verceli vastuse piir on ~4,5 MB, HLS segmendid mahuvad.
  const buf = Buffer.from(await r.arrayBuffer());
  res.setHeader('Content-Type', ct || 'video/mp2t');
  res.status(200).end(buf);
}
