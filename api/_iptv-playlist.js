// GET /api/iptv?f=playlist&pin=1234[&url=...][&vod=1]
// Laeb M3U playlisti serveris (CORS-i ja http/https probleemide vältimiseks),
// teeb sellest kompaktse JSON-i ja pakib gzip-iga.
// Allikas: ?url=... → Verceli IPTV_M3U_URL → oma nimekiri (_kanalid.js) + võti IPTV_AUTH.
import { gzipSync } from 'zlib';
import { UA, checkPin, safeUrl, parseM3U, ADULT, adultOk } from './_iptv.js';
import TEMPLATE from './_kanalid.js';

export default async function handler(req, res) {
  if (!checkPin(req, res)) return;
  const raw = (req.query.url || process.env.IPTV_M3U_URL || '').trim();
  let text;
  if (!raw) {
    const auth = (process.env.IPTV_AUTH || '').trim().replace(/^\?/, '');
    if (!auth) return res.status(400).json({ error: 'nourl' });
    text = TEMPLATE.split('{AUTH}').join(auth);
  } else try {
    const u = safeUrl(raw);
    if (!u) return res.status(400).json({ error: 'badurl' });
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 25000);
    const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: ctrl.signal, redirect: 'follow' });
    clearTimeout(t);
    if (!r.ok) return res.status(502).json({ error: 'upstream', status: r.status });
    text = await r.text();
  } catch (e) {
    return res.status(502).json({ error: 'fetch', detail: String(e && e.message || e) });
  }
  if (!text.includes('#EXTINF')) return res.status(502).json({ error: 'notm3u' });

  let ch = parseM3U(text, { includeVod: req.query.vod === '1' });
  let extraSt = null;
  const xepg = {}, xinfo = [], xlinks = {};
  // Lisanimekiri(d) kõigile seadmetele: Verceli muutuja IPTV_EXTRA_M3U (üks või mitu linki, eraldaja reavahetus/tühik).
  // Lingid on ainult Verceli seadetes (hoidla on avalik); kanalid tulevad grupi ette „Sport+” (või IPTV_EXTRA_NAME).
  // Iga rida: „link” või „Nimi|link”. Link võib olla nimekiri (M3U) või üks kanal (.m3u8/.ts/.mpd vms).
  const rawEx = (process.env.IPTV_EXTRA_M3U || '').trim();
  let lines = rawEx.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  if (lines.length === 1 && !lines[0].includes('|')) lines = lines[0].split(/\s+/);
  const extra = lines.map(l => { const i = l.indexOf('|'); return i > 0 && !/^https?:/i.test(l.slice(0, i)) ? { name: l.slice(0, i).trim(), url: l.slice(i + 1).trim() } : { name: '', url: l }; });
  // videovoog: faililaiend või Xtream-kuju /live/<kasutaja>/<parool>/<nr>; muu (nt …/live/<uuid> veebileht) = veebimängija
  const STREAM = /\.(m3u8|ts|mpd|mp4|m3u)(\?|$)|\/live\/[^/]+\/[^/]+\/\d+(\.\w+)?(\?|$)/i;
  const nameOf = (u, i) => { try { const x = new URL(u); const seg = x.pathname.split('/').filter(Boolean).map(s => s.replace(/\.(m3u8|ts|mpd|mp4)$/i, '')).filter(s => !/^(index|playlist|master|chunklist|live|hls|play|stream|streams|channel|\d+)$/i.test(s)).pop(); return seg ? decodeURIComponent(seg).replace(/[-_]+/g, ' ') : 'Kanal ' + (i + 1); } catch { return 'Kanal ' + (i + 1); } };
  if (extra.length && !req.query.url) {
    const tag = (process.env.IPTV_EXTRA_NAME || 'Sport+').trim();
    extraSt = [];
    const lists = await Promise.all(extra.map(async ({ name, url: x }, i) => {
      const u = safeUrl(x); if (!u) { extraSt[i] = { err: 'vigane link' }; return []; }
      // Üks kanal. Videovoog (.m3u8 jne) mängib meie pleieris; muu link on veebileht oma mängijaga → „web:” (näidatakse lehe sees)
      const asCh = (why) => {
        const web = !STREAM.test(u), id = 'x:' + i;
        extraSt[i] = { n: 1, ch: 1, web, err: '', note: why };
        if (web) xinfo.push(pageInfo(u).then(p => { if (p) { xepg[id] = [[p.s, p.e, p.name, p.desc, p.img]]; extraSt[i].title = p.name; } }));
        // ESTLAT 1–5: oma logo (number ja värv eristavad)
        const en = (name || '').match(/\b(?:estlat|lebl)\s*(\d)\b/i);
        const logo = en && +en[1] >= 1 && +en[1] <= 5 ? `https://${req.headers.host || 'tv-riiel.vercel.app'}/iptv/logos/estlat-${en[1]}.svg` : '';
        return [[name || nameOf(u, i), logo, '', (web ? 'web:' : '') + u, id]];
      };
      if (name || STREAM.test(u)) return asCh('kanal');
      try {
        const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(25000), redirect: 'follow' });
        const t = r.ok ? await r.text() : '';
        const l = t.includes('#EXTINF') ? parseM3U(t, { includeVod: false }) : [];
        if (!l.length && !t.includes('#EXTM3U')) return asCh('kanal (nimekirjana ei avanenud: ' + (r.ok ? 'pole M3U' : r.status) + ')');
        extraSt[i] = { st: r.status, n: l.length, err: !r.ok ? 'server vastas ' + r.status : !l.length ? 'tühi nimekiri' : '' };
        return l;
      } catch (e) { return asCh('kanal (nimekirjana ei vastanud)'); }
    }));
    await Promise.all(xinfo);
    // Läti-Eesti korvpalliliiga (ESTLAT) kanalid: pealkiri 24sporti mängukavast (praegu käivad mängud + järgmised)
    const est = extra.map((x, i) => ({ i, x })).filter(({ i, x }) => /estlat|lebl/i.test((x.name || '') + ' ' + x.url + ' ' + ((extraSt[i] || {}).title || '')));
    if (est.length) {
      // kanali nimes võib olla meeskond/linn, nt „ESTLAT 5 (Ogre)” → ainult selle meeskonna kodumängud;
      // nimeta ESTLAT kanalid saavad ülejäänud mängud (mitte neid, mis on juba mõnele kanalile seotud)
      const hintOf = (x) => ((x.name || '').match(/\(([^)]+)\)/) || [])[1] || '';
      const taken = est.map(({ x }) => hintOf(x)).filter(Boolean).join(' ');
      for (const { i, x } of est) {
        // 6.12: Liepāja mäng oli ESTLAT 1 peal (5.12 ESTLAT 2) → kanal ei käi meeskonna järgi; kõigil kanalitel kõik 24sporti ülekanded
        const { pl, links } = await leblProgram('', '');
        if (!pl.length) continue;
        xepg['x:' + i] = pl;
        if (links.length) xlinks['x:' + i] = links;
        if (extraSt[i]) extraSt[i].title = pl.find(p => p[0] <= Date.now() && Date.now() < p[1])?.[2] || extraSt[i].title;
      }
    }
    const have = new Set(ch.map(c => c[3]));
    for (const l of lists) for (const c of l) {
      if (have.has(c[3])) continue; have.add(c[3]);
      ch.push([c[0], c[1], ADULT.test(c[2]) ? c[2] : tag + (c[2] && c[2] !== 'Muu' ? ': ' + c[2] : ''), c[3], !c[4] ? '' : /^x:\d+$/.test(c[4]) ? c[4] : 'x:' + c[4]]);
    }
  }
  // Täiskasvanute grupp ainult õige koodiga; muidu ainult teade, et lukus grupp on olemas
  const hasAdult = ch.some(c => ADULT.test(c[2]));
  const unlocked = hasAdult && adultOk(req);
  if (hasAdult && !unlocked) ch = ch.filter(c => !ADULT.test(c[2]));
  if (req.query.apin && !unlocked) res.setHeader('X-Adult', 'wrong');
  const body = gzipSync(Buffer.from(JSON.stringify({ n: ch.length, ch, locked: hasAdult && !unlocked, adult: unlocked, extra: extraSt, xepg, xlinks })));
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Encoding', 'gzip');
  res.setHeader('Cache-Control', 'private, no-cache');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.status(200).end(body);
}

