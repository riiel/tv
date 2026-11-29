// GET /api/iptv?f=vod&key=<publicViewKey>&pin=...  → { url }
// Küsib AmazerTV-lt salvestuse mängimise aadressi (sama päring, mida teeb amazertv.com: POST /api/stream/url).
// f=vodtest (ilma PIN-ita) annab ainult olekukoodid veaotsinguks, mitte võtmeid ega aadresse.
import { checkPin } from './_iptv.js';

function auth() {
  const q = new URLSearchParams((process.env.IPTV_AUTH || '').trim().replace(/^\?/, ''));
  return { q, token: q.get('leisertvToken') || '', streamKey: q.get('streamkey') || '', email: q.get('email') || '' };
}
const HDR = (token) => ({ Authorization: token, Accept: 'application/json', 'Content-Type': 'application/json',
  Origin: 'https://www.amazertv.com', Referer: 'https://www.amazertv.com/', 'User-Agent': 'Mozilla/5.0 Koduvaade' });

async function streamUrl(key, a) {
  const r = await fetch('https://www.amazertv.com/api/stream/url', {
    method: 'POST', headers: HDR(a.token),
    body: JSON.stringify({ userSelectedServerId: null, channelId: null, quality: 'high', dvr: false,
      email: a.email, streamKey: a.streamKey, failedStreamServerId: null, viewKey: key })
  });
  const txt = await r.text();
  let j = null; try { j = JSON.parse(txt); } catch {}
  return { status: r.status, json: j, text: txt };
}

export default async function handler(req, res) {
  const a = auth();
  if (!a.token) return res.status(400).json({ error: 'auth' });
  if (req.query.f === 'vodtest') {
    const out = {};
    try {
      const day = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Tallinn' });
      const g = await fetch('https://www.amazertv.com/api/guide/forday/' + day, { headers: HDR(a.token) });
      const data = await g.json();
      const ch = (data || []).find(c => c.id === 'kanal2') || {};
      const p = (ch.programs || []).find(x => x.publicViewKey && Date.parse(x.endTime) < Date.now());
      out.found = !!p;
      if (p) {
        const direct = `https://wowza1.amazertv.com/vod/${p.publicViewKey}.mp4/playlist.m3u8?${a.q}`;
        const d = await fetch(direct, { headers: { 'User-Agent': 'Mozilla/5.0', Origin: 'https://tv-riiel.vercel.app' } });
        out.direct = d.status; out.directCors = d.headers.get('access-control-allow-origin');
        out.directBody = (await d.text()).slice(0, 80).replace(/\?[^\s]*/g, '?…');
        const s = await streamUrl(p.publicViewKey, a);
        out.post = s.status; out.postKeys = s.json ? Object.keys(s.json) : [];
        const u = s.json && (s.json.url || s.json.streamUrl);
        out.postHost = u ? new URL(u).host + new URL(u).pathname.replace(p.publicViewKey, 'KEY') : null;
        if (u) {
          const d2 = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } });
          out.after = d2.status; out.afterBody = (await d2.text()).slice(0, 80).replace(/\?[^\s]*/g, '?…');
        }
      }
    } catch (e) { out.err = String(e && e.message || e); }
    return res.status(200).json(out);
  }
  if (!checkPin(req, res)) return;
  const key = String(req.query.key || '');
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(key)) return res.status(400).json({ error: 'key' });
  try {
    const s = await streamUrl(key, a);
    const u = s.json && (s.json.url || s.json.streamUrl);
    if (!u) return res.status(502).json({ error: 'upstream', status: s.status });
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ url: u });
  } catch (e) {
    return res.status(502).json({ error: 'fetch' });
  }
}
