// GET /api/iptv?f=logos → { "<tvg-id>": "https://...logo.png", ... }
// Logod tulevad avalikust iptv-org kanalite andmebaasist. Vahemälus nädal aega.
import TEMPLATE from './_kanalid.js';
import MAP from './_epgmap.js';

async function getJson(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 25000);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    return r.ok ? await r.json() : null;
  } catch { return null; } finally { clearTimeout(t); }
}

const norm = (s) => String(s || '').toLowerCase().replace(/&/g, 'and')
  .replace(/\b(fhd|uhd|hd|sd|uk|\(uk\)|channel|tv)\b/g, '').replace(/[^a-z0-9+]/g, '');

// Mõne kanali nimi on andmebaasis teistsugune
const ALIAS = {
  'go sport 1': 'go3 sport 1', 'go sport 2': 'go3 sport 2', 'go sport open': 'go3 sport open',
  'duo 3': 'duo 3', 'tv1000': 'go3 films', 'fx life': 'fx life', 'national geo': 'national geographic',
  'sky movies drama hd': 'sky cinema drama', 'sky movies hits hd': 'sky cinema hits', 'sky movies premiere hd': 'sky cinema premiere',
  'sky movies thriller hd': 'sky cinema thriller', 'sky movies action hd': 'sky cinema action',
  'sky movies scifi & hor hd': 'sky cinema sci-fi horror', 'premier sport 1 fhd (uk)': 'premier sports 1',
  'premier sport 2 fhd (uk)': 'premier sports 2', 'tnt sports 1 fhd': 'tnt sports 1', 'tnt sports 2 fhd': 'tnt sports 2',
  'tnt sports 3 fhd': 'tnt sports 3', 'tnt sports espn fhd': 'tnt sports 4', 'gold': 'u&gold', 'alibi': 'u&alibi',
  'crime+inv hd': 'crime+investigation', 'bbc': 'bbc world news', 'uk mtv': 'mtv', 'tlc': 'tlc'
};

export default async function handler(req, res) {
  const [channels, logos] = await Promise.all([
    getJson('https://iptv-org.github.io/api/channels.json'),
    getJson('https://iptv-org.github.io/api/logos.json')
  ]);
  if (!Array.isArray(channels) || !Array.isArray(logos)) return res.status(502).json({});

  // Parim logo igale iptv-org kanalile: põhivoog, PNG/SVG, suurim
  const best = {};
  for (const l of logos) {
    if (!l || !l.channel || !l.url) continue;
    const score = (l.feed ? 0 : 1000000) + (/svg|png/i.test(l.format || '') ? 100000 : 0) + (l.width || 0);
    if (!best[l.channel] || score > best[l.channel].score) best[l.channel] = { score, url: l.url };
  }
  const byName = {};
  for (const c of channels) {
    if (!best[c.id]) continue;
    for (const n of [c.name, ...(c.alt_names || [])]) {
      const k = norm(n);
      if (k) (byName[k] = byName[k] || []).push(c);
    }
  }

  const out = {};
  for (const line of TEMPLATE.split('\n')) {
    if (!line.startsWith('#EXTINF')) continue;
    const id = (line.match(/tvg-id="([^"]*)"/) || [])[1];
    const group = (line.match(/group-title="([^"]*)"/) || [])[1] || '';
    const name = line.slice(line.lastIndexOf(',') + 1).trim();
    const x = MAP[id] && MAP[id].x;
    if (x && best[x]) { out[id] = best[x].url; continue; }
    const cands = byName[norm(ALIAS[name.toLowerCase()] || name)] || [];
    if (!cands.length) continue;
    const pref = (group === 'UK kanalid' || /tvg-country="UK"/.test(line)) ? ['UK', 'GB'] : ['EE', 'LV', 'LT', 'FI', 'UK', 'GB'];
    cands.sort((a, b) => {
      const ia = pref.indexOf(a.country), ib = pref.indexOf(b.country);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    out[id] = best[cands[0].id].url;
  }
  res.setHeader('Cache-Control', 'public, s-maxage=604800, stale-while-revalidate=604800');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.status(200).json(out);
}
