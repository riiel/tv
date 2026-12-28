// Eleringi börsihinnad. /api/elering?start=...&end=... = päring edasi, /api/elering?paevad=30 = viimaste päevade keskmised
// Vastus: { paevad: [{ d: 'YYYY-MM-DD', avg }] }  (Eesti, €/MWh ilma käibemaksuta, vanem ees, tänane päev ei ole sees)
const URL_NPS = 'https://dashboard.elering.ee/api/nps/price?';
const paevEestis = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Tallinn' });

async function keskmised(n, res) {
  const now = Date.now(), q = new URLSearchParams({ start: new Date(now - (n + 1) * 864e5).toISOString(), end: new Date(now).toISOString() });
  const r = await fetch(URL_NPS + q); if (!r.ok) throw new Error('HTTP ' + r.status);
  const m = new Map(), tana = paevEestis.format(now);
  for (const v of (await r.json())?.data?.ee || []) {
    const p = Number(v.price), t = Number(v.timestamp) * 1000; if (!Number.isFinite(p) || !t) continue;
    const d = paevEestis.format(t); if (d >= tana) continue; const b = m.get(d) || [0, 0]; b[0] += p; b[1]++; m.set(d, b);
  }
  const paevad = [...m].sort((a, b) => a[0] < b[0] ? -1 : 1).slice(-n).map(([d, b]) => ({ d, avg: Math.round(b[0] / b[1] * 100) / 100 }));
  res.setHeader('Cache-Control', paevad.length ? 's-maxage=3600, stale-while-revalidate=21600' : 's-maxage=60');
  res.status(200).json({ paevad });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET');
  try {
    if (req.query.paevad) return await keskmised(Math.max(1, Math.min(31, Math.round(Number(req.query.paevad)) || 30)), res);
    const response = await fetch(URL_NPS + new URLSearchParams(req.query).toString());
    res.status(200).json(await response.json());
  } catch (error) {
    res.status(500).json({ error: 'Eleringi päring ebaõnnestus' });
  }
}
