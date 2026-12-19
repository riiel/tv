// YouTube otsekanalid (nt Soccernet): GET /api/iptv?f=yt               → { store, ch: [{ id, name, vids: [[videoId, pealkiri, avaldatud ms, kestus „12:34”]] }] }
//                                     GET /api/iptv?f=yt&add=<link|UC…>&pin  → lisa kanal;  &del=UC…&pin → eemalda
// Andmed YouTube'i avalikust RSS-voost; mängimine YouTube'i ametliku manustatud pleieriga.
import { checkPin } from './_iptv.js';
import { kvCmd } from './_kv.js';

const KEY = 'iptv:yt';
// Vaikimisi kanalid (YouTube'i @nimi)
const SEED = ['@SoccernetEE'];

// @nimi või link → kanali ID (UC…) YouTube'i avalikult kanalilehelt
async function resolve(s) {
  const id = (String(s).match(/UC[A-Za-z0-9_-]{22}/) || [])[0];
  if (id) return id;
  const h = (String(s).match(/@[A-Za-z0-9._-]{2,}/) || [])[0];
  if (!h) return null;
  const cached = await kvCmd(['GET', 'iptv:yth:' + h.toLowerCase()]);
  if (cached) return cached;
  try {
    const r = await fetch('https://www.youtube.com/' + h, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130 Safari/537.36', 'Accept-Language': 'et,en;q=0.8' } });
    const t = await r.text();
    const m = t.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[A-Za-z0-9_-]{22})"/) || t.match(/"(?:externalId|channelId)":"(UC[A-Za-z0-9_-]{22})"/);
    if (m) { await kvCmd(['SET', 'iptv:yth:' + h.toLowerCase(), m[1]]); return m[1]; }
  } catch {}
  return null;
}
const okId = (s) => /^UC[A-Za-z0-9_-]{22}$/.test(s);
const ent = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

