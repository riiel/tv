// Rakuten TV tasuta otsekanalid (FAST), Eesti turg.
// GET /api/iptv?f=raku → { ch: [[id, nimi, logo, žanr, klass]], epg: { 'raku:<id>': [[algus, lõpp, pealkiri, kirjeldus, pilt]] } }
// Video aadressi annab Rakuten ainult Eesti aadressile – seda küsib Android-äpp ise (IptvPlayerActivity), mitte server.
const G = 'https://gizmo.rakuten.tv/v3';
const MARKET = 'ee';
const CLASSES = [288, 156, 160, 162, 163];   // Eesti turu vanusekategooriad (igaühes osa kanaleid)
const H = { Accept: 'application/json', Origin: 'https://www.rakuten.tv', Referer: 'https://www.rakuten.tv/',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' };

async function j(url) {
  const r = await fetch(url, { headers: H, signal: AbortSignal.timeout(12000) });
  const t = await r.text(); let d = null; try { d = JSON.parse(t); } catch {}
  return { st: r.status, d, t: t.slice(0, 300) };
}
const iso = (t) => new Date(Math.floor(t / 36e5) * 36e5).toISOString();   // täistund (muu Rakutenile ei sobi)
const ms = (x) => { const t = Date.parse(x || ''); return isFinite(t) ? t : 0; };

async function list(cls, from, to) {
  const out = [];
  for (let p = 1; p <= 6; p++) {
    const q = `classification_id=${cls}&device_identifier=web&locale=en&market_code=${MARKET}&page=${p}&per_page=50` +
      `&epg_starts_at=${encodeURIComponent(from)}&epg_ends_at=${encodeURIComponent(to)}`;
    const l = await j(`${G}/live_channels?${q}`);
    const d = (l.d && l.d.data) || [];
    out.push(...d);
    const pg = l.d && l.d.meta && l.d.meta.pagination;
    if (!d.length || (pg && p >= pg.total_pages)) break;
  }
  return out;
}

export default async function handler(req, res) {
  if (req.query.dbg) {   // veaotsing: esimese kanali väljad
    const l = await j(`${G}/live_channels?classification_id=288&device_identifier=web&locale=en&market_code=${MARKET}&page=1&per_page=1` +
      `&epg_starts_at=${encodeURIComponent(iso(Date.now()))}&epg_ends_at=${encodeURIComponent(iso(Date.now() + 4 * 36e5))}`);
    res.setHeader('Cache-Control', 'no-store');
    const f = l.d && l.d.data && l.d.data[0];
    return res.status(200).json({ st: l.st, keys: f ? Object.keys(f) : null, lp: f && (f.live_programs || []).slice(0, 2), err: f ? undefined : l.t });
  }
  const now = Date.now();
  const from = iso(now - 3 * 36e5), to = iso(now + 12 * 36e5);
  const ch = [], epg = {}, seen = new Set();
  const lists = await Promise.all(CLASSES.map(c => list(c, from, to).then(l => [c, l]).catch(() => [c, []])));
  for (const [cls, l] of lists) for (const x of l) {
    if (!x || !x.id || seen.has(x.id)) continue;
    seen.add(x.id);
    const im = x.images || {};
    const tag = ((x.labels && x.labels.tags) || [])[0];
    ch.push([x.id, x.title || x.id, im.artwork_negative || im.artwork || '', tag ? tag.name : '', cls]);
    const lp = x.live_programs || [];
    if (lp.length) epg['raku:' + x.id] = lp.map(p => [ms(p.starts_at), ms(p.ends_at), (p.title || '') + (p.subtitle ? ': ' + p.subtitle : ''), (p.short_plot || p.plot || p.description || '').slice(0, 400),
      (p.images && (p.images.snapshot || p.images.artwork)) || '']).filter(p => p[0] && p[1] > now - 36e5).sort((a, b) => a[0] - b[0]);
  }
  if (!ch.length) return res.status(502).json({ error: 'upstream' });
  res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=1800, stale-while-revalidate=3600');
  return res.status(200).json({ ch, epg });
}
