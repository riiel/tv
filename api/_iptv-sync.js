// Profiili sünkroonimine: Jätka vaatamist (v), vaadatud osad (s), lemmikud (f) ja lemmikkanalid (c) kõigis seadmetes.
// /api/iptv?f=sync&p=<profiil>  (POST: seadme olek → ühendatud olek tagasi; GET: ainult loeb)
// Igal kirjel on aeg (at); uuem võidab. Kustutamised tulevad "hauakividena" (<col>d: {võti: aeg}).
// Andmed on Upstash Redis'es ja ainult PIN-iga (IPTV_PIN peab olema seatud).
import { checkPin } from './_iptv.js';
import { kv, kvCmd } from './_kv.js';

const COLS = { v: 40, s: 800, f: 400, c: 300, y: 300 };   // y = YouTube'i videod (koht / vaadatud)   // c = lemmikkanalid (kanali id)   // kui palju kirjeid igas loendis hoitakse
const DAY = 864e5;

function clean(p) {
  return String(p || '').toLowerCase().normalize('NFKC').replace(/[^a-z0-9äöüõšž_-]/g, '').slice(0, 24);
}

function merge(doc, inc, now) {
  const out = { dev: doc.dev || {} };
  for (const c of Object.keys(COLS)) {
    const items = Object.assign({}, doc[c]), dels = Object.assign({}, doc[c + 'd']);
    for (const [k, it] of Object.entries((inc && inc[c]) || {})) {
      if (!it || typeof it !== 'object' || k.length > 200) continue;
      if (JSON.stringify(it).length > 6000) continue;
      const at = +it.at || 0;
      if (at > now + DAY) continue;
      if (!items[k] || at > (+items[k].at || 0)) items[k] = it;
    }
    for (const [k, a] of Object.entries((inc && inc[c + 'd']) || {})) {
      const at = +a || 0;
      if (k.length <= 200 && at <= now + 6e4 && at > (dels[k] || 0)) dels[k] = at;
    }
    for (const k of Object.keys(dels)) {
      if (items[k] && (+items[k].at || 0) <= dels[k]) delete items[k];
      if (now - dels[k] > 90 * DAY) delete dels[k];
    }
    out[c] = Object.fromEntries(Object.entries(items).sort((a, b) => (+b[1].at || 0) - (+a[1].at || 0)).slice(0, COLS[c]));
    out[c + 'd'] = Object.fromEntries(Object.entries(dels).sort((a, b) => b[1] - a[1]).slice(0, 2000));
  }
  return out;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  // Ilma PIN-ita oleks kõigi vaatamisajalugu avalik – siis sünkroonimist ei ole
  if (!process.env.IPTV_PIN) return res.status(403).json({ error: 'nopin' });
  if (!checkPin(req, res)) return;
  if (!kv()) return res.status(503).json({ error: 'nokv' });
  const p = clean(req.query.p) || 'kodu';
  const key = 'iptv:sync:' + p;
  let doc = {};
  try { const raw = await kvCmd(['GET', key]); if (raw) doc = JSON.parse(raw); } catch { doc = {}; }
  if (req.method === 'POST') {
    let inc = req.body;
    if (typeof inc === 'string' || Buffer.isBuffer(inc)) { try { inc = JSON.parse(String(inc)); } catch { inc = null; } }
    if (!inc || typeof inc !== 'object') return res.status(400).json({ error: 'body' });
    const now = Date.now();
    doc = merge(doc, inc, now);
    if (inc.dev && inc.dev.id) {
      const id = String(inc.dev.id).replace(/[^a-z0-9]/gi, '').slice(0, 16);
      if (id) doc.dev[id] = { n: String(inc.dev.n || '').slice(0, 40), at: now };
      doc.dev = Object.fromEntries(Object.entries(doc.dev).filter(([, d]) => now - (d.at || 0) < 120 * DAY).sort((a, b) => b[1].at - a[1].at).slice(0, 12));
    }
    doc.ts = now;
    const ok = await kvCmd(['SET', key, JSON.stringify(doc)]);
    if (ok == null) return res.status(503).json({ error: 'kv' });
  }
  return res.status(200).json(Object.assign({ p }, doc));
}
