// GET /api/iptv?f=epg&date=YYYY-MM-DD → sama kuju, terve päeva kava Teliast ja Skyst (telekava varu, kui AmazerTV päevakava puudub)
// GET /api/iptv?f=epg → { "<tvg-id>": [[algusMs, lõppMs, "Saade"], ...], ... }
// Telekava järgmiseks ~14 tunniks. Allikad: Telia TV (Eesti kanalid jm) ja Sky UK.
// Vastus jääb Verceli vahemällu 15 minutiks, nii et allikaid ei koormata.
import MAP from './_epgmap.js';
import TEMPLATE from './_kanalid.js';
import { ADULT, adultOk } from './_iptv.js';

// Täiskasvanute kanalite id-d (nende kava näidatakse ainult koodiga)
const ADULT_IDS = new Set(TEMPLATE.split('\n').filter(l => l.startsWith('#EXTINF') && ADULT.test((l.match(/group-title="([^"]*)"/) || [])[1] || ''))
  .map(l => (l.match(/tvg-id="([^"]*)"/) || [])[1]));

const BACK = 3 * 3600e3, AHEAD = 14 * 3600e3;
const nowWin = (now) => [now - BACK, now + AHEAD];

async function getJson(url, headers = {}, ms = 15000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 Koduvaade', ...headers }, signal: ctrl.signal });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; } finally { clearTimeout(t); }
}

const fmt = (ms) => new Date(ms).toISOString().slice(0, 16);   // YYYY-MM-DDTHH:mm

function teliaParse(data, out, byTelia) {
  if (!data || !data.categoryItems || !data.relations || !data.relations.programmes) return;
  for (const [cid, items] of Object.entries(data.categoryItems)) {
    const ids = byTelia[cid];
    if (!ids) continue;
    for (const it of items || []) {
      const pid = it.related && it.related.programmeIds && it.related.programmeIds[0];
      const p = pid && data.relations.programmes[pid];
      if (!p) continue;
      const s = Date.parse(p.startAt), e = Date.parse(p.endAt);
      if (!s || !e) continue;
      const im = it.images && it.images.webGuideItemLarge;
      const img = im ? (/^https?:/.test(im) ? im : 'https://inet-static.mw.elion.ee' + im) : '';
      const desc = it.description || it.shortDescription || p.description || '';
      for (const id of ids) (out[id] = out[id] || []).push([s, e, it.name || '', desc, img]);
    }
  }
}

async function telia([from, to], out, paev) {
  const byTelia = {};
  for (const [id, m] of Object.entries(MAP)) {
    if (m.e.startsWith('telia:')) (byTelia[m.e.slice(6)] = byTelia[m.e.slice(6)] || []).push(id);
  }
  const cids = Object.keys(byTelia);
  const q = (ids) => `https://api.teliatv.ee/dtv-api/3.2/et/epg/guide?channelIds=${ids.join(',')}` +
    `&relations=programmes&startAt=${fmt(to)}&startAtOp=lte&endAt=${fmt(from)}&endAtOp=gt`;
  // Proovi korraga (päevakava 15 kanali kaupa, suur vastus jäi mõnel kanalil poolikuks); mis puudu jäi, küsi kanalite kaupa
  const tk = paev ? 15 : cids.length, osad = [];
  for (let i = 0; i < cids.length; i += tk) osad.push(cids.slice(i, i + tk));
  (await Promise.all(osad.map(o => getJson(q(o))))).forEach(d => teliaParse(d, out, byTelia));
  // päevakava: kanal on puudulik, kui algus puudub või vahel on üle tunni pikkune auk
  const auk = (id) => { let t = from + 6 * 3600e3; for (const p of [...out[id]].sort((x, y) => x[0] - y[0])) { if (p[0] - t > 3600e3) return true; t = Math.max(t, p[1]); } return false; };
  const missing = cids.filter(c => !byTelia[c].some(id => out[id]) || (paev && byTelia[c].some(id => out[id] && auk(id)))).slice(0, paev ? 40 : 999);
  for (let i = 0; i < missing.length; i += 8) {
    const part = missing.slice(i, i + 8);
    const res = await Promise.all(part.map(c => getJson(q([c]), {}, 10000)));
    res.forEach(d => teliaParse(d, out, byTelia));
  }
}

async function sky([from, to], out) {
  const bySid = {};
  for (const [id, m] of Object.entries(MAP)) {
    if (m.e.startsWith('sky:')) (bySid[m.e.slice(4)] = bySid[m.e.slice(4)] || []).push(id);
  }
  const sids = Object.keys(bySid);
  const days = [...new Set([from, (from + to) / 2, to].map(t => new Date(t).toISOString().slice(0, 10).replace(/-/g, '')))];
  const jobs = [];
  for (const d of days) for (let i = 0; i < sids.length; i += 20) {
    jobs.push(getJson(`https://awk.epgsky.com/hawk/linear/schedule/${d}/${sids.slice(i, i + 20).join(',')}`, { 'X-SkyOTT-Territory': 'GB' }));
  }
  for (const data of await Promise.all(jobs)) {
    for (const sch of (data && data.schedule) || []) {
      const ids = bySid[String(sch.sid)];
      if (!ids) continue;
      for (const ev of sch.events || []) {
        const s = ev.st * 1000, e = s + (ev.d || 0) * 1000;
        if (!s || !e) continue;
        const img = ev.programmeuuid ? `https://images.metadata.sky.com/pd-image/${ev.programmeuuid}/16-9/640` : '';
        for (const id of ids) (out[id] = out[id] || []).push([s, e, ev.t || '', ev.sy || '', img]);
      }
    }
  }
}

// AmazerTV enda kava: ainult praegune ja järgmine saade, aga katab kanaleid,
// mida Telia/Sky ei kata (nt Duo7). Kanalite id-d on samad mis playlistis.
async function amazer(out, dbg) {
  const auth = (process.env.IPTV_AUTH || '').trim().replace(/^\?/, '');
  const q = new URLSearchParams(auth);
  const token = q.get('leisertvToken') || '';
  const base = 'https://www.amazertv.com/api/channelsShowsList';
  const hdr = { Referer: 'https://www.amazertv.com/', Origin: 'https://www.amazertv.com', Accept: 'application/json' };
  // Proovime järjest: ilma võtmeta, võti aadressis, võti päisena, võti küpsisena
  // IPTV_AMAZER: amazertv.com sisselogimise võti brauserist.
  // Kui see sisaldab "=" märki, on see küpsis (Cookie), muidu Authorization-päis.
  const own = (process.env.IPTV_AMAZER || '').trim().replace(/^(cookie|authorization):\s*/i, '');
  const tries = [
    ...(own ? [['own', base, { ...hdr, ...(own.includes('=') ? { Cookie: own } : { Authorization: own }) }]] : []),
    ['plain', base, hdr],
    ['query', base + '?' + auth, hdr],
    ['header', base, { ...hdr, Authorization: token }],   // Amazer ootab võtit ilma "Bearer" eesliiteta
    ['cookie', base, { ...hdr, Cookie: 'leisertvToken=' + token + '; token=' + token }]
  ];
  let data = null;
  for (const [name, url, h] of tries) {
    if (!['plain', 'own'].includes(name) && !token) continue;
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 10000);
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 Koduvaade', ...h }, signal: ctrl.signal });
      clearTimeout(t);
      const txt = await r.text();
      dbg.push(name + ':' + r.status + ':' + txt.slice(0, 60).replace(/\s+/g, ' '));
      if (r.ok && txt.trim().startsWith('[')) { data = JSON.parse(txt); break; }
    } catch (e) { dbg.push(name + ':err:' + (e && e.name)); }
  }
  if (!Array.isArray(data)) return;
  for (const row of data) {
    const id = row && row.channel && row.channel.id;
    if (!id) continue;
    for (const p of [row.program, row.nextProgram]) {
      const st = p && Date.parse(p.startTime), en = p && Date.parse(p.endTime);
      if (!st || !en || !p.name) continue;
      const img = (p.imgUrl || '').replace(/^http:/, 'https:').replace(/.*\/black\.png$/, '');
      const have = (out[id] || []).find(x => x[0] === st);
      if (have) {                       // Telia/Sky saade olemas → lisa puuduv kirjeldus/pilt
        if (!have[3]) have[3] = p.description || '';
        if (!have[4]) have[4] = img;
      } else if (!out[id] || !out[id].length || !out[id].some(x => x[0] < en && x[1] > st)) {
        (out[id] = out[id] || []).push([st, en, p.name, p.description || '', img]);
      }
    }
  }
}

export default async function handler(req, res) {
  const now = Date.now();
  const out = {};
  const date = String(req.query.date || '');
  if (date) {
    const d0 = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date + 'T00:00:00Z') : NaN;
    if (!d0 || Math.abs(d0 - now) > 9 * 864e5) return res.status(400).json({ error: 'date' });
    const win = [d0 - 3 * 3600e3, d0 + 22 * 3600e3];   // Eesti ööpäev, suve- ja talveaeg
    await Promise.all([telia(win, out, true).catch(() => {}), sky(win, out).catch(() => {})]);
    for (const id of Object.keys(out)) {
      if (ADULT_IDS.has(id) && !adultOk(req)) { delete out[id]; continue; }
      const seen = new Set();
      out[id] = out[id].filter(p => p[1] > win[0] && p[0] < win[1] && !seen.has(p[0]) && seen.add(p[0])).sort((a, b) => a[0] - b[0]);
    }
    res.setHeader('Cache-Control', Object.keys(out).length ? 'public, s-maxage=3600, stale-while-revalidate=21600' : 'no-store');
    return res.status(200).json(out);
  }
  await Promise.all([telia(nowWin(now), out).catch(() => {}), sky(nowWin(now), out).catch(() => {})]);
  const dbg = [];
  await amazer(out, dbg).catch(() => {});
  if (!adultOk(req)) for (const id of Object.keys(out)) if (ADULT_IDS.has(id)) delete out[id];
  if (req.query.debug) return res.status(200).json({ amazer: dbg, channels: Object.keys(out).length });
  for (const id of Object.keys(out)) {
    const seen = new Set();
    out[id] = out[id]
      .filter(p => p[1] > now - 3600e3 && p[0] < now + AHEAD && !seen.has(p[0]) && seen.add(p[0]))
      .sort((a, b) => a[0] - b[0]);
  }
  // Kanalite nimed (spordilehe ja koduvaate jaoks, mis playlisti ei loe)
  out.__names = {};
  for (const l of TEMPLATE.split('\n')) {
    if (!l.startsWith('#EXTINF')) continue;
    const id = (l.match(/tvg-id="([^"]*)"/) || [])[1];
    if (id && !ADULT_IDS.has(id)) out.__names[id] = l.slice(l.lastIndexOf(',') + 1).trim();
  }
  res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.status(200).json(out);
}
