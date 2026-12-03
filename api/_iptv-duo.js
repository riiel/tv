// Duoplay (Duo Media Networks, tasuta, ainult Eestis): saadete nimekiri, osad ja osa video aadress (&ep=).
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
    if (!/(^|\.)duoplay\.ee$|^tigu\.kanal2\.ee$/.test(host)) return res.status(400).json({ error: 'host' });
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
  try {
    const id = String(req.query.id || '').replace(/\D/g, ''), slug = String(req.query.slug || '').replace(/[^\w.-]/g, '').slice(0, 120);
    const ep = String(req.query.ep || '').replace(/\D/g, '');
    if (id && slug && ep) {
      // Osa video aadress (HLS) Duoplay embed-lehelt – mängib kasutaja enda pleieris (isiklikuks kasutuseks)
      const { st, t } = await get(`https://duoplay.ee/embed/${id}/${slug}?ep=${ep}`);
      const url = ent((t.match(/\bmanifest-url="([^"]+)"/) || [])[1] || '');
      const poster = ent((t.match(/\bposter-url="([^"]+)"/) || [])[1] || '');
      res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=600');
      return res.status(url || req.query.why ? 200 : 404).json(url ? { url: abs(url), poster: abs(poster) } : { error: 'nourl', st });
    }
    if (id && slug) {
      const d = await show(id, slug);
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600');
      return res.status(d || req.query.why ? 200 : 404).json(d || { error: 'notfound' });
    }
    const rows = await home();
    res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=1800, stale-while-revalidate=7200');
    return res.status(200).json({ rows });
  } catch (e) {
    return res.status(req.query.why ? 200 : 502).json({ error: String(e && e.message || e), at: String(e && e.stack || '').split('\n').slice(0, 3) });
  }
}

const ent = (s) => String(s || '').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const txt = (s) => ent(String(s || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const abs = (u) => !u ? '' : typeof u !== 'string' ? firstImg(u) : u.startsWith('//') ? 'https:' + u : u.replace(/^http:/, 'https:');
// Avaleht: <h2 class="root main-heading">Rida</h2> + <a class="show-card" href="/ID/slug" data-lazy-src="pilt"><div class="show-card__title">Nimi</div></a>
async function home() {
  const { st, t } = await get('https://duoplay.ee/');
  if (st !== 200) throw new Error('duoplay ' + st);
  const parts = t.split(/<h2[^>]*class="[^"]*main-heading[^"]*"[^>]*>/);
  const rows = [];
  parts.forEach((p, i) => {
    const h = i === 0 ? 'Esile tõstetud' : txt(p.slice(0, p.indexOf('</h2>')));
    const it = [], seen = new Set();
    for (const m of p.matchAll(/<a\b([^>]*\bclass="show-card[^"]*"[^>]*)>([\s\S]*?)<\/a>/g)) {
      const a = m[1];
      const href = (a.match(/\bhref="([^"]+)"/) || [])[1] || '';
      const mm = href.match(/duoplay\.ee\/(\d+)\/([^"?#/]+)/) || href.match(/^\/(\d+)\/([^"?#/]+)/);
      if (!mm || seen.has(mm[1])) continue;
      seen.add(mm[1]);
      const img = abs((a.match(/\bdata-lazy-src="([^"]+)"/) || a.match(/\bdata-src="([^"]+)"/) || [])[1] || '');
      const title = txt((m[2].match(/show-card__title[^>]*>([\s\S]*?)<\/div>/) || [])[1] || (a.match(/\btitle="([^"]+)"/) || [])[1] || '');
      it.push([+mm[1], mm[2], title || mm[2].replace(/-/g, ' '), img]);
    }
    if (it.length) rows.push({ h: h || 'Duoplay', it });
  });
  return rows;
}
// Saate leht: <show-seasons :selected-season="…" :show="{json}"> – hooajad ja osad (episode_id → ?ep=)
function firstImg(o) {
  if (!o) return '';
  if (typeof o === 'string') return /^(https?:)?\/\//.test(o) ? abs(o) : '';
  if (Array.isArray(o)) { for (const x of o) { const r = firstImg(x); if (r) return r; } return ''; }
  if (typeof o === 'object') { for (const k of ['landscape', 'wide', 'large', 'original', 'url', 'src']) if (o[k]) { const r = firstImg(o[k]); if (r) return r; } for (const k in o) { const r = firstImg(o[k]); if (r) return r; } }
  return '';
}
async function show(id, slug) {
  const { st, t } = await get(`https://duoplay.ee/${id}/${slug}`);
  if (st !== 200) return null;
  const m = t.match(/:show="([^"]*)"/);
  let js = null;
  try { js = m ? JSON.parse(ent(m[1])) : null; } catch { js = null; }
  const og = (k) => ent((t.match(new RegExp(`<meta[^>]+property="og:${k}"[^>]+content="([^"]*)"`)) || [])[1] || '');
  const sel = ent((t.match(/:selected-season="([^"]*)"/) || [])[1] || '').replace(/^"|"$/g, '');
  const seasons = ((js && js.seasons) || []).map(s => ({
    n: String(s.number || ''),
    eps: (s.episodes || []).map(e => [e.episode_id, txt(e.display_title || e.subtitle || (e.episode_nr ? 'Osa ' + e.episode_nr : '')), e.episode_nr || 0,
      txt(e.synopsis).slice(0, 300), abs(e.image || ''), e.airtime || '', e.visible_until || ''])
  })).filter(s => s.eps.length);
  return {
    id: +id, slug, t: txt((js && js.title) || og('title').replace(/\s*-\s*Duoplay\s*$/, '')), sub: txt(js && js.subtitle), d: txt((js && js.synopsis) || og('description')).slice(0, 600),
    year: (js && js.year) || '', img: firstImg(js && js.images) || abs(og('image')), logo: abs(js && js.channel_logo), sel, seasons,
    geo: /allowed_countries/.test(t) ? 'EE' : ''
  };
}
