// Delfi TV saated (JW Playeri avalikud videod):
//   GET /api/iptv?f=delfi[&ids=a,b]            → { store, shows: [{ name, items: [[id, pealkiri, pilt, kestus s, avaldatud ms, kirjeldus]] }] }
//   GET /api/iptv?f=delfi&add=a,b&pin=...     → lisab videod (kontrollib JW-st, et video on olemas) → { added, shows }
//   GET /api/iptv?f=delfi&kava=[[ms,pealkiri,link]]&pin=... → ülekannete kava (järjehoidjanupp Delfi kava lehel)
// Videote nimekiri hoitakse Upstash Redis'es (Vercel → Storage), kui see on ühendatud; muidu saadab brauser oma nimekirja ise (&ids=).
import { checkPin } from './_iptv.js';

// Alguses teada olevad osad (avalikud JW tunnused)
const SEED = ['LKrwKO32'];
// Need saated tulevad esimesena
const FIRST = ['Pihtas-põhjas', 'Mehed ei nuta'];
// Üldised rubriigid, mis pole saate nimi
const GENERIC = /^(podcastid?|podcast|video(d)?|sport|delfi( tv| sport)?|uudised|eesti|välismaa|korvpall|jalgpall|kergejõustik|motosport|talisport|aeg maha|arvamus)$/i;

const KEY = 'iptv:delfi:ids';
import { kv, kvCmd } from './_kv.js';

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

// Otseülekanne (nt BC Pärnu mäng Delfis): brauser saadab järjehoidjanupuga voo aadressi, hoitakse 6 tundi
const LIVE = 'iptv:delfi:live';
async function getLive() { try { return JSON.parse((await kvCmd(['GET', LIVE])) || 'null'); } catch { return null; } }
// Ülekannete kava (järjehoidjanupp ülekannete kava lehel): [[algus ms, pealkiri, link], ...], hoitakse 30 päeva
const KAVA = 'iptv:delfi:kava';
async function getKava() {
  try { const a = JSON.parse((await kvCmd(['GET', KAVA])) || '[]'); return Array.isArray(a) ? a.filter(x => x[0] > Date.now() - 6 * 3600e3) : []; } catch { return []; }
}
const kNorm = (t) => String(t).toLowerCase().replace(/[^a-z0-9õäöüšž]+/g, '');

export default async function handler(req, res) {
  if (req.query.live !== undefined) {
    if (!checkPin(req, res)) return;
    res.setHeader('Cache-Control', 'no-store');
    const url = String(req.query.live || '');
    if (url === 'off') { await kvCmd(['DEL', LIVE]); return res.status(200).json({ live: null }); }
    if (!/^https:\/\/[^\s]+\.m3u8(\?|$)/i.test(url) || url.length > 2000) return res.status(400).json({ error: 'url' });
    const live = { url, t: String(req.query.t || 'Delfi otseülekanne').replace(/\s*[|–-]\s*Delfi.*$/i, '').slice(0, 140), ref: String(req.query.ref || '').slice(0, 200), at: Date.now() };
    await kvCmd(['SET', LIVE, JSON.stringify(live), 'EX', 6 * 3600]);
    return res.status(200).json({ live });
  }
  if (req.query.kava !== undefined) {
    if (!checkPin(req, res)) return;
    res.setHeader('Cache-Control', 'no-store');
    let inp = [];
    try { inp = JSON.parse(String(req.query.kava || '[]')); } catch { return res.status(400).json({ error: 'kava' }); }
    const now = Date.now();
    const clean = (Array.isArray(inp) ? inp : []).slice(0, 120).map(x => Array.isArray(x) ? [Math.round(+x[0]) || 0, String(x[1] || '').replace(/\s+/g, ' ').trim().slice(0, 120), String(x[2] || '').slice(0, 300)] : null)
      .filter(x => x && x[0] > now - 6 * 3600e3 && x[0] < now + 40 * 86400e3 && x[1].length >= 3 && (!x[2] || /^(https:\/\/[a-z0-9.-]*delfi\.ee\/|\/)/i.test(x[2])));
    const by = new Map();
    for (const x of [...(await getKava()), ...clean]) by.set(x[0] + '|' + kNorm(x[1]), x);
    const kava = [...by.values()].sort((a, b) => a[0] - b[0]).slice(0, 300);
    if (kv()) await kvCmd(['SET', KAVA, JSON.stringify(kava), 'EX', 30 * 86400]);
    return res.status(200).json({ added: clean.length, kava, store: !!kv() });
  }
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
    return res.status(200).json({ added: ok, store, shows: await build(ids), live: await getLive(), kava: await getKava() });
  }
  const ids = [...new Set([...(await storedIds()), ...parseIds(req.query.ids), ...SEED])];
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({ store: !!kv(), shows: await build(ids), live: await getLive(), kava: await getKava() });
}
