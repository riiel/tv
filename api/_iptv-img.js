// GET /api/iptv?f=img&id=<kanal>  → AmazerTV kanalilogo (otse ei näita AmazerTV seda teistel lehtedel)
// GET /api/iptv?f=img&u=<aadress> → logo saidilt, mis brauseris pildi lugemist ei luba (CORS). Ainult loetletud saidid, ainult pildid.
const SAIDID = /(^|\.)(rakuten\.tv|wikimedia\.org|nocookie\.net|tmsimg\.com|pluto\.tv|postimg\.cc|ibb\.co|imgur\.com|plex\.tv|sky\.com|skycdp\.com|epgsky\.com|err\.ee|teliatv\.ee|elion\.ee)$|^(d2n0069hmnqmmx\.cloudfront\.net|jiotvimages\.cdn\.jio\.com|ltsk-cdn\.s3\.eu-west-1\.amazonaws\.com|raw\.githubusercontent\.com|play-lh\.googleusercontent\.com|yt3\.googleusercontent\.com|xstreamcp-assets-msp\.streamready\.in)$/;
async function valis(u, res) {
  const ei = (st) => { res.setHeader('Cache-Control', 'public, s-maxage=3600'); return res.status(st).end(); };
  let a; try { a = new URL(u); } catch { return ei(400); }
  if (a.protocol !== 'https:' || a.port || a.username || !SAIDID.test(a.hostname)) return ei(403);
  try {
    const r = await fetch(a, { redirect: 'manual', signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'Mozilla/5.0 Koduvaade', Accept: 'image/*' } });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !/^image\//.test(type) || +(r.headers.get('content-length') || 0) > 3e6) return ei(404);
    const buf = Buffer.from(await r.arrayBuffer()); if (buf.length > 3e6) return ei(404);
    res.setHeader('Content-Type', type);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    res.setHeader('Cache-Control', 'public, max-age=604800, s-maxage=2592000');
    return res.status(200).end(buf);
  } catch { return ei(502); }
}

export default async function handler(req, res) {
  if (req.query.u) return valis(String(req.query.u), res);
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
