// Duoplay (Duo Media Networks, tasuta, ainult Eestis): saadete nimekiri + Duoplay enda embed-mängija.
// GET /api/iptv?f=duo&dbg=1&u=/11742/reeturid  → silumiseks: lehe struktuuri lõigud (ainult duoplay.ee)
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
async function get(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'et,en;q=0.8' }, signal: AbortSignal.timeout(12000) });
  return { st: r.status, ct: r.headers.get('content-type') || '', xfo: r.headers.get('x-frame-options') || '', csp: (r.headers.get('content-security-policy') || '').slice(0, 300), t: await r.text() };
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.query.dbg) {
    let u = String(req.query.u || '/');
    if (u.startsWith('/')) u = 'https://duoplay.ee' + u;
    let host = '';
    try { host = new URL(u).hostname; } catch { return res.status(400).json({ error: 'u' }); }
    if (!/(^|\.)duoplay\.ee$/.test(host)) return res.status(400).json({ error: 'host' });
    let d;
    try { d = await get(u); } catch (e) { return res.status(502).json({ error: String(e && e.message || e) }); }
    const t = d.t;
    const q = String(req.query.q || '');
    const w = Math.min(3000, +req.query.w || 250);
    const snip = (re, n) => [...t.matchAll(re)].slice(0, n).map(m => t.slice(Math.max(0, m.index - 150), m.index + w).replace(/\s+/g, ' '));
    return res.status(200).json({
      st: d.st, ct: d.ct, xfo: d.xfo, csp: d.csp, len: t.length,
      links: [...new Set([...t.matchAll(/href="((?:https?:\/\/(?:www\.)?duoplay\.ee)?\/[^"]*\?ep=[^"]*)"/g)].map(m => m[1]))].slice(0, 40),
      scripts: [...t.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map(m => m[1]).slice(0, 40),
      q: q ? snip(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), 12) : undefined,
      embed: snip(/embed/gi, 8), iframe: snip(/iframe/gi, 4), media: snip(/m3u8|\.mpd|manifest/gi, 6),
      api: snip(/\/api\/|graphql|ajax/gi, 10), state: snip(/__NUXT__|__NEXT_DATA__|window\.__|application\/json/g, 4),
      head: t.slice(0, 1200)
    });
  }
  return res.status(400).json({ error: 'todo' });
}
