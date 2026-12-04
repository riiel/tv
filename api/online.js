// Aktiivsed vaatajad (koduvaade, spordileht). Hoitakse funktsiooni mälus (Upstash'i käske ei kulu).
// Iga seade saadab 30 s tagant märku: ?id=<seadme tunnus>&p=home|sport
// ?peek=1 – ainult loe nimekirja (spordileht koduvaate sees ei registreeri end teist korda).
const activeClients = new Map();

function deviceOf(ua = '') {
  const app = /; wv\)|Koduvaade/i.test(ua);
  let d = 'Arvuti';
  if (/SHIELD|Android TV|AFT|BRAVIA|GoogleTV|Chromecast|SmartTV|Tizen|Web0S|webOS/i.test(ua)) d = 'Teler';
  else if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) d = 'Tahvel';
  else if (/iPhone|Android.*Mobile|Mobile/i.test(ua)) d = 'Telefon';
  const os = /SHIELD/i.test(ua) ? 'Shield' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Android/i.test(ua) ? 'Android' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : '';
  return { device: d, os, app };
}

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');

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
      city, country, lat, lon, page: ['home', 'sport', 'iptv'].includes(req.query.p) ? req.query.p : 'home',
      ...deviceOf(req.headers['user-agent'])
    });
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
    page: v.page, minutes: Math.max(0, Math.round((now - v.since) / 60000))
  })).sort((a, b) => (b.me - a.me) || a.minutes - b.minutes);

  res.status(200).json({
    devices,
    ips,
    locations: [...cityMap.values()].sort((a, b) => b.count - a.count),
    clients
  });
}
