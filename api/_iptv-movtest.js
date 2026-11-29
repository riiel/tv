// Ajutine veaotsing: AmazerTV filmide API kuju (ilma võtmete ja aadressideta)
function auth() {
  const q = new URLSearchParams((process.env.IPTV_AUTH || '').trim().replace(/^\?/, ''));
  return { token: q.get('leisertvToken') || '' };
}
const HDR = (t) => ({ Authorization: t, Accept: 'application/json', Origin: 'https://www.amazertv.com', Referer: 'https://www.amazertv.com/', 'User-Agent': 'Mozilla/5.0 Koduvaade' });
const clean = (v, d = 0) => {
  if (typeof v === 'string') return v.replace(/\?.*$/, '?…').slice(0, 120);
  if (Array.isArray(v)) return d > 2 ? `[${v.length}]` : v.slice(0, 2).map(x => clean(x, d + 1));
  if (v && typeof v === 'object') { if (d > 3) return '{…}'; const o = {}; for (const k of Object.keys(v).slice(0, 40)) o[k] = /token|key|secret|email/i.test(k) && typeof v[k] === 'string' ? '«' + v[k].length + '»' : clean(v[k], d + 1); return o; }
  return v;
};
export default async function handler(req, res) {
  const a = auth();
  const out = {};
  for (const path of ['/api/movies?limit=3&offset=0&programName=&sortBy=added', '/api/genres', '/api/movies/genres', '/api/vod/movies?limit=3']) {
    try {
      const r = await fetch('https://www.amazertv.com' + path, { headers: HDR(a.token) });
      const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
      out[path] = { st: r.status, body: j ? clean(j) : t.slice(0, 120) };
    } catch (e) { out[path] = { err: String(e.message || e) }; }
  }
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json(out);
}
