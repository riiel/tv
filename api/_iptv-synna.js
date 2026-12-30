// Pere sünnipäevad koduvaatele: /api/iptv?f=synna (GET loeb, POST {l, at} salvestab). Leht ja hoidla on avalikud,
// seepärast on nimed ja kuupäevad ainult Upstash'is (iptv:synna) ja IPTV PIN-i taga, mitte koodis.
import { checkPin } from './_iptv.js';
import { kv, kvCmd } from './_kv.js';

const KEY = 'iptv:synna', TEEMAD = ['pallid', 'lilled', 'mang', 'ralli'];
const puhas = (l) => (Array.isArray(l) ? l : []).slice(0, 12).map(x => ({
  id: String(x && x.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 12), n: String(x && x.n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 20),
  d: Math.round(+(x && x.d)), k: Math.round(+(x && x.k)), t: TEEMAD.includes(x && x.t) ? x.t : 'pallid', s: /^spotify:track:[A-Za-z0-9]{10,40}$/.test(x && x.s) ? x.s : ''
})).filter(x => x.id && x.n && x.d >= 1 && x.d <= 31 && x.k >= 1 && x.k <= 12);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.IPTV_PIN) return res.status(403).json({ error: 'nopin' });
  if (!checkPin(req, res)) return;
  if (!kv()) return res.status(503).json({ error: 'nokv' });
  let doc = { l: [], at: 0 };
  try { const raw = await kvCmd(['GET', KEY]); if (raw) doc = JSON.parse(raw); } catch {}
  if (req.method === 'POST') {
    let b = req.body; if (typeof b === 'string' || Buffer.isBuffer(b)) { try { b = JSON.parse(String(b)); } catch { b = null; } }
    if (!b || !Array.isArray(b.l)) return res.status(400).json({ error: 'body' });
    const at = Math.min(Date.now(), +b.at || 0);
    if (at > (doc.at || 0)) { doc = { l: puhas(b.l), at }; if (await kvCmd(['SET', KEY, JSON.stringify(doc)]) == null) return res.status(503).json({ error: 'kv' }); }
  }
  return res.status(200).json(doc);
}
