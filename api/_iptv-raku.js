// Rakuten TV tasuta otsekanalid (FAST). /api/iptv?f=raku&dbg=1 → kontroll (ainult olekud, ei aadresse)
const G = 'https://gizmo.rakuten.tv/v3';
const H = { Accept: 'application/json', 'Content-Type': 'application/json', Origin: 'https://www.rakuten.tv', Referer: 'https://www.rakuten.tv/', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' };
async function j(url, opt) {
  const r = await fetch(url, Object.assign({ headers: H, signal: AbortSignal.timeout(12000) }, opt || {}));
  const t = await r.text(); let d = null; try { d = JSON.parse(t); } catch {}
  return { st: r.status, d, t: t.slice(0, 240) };
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const out = {};
  if (req.query.keys) {
    const l = await j(`${G}/live_channels?classification_id=288&device_identifier=web&locale=en&market_code=ee&page=1&per_page=2`);
    return res.status(200).json({ st: l.st, first: l.d && l.d.data && l.d.data[0], meta: l.d && l.d.meta });
  }
  if (req.query.all) {   // kõik kanalid (nimi + žanr), kõik lehed
    const cls = +req.query.c || 288, m2 = String(req.query.m || 'ee').replace(/[^a-z]/g, '').slice(0, 2), all = [];
    for (let p = 1; p <= 8; p++) {
      const l = await j(`${G}/live_channels?classification_id=${cls}&device_identifier=web&locale=en&market_code=${m2}&page=${p}&per_page=50`);
      const d = (l.d && l.d.data) || [];
      for (const x of d) all.push([x.title, ((x.genres || x.categories || [])[0] || {}).name || (x.live_channel_category && x.live_channel_category.name) || '', x.channel_number || '']);
      if (d.length < 50) break;
    }
    res.setHeader('Cache-Control', 'public, s-maxage=3600');
    return res.status(200).json({ n: all.length, ch: all });
  }
  const m = String(req.query.m || 'ee').replace(/[^a-z]/g, '').slice(0, 2);
  try {
    const s = await j(`${G}/me/start?device_identifier=web&locale=en&market_code=${m}`);
    const d = s.d && s.d.data || {};
    out.start = { st: s.st, market: d.market && d.market.code, cls: d.market && d.market.classification && d.market.classification.id, err: s.st !== 200 ? s.t : undefined };
    const cls = +req.query.c || 156;   // Eesti turu vanusekategooria (leitud: 156, 160, 162, 163, 288)
    const l = await j(`${G}/live_channels?classification_id=${cls}&device_identifier=web&locale=en&market_code=${m}&page=1&per_page=50`);
    const ch = (l.d && l.d.data) || [];
    out.list = { st: l.st, n: ch.length, ex: ch.slice(0, 8).map(x => x.title), err: l.st !== 200 ? l.t : undefined };
    if (ch[0]) {
      const body = { audio_language: 'ENG', audio_quality: '2.0', classification_id: cls, content_id: ch[0].id, content_type: 'live_channels', device_serial: 'not implemented', player: 'web:HLS-NONE:NONE', strict_video_quality: false, subtitle_language: 'MIS', video_type: 'stream' };
      const s2 = await j(`${G}/avod/streamings?classification_id=${cls}&device_identifier=web&device_stream_audio_quality=2.0&device_stream_hdr_type=NONE&device_stream_video_quality=FHD&disable_dash_legacy_packages=false&locale=en&market_code=${m}`, { method: 'POST', body: JSON.stringify(body) });
      const inf = s2.d && s2.d.data && s2.d.data.stream_infos && s2.d.data.stream_infos[0];
      out.stream = { st: s2.st, url: !!(inf && inf.url), drm: !!(inf && inf.license_url), host: inf && inf.url ? new URL(inf.url).host : undefined, err: inf ? undefined : s2.t };
      if (inf && inf.url) { const p = await fetch(inf.url, { headers: { 'User-Agent': H['User-Agent'] }, signal: AbortSignal.timeout(10000) }); out.pl = { st: p.status, cors: p.headers.get('access-control-allow-origin'), head: (await p.text()).slice(0, 120) }; }
    }
  } catch (e) { out.err = String(e && e.message || e); }
  return res.status(200).json(out);
}
