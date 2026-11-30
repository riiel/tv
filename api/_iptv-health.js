// Kanalite kontroll: GET /api/iptv?f=health            → { at, n, bad: { kanali id: põhjus } }  (viimane tulemus)
//                    GET /api/iptv?f=health&run=1&pin  → kontrollib kohe kõik kanalid üle
// Verceli ajastus (vercel.json → crons) käivitab kontrolli igal hommikul ise.
import { UA, checkPin, parseM3U, ADULT } from './_iptv.js';
import TEMPLATE from './_kanalid.js';
import { kv, kvCmd } from './_kv.js';
import { liveUrl } from './_iptv-vod.js';

const KEY = 'iptv:health';

async function get(url, ms) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal, redirect: 'follow' });
    const body = r.ok ? (await r.text()).slice(0, 20000) : '';
    return { st: r.status, body, url: r.url || url };
  } catch (e) { return { st: 0, body: '', err: e.name === 'AbortError' ? 'aeg' : 'võrk' }; }
  finally { clearTimeout(t); }
}

// Kas voog töötab: playlist vastab ja (kui on peaplaylist) esimene alamvoog ka
async function check(url) {
  const a = await get(url, 9000);
  if (a.st !== 200) return a.st ? `HTTP ${a.st}` : (a.err || 'ei vasta');
  if (!a.body.includes('#EXTM3U')) return 'pole voog';
  if (a.body.includes('#EXT-X-STREAM-INF')) {
    const line = a.body.split('\n').map(x => x.trim()).find(x => x && !x.startsWith('#'));
    if (line) {
      const sub = new URL(line, a.url).href;
      const b = await get(sub, 9000);
      if (b.st !== 200) return b.st ? `alamvoog HTTP ${b.st}` : 'alamvoog ei vasta';
      if (!/#EXTINF/.test(b.body)) return 'tühi voog';
    }
  } else if (!/#EXTINF/.test(a.body)) return 'tühi voog';
  return '';
}

async function run() {
  const auth = (process.env.IPTV_AUTH || '').trim().replace(/^\?/, '');
  if (!auth) return null;
  const ch = parseM3U(TEMPLATE.split('{AUTH}').join(auth)).filter(c => !ADULT.test(c[2]));
  const bad = {};
  let i = 0;
  async function worker() {
    while (i < ch.length) {
      const c = ch[i++];
      let why = await check(c[3]);
      if (why && c[4]) {
        // Pleier proovib siis AmazerTV enda aadressi – kui see töötab, kanal pole katki
        const alt = await liveUrl(c[4]);
        if (alt && alt !== c[3] && !(await check(alt))) why = '';
        else if (alt) why += ' (ka AmazerTV varuaadress ei tööta)';
      }
      if (why) bad[c[4] || c[0]] = why;
    }
  }
  await Promise.all(Array.from({ length: 14 }, worker));
  const out = { at: Date.now(), n: ch.length, bad };
  await kvCmd(['SET', KEY, JSON.stringify(out)]);
  return out;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const cron = !!req.headers['x-vercel-cron'] || /vercel-cron/i.test(req.headers['user-agent'] || '');
  if (req.query.run === '1') {
    if (!cron && !checkPin(req, res)) return;
    const out = await run();
    return res.status(out ? 200 : 400).json(out || { error: 'auth' });
  }
  let last = null;
  try { last = JSON.parse((await kvCmd(['GET', KEY])) || 'null'); } catch {}
  return res.status(200).json(last || { at: 0, n: 0, bad: {}, store: !!kv() });
}
