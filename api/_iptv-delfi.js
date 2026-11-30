// Delfi TV saated (JW Playeri avalikud videod):
//   GET /api/iptv?f=delfi[&ids=a,b]            → { store, shows: [{ name, items: [[id, pealkiri, pilt, kestus s, avaldatud ms, kirjeldus]] }] }
//   GET /api/iptv?f=delfi&add=a,b&pin=...     → lisab videod (kontrollib JW-st, et video on olemas) → { added, shows }
// Videote nimekiri hoitakse Upstash Redis'es (Vercel → Storage), kui see on ühendatud; muidu saadab brauser oma nimekirja ise (&ids=).
import { checkPin } from './_iptv.js';

// Alguses teada olevad osad (avalikud JW tunnused)
const SEED = ['LKrwKO32'];
// Need saated tulevad esimesena
const FIRST = ['Pihtas-põhjas', 'Mehed ei nuta'];
// Üldised rubriigid, mis pole saate nimi
const GENERIC = /^(podcastid?|podcast|video(d)?|sport|delfi( tv| sport)?|uudised|eesti|välismaa|korvpall|jalgpall|kergejõustik|motosport|talisport|aeg maha|arvamus)$/i;

const KEY = 'iptv:delfi:ids';
// Upstash REST seaded: nimi võib olla eesliitega (nt STORAGE_KV_REST_API_URL), otsime ise üles
const kv = () => {
  const env = process.env;
  const keys = Object.keys(env);
  const urlKey = ['KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL'].find(k => env[k]) ||
    keys.find(k => /(KV_REST_API_URL|REDIS_REST_URL)$/.test(k) && env[k]);
  if (!urlKey) return null;
  const base = urlKey.replace(/(KV_REST_API_URL|UPSTASH_REDIS_REST_URL|REDIS_REST_URL)$/, '');
  const tokKey = [base + 'KV_REST_API_TOKEN', base + 'UPSTASH_REDIS_REST_TOKEN', base + 'REDIS_REST_TOKEN', 'KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN']
    .find(k => env[k] && !/READ_ONLY/.test(k)) || keys.find(k => /(KV_REST_API_TOKEN|REDIS_REST_TOKEN)$/.test(k) && !/READ_ONLY/.test(k) && env[k]);
  return tokKey ? { url: env[urlKey].replace(/\/$/, ''), token: env[tokKey] } : null;
};
async function kvCmd(cmd) {
  const k = kv(); if (!k) return null;
  try {
    const r = await fetch(k.url, { method: 'POST', headers: { Authorization: 'Bearer ' + k.token, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
    const j = await r.json();
    return j ? j.result : null;
  } catch { return null; }
}
async function storedIds() {
  const v = await kvCmd(['GET', KEY]);
  try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch { return []; }
}
const okId = (s) => /^[A-Za-z0-9]{8}$/.test(s);
const parseIds = (s) => [...new Set(String(s || '').split(/[,\s]+/).map(x => x.trim()).filter(okId))];

// JW Playeri avalik meedia-API
const cache = new Map();
async function jw(id) {
  const c = cache.get(id);
  if (c && Date.now() - c.t < 6 * 3600e3) return c.v;
  let v = null;
  try {
    const r = await fetch(`https://cdn.jwplayer.com/v2/media/${id}`, { headers: { Accept: 'application/json' } });
    if (r.ok) {
      const j = await r.json();
      const p = j && j.playlist && j.playlist[0];
      if (p) {
        const cats = Object.keys((p.tags && p.tags.article_categories) || {});
        v = { id, t: String(p.title || ''), d: String(p.description || '').slice(0, 400), img: `https://cdn.jwplayer.com/v2/media/${id}/poster.jpg?width=720`,
          dur: p.duration || 0, pub: (p.pubdate || 0) * 1000, cats };
      }
    }
  } catch {}
  cache.set(id, { t: Date.now(), v });
  return v;
}
const norm = (s) => s.replace(/\s*-\s*|\s+/g, ' ').trim().toLowerCase();
function showName(cats, title) {
  const all = [...cats, title];
  for (const f of FIRST) if (all.some(c => norm(c).startsWith(norm(f)))) return f;
  const c = cats.find(x => !GENERIC.test(x.trim()));
  return c ? c.trim() : 'Delfi TV';
}

async function build(ids) {
  const list = (await Promise.all(ids.slice(0, 300).map(jw))).filter(Boolean);
  const by = new Map();
  for (const v of list) {
    const n = showName(v.cats, v.t);
    if (!by.has(n)) by.set(n, []);
    by.get(n).push([v.id, v.t, v.img, v.dur, v.pub, v.d]);
  }
  const shows = [...by.entries()].map(([name, items]) => ({ name, items: items.sort((a, b) => b[4] - a[4]) }));
  shows.sort((a, b) => {
    const ia = FIRST.indexOf(a.name), ib = FIRST.indexOf(b.name);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || (b.items[0][4] - a.items[0][4]);
  });
  return shows;
}

export default async function handler(req, res) {
  const add = parseIds(req.query.add);
  if (add.length) {
    if (!checkPin(req, res)) return;
    const ok = [];
    for (const id of add.slice(0, 40)) if (await jw(id)) ok.push(id);
    let store = false;
    if (kv() && ok.length) {
      const cur = await storedIds();
      const next = [...new Set([...ok, ...cur])].slice(0, 500);
      store = (await kvCmd(['SET', KEY, JSON.stringify(next)])) === 'OK';
    }
    const ids = [...new Set([...ok, ...(await storedIds()), ...parseIds(req.query.ids), ...SEED])];
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ added: ok, store, shows: await build(ids) });
  }
  const ids = [...new Set([...(await storedIds()), ...parseIds(req.query.ids), ...SEED])];
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({ store: !!kv(), shows: await build(ids) });
}
