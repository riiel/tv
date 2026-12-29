// GET /api/iptv?f=series&pin=...  → { e: {viimase osa võti: [[võti, nimi, hooaeg, osa, algus ms, min, pilt, kirjeldus, aegub p]]}, s: [[võti, sari, osa nimi, hooaeg, osa, kanali id, kanal, pilt, plakat, kirjeldus, algus ms, kestus min, aegub p, IMDb, [kategooriad]]] }
// AmazerTV "Saated": salvestatud sarjad (iga sarja viimane osa). Teised osad leiab leht 7 päeva salvestustest.
import { checkPin, ADULT, adultOk, amzGet, amzViga } from './_iptv.js';

const BASE = 'https://www.amazertv.com';
const https = (u) => String(u || '').replace(/^http:\/\//, 'https://');
function bigPoster(u) {
  u = https(u);
  if (/media-amazon\.com/.test(u)) return u.replace(/\._V1_[^/]*\.jpg$/i, '._V1_SX400.jpg');
  if (/metahub\.space\/poster\/small\//.test(u)) return u.replace('/poster/small/', '/poster/medium/');
  return u;
}
export const seriesTitle = (n) => String(n || '').trim().replace(/\s*\(\d+\/\d+\)\s*$/, '').split(/:\s/)[0].trim();

export default async function handler(req, res) {
  if (!checkPin(req, res)) return;
  const q = new URLSearchParams((process.env.IPTV_AUTH || '').trim().replace(/^\?/, ''));
  const token = q.get('leisertvToken') || '';
  if (!token) return res.status(400).json({ error: 'auth' });
  const tee = (n) => `/api/guide/series?limit=${n}&offset=0&programName=&sortBy=added`;
  let r = await amzGet(tee(100000), token);
  // kogu nimekiri ei jõudnud õigel ajal → küsi ainult uuemad
  if (!Array.isArray(r.data) && (r.st === 0 || r.st >= 500)) r = await amzGet(tee(1500), token, 20000);
  const list = r.data;
  if (!Array.isArray(list)) return amzViga(res, r.st, token);
  const adult = adultOk(req);
  const seen = new Map(), s = [], e = {}, keys = new Set();
  for (const it of list) {
    const p = it && it.program, ch = (it && it.channel) || {};
    if (!p || !p.publicViewKey || p.isFuture || p.isActive) continue;
    const cats = (ch.categories || []).map(String);
    // Filmid on Filmide lehel: jäta välja (isMovie või filmikanali saade ilma hooaja/osata ja IMDb filmi andmetega)
    if (p.isMovie === true || p.isMovie === 1) continue;
    if (!p.season && !p.episode && (p.year || p.imdbRating) && cats.some(c => /film/i.test(c))) continue;
    if (!adult && (cats.some(x => ADULT.test(x)) || /^adult-/.test(String(p.showId || '')))) continue;
    const key = String(p.showId || ch.id + ':' + seriesTitle(p.name));
    const tv0 = /black\.png$/.test(p.imgUrl || '') ? '' : https(p.imgUrl || '');
    if (seen.has(key)) {
      // Sama sarja teised salvestatud osad → e[viimase osa võti]
      if (keys.has(p.publicViewKey)) continue;
      keys.add(p.publicViewKey);
      const first = seen.get(key);
      (e[first] = e[first] || []).push([p.publicViewKey, String(p.name || '').trim(), p.season || 0, p.episode || 0, Date.parse(p.startTime) || 0,
        Math.round((p.duration || 0) / 60), tv0, String(p.description || '').slice(0, 200), p.expiresInDays == null ? -1 : p.expiresInDays]);
      continue;
    }
    seen.set(key, p.publicViewKey); keys.add(p.publicViewKey);
    const tv = /black\.png$/.test(p.imgUrl || '') ? '' : https(p.imgUrl || '');
    const back = p.fanartBackdrop ? (String(p.fanartBackdrop).startsWith('http') ? p.fanartBackdrop : BASE + p.fanartBackdrop) : '';
    s.push([p.publicViewKey, seriesTitle(p.name), String(p.name || '').trim(), p.season || 0, p.episode || 0, String(ch.id || ''), String(ch.name || ''),
      tv || https(back), bigPoster(p.imdbPoster || p.imdbPosterFull || ''), String(p.description || '').slice(0, 400),
      Date.parse(p.startTime) || 0, Math.round((p.duration || 0) / 60), p.expiresInDays == null ? -1 : p.expiresInDays, String(p.imdbRating || ''), cats]);
  }
  res.setHeader('Cache-Control', 'private, max-age=900');
  // Verceli vastus võib olla kuni 4,5 MB: liiga suure puhul jäta vanemate osade kirjeldused ära
  let t = JSON.stringify({ s, e });
  if (Buffer.byteLength(t) > 4.2e6) { for (const l of Object.values(e)) for (const y of l) y[7] = ''; t = JSON.stringify({ s, e }); }
  if (Buffer.byteLength(t) > 4.2e6) t = JSON.stringify({ s, e: {} });
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.status(200).send(t);
}
