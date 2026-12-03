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
    if (req.query.movies) {
      const m = await movies();
      res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=10800, stale-while-revalidate=86400');
      return res.status(200).json({ m });
    }
    const cu = String(req.query.cu || '').replace(/\D/g, '');
    if (cu) {
      // Filmi (või saate) video aadress Duoplay API-st: /catchup/<id>
      const c = await jget('/catchup/' + cu);
      const cup = findKey(c, 'cup') || {};
      res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=600');
      return res.status(cup.url || req.query.why ? 200 : 404).json(cup.url ? { url: abs(cup.url), dur: cup.duration || 0 } : { error: 'nourl' });
    }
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

// Duoplay enda API (sama, mida duoplay.ee leht kasutab)
const API = 'https://tigu.kanal2.ee/duoplay/ee/et';
async function jget(path) {
  const r = await fetch(API + path, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('api ' + r.status + ' ' + path);
  return r.json();
}
function findKey(o, k, depth = 0) {
  if (!o || typeof o !== 'object' || depth > 5) return null;
  if (o[k] && typeof o[k] === 'object') return o[k];
  for (const v of Object.values(o)) { const r = findKey(v, k, depth + 1); if (r) return r; }
  return null;
}
const pick = (im, ks) => { if (!im || typeof im !== 'object') return ''; for (const k of ks) if (im[k]) return abs(im[k]); return ''; };
// Filmid → sama kuju mis AmazerTV filmidel: [võti, nimi, aasta, min, IMDb, plakat, pilt, kirjeldus, [žanrid], kanal, aegub päevi, algus ms, [lisapildid]]
async function movies() {
  const items = new Map();
  for (let p = 1; p <= 12; p++) {
    const d = await jget(`/telecasts/movies?page=${p}&limit=100`);
    for (const it of d.data || []) if (it && it.id && !items.has(it.id)) items.set(it.id, it);
    if (!(d.data || []).length || !d.last_page || p >= d.last_page) break;
  }
  const gmap = {};
  try {
    const gs = await jget('/genres?category=movies');
    await Promise.all((Array.isArray(gs) ? gs : gs.data || []).slice(0, 25).map(async g => {
      try { const d = await jget(`/telecasts/movies?genre=${g.id}&limit=100`); for (const it of d.data || []) (gmap[it.id] = gmap[it.id] || []).push(g.name); } catch {}
    }));
  } catch {}
  const list = [...items.values()];
  const det = await Promise.all(list.map(it => jget('/catchup/' + it.id).catch(() => null)));
  const now = Date.now();
  return list.map((it, i) => {
    const c = det[i] || {}, cup = findKey(c, 'cup') || {}, im = it.images || c.images || {};
    const until = Date.parse(c.visible_until || '') || 0;
    const air = String(c.airtime || '').match(/(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)/);
    return ['duo:' + it.id + ':' + (it.slug || c.slug || ''), txt(it.title || c.title), c.year || '', Math.round((cup.duration || 0) / 60), '',
      abs(it.image) || pick(im, ['510x774', 'original']), pick(im, ['1440x645', '1200x630', 'original', '400x225']), txt(c.synopsis).slice(0, 600),
      gmap[it.id] || [], 'Duoplay', until ? Math.max(0, Math.floor((until - now) / 864e5)) : -1,
      air ? new Date(+air[1], air[2] - 1, +air[3], +air[4], +air[5]).getTime() : 0, []];
  }).filter(m => m[1]);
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