async function feed(id) {
  try {
    const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, { headers: { 'User-Agent': 'Mozilla/5.0 Koduvaade' } });
    if (!r.ok) return null;
    const x = await r.text();
    const name = ent((x.match(/<title>([^<]*)<\/title>/) || [])[1] || id);
    const vids = [];
    for (const m of x.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
      const e = m[1];
      const v = (e.match(/<yt:videoId>([^<]+)</) || [])[1];
      if (!v) continue;
      vids.push([v, ent((e.match(/<title>([^<]*)<\/title>/) || [])[1] || ''), Date.parse((e.match(/<published>([^<]+)</) || [])[1] || '') || 0]);
      if (vids.length >= 12) break;
    }
    return { id, name, vids };
  } catch { return null; }
}
// Videote kestus: RSS-is seda pole → kanali avalikult videolehelt (/videos, /streams). Kestus ei muutu, hoiame Upstash'is.
const DUR = 'iptv:ytd4';
function parseDur(html, want) {
  // Ainult video enda kaardi seest (videoRenderer → lengthText; uuem lockupViewModel → pildi märk),
  // muidu võib kestus tulla naaberkaardilt (05.12: Vaprus „Üks ühele” sai teise video kestuse)
  const out = {}, D = '(\\d{1,2}:\\d{2}(?::\\d{2})?)';
  const segs = html.split(/(?="videoRenderer":\{|"lockupViewModel":\{|"gridVideoRenderer":\{|"richItemRenderer":\{)/);
  for (const g of segs) {
    let v, m;
    if (/^"(?:videoRenderer|gridVideoRenderer)":\{"videoId":"/.test(g)) {
      v = g.match(/^"\w+":\{"videoId":"([\w-]{11})"/)[1];
      m = g.match(new RegExp('"lengthText":\\{.{0,400}?"simpleText":"' + D + '"'));
    } else if (g.startsWith('"lockupViewModel":{')) {
      v = (g.match(/"contentId":"([\w-]{11})"/) || [])[1];
      m = g.match(new RegExp('"thumbnailBadgeViewModel":\\{.{0,300}?"text":"' + D + '"'));
    }
    if (v && m && want.has(v) && !out[v]) out[v] = m[1];
    // tulev otseülekanne (algusaeg) või praegu otse – kestust veel pole
    else if (v && want.has(v) && !out[v]) {
      const st = g.match(/"startTime":"(\d{9,11})"/);
      if (st) out[v] = 'up:' + (+st[1] * 1000);
    }
  }
  return out;
}
async function durations(id, vids) {
  const want = new Set(vids.map(v => v[0]));
  if (!want.size) return {};
  const known = {};
  try { const r = await kvCmd(['HMGET', DUR, ...want]); if (Array.isArray(r)) [...want].forEach((v, i) => { if (r[i]) known[v] = r[i]; }); } catch {}
  // tulev/otse: uuesti vaadata, kui algus on käes (siis tuleb hiljem kestus)
  for (const v of Object.keys(known)) if (known[v] === 'live' || (/^up:/.test(known[v]) && Date.now() > +known[v].slice(3) - 5 * 60e3)) { known[v + '#'] = known[v]; delete known[v]; }
  const miss = new Set([...want].filter(v => !known[v]));
  // vaid kord 20 minuti jooksul kanali kohta (otseülekanne saab kestuse alles pärast lõppu)
  if (miss.size && (await kvCmd(['SET', 'iptv:ytdt4:' + id, '1', 'NX', 'EX', '1200'])) === 'OK') {
    const got = {};
    for (const tab of ['videos', 'streams']) {
      if (![...miss].some(v => !got[v])) break;
      try {
        const r = await fetch(`https://www.youtube.com/channel/${id}/${tab}`, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130 Safari/537.36', 'Accept-Language': 'en', Cookie: 'CONSENT=YES+1' }, signal: AbortSignal.timeout(7000) });
        if (r.ok) Object.assign(got, parseDur(await r.text(), miss));
      } catch {}
    }
    // Ülejäänud: video enda leht (otse praegu / tulev otseülekanne algusajaga / täpne pikkus), kuni 5 tükki
    for (const v of [...miss].filter(v => !got[v]).slice(0, 5)) {
      try {
        const r = await fetch(`https://www.youtube.com/watch?v=${v}`, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130 Safari/537.36', 'Accept-Language': 'en', Cookie: 'CONSENT=YES+1' }, signal: AbortSignal.timeout(7000) });
        const t = r.ok ? await r.text() : '';
        const lb = t.match(/"liveBroadcastDetails":\{([^}]*)\}/), len = +((t.match(/"lengthSeconds":"(\d+)"/) || [])[1] || 0);
        if (lb && /"isLiveNow":true/.test(lb[1])) got[v] = 'live';
        else if (lb && !/"endTimestamp"/.test(lb[1]) && /"startTimestamp":"([^"]+)"/.test(lb[1])) { const ms = Date.parse(lb[1].match(/"startTimestamp":"([^"]+)"/)[1]); if (ms > Date.now() - 6 * 36e5) got[v] = 'up:' + ms; }
        if (!got[v] && len > 0 && !/"isUpcoming":true/.test(t)) { const h = Math.floor(len / 3600), m = Math.floor(len % 3600 / 60), sec = len % 60; got[v] = (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(sec).padStart(2, '0'); }
      } catch {}
    }
    // Shorts'il kestust lehel pole → märgime „short”
    if ([...miss].some(v => !got[v])) {
      try {
        const r = await fetch(`https://www.youtube.com/channel/${id}/shorts`, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130 Safari/537.36', 'Accept-Language': 'en', Cookie: 'CONSENT=YES+1' }, signal: AbortSignal.timeout(7000) });
        const t = r.ok ? await r.text() : '';
        for (const v of miss) if (!got[v] && !known[v + '#'] && t.includes('/shorts/' + v)) got[v] = 'short';
      } catch {}
    }
    const kv = Object.entries(got).flat();
    if (kv.length) { try { await kvCmd(['HSET', DUR, ...kv]); } catch {} Object.assign(known, got); }
  }
  // kui uut infot ei tulnud, jääb vana (nt „up:…” kuni otse algab)
  for (const v of want) if (!known[v] && known[v + '#']) known[v] = known[v + '#'] === 'live' || Date.now() < +String(known[v + '#']).slice(3) + 4 * 36e5 ? known[v + '#'] : '';
  return known;
}
async function list() {
  try { const a = JSON.parse((await kvCmd(['GET', KEY])) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  let ids = await list();
  if (!(await kvCmd(['GET', KEY + ':seeded']))) {
    // Esimesel korral lisa vaikimisi kanalid
    for (const h of SEED) { const id = await resolve(h); if (id && !ids.includes(id)) ids.push(id); }
    await kvCmd(['SET', KEY, JSON.stringify(ids)]);
    await kvCmd(['SET', KEY + ':seeded', '1']);
  }
  const add = String(req.query.add || ''), del = String(req.query.del || '');
  if (add || del) {
    if (!checkPin(req, res)) return;
    if (del) ids = ids.filter(x => x !== del);
    if (add) {
      const id = await resolve(add);
      if (!id || !okId(id)) return res.status(400).json({ error: 'id', msg: 'Kanalit ei leitud. Kleebi kanali link (youtube.com/@nimi) või ID (UC…)' });
      if (!(await feed(id))) return res.status(404).json({ error: 'notfound' });
      ids = [id, ...ids.filter(x => x !== id)];
    }
    const ok = (await kvCmd(['SET', KEY, JSON.stringify(ids.slice(0, 30))])) === 'OK';
    if (!ok) return res.status(500).json({ error: 'store' });
  }
  const ch = (await Promise.all(ids.map(feed))).filter(Boolean);
  await Promise.all(ch.map(async (c) => { const d = await durations(c.id, c.vids); for (const v of c.vids) v[3] = d[v[0]] || ''; }));
  return res.status(200).json({ ch });
}
