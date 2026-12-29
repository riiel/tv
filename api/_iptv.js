// Ühised abifunktsioonid IPTV API-dele (alakriipsuga fail ei ole Vercelis eraldi aadress).

export const UA = 'VLC/3.0.20 LibVLC/3.0.20';

// PIN kaitseb sinu playlisti: kui Vercelis on IPTV_PIN seatud, peab päring selle kaasa saatma.
// PIN-i võrdlus andestab tühikud otstes, suur/väike tähe ja täpitähtede kuju (telefoni klaviatuur lisab
// sageli tühiku lõppu või suure algustähe – 11.12 läks nii PIN Vercelis „valeks”).
const pinNorm = (s) => String(s || '').normalize('NFKC').trim().toLowerCase();
export const pinSame = (a, b) => pinNorm(a) !== '' && pinNorm(a) === pinNorm(b);
export function checkPin(req, res) {
  const need = process.env.IPTV_PIN;
  if (!need || !pinNorm(need)) return true;
  const got = (req.query && req.query.pin) || req.headers['x-iptv-pin'];
  if (pinSame(got, need)) return true;
  res.status(401).json({ error: 'pin' });
  return false;
}

// Lubame ainult tavalisi http/https aadresse, mitte kohalikku võrku.
export function safeUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  const h = u.hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') ||
      /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h) || /^169\.254\./.test(h) ||
      h === '0.0.0.0' || h === '[::1]' || h.startsWith('[fc') || h.startsWith('[fd')) return null;
  const allow = (process.env.IPTV_ALLOWED_HOSTS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  if (allow.length && !allow.some(a => h === a || h.endsWith('.' + a))) return null;
  return u;
}

const attr = (line, name) => {
  const m = line.match(new RegExp(name + '="([^"]*)"', 'i'));
  return m ? m[1].trim() : '';
};

const VOD_RE = /\/(movie|movies|series|vod)\//i;

// M3U → kompaktne massiiv [nimi, logo, grupp, url, tvgId]
export function parseM3U(text, { includeVod = false } = {}) {
  const lines = text.split(/\r?\n/);
  const out = [];
  let cur = null, grp = '';
  for (let raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF')) {
      const q = line.lastIndexOf('"');
      const comma = line.indexOf(',', q >= 0 ? q : 0);
      const name = (comma >= 0 ? line.slice(comma + 1) : '').trim() || attr(line, 'tvg-name');
      cur = { name, logo: attr(line, 'tvg-logo'), group: attr(line, 'group-title'), id: attr(line, 'tvg-id') };
      grp = '';
    } else if (line.startsWith('#EXTGRP:')) {
      grp = line.slice(8).trim();
    } else if (line.startsWith('#')) {
      continue;
    } else if (cur) {
      if (includeVod || !VOD_RE.test(line)) {
        out.push([cur.name || 'Kanal', cur.logo, cur.group || grp || 'Muu', line, cur.id]);
      }
      cur = null;
    }
  }
  return out;
}

// Täiskasvanute kanalid: nähtavad ainult õige lapselukukoodiga (?apin=...).
// Kood on Verceli muutujas IPTV_ADULT_PIN (kui seda pole, siis IPTV_PIN).
export const ADULT = /täiskasvan|adult|xxx|18\+/i;
export function adultOk(req) {
  const need = process.env.IPTV_ADULT_PIN || process.env.IPTV_PIN;
  return !!need && pinSame((req.query && req.query.apin) || '', need);
}

// AmazerTV päring. Vastus { st, data }: st = HTTP kood, 0 = ei vastanud õigel ajal, -1 = vastus pole JSON.
export async function amzGet(path, token, ms = 25000) {
  try {
    const r = await fetch('https://www.amazertv.com' + path, {
      headers: { Authorization: token, Accept: 'application/json', Origin: 'https://www.amazertv.com', Referer: 'https://www.amazertv.com/', 'User-Agent': 'Mozilla/5.0 Koduvaade' },
      signal: AbortSignal.timeout(ms) });
    if (!r.ok) return { st: r.status, data: null };
    const t = await r.text();
    try { return { st: r.status, data: JSON.parse(t) }; } catch { return { st: -1, data: null }; }
  } catch { return { st: 0, data: null }; }
}
// Vea põhjus lehele: olekukood ja (kui võti on JWT) millal see aegub. Võtit ennast ei saadeta.
export function amzViga(res, st, token) {
  let exp = 0;
  try { exp = (JSON.parse(Buffer.from(String(token).split('.')[1] || '', 'base64url').toString()).exp || 0) * 1000; } catch {}
  res.setHeader('Cache-Control', 'no-store');
  return res.status(502).json({ error: 'upstream', st, exp });
}
