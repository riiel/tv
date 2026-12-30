// GET /api/laketemp?sadu=1 → { at, t0, v: [[mm tunnis, 144 tundi] × 117 punkti] }
// Kaardi vihmapilved: Open-Meteo sajuprognoos 13×9 võrgus. Kõik seadmed saavad sama prognoosi, mis vahetub iga poole tunni tagant (:00 ja :30).
// Hoiame Upstash'is; kui Open-Meteo ei vasta, anname viimase, kuni see on alla 3 tunni vana.
// GET /api/laketemp?parl=1 → { at, t0, v: [96 tundi] } = stratosfääri (30/50/70 hPa, ~17–23 km) madalaim temperatuur Eesti kohal ja ümbruses,
// pärlmutterpilvede jaoks (tekivad alla −78°, värvilised jääpilved umbes −85° juures). Vahetub iga 3 tunni tagant.
import { kvCmd } from './_kv.js';

export const RG = { x: 13, y: 9, lon: 20.2, lat: 60.3, dx: .77, dy: .47 };   // sama võrk mis index.html-is
const OM = 'https://api.open-meteo.com/v1/forecast?timeformat=unixtime&timezone=GMT';
const kysi = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(9000) }); return r.ok ? r.json() : null; };
const meeles = {};

// Ühine vastus kõigile seadmetele: mälu → Upstash → allikas; tõrke korral viimane, kuni see on alla `vana` ms vana
async function uhine(res, key, pool, vanus, tee) {
  const now = Date.now(), osa = t => Math.floor(t / pool);
  const saada = (d, sek) => { res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${sek}`); return res.status(200).json(d); };
  const jaanud = Math.max(20, Math.min(1800, Math.ceil(((osa(now) + 1) * pool - now) / 1000)));
  if (meeles[key] && osa(meeles[key].at) === osa(now)) return saada(meeles[key], jaanud);
  let vana = null;
  try { vana = JSON.parse(await kvCmd(['GET', key])); } catch {}
  if (vana && osa(vana.at) === osa(now)) { meeles[key] = vana; return saada(vana, jaanud); }
  try {
    const x = await tee();
    if (x) {
      const d = { at: now, ...x };
      meeles[key] = d; await kvCmd(['SET', key, JSON.stringify(d), 'EX', Math.round(vanus / 1000)]);
      return saada(d, jaanud);
    }
  } catch {}
  if (vana && now - vana.at < vanus) return saada(vana, 120);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(502).json({ error: 'open-meteo' });
}

export default function sadu(res) {
  return uhine(res, 'kodu:sadu', 30 * 60000, 3 * 3600000, async () => {
    const la = [], lo = [];
    for (let j = 0; j < RG.y; j++) for (let i = 0; i < RG.x; i++) { la.push((RG.lat - j * RG.dy).toFixed(2)); lo.push((RG.lon + i * RG.dx).toFixed(2)); }
    const j = await kysi(`${OM}&latitude=${la}&longitude=${lo}&hourly=precipitation&forecast_hours=144`);
    return Array.isArray(j) && j.length === la.length ? { t0: j[0].hourly.time[0] * 1000, v: j.map(p => p.hourly.precipitation.map(v => Math.round((v || 0) * 10) / 10)) } : null;
  });
}

// 20 km kõrgusel pilv paistab kuni ~250 km kaugusele, seepärast mitu punkti Eesti ümber
const PP = [[58.6, 25], [59.5, 21.5], [57.5, 21.5], [61, 24], [57.3, 27.5], [60.5, 28]];
export function parl(res) {
  return uhine(res, 'kodu:parl', 3 * 3600000, 12 * 3600000, async () => {
    const T = ['temperature_30hPa', 'temperature_50hPa', 'temperature_70hPa'];
    const j = await kysi(`${OM}&latitude=${PP.map(p => p[0])}&longitude=${PP.map(p => p[1])}&hourly=${T}&forecast_hours=96`);
    if (!Array.isArray(j) || !j[0]?.hourly?.time) return null;
    const v = j[0].hourly.time.map((_, h) => { const a = j.flatMap(p => T.map(k => p.hourly[k]?.[h])).filter(Number.isFinite); return a.length ? Math.round(Math.min(...a) * 10) / 10 : null; });
    return v.some(x => x !== null) ? { t0: j[0].hourly.time[0] * 1000, v } : null;
  });
}
