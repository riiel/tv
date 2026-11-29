// GET /api/iptv?f=movies&pin=...  → { g: { id: nimi }, m: [[võti, nimi, aasta, kestus min, IMDb, pilt, taust, kirjeldus, [žanrid], kanal, aegub päevades, algusMs]] }
// AmazerTV "Filmid": telest salvestatud filmid (mängivad sama võtmega nagu järelvaatamine, f=vod).
import { checkPin } from './_iptv.js';

const BASE = 'https://www.amazertv.com';
async function get(path, token) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 25000);
  try {
    const r = await fetch(BASE + path, {
      headers: { Authorization: token, Accept: 'application/json', Origin: BASE, Referer: BASE + '/', 'User-Agent': 'Mozilla/5.0 Koduvaade' },
      signal: ctrl.signal
    });
    return r.ok ? await r.json() : null;
  } catch { return null; } finally { clearTimeout(t); }
}
const https = (u) => String(u || '').replace(/^http:\/\//, 'https://');
const arr = (s) => { try { const a = typeof s === 'string' ? JSON.parse(s) : s; return Array.isArray(a) ? a.map(Number).filter(Boolean) : []; } catch { return []; } };

export default async function handler(req, res) {
  if (!checkPin(req, res)) return;
  const q = new URLSearchParams((process.env.IPTV_AUTH || '').trim().replace(/^\?/, ''));
  const token = q.get('leisertvToken') || '';
  if (!token) return res.status(400).json({ error: 'auth' });
  const [list, genres] = await Promise.all([
    get('/api/guide/movies?limit=100000&offset=0&programName=&sortBy=added', token),
    get('/api/genres', token)
  ]);
  if (!Array.isArray(list)) return res.status(502).json({ error: 'upstream' });
  const g = {};
  for (const x of Array.isArray(genres) ? genres : []) if (x && x.id && x.name) g[x.id] = x.name;
  const seen = new Set();
  const m = [];
  for (const it of list) {
    const p = it && it.program; if (!p || !p.publicViewKey || seen.has(p.publicViewKey)) continue;
    if (p.isFuture || p.isActive) continue;
    seen.add(p.publicViewKey);
    const ch = (it.channel && it.channel.name) || (p.channel && p.channel.name) || '';
    const back = p.fanartBackdrop ? (p.fanartBackdrop.startsWith('http') ? p.fanartBackdrop : BASE + p.fanartBackdrop) : '';
    m.push([p.publicViewKey, String(p.name || ''), p.year || 0, Math.round((p.duration || 0) / 60), String(p.imdbRating || ''),
      https(p.imdbPoster || ''), https(back || p.imgUrl || ''), String(p.description || '').slice(0, 400), arr(p.genres), ch,
      p.expiresInDays == null ? -1 : p.expiresInDays, Date.parse(p.startTime) || 0]);
  }
  res.setHeader('Cache-Control', 'private, max-age=1800');
  return res.status(200).json({ g, m });
}
