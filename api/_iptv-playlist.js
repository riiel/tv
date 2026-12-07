// GET /api/iptv?f=playlist&pin=1234[&url=...][&vod=1]
// Laeb M3U playlisti serveris (CORS-i ja http/https probleemide vältimiseks),
// teeb sellest kompaktse JSON-i ja pakib gzip-iga.
// Allikas: ?url=... → Verceli IPTV_M3U_URL → oma nimekiri (_kanalid.js) + võti IPTV_AUTH.
import { gzipSync } from 'zlib';
import { UA, checkPin, safeUrl, parseM3U, ADULT, adultOk } from './_iptv.js';
import TEMPLATE from './_kanalid.js';
import { extraLines, estNum, estName, estlatAll } from './_iptv-xpick.js';

// AmazerTV kõik spordikanalid (nende kava järgi, kategooria „Sport”): _kanalid.js-s on ainult osa,
// puuduvad lisatakse automaatselt gruppi „Sport” (id = voo nimi, nagu _kanalid.js-s).
let amzCache = { t: 0, l: [] };
async function amazerSport(auth) {
  if (Date.now() - amzCache.t < 6 * 36e5) return amzCache.l;
  const token = new URLSearchParams(auth).get('leisertvToken') || '';
  if (!token) return [];
  try {
    const day = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Tallinn' });
    const r = await fetch('https://www.amazertv.com/api/guide/forday/' + day, {
      headers: { Authorization: token, Accept: 'application/json', Referer: 'https://www.amazertv.com/', 'User-Agent': 'Mozilla/5.0 Koduvaade' }, signal: AbortSignal.timeout(9000) });
    const data = r.ok ? await r.json() : null;
    if (!Array.isArray(data)) return amzCache.l;
    const l = data.filter(c => c && /^[a-z0-9]{2,40}$/i.test(String(c.id || '')) && (c.categories || []).some(x => /sport/i.test(String(x))) && !(c.categories || []).some(x => ADULT.test(String(x))))
      .map(c => ({ id: String(c.id), name: String(c.name || c.title || c.channelName || c.id).trim() }));
    amzCache = { t: Date.now(), l };
  } catch {}
  return amzCache.l;
}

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
  if (!raw) {
    const auth = (process.env.IPTV_AUTH || '').trim().replace(/^\?/, '');
    const ids = new Set(ch.map(c => c[4]));
    for (const c of await amazerSport(auth)) if (!ids.has(c.id)) { ids.add(c.id); ch.push([c.name, '', 'Sport', `https://wowza1.amazertv.com/live/${c.id}.stream/playlist.m3u8?${auth}`, c.id]); }
  }
  let extraSt = null;
  const xepg = {}, xinfo = [], xlinks = {};
  // Lisanimekiri(d) kõigile seadmetele: Verceli muutuja IPTV_EXTRA_M3U (üks või mitu linki, eraldaja reavahetus/tühik).
  // Lingid on ainult Verceli seadetes (hoidla on avalik); kanalid tulevad grupi ette „Sport+” (või IPTV_EXTRA_NAME).
  // Iga rida: „link” või „Nimi|link”. Link võib olla nimekiri (M3U) või üks kanal (.m3u8/.ts/.mpd vms).
  const extra = extraLines();
  let xpick = {};
  // videovoog: faililaiend või Xtream-kuju /live/<kasutaja>/<parool>/<nr>; muu (nt …/live/<uuid> veebileht) = veebimängija
  const STREAM = /\.(m3u8|ts|mpd|mp4|m3u)(\?|$)|\/live\/[^/]+\/[^/]+\/\d+(\.\w+)?(\?|$)/i;
  const nameOf = (u, i) => { try { const x = new URL(u); const seg = x.pathname.split('/').filter(Boolean).map(s => s.replace(/\.(m3u8|ts|mpd|mp4)$/i, '')).filter(s => !/^(index|playlist|master|chunklist|live|hls|play|stream|streams|channel|\d+)$/i.test(s)).pop(); return seg ? decodeURIComponent(seg).replace(/[-_]+/g, ' ') : 'Kanal ' + (i + 1); } catch { return 'Kanal ' + (i + 1); } };
  if (extra.length && !req.query.url) {
    const tag = (process.env.IPTV_EXTRA_NAME || 'Sport+').trim();
    extraSt = [];
    const lists = await Promise.all(extra.map(async ({ name, url: x }, i) => {
      const u = safeUrl(x); if (!u) { extraSt[i] = { err: 'vigane link' }; return []; }
      // Üks kanal. Videovoog (.m3u8 jne) mängib meie pleieris; muu link on veebileht oma mängijaga → „web:” (näidatakse lehe sees)
      const asCh = (why) => {
        const web = !STREAM.test(u), id = 'x:' + i;
        extraSt[i] = { n: 1, ch: 1, web, err: '', note: why };
        if (web) xinfo.push(pageInfo(u).then(p => { if (p) { xepg[id] = [[p.s, p.e, p.name, p.desc, p.img]]; extraSt[i].title = p.name; } }));
        // ESTLAT 1–5: oma logo (number ja värv eristavad); meeskond sulgudes nimest välja
        const en = estNum(name);
        const logo = en >= 1 && en <= 5 ? `https://${req.headers.host || 'tv-riiel.vercel.app'}/iptv/logos/estlat-${en}.svg` : '';
        return [[estName(name) || nameOf(u, i), logo, '', (web ? 'web:' : '') + u, id]];
      };
      if (name || STREAM.test(u)) return asCh('kanal');
      try {
        const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(25000), redirect: 'follow' });
        const t = r.ok ? await r.text() : '';
        const l = t.includes('#EXTINF') ? parseM3U(t, { includeVod: false }) : [];
        if (!l.length && !t.includes('#EXTM3U')) return asCh('kanal (nimekirjana ei avanenud: ' + (r.ok ? 'pole M3U' : r.status) + ')');
        extraSt[i] = { st: r.status, n: l.length, err: !r.ok ? 'server vastas ' + r.status : !l.length ? 'tühi nimekiri' : '' };
        return l;
      } catch (e) { return asCh('kanal (nimekirjana ei vastanud)'); }
    }));
    await Promise.all(xinfo);
    // ESTLAT (24sport) kanalid: kava 24sporti ülekannetest + kasutaja märkimised (vt _iptv-xpick.js)
    try {
      const est = await estlatAll(extra);
      Object.assign(xepg, est.xepg); xpick = est.xpick;
      for (const [i, t] of Object.entries(est.titles)) if (extraSt[i] && t) extraSt[i].title = t;
    } catch {}
    const have = new Set(ch.map(c => c[3]));
    for (const l of lists) for (const c of l) {
      if (have.has(c[3])) continue; have.add(c[3]);
      // kogu sport ühes kohas: lisanimekirja kanalid lähevad gruppi „Sport” (kasutaja soov 07.12)
      ch.push([c[0], c[1], ADULT.test(c[2]) ? c[2] : 'Sport', c[3], !c[4] ? '' : /^x:\d+$/.test(c[4]) ? c[4] : 'x:' + c[4]]);
    }
  }
  // Täiskasvanute grupp ainult õige koodiga; muidu ainult teade, et lukus grupp on olemas
  const hasAdult = ch.some(c => ADULT.test(c[2]));
  const unlocked = hasAdult && adultOk(req);
  if (hasAdult && !unlocked) ch = ch.filter(c => !ADULT.test(c[2]));
  if (req.query.apin && !unlocked) res.setHeader('X-Adult', 'wrong');
  const body = gzipSync(Buffer.from(JSON.stringify({ n: ch.length, ch, locked: hasAdult && !unlocked, adult: unlocked, extra: extraSt, xepg, xlinks, xpick })));
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Encoding', 'gzip');
  res.setHeader('Cache-Control', 'private, no-cache');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.status(200).end(body);
}

