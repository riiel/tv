// Järve pinnavee temperatuur Soome keskkonnainstituudi (SYKE) hüdroloogia API-st.
// Leiab etteantud asukohale lähima mõõtejaama, millel on viimase 10 päeva jooksul mõõtmisi.
// Kasutus: /api/laketemp?lat=61.168&lon=25.552&lake=Vesijärvi (lake on valikuline)
// Vastus: { temp, time, station, lake, municipality, km, nearby: [...] }  (temp °C; puudumisel null)
//
// Eesti järved: /api/laketemp?ee=1 → { lakes: { peipsi|vorts|tamula: { temp, station, kus, time } }, tried }
// Allikas: Keskkonnaagentuur, ilmateenistus.ee (tasuta, allikale tuleb viidata). Kõigepealt vaatluste XML, puuduvad väärtused siseveekogude tabelist.

import sadu, { parl } from './_sadu.js';

const BASE = 'https://rajapinnat.ymparisto.fi/api/Hydrologiarajapinta/1.2/odata';

// SYKE koordinaadid on kujul DDMMSS (nt "611012" = 61°10'12")
function ddmmss(v) {
  const s = String(v ?? '').replace(/[^0-9]/g, '');
  if (s.length < 5) return null;
  const sec = Number(s.slice(-2)), min = Number(s.slice(-4, -2)), deg = Number(s.slice(0, -4));
  if (![sec, min, deg].every(Number.isFinite) || min >= 60 || sec >= 60) return null;
  return deg + min / 60 + sec / 3600;
}

function km(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * r / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lon2 - lon1) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

