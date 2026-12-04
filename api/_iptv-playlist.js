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
  let extraSt = null;
  // Lisanimekiri(d) kõigile seadmetele: Verceli muutuja IPTV_EXTRA_M3U (üks või mitu linki, eraldaja reavahetus/tühik).
  // Lingid on ainult Verceli seadetes (hoidla on avalik); kanalid tulevad grupi ette „Sport+” (või IPTV_EXTRA_NAME).
  const extra = (process.env.IPTV_EXTRA_M3U || '').split(/\s+/).map(x => x.trim()).filter(Boolean);
  if (extra.length && !req.query.url) {
    const tag = (process.env.IPTV_EXTRA_NAME || 'Sport+').trim();
    extraSt = [];
    const lists = await Promise.all(extra.map(async (x, i) => {
      const u = safeUrl(x); if (!u) { extraSt[i] = { err: 'vigane link' }; return []; }
      try {
        const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(25000), redirect: 'follow' });
        const t = r.ok ? await r.text() : '';
        const l = t.includes('#EXTINF') ? parseM3U(t, { includeVod: false }) : [];
        extraSt[i] = { st: r.status, n: l.length, err: !r.ok ? 'server vastas ' + r.status : !l.length ? (t.trim() ? 'pole M3U nimekiri' : 'tühi vastus') : '' };
        return l;
      } catch (e) { extraSt[i] = { err: /abort|timeout/i.test(String(e)) ? 'ei vastanud 25 s jooksul' : 'ühendus ebaõnnestus' }; return []; }
    }));
    const have = new Set(ch.map(c => c[3]));
    for (const l of lists) for (const c of l) {
      if (have.has(c[3])) continue; have.add(c[3]);
      ch.push([c[0], c[1], ADULT.test(c[2]) ? c[2] : tag + (c[2] && c[2] !== 'Muu' ? ': ' + c[2] : ''), c[3], c[4] ? 'x:' + c[4] : '']);
    }
  }
  // Täiskasvanute grupp ainult õige koodiga; muidu ainult teade, et lukus grupp on olemas
  const hasAdult = ch.some(c => ADULT.test(c[2]));
  const unlocked = hasAdult && adultOk(req);
  if (hasAdult && !unlocked) ch = ch.filter(c => !ADULT.test(c[2]));
  if (req.query.apin && !unlocked) res.setHeader('X-Adult', 'wrong');
  const body = gzipSync(Buffer.from(JSON.stringify({ n: ch.length, ch, locked: hasAdult && !unlocked, adult: unlocked, extra: extraSt })));
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Encoding', 'gzip');
  res.setHeader('Cache-Control', 'private, no-cache');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.status(200).end(body);
}
