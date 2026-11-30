// GET /api/iptv?f=archive&date=YYYY-MM-DD&pin=...
// AmazerTV järelvaatamine: päeva kava koos salvestuste võtmetega (publicViewKey).
// Mängimise aadress: https://wowza1.amazertv.com/vod/<võti>.mp4/playlist.m3u8?<IPTV_AUTH>
// Vastus: { ch: { "<tvg-id>": [[algusMs, lõppMs, pealkiri, kirjeldus, pilt, võti, hooaeg, osa], ...] } }
import { checkPin, ADULT, adultOk } from './_iptv.js';

export default async function handler(req, res) {
  if (!checkPin(req, res)) return;
  const date = String(req.query.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'date' });
  const auth = new URLSearchParams((process.env.IPTV_AUTH || '').trim().replace(/^\?/, ''));
  const token = auth.get('leisertvToken') || '';
  if (!token) return res.status(400).json({ error: 'auth' });

  let data;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 20000);
    const r = await fetch('https://www.amazertv.com/api/guide/forday/' + date, {
      headers: { Authorization: token, Accept: 'application/json', Referer: 'https://www.amazertv.com/', 'User-Agent': 'Mozilla/5.0 Koduvaade' },
      signal: ctrl.signal
    });
    clearTimeout(t);
    if (!r.ok) return res.status(502).json({ error: 'upstream', status: r.status });
    data = await r.json();
  } catch (e) {
    return res.status(502).json({ error: 'fetch' });
  }
  if (!Array.isArray(data)) return res.status(502).json({ error: 'format' });

  const adult = adultOk(req);
  const ch = {};
  for (const c of data) {
    if (!c || !c.id || !Array.isArray(c.programs)) continue;
    if (!adult && (c.categories || []).some(x => ADULT.test(x))) continue;
    ch[c.id] = c.programs.map(p => {
      const s = Date.parse(p.startTime), e = Date.parse(p.endTime);
      if (!s || !e) return null;
      const img = String(p.imgUrl || '').replace(/^http:/, 'https:').replace(/.*\/black\.png$/, '');
      return [s, e, p.name || '', String(p.description || '').slice(0, 400), img, p.publicViewKey || '', +p.season || 0, +p.episode || 0];
    }).filter(Boolean);
  }
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Tallinn' });
  // Möödunud päevad muutuvad harva, tänane kava (uued salvestused) tihedamini
  res.setHeader('Cache-Control', date < today ? 'private, max-age=21600' : 'private, max-age=600');
  res.status(200).json({ date, ch });
}