// Veebimängija lehelt ülekande nimi ja aeg (schema.org BroadcastEvent/SportsEvent ld+json; muidu og:title/<title>)
async function pageInfo(u, depth = 0) {
  try {
    const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', Accept: 'text/html' }, signal: AbortSignal.timeout(7000), redirect: 'follow' });
    if (!r.ok) return null;
    const h = (await r.text()).slice(0, 400000);
    const now = Date.now(), dec = (t) => String(t || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
    let ev = null;
    for (const m of h.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
      let j; try { j = JSON.parse(m[1].trim()); } catch {
        // vigane JSON (nt reavahetused tekstis): võta väljad otse tekstist
        const f = (k) => { const x = m[1].match(new RegExp('"' + k + '"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"')); if (!x) return ''; try { return JSON.parse('"' + x[1].replace(/[\u0000-\u001f]/g, ' ') + '"'); } catch { return x[1]; } };
        if (/Event/i.test(f('@type')) && f('name')) j = { '@type': f('@type'), name: f('name'), description: f('description'), startDate: f('startDate'), endDate: f('endDate') };
        else continue;
      }
      const all = [].concat(j, (j && j['@graph']) || []);
      ev = all.find(x => x && /Event/i.test([].concat(x['@type'] || '').join(' ')) && x.name);
      if (ev) break;
    }
    if (ev) {
      const s = Date.parse(ev.startDate || '') || now - 36e5, e = Date.parse(ev.endDate || '') || s + 3 * 36e5;
      const img = [].concat(ev.image || [])[0];
      return { ev: 1, name: dec(ev.name).slice(0, 200), desc: dec(ev.description).slice(0, 400), s, e: e > s ? e : s + 3 * 36e5, img: typeof img === 'string' ? img : (img && img.url) || '' };
    }
    // Ülekande andmed võivad olla „päris” lehel (canonical / og:url / iframe), mitte selle lingi lehel
    if (depth < 1) {
      const cands = [
        (h.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)/i) || [])[1],
        (h.match(/<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)/i) || [])[1],
        (h.match(/<iframe[^>]+src=["']([^"']+)/i) || [])[1],
      ].filter(Boolean).map(x => { try { return new URL(dec(x), u).href; } catch { return ''; } }).filter(x => x && x !== u && /^https:/.test(x));
      for (const c of [...new Set(cands)]) { const p = await pageInfo(c, depth + 1); if (p && p.ev) return p; }
    }
    const t = (h.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i) || h.match(/<title[^>]*>([^<]+)/i) || [])[1];
    return t ? { name: dec(t).slice(0, 200), desc: '', s: now - 36e5, e: now + 3 * 36e5, img: '' } : null;
  } catch { return null; }
}

