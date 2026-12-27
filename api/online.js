// Aktiivsed vaatajad (koduvaade, spordileht). Hoitakse funktsiooni mälus (Upstash'i käske ei kulu).
// Iga seade saadab 30 s tagant märku: ?id=<seadme tunnus>&p=home|kaart|sport|iptv
// ?peek=1 – ainult loe nimekirja (spordileht koduvaate sees ei registreeri end teist korda).
import { createHash } from 'node:crypto';
import { kvCmd } from './_kv.js';

const activeClients = new Map();

// Külastuste ajalugu (Upstash): päeva kaupa, iga seadme külastus eraldi väljal, 31 päeva.
// IP-aadressi ega seadme tunnust ei salvestata – ainult lühike räsi, linn, riik, seade, leht, inimene/robot.
const HIST_DAYS = 31;
const lastWrite = new Map();
const tallinnDay = (t = Date.now()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Tallinn' }).format(new Date(t));
const hashId = id => createHash('sha256').update('kv-hist:' + id).digest('hex').slice(0, 10);
async function histWrite(clientId, v, now) {
  const w = lastWrite.get(clientId);
  if (w && now - w.at < 5 * 60000 && w.kind === v.kind && w.page === v.page) return;
  lastWrite.set(clientId, { at: now, kind: v.kind, page: v.page });
  const day = tallinnDay(now), key = 'online:h:' + day;
  const rec = { h: hashId(clientId), since: v.since, last: now, city: v.city, country: v.country, device: v.device, os: v.os, app: v.app, page: v.page, kind: v.kind };
  await kvCmd(['HSET', key, rec.h + '|' + v.since + '|' + v.page, JSON.stringify(rec)]);
  if (!w) await kvCmd(['EXPIRE', key, String(HIST_DAYS * 86400)]);
}
async function histRead(days) {
  const out = [];
  const now = Date.now();
  const list = await Promise.all(Array.from({ length: days }, (_, i) => tallinnDay(now - i * 86400000)).map(async day => {
    const r = await kvCmd(['HGETALL', 'online:h:' + day]);
    const recs = [];
    if (Array.isArray(r)) for (let i = 1; i < r.length; i += 2) { try { recs.push(JSON.parse(r[i])); } catch (_) {} }
    // üks rida seadme kohta päevas: esimene ja viimane kord, lehed, inimene/robot
    const by = new Map();
    for (const x of recs) {
      const g = by.get(x.h) || { ...x, pages: [], first: x.since, last: x.last };
      g.first = Math.min(g.first, x.since); g.last = Math.max(g.last, x.last);
      if (!g.pages.includes(x.page)) g.pages.push(x.page);
      if (x.kind === 'human' || (x.kind === 'unknown' && g.kind === 'bot')) g.kind = x.kind;
      if (x.city) { g.city = x.city; g.country = x.country; }
      by.set(x.h, g);
    }
    return { day, visits: [...by.values()].map(g => ({ h: g.h, first: g.first, last: g.last, city: g.city, country: g.country, device: g.device, os: g.os, app: g.app, pages: g.pages, kind: g.kind })).sort((a, b) => b.last - a.last) };
  }));
  for (const d of list) if (d.visits.length) out.push(d);
  return out;
}

function deviceOf(ua = '') {
  const app = /; wv\)|Koduvaade/i.test(ua);
  let d = 'Arvuti';
  if (/SHIELD|Android TV|AFT|BRAVIA|GoogleTV|Chromecast|SmartTV|Tizen|Web0S|webOS/i.test(ua)) d = 'Teler';
  else if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) d = 'Tahvel';
  else if (/iPhone|Android.*Mobile|Mobile/i.test(ua)) d = 'Telefon';
  const os = /SHIELD/i.test(ua) ? 'Shield' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Android/i.test(ua) ? 'Android' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : '';
  return { device: d, os, app };
}

