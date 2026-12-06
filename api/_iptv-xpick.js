// ESTLAT (24sport) kanalite kava + „mis siin käib” märkimine.
// 24sport valib iga mängu jaoks vaba kanali ja seda avalikult ei ütle (2.–6.12 vaatlused: ei meeskonna, saali ega kellaaja järgi).
// Kava: kõigil ESTLAT kanalitel kõik 24sporti ülekanded; kasutaja märgib mängu ajal, milline mäng kanalil käib
// → see mäng ainult sellel kanalil, ja sel ajal see kanal teisi mänge ei näita.
// GET /api/iptv?f=xpick&k=<24sporti video id>&n=<kanali nr 1–5, 0 = tühista>&e=<mängu lõpp ms>  (PIN)
// Märkimised Upstash'is: hash „iptv:xpick” (väli = video id), vanad kustuvad 3 päeva pärast mängu lõppu.
import { checkPin } from './_iptv.js';
import { kv, kvCmd } from './_kv.js';

const KEY = 'iptv:xpick';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0';

// Verceli IPTV_EXTRA_M3U read: „link” või „Nimi|link”
export function extraLines() {
  const rawEx = (process.env.IPTV_EXTRA_M3U || '').trim();
  let lines = rawEx.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  if (lines.length === 1 && !lines[0].includes('|')) lines = lines[0].split(/\s+/);
  return lines.map(l => { const i = l.indexOf('|'); return i > 0 && !/^https?:/i.test(l.slice(0, i)) ? { name: l.slice(0, i).trim(), url: l.slice(i + 1).trim() } : { name: '', url: l }; });
}
export const estNum = (name) => { const m = String(name || '').match(/\b(?:estlat|lebl)\s*-?\s*(\d)\b/i); return m && +m[1] >= 1 && +m[1] <= 9 ? +m[1] : 0; };
// „ESTLAT 1 (Zeļļi)” → „ESTLAT 1” (meeskond kanali nimes ei kehti, kanal valitakse mängu kaupa)
export const estName = (name) => estNum(name) ? String(name).replace(/\s*\([^)]*\)/g, '').trim() : name;

