// ERR Jupiter (tasuta, avalik): /api/iptv?f=jupiter            → { rows: [{ h, it: [[id, pealkiri, alapealkiri, pilt, tüüp]] }] }
//                                /api/iptv?f=jupiter&id=<id>   → { id, t, sub, d, img, url, drm, geo, eps: [[id, pealkiri, alapealkiri, pilt]], seasons: [[nimi, id]] }
// Andmed: services.err.ee (sama, mida kasutab jupiter.err.ee).
const API = 'https://services.err.ee/api/v2';
const HDR = { 'User-Agent': 'Mozilla/5.0 Koduvaade', Accept: 'application/json', Origin: 'https://jupiter.err.ee', Referer: 'https://jupiter.err.ee/' };

async function getJson(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(url, { headers: HDR, signal: ctrl.signal });
    return r.ok ? await r.json() : null;
  } catch { return null; } finally { clearTimeout(t); }
}

// Pilt: 600×338 (kood 17), muidu väiksem/suurem
function pic(x) {
  for (const k of ['photos', 'horizontalPhotos', 'verticalPhotos', 'heroImage', 'squarePhotos']) {
    const arr = Array.isArray(x && x[k]) ? x[k] : (x && x[k] && typeof x[k] === 'object' ? [x[k]] : []);
    for (const p of arr) {
      const t = p && p.photoTypes;
      if (!t) continue;
      for (const code of ['17', '34', '2']) if (t[code] && t[code].url) return t[code].url;
      if (p.photoUrlBase) return p.photoUrlBase;
    }
  }
  return '';
}
// Püstine plakat (400×600 või 180×270)
function vpic(x) {
  for (const k of ['verticalPhotos', 'photos', 'horizontalPhotos', 'squarePhotos']) {
    for (const p of Array.isArray(x && x[k]) ? x[k] : []) {
      const t = p && p.photoTypes; if (!t) continue;
      for (const code of ['80', '60']) if (t[code] && t[code].url) return t[code].url;
    }
  }
  return '';
}
const strip = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const https = (u) => (u && u.startsWith('//') ? 'https:' + u : u || '');

// Hooaegade puu → kõik "contents" listid
function walk(node, out) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(n => walk(n, out)); return; }
  if (Array.isArray(node.contents) && node.contents.length) out.push({ name: node.name || '', id: node.firstContentId || node.id, contents: node.contents });
  if (Array.isArray(node.items)) node.items.forEach(n => walk(n, out));
}

export default async function handler(req, res) {
  const id = String(req.query.id || '');
  if (!id) {
    const d = await getJson(`${API}/category/getByUrl?url=video&domain=jupiter.err.ee`);
    const fp = d && d.data && d.data.category && d.data.category.frontPage;
    if (!Array.isArray(fp)) return res.status(502).json({ error: 'err' });
    const rows = [];
    for (const r of fp) {
      if (!r || !r.header || !Array.isArray(r.data) || !r.data.length || r.liveBlock) continue;
      const it = r.data.filter(x => x && x.id && x.heading && x.hasActiveMedia !== false).slice(0, 30)
        .map(x => [String(x.id), strip(x.heading), strip(x.subHeading && x.subHeading !== x.heading ? x.subHeading : ''), pic(x), x.type || '', vpic(x)]);
      if (it.length >= 3) rows.push({ h: strip(r.header), it });
      if (rows.length >= 14) break;
    }
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json({ rows });
  }
  if (!/^\d{3,14}$/.test(id)) return res.status(400).json({ error: 'id' });
  const d = await getJson(`${API}/vodContent/getContentPageData?contentId=${id}`);
  const mc = d && d.data && d.data.mainContent;
  if (!mc) return res.status(502).json({ error: 'err' });
  const m = (Array.isArray(mc.medias) ? mc.medias : []).find(x => x && x.src) || null;
  const src = (m && m.src) || {};
  const lists = [];
  walk(d.data.seasonList, lists);
  const cur = lists.find(l => l.contents.some(c => String(c.id) === String(mc.id))) || lists[0];
  const eps = cur ? cur.contents.slice(0, 60).map(c => [String(c.id), strip(c.heading), strip(c.subHeading || (c.episode ? `${c.season ? c.season + '. hooaeg, ' : ''}${c.episode}. osa` : '')), pic(c)]) : [];
  const seasons = [];
  const sl = d.data.seasonList;
  if (sl && Array.isArray(sl.items)) for (const s of sl.items) if (s && s.firstContentId) seasons.push([strip(s.name), String(s.firstContentId)]);
  res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
  return res.status(200).json({
    id: String(mc.id),
    t: strip(mc.heading),
    sub: strip(mc.subHeading && mc.subHeading !== mc.heading ? mc.subHeading : (mc.episode ? `${mc.season ? mc.season + '. hooaeg, ' : ''}${mc.episode}. osa` : '')),
    d: strip(mc.lead || mc.body).slice(0, 600),
    img: pic(mc) || (mc.rootContent ? pic(mc.rootContent) : ''),
    url: https(src.hls || src.hls2 || src.hlsNew || src.file || ''),
    drm: !!(m && m.restrictions && m.restrictions.drm),
    geo: !!(m && m.restrictions && m.restrictions.geoBlock),
    series: mc.rootContent ? strip(mc.rootContent.heading) : '',
    eps, seasons: seasons.length > 1 ? seasons : [], season: cur ? cur.name : ''
  });
}
