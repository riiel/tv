// YouTube otsekanalid (nt Soccernet): GET /api/iptv?f=yt               → { store, ch: [{ id, name, vids: [[videoId, pealkiri, avaldatud ms]] }] }
//                                     GET /api/iptv?f=yt&add=<link|UC…>&pin  → lisa kanal;  &del=UC…&pin → eemalda
// Andmed YouTube'i avalikust RSS-voost; mängimine YouTube'i ametliku manustatud pleieriga.
import { checkPin } from './_iptv.js';
import { kvCmd } from './_kv.js';

const KEY = 'iptv:yt';
const okId = (s) => /^UC[A-Za-z0-9_-]{22}$/.test(s);
const ent = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

async function feed(id) {
  try {
    const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, { headers: { 'User-Agent': 'Mozilla/5.0 Koduvaade' } });
    if (!r.ok) return null;
    const x = await r.text();
    const name = ent((x.match(/<title>([^<]*)<\/title>/) || [])[1] || id);
    const vids = [];
    for (const m of x.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
      const e = m[1];
      const v = (e.match(/<yt:videoId>([^<]+)</) || [])[1];
      if (!v) continue;
      vids.push([v, ent((e.match(/<title>([^<]*)<\/title>/) || [])[1] || ''), Date.parse((e.match(/<published>([^<]+)</) || [])[1] || '') || 0]);
      if (vids.length >= 12) break;
    }
    return { id, name, vids };
  } catch { return null; }
}
async function list() {
  try { const a = JSON.parse((await kvCmd(['GET', KEY])) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  let ids = await list();
  const add = String(req.query.add || ''), del = String(req.query.del || '');
  if (add || del) {
    if (!checkPin(req, res)) return;
    if (del) ids = ids.filter(x => x !== del);
    if (add) {
      const id = (add.match(/UC[A-Za-z0-9_-]{22}/) || [])[0];
      if (!id || !okId(id)) return res.status(400).json({ error: 'id', msg: 'Kanali ID peab algama UC… (YouTube → kanal → Jaga → Kopeeri kanali ID)' });
      if (!(await feed(id))) return res.status(404).json({ error: 'notfound' });
      ids = [id, ...ids.filter(x => x !== id)];
    }
    const ok = (await kvCmd(['SET', KEY, JSON.stringify(ids.slice(0, 30))])) === 'OK';
    if (!ok) return res.status(500).json({ error: 'store' });
  }
  const ch = (await Promise.all(ids.map(feed))).filter(Boolean);
  return res.status(200).json({ ch });
}