let cache = { t: 0, g: [], v: [] };
const tzOff = (d) => { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Tallinn', timeZoneName: 'longOffset' }).formatToParts(d).find(x => x.type === 'timeZoneName'); const m = (p && p.value.match(/([+-])(\d\d):(\d\d)/)) || [0, '+', '02', '00']; return (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]); };
const SPORT = { basketball: 'korvpall', volleyball: 'võrkpall', football: 'jalgpall', hockey: 'hoki', handball: 'käsipall', floorball: 'saalihoki' };

async function getJson(u) {
  const r = await fetch(u, { headers: { Accept: 'application/json', 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
  return r.ok ? r.json() : null;
}

// Kõik 24sporti ülekanded: käimasolevad ja järgmise 7 päeva omad
async function pool() {
  const now = Date.now();
  if (now - cache.t > 10 * 60e3) {
    const [lg, vd] = await Promise.allSettled([
      getJson('https://24sport.app/api/v1/league-games?league_name=' + encodeURIComponent('Latvian Estonian Basketball League')),
      getJson('https://24sport.app/api/v1/videos?limit=100'),
    ]);
    const g = lg.status === 'fulfilled' && lg.value && Array.isArray(lg.value.games) ? lg.value.games : null;
    const v = vd.status === 'fulfilled' && vd.value && Array.isArray(vd.value.data) ? vd.value.data : null;
    if (g || v) cache = { t: now, g: g || cache.g, v: v || cache.v };
  }
  const lgs = cache.g.map(g => {
    if (!g.game_date || !g.game_time) return null;
    const naive = Date.parse(g.game_date + 'T' + g.game_time + 'Z'); if (!isFinite(naive)) return null;
    const s = naive - tzOff(new Date(naive)) * 60e3;
    const sc = g.home_score != null && g.away_score != null ? ` (${g.home_score}:${g.away_score})` : '';
    return { s, e: s + 2.25 * 36e5, t: `${g.home_team} – ${g.away_team}${sc}`, d: ['Läti-Eesti korvpalliliiga', g.venue].filter(Boolean).join(' · '), k: String(g.video_id || g.id || '') };
  }).filter(Boolean);
  const ids = new Set(lgs.map(g => g.k).filter(Boolean));
  const vids = cache.v.filter(v => v && v.start_date && v.end_date && v.video_type !== 'vod' && !ids.has(v.id) && !/Latvian Estonian Basketball/i.test(v.league_name || '')).map(v => {
    const s = Date.parse(v.start_date), e = Date.parse(v.end_date);
    if (!isFinite(s) || !isFinite(e) || e <= s) return null;
    return { s, e, t: String(v.title || '').replace(/\s+(pret|vs\.?)\s+/i, ' – ').trim(), d: [v.league_name, SPORT[v.sport_category] || v.sport_category, v.venue].filter(Boolean).join(' · '), k: String(v.id) };
  }).filter(Boolean);
  return lgs.concat(vids).filter(g => g.k && g.e > now - 6 * 36e5 && g.s < now + 7 * 864e5);
}

async function readPicks() {
  if (!kv()) return {};
  const r = await kvCmd(['HGETALL', KEY]);
  const out = {}, old = [], now = Date.now();
  if (Array.isArray(r)) for (let i = 0; i + 1 < r.length; i += 2) {
    try { const x = JSON.parse(r[i + 1]); if (x && x.n) { if (now - (+x.e || 0) > 3 * 864e5) old.push(r[i]); else out[r[i]] = x; } } catch {}
  }
  if (old.length) kvCmd(['HDEL', KEY, ...old]).catch(() => {});
  return out;
}

// Iga ESTLAT kanali kava ja märkimisvalikud. extra = extraLines(); kanali id „x:<rida>”.
export async function estlatAll(extra) {
  const est = extra.map((x, i) => ({ i, x, n: estNum(x.name) })).filter(o => o.n || /estlat|lebl/i.test(o.x.name + ' ' + o.x.url));
  const xepg = {}, xpick = {}, titles = {};
  if (!est.length) return { xepg, xpick, titles };
  let games = [], picks = {};
  try { [games, picks] = await Promise.all([pool(), readPicks()]); } catch {}
  const ov = (a, b) => a.s < b.e && a.e > b.s, now = Date.now();
  for (const { i, n } of est) {
    const id = 'x:' + i;
    const mine = n ? games.filter(g => picks[g.k] && picks[g.k].n === n) : [];
    const free = games.filter(g => !picks[g.k] && !mine.some(o => ov(o, g)));
    const gs = mine.concat(free).sort((a, b) => a.s - b.s);
    if (n) xpick[id] = { n, g: gs.map(g => [g.s, g.e, g.t, g.k, picks[g.k] ? 1 : 0]) };
    // ajavahemikud: kõik samal ajal käivad mängud ühes reas
    const cuts = [...new Set(gs.flatMap(g => [g.s, g.e]))].sort((a, b) => a - b), pl = [];
    for (let k = 0; k < cuts.length - 1; k++) {
      const a = cuts[k], b = cuts[k + 1], on = gs.filter(g => g.s < b && g.e > a);
      if (!on.length) continue;
      const note = on.length > 1 ? `${on.length} mängu korraga – kanali infos saad märkida, milline siin käib. ` : picks[on[0].k] ? '✓ Märgitud: käib sellel kanalil. ' : '';
      pl.push([a, b, on.map(g => g.t).join(' · '), note + on.map(g => g.d).filter((x, j, arr) => arr.indexOf(x) === j).join(' / '), '']);
    }
    if (pl.length) { xepg[id] = pl; titles[i] = (pl.find(p => p[0] <= now && now < p[1]) || [])[2] || ''; }
  }
  return { xepg, xpick, titles };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!checkPin(req, res)) return;
  if (!kv()) return res.status(503).json({ error: 'nokv' });
  const k = String(req.query.k || ''), n = parseInt(req.query.n, 10), e = +req.query.e || 0;
  if (k) {
    if (!/^[\w-]{4,64}$/.test(k) || !(n >= 0 && n <= 9)) return res.status(400).json({ error: 'param' });
    const ok = n ? await kvCmd(['HSET', KEY, k, JSON.stringify({ n, e: e || Date.now() + 3 * 36e5, at: Date.now() })]) : await kvCmd(['HDEL', KEY, k]);
    if (ok == null) return res.status(503).json({ error: 'kv' });
  }
  const r = await estlatAll(extraLines());
  return res.status(200).json({ ok: true, xepg: r.xepg, xpick: r.xpick });
}
