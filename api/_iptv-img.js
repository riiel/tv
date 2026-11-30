// GET /api/iptv?f=img&id=<kanal>  → AmazerTV kanalilogo (otse ei näita AmazerTV seda teistel lehtedel)
export default async function handler(req, res) {
  const id = String(req.query.id || '');
  if (!/^[a-z0-9]{2,40}$/.test(id)) return res.status(400).end();
  try {
    const r = await fetch(`https://www.amazertv.com/assets/img/channels/channel_${id}.png`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130 Safari/537.36', Referer: 'https://www.amazertv.com/', Accept: 'image/*' } });
    const type = r.headers.get('content-type') || '';
    if (req.query.dbg) return res.status(200).json({ st: r.status, type, len: r.headers.get('content-length'), url: r.url });
    if (!r.ok || !/^image\//.test(type)) { res.setHeader('Cache-Control', 'public, s-maxage=86400'); return res.status(404).end(); }
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'public, max-age=604800, s-maxage=2592000');
    return res.status(200).end(buf);
  } catch { return res.status(502).end(); }
}