// Inimene või robot: brauseri enda märgid (s=w → automaatne brauser, h → peata brauser, i → keegi on hiirt/klahve/puudet kasutanud)
// + robotite tuntud nimed seadme kirjelduses (user-agent).
const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|phantom|puppeteer|playwright|selenium|python|curl|wget|node-fetch|axios|go-http|java\/|okhttp|httpclient|lighthouse|pingdom|uptime|monitor/i;
function kindOf(ua = '', sig = '') {
  const m = ua.match(BOT_UA);
  if (m) return { kind: 'bot', why: 'robotiks end ise nimetanud (' + m[0] + ')' };
  if (sig.includes('w')) return { kind: 'bot', why: 'automaatselt juhitud brauser' };
  if (sig.includes('h')) return { kind: 'bot', why: 'nähtamatu (peata) brauser' };
  if (sig.includes('i')) return { kind: 'human', why: 'on hiirt, klahve või ekraani puudutanud' };
  return { kind: 'unknown', why: sig ? 'pole veel midagi liigutanud ega vajutanud' : 'vana lehe versioon' };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');

  if (req.query.hist) {
    const days = Math.max(1, Math.min(HIST_DAYS, parseInt(req.query.hist, 10) || 7));
    const mine = req.query.id ? hashId(String(req.query.id).slice(0, 40)) : '';
    const list = await histRead(days);
    for (const d of list) for (const v of d.visits) { v.me = v.h === mine; delete v.h; }
    return res.status(200).json({ ok: true, days: list });
  }

  const now = Date.now();
  const rawIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
  const ip = rawIp.split(',')[0].trim();
  const clientId = String(req.query.id || ip).slice(0, 40);

  if (!req.query.peek) {
    // Verceli automaatsed asukohapäised (IP järgi, linna täpsusega)
    const country = String(req.headers['x-vercel-ip-country'] || req.query.country || '').toUpperCase();
    const rawCity = req.headers['x-vercel-ip-city'] || req.query.city || '';
    let city = '';
    try { city = decodeURIComponent(rawCity); } catch (e) { city = rawCity; }
    const lat = parseFloat(req.query.lat || req.headers['x-vercel-ip-latitude']) || 58.3859;
    const lon = parseFloat(req.query.lon || req.headers['x-vercel-ip-longitude']) || 24.4971;
    const prev = activeClients.get(clientId);
    activeClients.set(clientId, {
      ip, time: now, since: prev && now - prev.time < 75000 ? prev.since : now,
      city, country, lat, lon, page: ['home', 'kaart', 'sport', 'iptv'].includes(req.query.p) ? req.query.p : 'home',
      ...deviceOf(req.headers['user-agent']),
      // kord inimeseks märgitud seade jääb inimeseks
      ...(prev && prev.kind === 'human' ? { kind: 'human', why: prev.why } : kindOf(req.headers['user-agent'] || '', String(req.query.s || '').slice(0, 8)))
    });
    try { await histWrite(clientId, activeClients.get(clientId), now); } catch (_) { /* ajalugu pole kohustuslik */ }
  }

  // Eemaldame seadmed, mis pole 75 sekundit märku andnud
  for (const [key, val] of activeClients.entries()) {
    if (now - val.time > 75000) activeClients.delete(key);
  }

  const values = [...activeClients.values()];
  const devices = values.length;
  const ips = new Set(values.map(v => v.ip)).size;

  // Koondame vaatajad linnade kaupa 3D maakera jaoks
  const cityMap = new Map();
  for (const v of values) {
    const key = `${v.city}_${v.country}`;
    const item = cityMap.get(key) || { city: v.city || 'Pärnu', country: v.country || 'EE', lat: v.lat, lon: v.lon, count: 0 };
    item.count++;
    cityMap.set(key, item);
  }

  // Infokasti jaoks: iga seade eraldi (IP-aadresse ega tunnuseid välja ei anta)
  const clients = [...activeClients.entries()].map(([id, v]) => ({
    me: id === clientId, city: v.city, country: v.country, device: v.device, os: v.os, app: v.app,
    page: v.page, kind: v.kind, why: v.why, minutes: Math.max(0, Math.round((now - v.since) / 60000))
  })).sort((a, b) => (b.me - a.me) || a.minutes - b.minutes);

  const humans = values.filter(v => v.kind === 'human').length, bots = values.filter(v => v.kind === 'bot').length;
  res.status(200).json({
    devices, humans, bots,
    ips,
    locations: [...cityMap.values()].sort((a, b) => b.count - a.count),
    clients
  });
}
