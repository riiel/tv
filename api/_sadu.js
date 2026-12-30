// GET /api/laketemp?sadu=1 → { at, t0, v: [[mm tunnis, 144 tundi] × 117 punkti] }
// Kaardi vihmapilved: Open-Meteo sajuprognoos 13×9 võrgus. Kõik seadmed saavad sama prognoosi, mis vahetub iga poole tunni tagant (:00 ja :30).
// Hoiame Upstash'is; kui Open-Meteo ei vasta, anname viimase, kuni see on alla 3 tunni vana.
import { kvCmd } from './_kv.js';

export const RG = { x: 13, y: 9, lon: 20.2, lat: 60.3, dx: .77, dy: .47 };   // sama võrk mis index.html-is
const KEY = 'kodu:sadu', POOL = 30 * 60000;
let meeles = null;

export default async function sadu(res) {
  const now = Date.now(), osa = t => Math.floor(t / POOL);
  const saada = (d, sek) => { res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${sek}`); return res.status(200).json(d); };
  const jaanud = Math.max(20, Math.ceil(((osa(now) + 1) * POOL - now) / 1000));
  if (meeles && osa(meeles.at) === osa(now)) return saada(meeles, jaanud);
  let vana = null;
  try { vana = JSON.parse(await kvCmd(['GET', KEY])); } catch {}
  if (vana && osa(vana.at) === osa(now)) { meeles = vana; return saada(vana, jaanud); }
  const la = [], lo = [];
  for (let j = 0; j < RG.y; j++) for (let i = 0; i < RG.x; i++) { la.push((RG.lat - j * RG.dy).toFixed(2)); lo.push((RG.lon + i * RG.dx).toFixed(2)); }
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&hourly=precipitation&forecast_hours=144&timeformat=unixtime&timezone=GMT`, { signal: AbortSignal.timeout(9000) });
    const j = r.ok ? await r.json() : null;
    if (Array.isArray(j) && j.length === la.length) {
      const d = { at: now, t0: j[0].hourly.time[0] * 1000, v: j.map(p => p.hourly.precipitation.map(v => Math.round((v || 0) * 10) / 10)) };
      meeles = d; await kvCmd(['SET', KEY, JSON.stringify(d), 'EX', 10800]);
      return saada(d, jaanud);
    }
  } catch {}
  if (vana && now - vana.at < 3 * 3600000) return saada(vana, 120);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(502).json({ error: 'open-meteo' });
}