// Veebimängija lehelt ülekande nimi ja aeg (schema.org BroadcastEvent/SportsEvent ld+json; muidu og:title/<title>)
async function pageInfo(u, depth = 0) {
  try {
    const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', Accept: 'text/html' }, signal: AbortSignal.timeout(7000), redirect: 'follow' });
    if (!r.ok) return null;
    const h = (await r.text()).slice(0, 400000);
    const now = Date.now(), dec = (t) => String(t || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
    let ev = null;
    for (const m of h.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
      let j; try { j = JSON.parse(m[1].trim()); } catch {
        // vigane JSON (nt reavahetused tekstis): võta väljad otse tekstist
        const f = (k) => { const x = m[1].match(new RegExp('"' + k + '"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"')); if (!x) return ''; try { return JSON.parse('"' + x[1].replace(/[\u0000-\u001f]/g, ' ') + '"'); } catch { return x[1]; } };
        if (/Event/i.test(f('@type')) && f('name')) j = { '@type': f('@type'), name: f('name'), description: f('description'), startDate: f('startDate'), endDate: f('endDate') };
        else continue;
      }
      const all = [].concat(j, (j && j['@graph']) || []);
      ev = all.find(x => x && /Event/i.test([].concat(x['@type'] || '').join(' ')) && x.name);
      if (ev) break;
    }
    if (ev) {
      const s = Date.parse(ev.startDate || '') || now - 36e5, e = Date.parse(ev.endDate || '') || s + 3 * 36e5;
      const img = [].concat(ev.image || [])[0];
      return { ev: 1, name: dec(ev.name).slice(0, 200), desc: dec(ev.description).slice(0, 400), s, e: e > s ? e : s + 3 * 36e5, img: typeof img === 'string' ? img : (img && img.url) || '' };
    }
    // Ülekande andmed võivad olla „päris” lehel (canonical / og:url / iframe), mitte selle lingi lehel
    if (depth < 1) {
      const cands = [
        (h.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)/i) || [])[1],
        (h.match(/<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)/i) || [])[1],
        (h.match(/<iframe[^>]+src=["']([^"']+)/i) || [])[1],
      ].filter(Boolean).map(x => { try { return new URL(dec(x), u).href; } catch { return ''; } }).filter(x => x && x !== u && /^https:/.test(x));
      for (const c of [...new Set(cands)]) { const p = await pageInfo(c, depth + 1); if (p && p.ev) return p; }
    }
    const t = (h.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i) || h.match(/<title[^>]*>([^<]+)/i) || [])[1];
    return t ? { name: dec(t).slice(0, 200), desc: '', s: now - 36e5, e: now + 3 * 36e5, img: '' } : null;
  } catch { return null; }
}
