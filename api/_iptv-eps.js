// GET /api/iptv?f=eps&q=<sarja nimi>  → TVMaze avalik andmebaas: sarja kõik hooajad ja osad (ainult info, mitte video)
// Vastus: { show: {id, name, prem, end, genres, rating, img, poster, sum, imdb, net} | null, eps: [[hooaeg, osa, nimi, eetrikp, min, pilt, kirjeldus]] }
const https = (u) => String(u || '').replace(/^http:\/\//, 'https://');
const txt = (h, n) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
  .replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
// Võrdlemiseks: väiketähed, ilma "the", kirjavahemärkide ja täpitähtedeta
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/^(the|a)\s+/, '').replace(/[^a-z0-9]+/g, '');

export default async function handler(req, res) {
  const q = String(req.query.q || '').trim().slice(0, 100);
  if (!q) return res.status(400).json({ error: 'q' });
  let sh = null;
  try {
    const r = await fetch('https://api.tvmaze.com/singlesearch/shows?q=' + encodeURIComponent(q) + '&embed[]=episodes&embed[]=akas', {
      headers: { 'User-Agent': 'Koduvaade/1.0 (tv-riiel.vercel.app)', Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
    if (r.ok) sh = await r.json();
    else if (r.status !== 404) return res.status(502).json({ error: 'upstream', status: r.status });
  } catch { return res.status(502).json({ error: 'fetch' }); }
  res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800');
  if (!sh || !sh.id) return res.status(200).json({ show: null, eps: [] });
  // TVMaze otsing on hägune: võta vastu ainult siis, kui nimi või mõni teine nimi (nt eestikeelne) klapib
  const emb = sh._embedded || {};
  const names = [sh.name, ...(emb.akas || []).map(a => a && a.name)].map(norm).filter(Boolean);
  const nq = norm(q);
  if (!nq || !names.some(n => n === nq || (nq.length >= 6 && (n.startsWith(nq) || nq.startsWith(n)) && Math.min(n.length, nq.length) >= 6)))
    return res.status(200).json({ show: null, eps: [], miss: sh.name });
  const eps = (emb.episodes || []).filter(e => e && e.season > 0 && e.number > 0)
    .map(e => [e.season, e.number, String(e.name || ''), String(e.airdate || ''), e.runtime || 0,
      https(e.image && (e.image.medium || e.image.original)), txt(e.summary, 240)]);
  const net = sh.network || sh.webChannel || {};
  res.status(200).json({ show: {
    id: sh.id, name: String(sh.name || ''), prem: String(sh.premiered || ''), end: String(sh.ended || ''), genres: sh.genres || [],
    rating: (sh.rating && sh.rating.average) || 0, img: https(sh.image && (sh.image.original || sh.image.medium)),
    poster: https(sh.image && sh.image.medium), sum: txt(sh.summary, 600), imdb: (sh.externals && sh.externals.imdb) || '', net: String(net.name || '')
  }, eps });
}