async function getJson(url, ms = 9000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    // SYKE ei luba $format parameetrit, vorming valitakse Accept päisega
    const r = await fetch(url, { signal: c.signal, headers: { Accept: 'application/json', 'User-Agent': 'koduvaade-tv (vercel)' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

const EE = {
  peipsi: [['Mustvee', 'Mustvees'], ['Mehikoorma', 'Mehikoormas'], ['Praaga', 'Praagal']],
  vorts: [['Rannu-Jõesuu', 'Rannu-Jõesuus']],
  tamula: [['Roosisaare', 'Roosisaares']]
};
const EE_XML = 'https://www.ilmateenistus.ee/ilma_andmed/xml/observations.php';
const EE_TABEL = 'https://www.ilmateenistus.ee/siseveed/vaatlusandmed/tabel/';

async function getText(url, ms = 9000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; koduvaade-tv; vercel)' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const b = Buffer.from(await r.arrayBuffer()), u = b.toString('utf8');
    return u.includes('\uFFFD') ? b.toString('latin1') : u;
  } finally { clearTimeout(t); }
}

const puhas = s => String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&otilde;/g, 'õ').replace(/&auml;/g, 'ä').replace(/\s+/g, ' ').trim();
// Tühi väli tähendab, et jaam ei mõõda; imelikud väärtused jätame välja
const vesi = s => { const p = puhas(s).replace(',', '.').replace('−', '-'), v = Number(p); return p && Number.isFinite(v) && v > -2 && v < 36 ? v : null; };

// [{ n: jaam, v: veetemperatuur }] + vaatluse aeg
export function loeXml(x) {
  const rows = [...x.matchAll(/<station>([\s\S]*?)<\/station>/g)].map(m => { const g = k => (m[1].match(new RegExp(`<${k}>([\\s\\S]*?)</${k}>`)) || [])[1]; return { n: puhas(g('name')), v: vesi(g('watertemperature')) }; });
  return { rows, time: Number((x.match(/<observations[^>]*timestamp="(\d+)"/) || [])[1]) * 1000 || null };
}
export function loeTabel(x) {
  const rows = [...x.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(m => [...m[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(c => puhas(c[1])));
  const h = rows.find(r => r.some(c => /veetemperatuur|water temperature/i.test(c))), i = h ? h.findIndex(c => /veetemperatuur|water temperature/i.test(c)) : -1;
  const t = puhas(x).match(/UTC\D{0,12}(\d\d)\.(\d\d)\.(\d{4})\s+(\d\d):(\d\d)|(\d\d)\.(\d\d)\.(\d{4})\s+(\d\d):(\d\d)\s*UTC/), k = t ? t.slice(1).filter(Boolean).map(Number) : null;
  return { rows: i < 0 ? [] : rows.filter(r => r !== h && r.length === h.length).map(r => ({ n: r[1], v: vesi(r[i]) })), time: k ? Date.UTC(k[2], k[1] - 1, k[0], k[3], k[4]) : null };
}

async function eesti(res) {
  const lakes = {}, tried = [];
  for (const [url, loe] of [[EE_XML, loeXml], [EE_TABEL, loeTabel]]) {
    if (Object.keys(EE).every(k => lakes[k])) break;
    try {
      const { rows, time } = loe(await getText(url));
      for (const k of Object.keys(EE)) if (!lakes[k]) for (const [n, kus] of EE[k]) { const x = rows.find(r => r.n === n && r.v !== null); if (x) { lakes[k] = { temp: x.v, station: n, kus, time }; break; } }
      tried.push({ ok: true, rows: rows.length, vesi: rows.filter(r => r.v !== null).length });
    } catch (e) { tried.push({ ok: false, error: String(e && e.name === 'AbortError' ? 'timeout' : (e && e.message || e)) }); }
  }
  res.setHeader('Cache-Control', Object.keys(lakes).length ? 's-maxage=900, stale-while-revalidate=3600' : 's-maxage=60');
  return res.status(200).json({ lakes, tried });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
  if (req.query.sadu) return sadu(res);
  if (req.query.parl) return parl(res);
  if (req.query.ee) return eesti(res);
  const lat = Number(req.query.lat), lon = Number(req.query.lon);
  const maxKm = Number(req.query.max) || 60;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return res.status(400).json({ temp: null, error: 'lat ja lon puuduvad' });

  const since = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 19);
  const urls = [
    `${BASE}/LampoPintavesi?$filter=${encodeURIComponent(`Aika ge datetime'${since}'`)}&$orderby=Aika%20desc&$top=3000&$expand=Paikka`,
    `${BASE}/LampoPintavesi?$orderby=Aika%20desc&$top=3000&$expand=Paikka`
  ];

  const tried = [];
  for (const url of urls) {
    try {
      const data = await getJson(url);
      const rows = Array.isArray(data?.value) ? data.value : [];
      // viimane mõõtmine iga jaama kohta
      const latest = new Map();
      for (const row of rows) {
        const id = row.Paikka_Id;
        const val = Number(row.Arvo);
        if (id == null || !Number.isFinite(val) || !row.Aika) continue;
        const prev = latest.get(id);
        if (!prev || String(row.Aika) > String(prev.Aika)) latest.set(id, row);
      }
      const stations = [];
      for (const row of latest.values()) {
        const p = row.Paikka || {};
        const sLat = ddmmss(p.KoordLat), sLon = ddmmss(p.KoordLong);
        if (sLat === null || sLon === null) continue;
        stations.push({
          temp: Math.round(Number(row.Arvo) * 10) / 10,
          time: row.Aika,
          station: p.Nimi || null,
          lake: p.JarviNimi || null,
          municipality: p.KuntaNimi || null,
          km: Math.round(km(lat, lon, sLat, sLon) * 10) / 10
        });
      }
      stations.sort((a, b) => a.km - b.km);
      tried.push({ ok: true, rows: rows.length, stations: stations.length });
      // Eelista sama järve jaama (nt Vesijärv, mitte kõrvalasuv Päijänne), muidu lähim
      const wantLake = String(req.query.lake || '').toLowerCase();
      const best = (wantLake && stations.find(s => s.km <= maxKm && String(s.lake || s.station || '').toLowerCase().includes(wantLake)))
        || stations.find(s => s.km <= maxKm) || null;
      return res.status(200).json({ ...(best || { temp: null }), nearby: stations.slice(0, 5), tried });
    } catch (e) {
      tried.push({ ok: false, error: String(e && e.name === 'AbortError' ? 'timeout' : (e && e.message || e)) });
    }
  }
  return res.status(200).json({ temp: null, nearby: [], tried });
}