// 24sport.app avalik mängukava (Läti-Eesti korvpalliliiga). Aeg on Eesti/Läti kohalik.
let leblCache = { t: 0, g: [], v: [], stats: {} };
const tzOff = (d) => { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Tallinn', timeZoneName: 'longOffset' }).formatToParts(d).find(x => x.type === 'timeZoneName'); const m = (p && p.value.match(/([+-])(\d\d):(\d\d)/)) || [0, '+', '02', '00']; return (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]); };
async function leblProgram(hint = '', exclude = '') {
  const now = Date.now();
  if (now - leblCache.t > 10 * 60e3) {
    try {
      const r = await fetch('https://24sport.app/api/v1/league-games?league_name=' + encodeURIComponent('Latvian Estonian Basketball League'),
        { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0' }, signal: AbortSignal.timeout(8000) });
      const j = r.ok ? await r.json() : null;
      if (j && Array.isArray(j.games)) leblCache = { ...leblCache, t: now, g: j.games };
    } catch {}
    // Kõik 24sporti ülekanded (ka võrkpall jm) – ESTLAT kanalid näitavad ka neid (5.12: ESTLAT 1 peal Ezerzeme–RSU võrkpall)
    try {
      const r = await fetch('https://24sport.app/api/v1/videos?limit=100',
        { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0' }, signal: AbortSignal.timeout(8000) });
      const j = r.ok ? await r.json() : null;
      if (j && Array.isArray(j.data)) leblCache.v = j.data.filter(v => v && v.is_live !== undefined && v.start_date && v.end_date && v.video_type !== 'vod');
    } catch {}
  }
  const day = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Tallinn' });
  const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const wordsOf = (t) => norm(t).split(/[^a-z]+/).filter(w => w.length >= 4);
  const words = wordsOf(hint);
  // teiste kanalite meeskonnad (oma vihje sõnad välja)
  const ex = wordsOf(exclude).filter(w => !words.includes(w));
  const hay = (g) => norm(g.t + ' ' + (g.venue || ''));
  const SPORT = { basketball: 'korvpall', volleyball: 'võrkpall', football: 'jalgpall', hockey: 'hoki', handball: 'käsipall', floorball: 'saalihoki' };
  const lg = leblCache.g.map(g => {
    if (!g.game_date || !g.game_time) return null;
    const naive = Date.parse(g.game_date + 'T' + g.game_time + 'Z'); if (!isFinite(naive)) return null;
    const s = naive - tzOff(new Date(naive)) * 60e3;
    const sc = g.home_score != null && g.away_score != null ? ` (${g.home_score}:${g.away_score})` : '';
    return { s, e: s + 2.25 * 36e5, t: `${g.home_team} – ${g.away_team}${sc}`, venue: g.venue, d: ['Läti-Eesti korvpalliliiga', g.venue].filter(Boolean).join(' · '), v: g.video_id || '' };
  }).filter(Boolean);
  const lgIds = new Set(lg.map(g => g.v).filter(Boolean));
  const vids = (leblCache.v || []).filter(v => !lgIds.has(v.id) && !/Latvian Estonian Basketball/i.test(v.league_name || '')).map(v => {
    const s = Date.parse(v.start_date), e = Date.parse(v.end_date);
    if (!isFinite(s) || !isFinite(e) || e <= s) return null;
    const t = String(v.title || '').replace(/\s+(pret|vs\.?)\s+/i, ' – ').trim();
    return { s, e, t, venue: v.venue || '', d: [v.league_name, SPORT[v.sport_category] || v.sport_category, v.venue].filter(Boolean).join(' · '), v: '' };
  }).filter(Boolean);
  // käimasolevad + järgmise 7 päeva ülekanded (telekava jaoks)
  const today = (g) => g.e > now - 6 * 36e5 && g.s < now + 7 * 864e5;
  const pool = lg.concat(vids).filter(today);
  const mine = (g) => words.length && words.some(w => hay(g).includes(w));
  const theirs = (g) => ex.some(w => hay(g).includes(w));
  // oma meeskonna mängud + muul ajal 24sporti ülejäänud ülekanded (mis pole teise kanali meeskonna omad)
  const own = pool.filter(mine);
  const rest = pool.filter(g => !mine(g) && !theirs(g) && !own.some(o => o.s < g.e && o.e > g.s));
  const games = own.concat(rest).sort((a, b) => a.s - b.s);
  if (!games.length) return { pl: [], links: [] };
  // FIBA LiveStatsi (otseskoor + statistika) link iga mängu 24sporti video juurest
  await Promise.all(games.filter(g => g.v && !(g.v in leblCache.stats)).slice(0, 10).map(async (g) => {
    try {
      const r = await fetch('https://24sport.app/api/v1/videos/' + encodeURIComponent(g.v), { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0' }, signal: AbortSignal.timeout(6000) });
      const j = r.ok ? await r.json() : null, v = (j && (j.data || j.video || j)) || {};
      const u = v.external_sport_url || '';
      leblCache.stats[g.v] = u ? (/^https?:/.test(u) ? u : 'https://' + u.replace(/^\/+/, '')) : '';
    } catch { leblCache.stats[g.v] = ''; }
  }));
  const links = games.filter(g => leblCache.stats[g.v]).map(g => [g.s, g.e, leblCache.stats[g.v], g.t]);
  // Ühele kanalile ei tea me, milline mäng just seal on → ajavahemikud, kus on näha kõik samal ajal käivad mängud
  const cuts = [...new Set(games.flatMap(g => [g.s, g.e]))].sort((a, b) => a - b), out = [];
  for (let k = 0; k < cuts.length - 1; k++) {
    const a = cuts[k], b = cuts[k + 1], on = games.filter(g => g.s < b && g.e > a);
    if (!on.length) continue;
    out.push([a, b, on.map(g => g.t).join(' · '), (on.length > 1 ? on.length + ' mängu korraga – kanal näitab ühte neist. ' : '') + on[0].d, '']);
  }
  return { pl: out, links };
}
