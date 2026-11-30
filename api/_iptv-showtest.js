// Ajutine veaotsing: AmazerTV "Saated" (sarjad) API kuju (ilma võtmeteta)
const clean = (v, d = 0) => {
  if (typeof v === 'string') return v.replace(/\?.*$/, '?…').slice(0, 100);
  if (Array.isArray(v)) return d > 3 ? `[${v.length}]` : [`len=${v.length}`, ...v.slice(0, 2).map(x => clean(x, d + 1))];
  if (v && typeof v === 'object') { if (d > 4) return '{…}'; const o = {}; for (const k of Object.keys(v).slice(0, 45)) o[k] = /token|secret|email|streamkey/i.test(k) ? '«»' : clean(v[k], d + 1); return o; }
  return v;
};
export default async function handler(req, res) {
  const q = new URLSearchParams((process.env.IPTV_AUTH || '').trim().replace(/^\?/, ''));
  const token = q.get('leisertvToken') || '';
  const H = { Authorization: token, Accept: 'application/json', Origin: 'https://www.amazertv.com', Referer: 'https://www.amazertv.com/', 'User-Agent': 'Mozilla/5.0 Koduvaade' };
  const paths = String(req.query.p || '/api/guide/shows?limit=2&offset=0&programName=&sortBy=added,/api/guide/series?limit=2&offset=0&programName=&sortBy=added,/api/guide/tvshows?limit=2,/api/guide/programs?limit=2,/api/guide/kids?limit=2&offset=0&programName=&sortBy=added,/api/guide/movies/featured,/api/guide/featured').split(',');
  const out = {};
  for (const p of paths.slice(0, 10)) {
    try {
      const r = await fetch('https://www.amazertv.com' + p, { headers: H });
      const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
      out[p] = { st: r.status, body: j ? clean(j) : t.slice(0, 60) };
    } catch (e) { out[p] = { err: String(e.message || e) }; }
  }
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json(out);
}
