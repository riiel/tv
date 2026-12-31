// Faili asukoht projektis: /api/sport.js
// Spordilehe (/sport/) otseandmed. Kõik loetakse otse alaliitude avalikelt lehtedelt, ilma Claude'i abita:
//   - basket.ee        BC Pärnu Eesti-Läti liiga (tabel, tulemused, kava, ülekanded) ja korvpallikoondise kava
//   - fiba.basketball  FIBA Europe Cup (BC Pärnu) ja MM-valiksari (Eesti koondis)
//   - jalgpall.ee      Pärnu JK Vaprus (Premium liiga, karikas) ja Eesti jalgpallikoondis
//   - wikipedia.org    Ralli MM (WRC): sõitjate ja tootjate tabel, Ott Tänaku kohad ja etappide võitjad
// Iga allikas on eraldi: kui üks ei vasta, tulevad teised ikka ja leht kasutab puuduva osa jaoks faili sport/data.json.

import { kvCmd } from './_kv.js';

const UA = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml',
  'Accept-Language': 'et-EE,et;q=0.9,en;q=0.5',
};
const ME = 'BC Pärnu';

export default async function handler(req, res) {
  if (req.query.team) return teamInfo(req, res);
  if (req.query.box) return gameBox(req, res);
  if (req.query.club) return clubStats(req, res);
  if (req.query.leaders) return leaders(req, res);
  const t = tallinnToday();
  const names = ['league', 'ec', 'ekk', 'vap', 'ejk', 'wrc', 'news'];
  const settled = await Promise.allSettled([league(t), fibaEC(t), natBasket(t), vaprus(t), koondis(t), wrc(t), news()]);
  const out = { ok: false, updated: new Date().toISOString(), src: {}, panels: {}, summaries: {}, eventSets: [], logos: {}, fixtures: {}, news: {} };
  settled.forEach((r, i) => {
    if (r.status === 'fulfilled' && r.value) {
      out.src[names[i]] = true;
      Object.assign(out.panels, r.value.panels);
      Object.assign(out.summaries, r.value.summaries);
      Object.assign(out.logos, r.value.logos);
      out.eventSets.push(...(r.value.eventSets || []));
      Object.assign(out.fixtures, r.value.fixtures || {});
      Object.assign(out.news, r.value.news || {});
    } else {
      out.src[names[i]] = String((r.reason && r.reason.message) || r.reason || 'viga');
    }
  });
  out.ok = Object.values(out.src).some(v => v === true);
  // Ka teiste liigamängude ajal, sest jälgitav klubi võib olla ükskõik milline (leht küsib tihedamini ainult siis, kui mängib keegi valitutest)
  const live = out.eventSets.some(set => set.events.some(e => e.live)) || (out.fixtures.basket || []).some(g => g.live);
  out.live = live;
  res.setHeader('Cache-Control', live ? 's-maxage=15, stale-while-revalidate=10' : `s-maxage=${cacheSeconds(out)}, stale-while-revalidate=900`);
  res.status(200).json(out);
}

// Mängu ajal ja kohe pärast seda küsitakse allikaid tihedamini, muul ajal harva.
function cacheSeconds(out) {
  if (!out.ok) return 60;
  const now = Date.now();
  let s = 900;
  for (const set of [...out.eventSets, { events: out.fixtures.basket || [] }]) for (const e of set.events) {
    if (e.score) continue;
    if (e.end) {   // ralli: rallinädalal kontrolli tihedamini
      const a = Date.parse(`${e.date}T00:00:00${tzOff(e.date)}`), b = Date.parse(`${e.end}T23:59:00${tzOff(e.end)}`);
      if (now > a && now < b + 6 * 3600e3) s = 600;
      continue;
    }
    const start = Date.parse(`${e.date}T${e.time || '12:00'}:00${tzOff(e.date)}`);
    if (now > start - 15 * 60e3 && now < start + 4 * 3600e3) return 120;
    if (Math.abs(start - now) < 12 * 3600e3) s = 300;
  }
  return s;
}

// ───────────────────────── Uudised (ERR Sport RSS) ─────────────────────────
// ERR-i spordi alade RSS-voogudest valitakse iga meeskonna uudised: pealkiri, aeg, link ERR-i ja väike pilt.
const RALLY_EST = /Tänak|Järveoja|Vaher|Virves|Enok|Jeets|Jürgenson|Linnamäe|Egon Kaur|Ken Torn/;
async function news() {
  const feed = async name => {
    const x = await get(`https://sport.err.ee/rss/${name}`, 6000);
    return x.split('<item').slice(1).map(it => {
      const tag = n => { const m = it.match(new RegExp(`<${n}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${n}>`)); return m ? dec(m[1]) : ''; };
      const cats = [...it.matchAll(/<category><!\[CDATA\[([^\]]+)/g)].map(m => m[1]);
      const img = (it.match(/<media:thumbnail url='([^']+)'/) || [])[1] || '';
      const d = Date.parse(tag('pubDate'));
      return { t: tag('title'), d: strip(tag('description')).slice(0, 220), u: tag('link'), img, ts: isNaN(d) ? 0 : d, cats };
    }).filter(i => i.t && /^https:\/\/sport\.err\.ee\//.test(i.u));
  };
  const [kp, jp, ar] = await Promise.all([feed('korvpall').catch(() => []), feed('jalgpall').catch(() => []), feed('autoralli').catch(() => [])]);
  if (!kp.length && !jp.length && !ar.length) throw new Error('ERR uudiseid ei saanud');
  const txt = i => i.t + ' ' + i.d;
  const youth = /saali|naiste|naiskond|neidude|U1\d|U2\d|noorte|rand/i;
  // Teiste klubide uudised (võti nagu failis sport/valik.js); naiste ja noorte uudised jäävad välja
  const KLUBID = {
    bb: { 'Bigbank/Kalev': /Kalev/, 'Tartu Ülikool Maks & Moorits': /Tartu Ülikool|Maks & Moorits/, 'TalTech/ALEXELA': /TalTech/i, Viimsi: /Viimsi/, 'Keila KK': /Keila KK|Keila (?!Basket)/, 'Keila Basket': /Keila Basket/,
      'VEF Rīga': /VEF/, 'Rīgas Zeļļi': /Ze[lļ]{2}i/, 'BK Ventspils': /Ventspils/, 'BK Ogre': /Ogre/, 'BK Liepāja': /Liep[aā]ja/, 'Valmiera Glass VIA': /Valmiera/, 'Latvijas Universitāte': /Läti Ülikool|Latvijas Universit/, 'Rīgas Ekselences Juniori': /Ekselences/ },
    fb: { 'FCI Levadia': /Levadia/, 'Paide Linnameeskond': /Paide/, 'FC Flora': /Flora/, 'Nõmme Kalju': /Kalju/, 'Tartu Tammeka': /Tammeka/, 'Harju JK Laagri': /Harju|Laagri/, 'Nõmme United': /Nõmme United/, 'FC Kuressaare': /Kuressaare/, 'Narva Trans': /Narva Trans|Transi?\b/ },
  };
  const pick = (list, fn) => list.filter(fn).sort((a, b) => b.ts - a.ts).slice(0, 10).map(({ cats, ...i }) => i);
  return { news: {
    bcp: pick(kp, i => /Pärnu/.test(i.t) || /BC Pärnu|Pärnu Sadam|Pärnu korvpall/.test(i.d)),
    ekk: pick(kp, i => (i.cats.includes('Korvpalli Eesti koondis') || /koondis/i.test(i.t)) && !youth.test(i.t)),
    vap: pick(jp, i => /Vaprus/.test(txt(i))),
    ejk: pick(jp, i => i.cats.includes('Jalgpalli Eesti koondis') && !youth.test(i.t)),
    wrc: pick(ar, i => RALLY_EST.test(txt(i))),
    ...Object.fromEntries(Object.entries(KLUBID).flatMap(([l, m]) => Object.entries(m).map(([n, re]) => [`${l}:${n}`, pick(l === 'bb' ? kp : jp, i => re.test(i.t) && !youth.test(i.t)).slice(0, 6)]).filter(x => x[1].length))),
  } };
}

// ───────────────────────── BC Pärnu: Eesti-Läti liiga (basket.ee) ─────────────────────────

const BASKET = 'https://www.basket.ee/et/ajakava-ja-tulemused';
const LG = 'Eesti-Läti liiga';
const BASKET_NAMES = { 'BK Liepaja': 'BK Liepāja', 'Rigas Ekselences Juniori': 'Rīgas Ekselences Juniori', 'Transcom Pärnu': ME, 'Pärnu Sadam': ME };
const EST_CLUBS = ['Tartu Ülikool Maks & Moorits', 'TalTech/ALEXELA', 'BC Pärnu', 'Bigbank/Kalev', 'Keila KK', 'Viimsi', 'Keila Basket'];

// Liiga kõik mängud: basket.ee tulemused + FIBA LiveStatsi lõppseisud, kui basket.ee pole neid veel sisestanud
let LGMEMO = { at: 0, v: null };
async function leagueBase(t) {
  const seasonYear = t.m >= 8 ? t.y : t.y - 1;
  const today = `${pad(t.d)}.${pad(t.m)}.${t.y}`;
  const in14 = new Date(Date.UTC(t.y, t.m - 1, t.d + 14));
  const end14 = `${pad(in14.getUTCDate())}.${pad(in14.getUTCMonth() + 1)}.${in14.getUTCFullYear()}`;
  const [resHtml, allHtml] = await Promise.all([
    basketAllPages(`${BASKET}?action=results&chid=g23&start_date=01.08.${seasonYear}&end_date=${today}`),
    getBasket(`${BASKET}?action=schedule&chid=g23&start_date=${today}&end_date=${end14}`).catch(() => ''),
  ]);
  // basket.ee kannab tulemuse sisse alles hiljem: tänased/eilsed mängud ilma tulemuseta küsitakse FIBA LiveStatsist.
  // Lõppenud mängu seis läheb kohe tabelisse ja tulemustesse, käiva mängu seis kavasse.
  const isoToday = `${t.y}-${pad(t.m)}-${pad(t.d)}`;
  const key = g => `${g.date}|${g.home}|${g.away}`;
  const res = parseBasket(resHtml), all = parseBasket(allHtml);
  const open = new Map();
  for (const g of [...res, ...all]) {
    if (/^\d+:\d+$/.test(g.score) || g.date > isoToday || !(g.lsid || g.gpage)) continue;
    open.set(key(g), { title: `${g.home} – ${g.away}`, date: g.date, time: g.time, _ls: g.lsid, _gp: g.gpage });
  }
  await geniusLive([...open.values()], 36);
  const fin = new Map(), lv = new Map();
  for (const [k, e] of open) {
    if (!e.live) continue;
    if (e.live.pause === 'Mäng läbi') fin.set(k, e.live.score); else lv.set(k, { live: e.live, stats: e.stats });
  }
  const withFin = list => list.map(g => (!/^\d+:\d+$/.test(g.score) && fin.has(key(g)) ? { ...g, score: fin.get(key(g)) } : g));
  const playedMap = new Map();
  for (const g of withFin([...res, ...all.filter(x => x.date <= isoToday)])) if (/^\d+:\d+$/.test(g.score)) playedMap.set(key(g), g);
  const played = [...playedMap.values()].sort(bySort);
  if (!played.length) throw new Error('basket.ee: tulemusi ei leitud');
  const v = { seasonYear, today, key, lv, withFin, played, all };
  LGMEMO = { at: Date.now(), v };
  return v;
}
const leagueMemo = async t => (LGMEMO.v && Date.now() - LGMEMO.at < 5 * 60e3 ? LGMEMO.v : leagueBase(t));

async function league(t) {
  const sy = t.m >= 8 ? t.y : t.y - 1;
  const [base, schHtml] = await Promise.all([
    leagueBase(t),
    getBasket(`${BASKET}?action=schedule&chid=g23&team=${encodeURIComponent('Pärnu')}&start_date=${pad(t.d)}.${pad(t.m)}.${t.y}&end_date=30.06.${sy + 1}`),
  ]);
  const { key, lv, withFin, played } = base;
  // Liiga kava järgmiseks kaheks nädalaks (ka BC Pärnu mängud, märgitud mine: true)
  const others = withFin(base.all).filter(g => !/^\d+:\d+$/.test(g.score)).sort(bySort)
    .map(g => ({ date: g.date, time: g.time, home: g.home, away: g.away, place: g.place, tv: g.tv, mine: g.home === ME || g.away === ME, ...(lv.get(key(g)) || {}) }));
  const upcoming = withFin(parseBasket(schHtml)).filter(g => !/^\d+:\d+$/.test(g.score) && (g.home === ME || g.away === ME)).sort(bySort);

  const st = {};
  const row = n => (st[n] = st[n] || { w: 0, l: 0, pf: 0, pa: 0 });
  for (const g of played) {
    const [x, y] = g.score.split(':').map(Number);
    const h = row(g.home), a = row(g.away);
    h.pf += x; h.pa += y; a.pf += y; a.pa += x;
    if (x > y) { h.w++; a.l++; } else { a.w++; h.l++; }
  }
  const pct = v => v.w / (v.w + v.l);
  const sorted = Object.entries(st).sort((p, q) => pct(q[1]) - pct(p[1]) || (q[1].pf - q[1].pa) - (p[1].pf - p[1].pa));
  const fmtPct = v => pct(v).toFixed(3).replace(/^0/, '');
  const table = sorted.map(([n, v], i) => [i + 1, n, v.w + v.l, v.w, v.l, fmtPct(v), signed(v.pf - v.pa)]);
  const kml = sorted.filter(([n]) => EST_CLUBS.includes(n)).map(([n, v], i) => [i + 1, n, v.w + v.l, v.w, v.l, fmtPct(v)]);

  const mine = played.filter(g => g.home === ME || g.away === ME).sort(bySort).map(g => {
    const [x, y] = g.score.split(':').map(Number);
    const home = g.home === ME;
    return { ...g, isHome: home, result: (home ? x > y : y > x) ? 'W' : 'L' };
  });
  const cnt = (arr, r) => arr.filter(g => g.result === r).length;
  const homeG = mine.filter(g => g.isHome), awayG = mine.filter(g => !g.isHome);
  let streak = 0;
  for (let i = mine.length - 1; i >= 0 && mine[i].result === mine[mine.length - 1].result; i--) streak++;
  const me = st[ME] || { w: 0, l: 0, pf: 0, pa: 0 };
  const n = me.w + me.l || 1;
  const pos = (table.find(r => r[1] === ME) || [null])[0];
  const c1 = x => x.toFixed(1).replace('.', ',');

  const panels = {
    'lg-table': { columns: ['#', 'Meeskond', 'M', 'V', 'K', '%', '+/−'], rows: table, form: formOf(played) },
    'lg-kml': { columns: ['#', 'Meeskond', 'M', 'V', 'K', '%'], rows: kml },
    'lg-rival': rival(played),
    'lg-results': { items: mine.map(g => ({ date: dm(g.date), title: `${g.home} – ${g.away}`, note: g.place, score: g.score, result: g.result, gid: gidOf(g) })) },
  };
  if (mine.length) panels['lg-stats'] = { items: [
    [`${me.w}–${me.l}`, 'võidud–kaotused'],
    [`${cnt(homeG, 'W')}–${cnt(homeG, 'L')}`, 'kodus'],
    [`${cnt(awayG, 'W')}–${cnt(awayG, 'L')}`, 'võõrsil'],
    [c1(me.pf / n), 'visatud punkte mängus'],
    [c1(me.pa / n), 'lastud punkte mängus'],
    [String(streak), mine[mine.length - 1].result === 'W' ? (streak === 1 ? 'võit viimati' : 'võitu järjest') : (streak === 1 ? 'kaotus viimati' : 'kaotust järjest')],
  ] };
  try {
    const { boxes } = await boxesFor(mine, 9000), pl = clubPlayers(ME, mine, boxes);
    if (pl) panels['lg-players'] = { ...pl, note: `Hooaja statistika ${pl.games} liigamängu protokollist (FIBA LiveStats). Vajuta mängijale, et näha tema viimaseid mänge.` };
  } catch (_) { /* mängijate tabel jääb ära */ }
  const events = mine.map(g => ({ team: 'bcp', date: g.date, time: g.time, title: `${g.home} – ${g.away}`, comp: LG, place: g.place, score: g.score, result: g.result }))
    .concat(upcoming.map(g => ({ team: 'bcp', date: g.date, time: g.time, title: `${g.home} – ${g.away}`, comp: LG, place: g.place, tv: g.tv, ...(lv.get(key(g)) || {}) })));
  return {
    panels,
    summaries: pos ? { bcp: { headline: `${pos}. koht`, sub: `${me.w} V · ${me.l} K` } } : {},
    eventSets: [{ team: 'bcp', re: '^Eesti-Läti liiga$', events }],
    fixtures: { basket: others, rival: rival(played).score,
      basketDone: played.slice(-16).reverse().map(g => ({ date: g.date, home: g.home, away: g.away, score: g.score, gid: gidOf(g) })) },
  };
}

// Eesti klubid vs Läti klubid: ainult mängud, kus üks on Eesti ja teine Läti klubi
function rival(played) {
  const est = n => EST_CLUBS.includes(n);
  let ew = 0, lw = 0, ep = 0, lp = 0;
  const by = {}, games = [];
  for (const g of played) {
    if (est(g.home) === est(g.away)) continue;
    games.push({ date: g.date, time: g.time, home: g.home, away: g.away, score: g.score, place: g.place, comp: 'Eesti-Läti liiga' });
    const [x, y] = g.score.split(':').map(Number);
    const e = est(g.home) ? g.home : g.away, ePts = est(g.home) ? x : y, lPts = est(g.home) ? y : x;
    ep += ePts; lp += lPts;
    const r = (by[e] = by[e] || { w: 0, l: 0 });
    if (ePts > lPts) { ew++; r.w++; } else { lw++; r.l++; }
  }
  const n = ew + lw;
  const rows = Object.entries(by).sort((a, b) => (b[1].w / (b[1].w + b[1].l)) - (a[1].w / (a[1].w + a[1].l)) || b[1].w - a[1].w)
    .map(([name, v], i) => [i + 1, name, v.w + v.l, v.w, v.l]);
  return {
    title: 'Eesti vs Läti', columns: ['#', 'Eesti klubi', 'M', 'V', 'K'], rows, highlight: ME,
    score: { est: ew, lat: lw, n, diff: ep - lp }, games,
    note: n ? `Eesti klubid ${ew}, Läti klubid ${lw} võitu (${n} mängu). Punktid ${ep}:${lp}.` : 'Eesti ja Läti klubide vahel pole veel mänge.',
  };
}

// Eesti-Läti liiga mänge protokollitakse FIBA LiveStatsiga; selle avalik voog (Genius Sports) uueneb mõne sekundiga.
// Mängu number tuleb basket.ee mängu realt (või mängu lehelt), seis: fibalivestats…/data/<number>/data.json
const GENIUS = 'https://fibalivestats.dcd.shared.geniussports.com';
// ── Mängijad: iga mängu protokoll FIBA LiveStatsist, kokku hooaja statistikaks ──
const pNum = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const pMin = v => { if (typeof v === 'number') return v; const m = String(v || '').match(/(\d+):(\d+)/); return m ? +m[1] + +m[2] / 60 : 0; };
const fixCase = x => (x && x === x.toUpperCase() ? x.toLowerCase().replace(/(^|[\s-])\S/g, c => c.toUpperCase()) : x || '');
const fixEnc = x => { try { return /Ã|Ä|Å/.test(x) ? decodeURIComponent(escape(x)) : x; } catch (_) { return x; } };
// Ühe mängu protokoll (mõlemad meeskonnad): /api/sport?box=<basket.ee mängu gid>
async function gameBox(req, res) {
  const gid = String(req.query.box || '').replace(/\D/g, '');
  try {
    const id = gid && await gameLsid(`${BASKET}?gid=${gid}`);
    if (!id) throw new Error('protokolli ei leitud');
    const j = JSON.parse(await get(`${GENIUS}/data/${id}/data.json`, 8000));
    const teams = ['1', '2'].map(k => j.tm && j.tm[k]).filter(Boolean).map(t => ({ name: fixEnc(t.name || ''), score: pNum(t.score), players: t.pl ? playersOf(t) : [] }));
    const done = Number(j.period) >= 4 && String(j.clock || '').startsWith('00:00');
    res.setHeader('Cache-Control', done ? 'public, s-maxage=3600, stale-while-revalidate=86400' : 'public, s-maxage=15');
    res.status(200).json({ ok: true, teams, stats: `${GENIUS}/u/EBF/${id}/index_et_EE.html` });
  } catch (e) {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    res.status(200).json({ ok: false, error: String(e.message || e) });
  }
}
function playersOf(t) {
  return Object.values(t.pl).map(p => ({
    n: fixEnc([p.firstName, p.familyName].map(fixCase).filter(Boolean).join(' ') || fixCase(p.name)),
    no: String(p.shirtNumber ?? ''), ph: p.photoT || p.photoS || '',
    min: Math.round(pMin(p.sMinutes) * 10) / 10, pts: pNum(p.sPoints),
    m2: pNum(p.sTwoPointersMade), a2: pNum(p.sTwoPointersAttempted), m3: pNum(p.sThreePointersMade), a3: pNum(p.sThreePointersAttempted),
    ft: pNum(p.sFreeThrowsMade), fta: pNum(p.sFreeThrowsAttempted), reb: pNum(p.sReboundsTotal), ast: pNum(p.sAssists),
    stl: pNum(p.sSteals), blk: pNum(p.sBlocks), to: pNum(p.sTurnovers), pf: pNum(p.sFoulsPersonal),
    st: p.starter ? 1 : 0,
  })).filter(p => p.n);
}
async function gameLsid(gpage) {
  if (!gpage) return '';
  let id = LSID.get(gpage);
  if (id) return id;
  const k = 'sport:lsid:' + (gpage.match(/gid=(\d+)/) || [, gpage])[1];
  id = await kvCmd(['GET', k]);
  if (id === '-') return '';
  if (!id) {
    const h = await getBasket(gpage);
    const m = h.match(/livestats[^"'\s]*?\/u\/[A-Z]+\/(\d+)/i);
    id = m ? m[1] : '';
    if (id) await kvCmd(['SET', k, id]);
  }
  if (id) LSID.set(gpage, id);
  return id || '';
}
// ── Kõigi klubide mängijad ──
// Mõlema meeskonna protokoll hoitakse Upstash'is lühikujul (sport:box2:<number>): { h: {c: treener, p: [mängijad]}, a: {…} }.
const gidOf = g => (String(g.gpage || '').match(/gid=(\d+)/) || [])[1] || '';
const PF = ['min', 'pts', 'm2', 'a2', 'm3', 'a3', 'ft', 'fta', 'reb', 'ast', 'stl', 'blk', 'to', 'pf'];
const packP = p => [p.n, p.no, p.ph, ...PF.map(f => p[f])];
const unpackP = a => Object.assign({ n: a[0], no: a[1], ph: a[2] }, ...PF.map((f, i) => ({ [f]: a[i + 3] })));
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
// LiveStatsis võib võõrustaja olla teisel kohal: õige pool selgub mängu seisust
function boxSides(j, g) {
  let a = j && j.tm && j.tm['1'], b = j && j.tm && j.tm['2'];
  if (!a || !b || !a.pl || !b.pl) return null;
  const [x, y] = String(g.score || '').split(':').map(Number);
  if (x !== y && pNum(a.score) === y && pNum(b.score) === x) [a, b] = [b, a];
  const side = t => {
    const c = t.coachDetails || {};
    return { c: fixEnc([c.firstName, c.familyName].map(fixCase).filter(Boolean).join(' ') || fixCase(t.coach || '')), p: playersOf(t).map(packP) };
  };
  return { h: side(a), a: side(b) };
}
async function kvMget(keys) {
  const out = [];
  for (let i = 0; i < keys.length; i += 25) {
    const part = keys.slice(i, i + 25), r = await kvCmd(['MGET', ...part]);
    out.push(...(Array.isArray(r) ? r : part.map(() => null)));
  }
  return out;
}
// Mängude protokollid: kõigepealt meie mälust, puuduvad loetakse juurde (kuni 8 korraga ja kuni `ms`). left = mitu jäi seekord lugemata.
async function boxesFor(games, ms = 25000) {
  const end = Date.now() + ms, boxes = new Map();
  const list = games.filter(g => gidOf(g)).map(g => ({ g, gid: gidOf(g), id: '' }));
  if (!list.length) return { boxes, left: 0 };
  (await kvMget(list.map(x => 'sport:lsid:' + x.gid))).forEach((v, i) => { list[i].id = v || LSID.get(list[i].g.gpage) || ''; });
  const known = list.filter(x => x.id && x.id !== '-');
  (await kvMget(known.map(x => 'sport:box2:' + x.id))).forEach((v, i) => {
    if (v) try { boxes.set(known[i].gid, JSON.parse(v)); } catch (_) { /* loetakse uuesti */ }
  });
  const todo = list.filter(x => x.id !== '-' && !boxes.has(x.gid));
  const vana = g => Date.now() - Date.parse(g.date + 'T12:00:00Z') > 3 * 864e5;   // vanal mängul protokolli enam juurde ei tule: ära küsi iga kord
  let next = 0, left = 0;
  const work = async () => {
    while (next < todo.length) {
      const x = todo[next++];
      let id = x.id;
      if (Date.now() > end) { left++; continue; }
      try {
        id = id || await gameLsid(x.g.gpage);
        if (!id) { if (vana(x.g)) await kvCmd(['SET', 'sport:lsid:' + x.gid, '-', 'EX', 86400]); continue; }
        const b = boxSides(JSON.parse(await get(`${GENIUS}/data/${id}/data.json`, 6000)), x.g);
        const ok = b && [...b.h.p, ...b.a.p].some(p => p[3] > 0);
        if (ok) { boxes.set(x.gid, b); await kvCmd(['SET', 'sport:box2:' + id, JSON.stringify(b), 'EX', 31536000]); }
        else if (vana(x.g)) await kvCmd(['SET', 'sport:box2:' + id, 'null', 'EX', 86400]);
      } catch (e) {
        if (id && vana(x.g) && / vastas 4\d\d$/.test(String(e.message))) await kvCmd(['SET', 'sport:box2:' + id, 'null', 'EX', 43200]);   // protokolli pole enam olemas
        else left++;
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, work));
  return { boxes, left };
}
// Ühe klubi mängijate hooaeg: summad, viimased mängud ja kui kaua on keegi eemal olnud
function clubPlayers(name, games, boxes) {
  const tot = [], byName = {}, byNo = {}, team = { gp: 0 };
  let n = 0, coach = '';
  for (const g of games) {
    const b = boxes.get(gidOf(g)), home = g.home === name, s = b && (home ? b.h : b.a);
    if (!s || !s.p || !s.p.length) continue;
    n++; team.gp++;
    if (s.c) coach = s.c;
    for (const raw of s.p) {
      const p = unpackP(raw), kn = fold(p.n), kk = p.no ? `${p.no}|${kn.split(' ')[0]}` : '';
      // Sama mängija nimi võib protokollides olla eri kirjapildis (nt Tsirtsidze / Tsartsidze): ühendame nime või särginumbri + eesnime järgi
      let t = byName[kn] || (kk && byNo[kk]);
      if (!t) { t = { n: p.n, no: p.no, ph: '', gp: 0, log: [] }; for (const f of PF) t[f] = 0; tot.push(t); }
      byName[kn] = t; if (kk) byNo[kk] = t;
      t.n = p.n; if (p.ph) t.ph = p.ph; if (p.no) t.no = p.no;
      if (!(p.min > 0)) continue;
      t.gp++; t.last = g.date; t.lastN = n;
      for (const f of PF) { t[f] += p[f]; team[f] = (team[f] || 0) + p[f]; }
      t.log.push([g.date, home ? g.away : g.home, home ? 1 : 0, Math.round(p.min), p.pts, p.reb, p.ast, p.m2 + p.m3, p.a2 + p.a3]);
    }
  }
  const players = tot.filter(p => p.gp > 0).sort((a, b) => b.pts / b.gp - a.pts / a.gp);
  if (!players.length) return null;
  for (const p of players) {
    p.min = Math.round(p.min); p.log = p.log.slice(-8).reverse();
    p.miss = n - p.lastN;  // mitu viimast mängu järjest vahele jäänud (vigastus, koosseisust väljas)
    if (p.miss < 3) delete p.last;
    delete p.lastN;
  }
  return { players, games: n, coach, team };
}
// Klubi mängijad: /api/sport?club=<nimi> (Eesti-Läti liiga)
async function clubStats(req, res) {
  const name = String(req.query.club).slice(0, 80);
  try {
    const { played } = await leagueMemo(tallinnToday());
    const games = played.filter(g => g.home === name || g.away === name);
    if (!games.length) return res.status(404).json({ ok: false, error: 'klubi' });
    const { boxes, left } = await boxesFor(games, 30000), d = clubPlayers(name, games, boxes);
    res.setHeader('Cache-Control', left || !d ? 'public, s-maxage=10' : 'public, s-maxage=900, stale-while-revalidate=86400');
    return res.status(200).json({ ok: !!d, left, ...(d || { error: 'protokolle ei saanud' }) });
  } catch (e) { return res.status(502).json({ ok: false, error: String((e && e.message) || e) }); }
}
// Liiga parimad: /api/sport?leaders=bb (kõigi klubide protokollidest) või ?leaders=fb&season=2026 (jalgpall.ee)
async function leaders(req, res) {
  const t = tallinnToday();
  try {
    if (req.query.leaders === 'fb') {
      const season = Number(req.query.season) || t.y;
      const cats = parseFbLeaders(await get(`${JP}/voistlused/${VAP_LEAGUE}/liigad?season=${season}`));
      if (!cats.length) throw new Error('jalgpall.ee: edetabeleid ei leitud');
      res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
      return res.status(200).json({ ok: true, cats });
    }
    const { played } = await leagueMemo(t), sig = played.length + '|' + gidOf(played[played.length - 1]);
    let d = null;
    try { d = JSON.parse(await kvCmd(['GET', 'sport:leaders'])); } catch (_) { /* arvutame uuesti */ }
    if (!d || d.sig !== sig) {
      const { boxes, left } = await boxesFor(played, 40000);
      const all = [];
      for (const club of new Set(played.flatMap(g => [g.home, g.away]))) {
        const c = clubPlayers(club, played.filter(g => g.home === club || g.away === club), boxes);
        // Arvesse lähevad need, kes on mänginud vähemalt 40% klubi mängudest
        if (c) for (const p of c.players) if (p.gp >= Math.max(3, c.games * .4)) all.push({ ...p, club });
      }
      const eff = p => p.pts + p.reb + p.ast + p.stl + p.blk - (p.a2 - p.m2) - (p.a3 - p.m3) - (p.fta - p.ft) - p.to;
      const cat = (k, label, f) => ({ k, label, rows: all.map(p => ({ n: p.n, no: p.no, ph: p.ph, club: p.club, gp: p.gp, v: Math.round(f(p) / p.gp * 10) / 10 })).sort((a, b) => b.v - a.v).slice(0, 8) });
      d = { ok: all.length > 0, sig, left, games: boxes.size, total: played.length, cats: all.length ? [
        cat('pts', 'Punktid', p => p.pts), cat('reb', 'Lauapallid', p => p.reb), cat('ast', 'Söödud', p => p.ast), cat('m3', 'Tabatud kolmesed', p => p.m3),
        cat('stl', 'Vaheltlõiked', p => p.stl), cat('blk', 'Blokid', p => p.blk), cat('eff', 'Kasulikkus', eff), cat('min', 'Minutid', p => p.min),
      ] : [] };
      if (d.ok && !left) await kvCmd(['SET', 'sport:leaders', JSON.stringify(d), 'EX', 604800]);
    }
    res.setHeader('Cache-Control', d.left || !d.ok ? 'public, s-maxage=5' : 'public, s-maxage=900, stale-while-revalidate=86400');
    return res.status(200).json(d);
  } catch (e) { return res.status(502).json({ ok: false, error: String((e && e.message) || e) }); }
}
// Iga klubi viimased 5 mängu (vanem ees)
function formOf(played) {
  const f = {};
  for (const g of played) {
    const [x, y] = g.score.split(':').map(Number);
    (f[g.home] = f[g.home] || []).push(x > y ? 'W' : 'L'); (f[g.away] = f[g.away] || []).push(y > x ? 'W' : 'L');
  }
  for (const k in f) f[k] = f[k].slice(-5);
  return f;
}
// jalgpall.ee tabelid: [{ head: [veerud väikeste tähtedega], rows: [[lahtrid]] }]
function jpTables(html) {
  return html.split('<table').slice(1).map(x => {
    const rows = x.split('</table>')[0].split('<tr').slice(1).map(r => [...r.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map(m => strip(m[1]).replace(/\s+/g, ' ').trim()));
    return { head: (rows[0] || []).map(c => c.toLowerCase()), rows: rows.slice(1) };
  }).filter(t => t.head.length > 2);
}
// Klubi leht: koosseis (positsioon, number, vanus) + mängud, minutid, väravad, söödud, kaardid (Kokku = liiga + karikas)
function parseFbPlayers(html, season) {
  const P = {}, at = n => (P[n] = P[n] || { n, no: '', pos: '', age: 0, cit: '', gp: 0, min: 0, g: 0, a: 0, yc: 0, rc: 0 });
  const fill = (tb, f, only) => {
    let c = tb.head.findIndex(h => /^(kokku|väravaid|sööte)$/.test(h)); const nm = tb.head.indexOf('nimi');
    if (c < 0) c = tb.head.length - 1;
    for (const r of tb.rows) if (r[nm] && /^\d+$/.test(r[c] || '')) { if (only && !P[r[nm]]) continue; at(r[nm])[f] = Number(r[c]); }
  };
  const muud = [];
  for (const tb of jpTables(html)) {
    const h = tb.head;
    if (!h.includes('nimi') || h.includes('klubi') && !h.includes('positsioon')) continue;
    if (h.includes('positsioon')) {
      const i = k => h.findIndex(x => x.startsWith(k)), ip = i('positsioon'), nm = i('nimi'), no = i('number'), bd = i('sünniaeg'), ct = i('kodakondsus');
      for (const r of tb.rows) {
        if (!r[nm]) continue; const p = at(r[nm]), m = String(r[bd] || '').match(/(\d\d)\.(\d\d)\.(\d{4})/);
        p.pos = r[ip] || ''; p.no = /^\d+$/.test(r[no] || '') ? r[no] : ''; p.cit = r[ct] || '';
        if (m) { const d = tallinnToday(); p.age = d.y - +m[3] - ((d.m * 100 + d.d) < (+m[2] * 100 + +m[1]) ? 1 : 0); }
      }
    } else if (h.includes('väravaid')) fill(tb, 'g'); else if (h.includes('sööte')) fill(tb, 'a'); else muud.push(tb);
  }
  // Ülejäänud tabelid on lehel kindlas järjekorras: mängud, minutid, kollased, punased (edasi ametiisikute kaardid, neid ei näita)
  ['gp', 'min', 'yc', 'rc'].forEach((f, i) => { if (muud[i]) fill(muud[i], f, i > 1); });
  const L = Object.values(P);
  if (Math.max(0, ...L.map(p => p.gp)) > 70) for (const p of L) [p.gp, p.min] = [p.min, p.gp];
  return { season, players: L.filter(p => p.gp || p.pos).sort((a, b) => b.min - a.min || b.gp - a.gp) };
}
function parseFbLeaders(html) {
  const cats = [], nm = x => (x === VAPRUS ? VAPRUS : FB_SHORT[x] || x);
  for (const tb of jpTables(html)) {
    const h = tb.head, n = h.indexOf('nimi'), c = h.indexOf('klubi');
    if (n < 0 || c < 0) continue;
    const both = h.includes('kokku'), k = both ? 'sum' : h.includes('väravaid') ? 'g' : h.includes('sööte') ? 'a' : '';
    if (!k || cats.some(x => x.k === k)) continue;
    const v = both ? h.indexOf('kokku') : h.findIndex(x => x === 'väravaid' || x === 'sööte');
    const rows = tb.rows.filter(r => r[n] && /^\d+$/.test(r[v] || '')).map(r => ({ n: r[n], club: nm(r[c]), v: Number(r[v]), sub: both ? `${r[h.indexOf('väravaid')]} + ${r[h.indexOf('sööte')]}` : '' }));
    if (rows.length) cats.push({ k, label: { g: 'Väravad', a: 'Söödud', sum: 'Väravad + söödud' }[k], rows });
  }
  return cats;
}

const LSID = new Map();  // basket.ee mängu leht → LiveStatsi number (soojas funktsioonis meeles)
async function geniusLive(events, hours = 4) {
  const now = Date.now();
  const todo = events.filter(e => !e.score && e.time && (e._ls || e._gp) && (() => {
    const st = Date.parse(`${e.date}T${e.time}:00${tzOff(e.date)}`);
    return now > st - 10 * 60e3 && now < st + hours * 3600e3;
  })());
  await Promise.all(todo.map(async e => {
    try {
      let id = e._ls || LSID.get(e._gp);
      if (!id && e._gp) {
        const h = await getBasket(e._gp);
        const m = h.match(/livestats[^"'\s]*?\/u\/[A-Z]+\/(\d+)/i);
        id = m ? m[1] : '';
        if (id) LSID.set(e._gp, id);
      }
      if (!id) return;
      e.stats = `${GENIUS}/u/EBF/${id}/index_et_EE.html`;
      const j = JSON.parse(await get(`${GENIUS}/data/${id}/data.json`, 5000));
      const t1 = j && j.tm && j.tm['1'], t2 = j && j.tm && j.tm['2'];
      if (!t1 || !t2) return;
      let a = Number(t1.score) || 0, b = Number(t2.score) || 0;
      const isP = t => /p\S{1,2}rnu/i.test(`${t.name} ${t.shortName || ''}`);  // voos võib olla „PÃ¤rnu”
      const homeMe = /^BC Pärnu/.test(e.title);
      if ((homeMe && isP(t2) && !isP(t1)) || (!homeMe && isP(t1) && !isP(t2))) [a, b] = [b, a];
      const per = Number(j.period) || 0, len = Number(j.periodLength) || 10;
      const ot = j.periodType === 'OVERTIME' || Number(j.inOT) > 0;
      const clock = String(j.clock || '').replace(/^(\d\d:\d\d).*/, '$1');
      const last = Array.isArray(j.pbp) && j.pbp[0] ? j.pbp[0] : {};
      const period = ot ? 'lisaaeg' : per ? `${per}. veerand` : '';
      let pause = '';
      if (last.actionType === 'game' && last.subType === 'end') pause = 'Mäng läbi';
      else if (!per || (a + b === 0 && per === 1 && clock === `${pad(len)}:00`)) pause = 'Algab kohe';
      else if (clock === '00:00') pause = per === 2 && !ot ? 'Poolaja paus' : per >= 4 || ot ? (a === b ? 'Enne lisaaega' : 'Mäng läbi') : 'Veerandi paus';
      else if (clock === `${pad(len)}:00` && per > 1 && !ot) pause = per === 3 ? 'Poolaja paus' : 'Veerandi paus';
      if (a + b === 0 && !per) return;
      e.live = { score: `${a}:${b}`, period, clock: pause ? '' : clock, pause };
    } catch (_) { /* live-seisu pole, jääb „Käib” */ }
  }));
}

// basket.ee näitab ühel lehel kuni 100 mängu, ülejäänud on järgmistel lehtedel (&page=1, 2 …)
async function basketAllPages(url) {
  let html = '';
  for (let p = 0; p < 8; p++) {
    const h = await getBasket(p ? `${url}&page=${p}` : url);
    html += h;
    if (parseBasket(h).length < 100) break;
  }
  return html;
}

async function getBasket(url) {
  const html = await get(url);
  if (html.includes('turnstile-guard-form')) throw new Error('basket.ee turvakontroll');
  return html;
}

function parseBasket(html) {
  const out = [];
  for (const chunk of html.split('<tr').slice(1)) {
    const d = chunk.match(/class="dateAndTime">\s*[^\d<]*(\d\d)\.(\d\d)\.(\d{4})(?:,\s*(\d\d:\d\d))?/);
    const h = chunk.match(/homeTeamNameDesktop">([^<]+)</);
    const a = chunk.match(/visitorTeamNameDesktop">([^<]+)</);
    if (!d || !h || !a) continue;
    const sc = chunk.match(/class="center result">\s*([^<]*?)\s*</);
    const ar = chunk.match(/class="arena">\s*([^<]*?)\s*</);
    const cp = chunk.match(/class="competition">\s*([^<]*?)\s*</);
    const bc = chunk.split('class="center broadcast"')[1] || '';
    const tv = [...new Set([...bc.matchAll(/title="([^"]+)"/g)].map(m => dec(m[1])))];
    const ls = chunk.match(/livestats[^"'\s]*?\/u\/[A-Z]+\/(\d+)/i);
    const gp = chunk.match(/[?&]gid=(\d+)/);  // basket.ee mängu leht, seal on FIBA LiveStatsi link
    const date = `${d[3]}-${d[2]}-${d[1]}`;
    const nm = s => { const x = dec(s); return BASKET_NAMES[x] || x; };
    out.push({
      date, time: d[4] || null, sort: `${date}T${d[4] || '00:00'}`,
      home: nm(h[1]), away: nm(a[1]),
      score: sc ? sc[1].replace(/\s+/g, '') : '',
      place: ar ? dec(ar[1]) : '',
      comp: cp ? dec(cp[1]) : '',
      tv: tv.join(', '),
      lsid: ls ? ls[ls.length - 1] : '',
      gpage: gp ? `${BASKET}?gid=${gp[1]}` : '',
    });
  }
  return out;
}

// ───────────────────────── FIBA (fiba.basketball) ─────────────────────────

const FIBA = 'https://www.fiba.basketball/en/events/';
const PARNU_ORG = 58616;
const CLUBS = { 58616: ME, 1129: 'SLUC Nancy', 66528: 'King Szczecin', 729: 'Keravnos', 73436: 'BC Vienna', 89491: 'Nitra Blue Wings', 81526: 'Neftçi', 2710: 'Tartu Ülikool Maks & Moorits', 8015: 'Bigbank/Kalev' };
const PLAYER_FIX = { 'Klavs Dubults': 'Klāvs Dubults', 'Renars Birkans': 'Renārs Birkāns', 'Hendrik Eelmae': 'Hendrik Eelmäe', 'Illya Sydorov': 'Illja Sidorov' };
const CITY = { Vienna: 'Viin', Nicosia: 'Nikosia', Baku: 'Bakuu', Warsaw: 'Varssavi', Prague: 'Praha', Athens: 'Ateena', Brussels: 'Brüssel', Lisbon: 'Lissabon', Bucharest: 'Bukarest', Copenhagen: 'Kopenhaagen', Rome: 'Rooma', Belgrade: 'Belgrad', Cologne: 'Köln', Munich: 'München', Geneva: 'Genf', Riga: 'Riia', Helsinki: 'Helsingi', Stockholm: 'Stockholm' };
// FIBA riigikood → [eestikeelne nimi, lipu kood]
const COUNTRY = {
  EST: ['Eesti', 'ee'], FRA: ['Prantsusmaa', 'fr'], FIN: ['Soome', 'fi'], SLO: ['Sloveenia', 'si'], SWE: ['Rootsi', 'se'], HUN: ['Ungari', 'hu'],
  CZE: ['Tšehhi', 'cz'], LAT: ['Läti', 'lv'], LTU: ['Leedu', 'lt'], GER: ['Saksamaa', 'de'], ESP: ['Hispaania', 'es'], ITA: ['Itaalia', 'it'],
  SRB: ['Serbia', 'rs'], CRO: ['Horvaatia', 'hr'], POL: ['Poola', 'pl'], GRE: ['Kreeka', 'gr'], TUR: ['Türgi', 'tr'], ISR: ['Iisrael', 'il'],
  UKR: ['Ukraina', 'ua'], GEO: ['Gruusia', 'ge'], POR: ['Portugal', 'pt'], MNE: ['Montenegro', 'me'], BIH: ['Bosnia ja Hertsegoviina', 'ba'],
  ISL: ['Island', 'is'], NED: ['Holland', 'nl'], BEL: ['Belgia', 'be'], DEN: ['Taani', 'dk'], NOR: ['Norra', 'no'], GBR: ['Suurbritannia', 'gb'],
  SUI: ['Šveits', 'ch'], AUT: ['Austria', 'at'], BUL: ['Bulgaaria', 'bg'], ROU: ['Rumeenia', 'ro'], MKD: ['Põhja-Makedoonia', 'mk'],
  SVK: ['Slovakkia', 'sk'], CYP: ['Küpros', 'cy'], KOS: ['Kosovo', 'xk'], IRL: ['Iirimaa', 'ie'], LUX: ['Luksemburg', 'lu'], ARM: ['Armeenia', 'am'],
  AZE: ['Aserbaidžaan', 'az'], ALB: ['Albaania', 'al'], USA: ['USA', 'us'],
};
// Eestikeelne riiginimi → lipu kood (jalgpall.ee ja basket.ee kasutavad eestikeelseid nimesid)
const FLAGS = Object.fromEntries(Object.values(COUNTRY).map(([n, c]) => [n, c]));
Object.assign(FLAGS, { 'Fääri saared': 'fo', Malta: 'mt', 'San Marino': 'sm', Andorra: 'ad', Gibraltar: 'gi', Liechtenstein: 'li', Moldova: 'md', Kasahstan: 'kz', Valgevene: 'by', Wales: 'gb-wls', Šotimaa: 'gb-sct', Inglismaa: 'gb-eng', 'Põhja-Iirimaa': 'gb-nir', Venemaa: 'ru', 'Põhja-Makedoonia': 'mk', Madalmaad: 'nl' });

// Next.js lehe sisse kirjutatud andmed (self.__next_f) üheks tekstiks
function flight(html) {
  let s = '';
  const re = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g;
  let m;
  while ((m = re.exec(html))) { try { s += JSON.parse(m[1]); } catch (_) { /* vigane tükk jääb vahele */ } }
  return s;
}
// Kõik JSON-massiivid, mis järgnevad võtmele (nt '"games":[')
function arraysAfter(s, key) {
  const out = [];
  let from = 0;
  for (;;) {
    const k = s.indexOf(key, from);
    if (k < 0) break;
    const i = k + key.length - 1;
    let d = 0, inS = false, esc = false, j = i;
    for (; j < s.length; j++) {
      const c = s[j];
      if (inS) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inS = false; }
      else if (c === '"') inS = true;
      else if (c === '[' || c === '{') d++;
      else if (c === ']' || c === '}') { d--; if (d === 0) break; }
    }
    try { const v = JSON.parse(s.slice(i, j + 1)); if (Array.isArray(v)) out.push(v); } catch (_) { /* jätame vahele */ }
    from = j;
  }
  return out;
}
const longest = arrs => arrs.sort((a, b) => b.length - a.length)[0] || [];
function fibaGames(html) {
  return longest(arraysAfter(flight(html), '"games":[')).filter(g => g && g.teamA && g.teamB && g.gameDateTimeUTC);
}
// Ametlik alagrupitabel lehe HTML-ist: tabel, kus on link antud meeskonnale
function fibaTable(html, slug) {
  for (const t of html.split('<table').slice(1)) {
    const body = t.split('</table>')[0];
    if (!body.includes(`/teams/${slug}"`)) continue;
    const rows = body.split('<tr').slice(1)
      .map(r => r.replace(/<!-- -->/g, '').split(/<td[^>]*>/).slice(1).map(c => c.replace(/<[^>]+>/g, '').trim()))
      .filter(c => c.length >= 4 && /^\d+\/\d+$/.test(c[2]));
    if (rows.length) return rows.map(c => {
      const [w, l] = c[2].split('/').map(Number);
      return { pos: parseInt(c[0], 10), code: c[1].replace(/\s*\(.*$/, ''), w, l, pts: Number(c[3]) };
    });
  }
  return null;
}
function fibaWhen(g) {
  const d = new Date(g.gameDateTimeUTC + 'Z');
  const p = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Tallinn', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  const [date, time] = p.split(' ');
  return { date, time: g.hasTimeGameDateTime ? time.slice(0, 5) : null };
}
// Käimasolev mäng: FIBA lehel on jooksev skoor, veerand ja kell
const fibaLive = g => !!g.isLive && !fibaDone(g);
function fibaLiveInfo(g) {
  const p = String(g.currentPeriod || ''), q = p.match(/^Q(\d)$/), ot = p.match(/^OT(\d*)$/);
  const name = q ? `${q[1]}. veerand` : ot ? (ot[1] && ot[1] !== '1' ? `${ot[1]}. lisaaeg` : 'lisaaeg') : '';
  const clock = g.chrono && g.chrono !== '00:00' ? g.chrono : '';
  return { score: `${g.teamAScore}:${g.teamBScore}`, period: name, clock, ended: !clock && !!name };
}
// Värske jooksev seis FIBA kerge live-API kaudu (sama, mida fiba.basketball mänguleht kasutab; uueneb ~20 s).
// Lehe sisse kirjutatud andmed jäävad mõnikord minutite kaupa maha, seepärast küsitakse mängu ajal see eraldi.
async function fibaLiveFresh(events) {
  const now = Date.now();
  const todo = events.filter(e => e._gid && !e.score && e.time && (() => {
    const st = Date.parse(`${e.date}T${e.time}:00${tzOff(e.date)}`);
    return now > st - 10 * 60e3 && now < st + 4 * 3600e3;
  })());
  await Promise.all(todo.map(async e => {
    try {
      const j = JSON.parse(await get(`https://www.fiba.basketball/en/events/api/game-live-info/${e._gid}/light`, 5000));
      const c = j && j.game && j.game.content;
      if (!c || !c.teamA || !c.teamB || c.status < 2) return;
      const q = String(c.quarter || ''), qs = String(c.quarterStatus || ''), m = q.match(/^Q(\d)$/), ot = /^OT/.test(q);
      const clock = c.remainingTime && c.remainingTime !== '00:00' ? c.remainingTime : '';
      let period = m ? `${m[1]}. veerand` : ot ? 'lisaaeg' : '';
      let pause = '';
      if (qs === 'B') pause = q === 'Q3' ? 'Poolaja paus' : q === 'Q1' ? 'Algab kohe' : ot ? 'Enne lisaaega' : 'Veerandi paus';
      else if (qs === 'E' || (!clock && period)) pause = q === 'Q2' ? 'Poolaja paus' : q === 'Q4' || ot ? 'Mäng läbi' : `${period} läbi`;
      if (c.status >= 4) pause = 'Mäng läbi';
      e.live = { score: `${c.teamA.score}:${c.teamB.score}`, period, clock: pause ? '' : clock, pause };
    } catch (_) { /* jääb lehe andmete seis */ }
  }));
}

const fibaDone = g => !g.isLive && (g.teamAScore + g.teamBScore > 0) && (g.statusCode === 'VALID' || g.liveGameStatus === 999);
const city = c => CITY[c] || c || '';

async function fibaEC(t) {
  const y = (t.m >= 8 ? t.y : t.y - 1) % 100;
  const slug = `fiba-europe-cup-${pad(y)}-${pad(y + 1)}`;
  const [html, teamHtml] = await Promise.all([
    get(`${FIBA}${slug}/standings`, 9000),
    get(`${FIBA}${slug}/teams/bc-parnu`, 9000).catch(() => ''),
  ]);
  const games = fibaGames(html);
  const isMe = x => x.organisationId === PARNU_ORG;
  const mine = games.filter(g => isMe(g.teamA) || isMe(g.teamB)).sort((a, b) => a.gameDateTimeUTC.localeCompare(b.gameDateTimeUTC));
  if (!mine.length) throw new Error('FIBA: BC Pärnu mänge ei leitud');
  const club = x => CLUBS[x.organisationId] || x.shortName || x.officialName;
  const ROUND = { Q: 'eelring', RS: 'alagrupp', SR: '2. ring', QF: 'veerandfinaal', SF: 'poolfinaal', F: 'finaal' };
  const logos = {};
  const compId = mine[0].competition && mine[0].competition.competitionId;

  const events = mine.map(g => {
    const w = fibaWhen(g), home = isMe(g.teamA), rc = g.round && g.round.roundCode;
    for (const x of [g.teamA, g.teamB]) if (compId) logos[club(x)] = `https://assets.fiba.basketball/image/upload/d_.logoflag--light--organisation_${x.organisationId}.webp/w_200/f_auto/q_auto/.logoflag--light--organisation_${x.organisationId}--competition_${compId}`;
    const e = {
      team: 'bcp', date: w.date, time: w.time, title: `${club(g.teamA)} – ${club(g.teamB)}`,
      comp: 'FIBA Europe Cup' + (rc && rc !== 'RS' && ROUND[rc] ? ` · ${ROUND[rc]}` : ''),
      place: home ? 'Pärnu Spordihall' : [city(g.hostCity), (COUNTRY[g.hostCountryCode] || [g.hostCountry])[0]].filter(Boolean).join(', '),
      _round: ROUND[rc] || '', _city: home ? 'Pärnu' : city(g.hostCity),
    };
    if (fibaDone(g)) { e.score = `${g.teamAScore}:${g.teamBScore}`; e.result = (home ? g.teamAScore > g.teamBScore : g.teamBScore > g.teamAScore) ? 'W' : 'L'; }
    else if (fibaLive(g)) e.live = fibaLiveInfo(g);
    if (!e.score) e._gid = g.gameId;
    return e;
  });

  const panels = {
    'ec-results': { title: 'Europe Cup tulemused', items: events.filter(e => e.score).map(e => ({ date: dm(e.date), title: e.title, note: cap([e._round, e._city].filter(Boolean).join(', ')), score: e.score, result: e.result })) },
  };

  // Alagrupitabel: viimane alagrupiring, kus BC Pärnu mängib
  const lastGroup = [...mine].reverse().find(g => g.round && g.round.roundType === 'G');
  if (lastGroup) {
    const inGroup = games.filter(g => g.groupId === lastGroup.groupId);
    const byCode = {};
    for (const g of inGroup) for (const x of [g.teamA, g.teamB]) byCode[x.code] = club(x);
    let rows = null;
    const official = fibaTable(html, 'bc-parnu');
    if (official && official.every(r => byCode[r.code])) rows = official.map(r => [r.pos, byCode[r.code], r.w + r.l, r.w, r.l, r.pts]);
    else rows = computeTable(inGroup.filter(fibaDone), club);
    const left = inGroup.filter(g => !fibaDone(g) && (isMe(g.teamA) || isMe(g.teamB))).length;
    const rs = lastGroup.round.roundCode === 'RS';
    panels['ec-table'] = {
      title: `Europe Cup · ${lastGroup.groupPairingCode}-alagrupp`, columns: ['#', 'Meeskond', 'M', 'V', 'K', 'P'], rows, highlight: ME,
      cutAfter: rs ? 2 : null,
      note: (rs ? 'Kaks parimat pääsevad edasi. ' : '') + (left ? `BC Pärnul on jäänud ${left} ${left === 1 ? 'mäng' : 'mängu'}.` : 'Alagrupimängud on mängitud.'),
      // kõik selle sarja mängud (klubile vajutades tema mängud)
      games: games.filter(g => g.teamA && g.teamB).map(g => { const w = fibaWhen(g); return { date: w.date, time: w.time || '', home: club(g.teamA), away: club(g.teamB),
        score: fibaDone(g) ? `${g.teamAScore}:${g.teamBScore}` : '', place: [city(g.hostCity), (COUNTRY[g.hostCountryCode] || [g.hostCountry])[0]].filter(Boolean).join(', '),
        comp: 'Europe Cup' + (g.round && g.round.roundCode && g.round.roundCode !== 'RS' && ROUND[g.round.roundCode] ? ' · ' + ROUND[g.round.roundCode] : '') }; }),
    };
  }

  // Statistika liidrid meeskonna lehelt
  const stats = teamHtml ? longest(arraysAfter(flight(teamHtml), '"playerInCompetitionTeamStatistics":[')) : [];
  if (stats.length >= 3) {
    const nm = p => { const n = `${p.firstName} ${p.lastName}`.trim(); return PLAYER_FIX[n] || n; };
    const top = k => stats.filter(p => typeof p[k] === 'number').sort((a, b) => b[k] - a[k]).slice(0, 3).map(p => [nm(p), Math.round(p[k] * 10) / 10]);
    panels['ec-leaders'] = { groups: [
      { label: 'Punktid', rows: top('pointsPerGame') },
      { label: 'Lauapallid', rows: top('reboundsPerGame') },
      { label: 'Resultatiivsed söödud', rows: top('assistsPerGame') },
    ] };
  }
  await fibaLiveFresh(events);
  return { panels, logos, eventSets: [{ team: 'bcp', re: '^(FIBA )?Europe Cup', events: events.map(clean) }] };
}

// Tabel mängudest, kui ametlikku tabelit lehelt ei leia (2 p võit, 1 p kaotus)
function computeTable(done, nameOf) {
  const st = {};
  const row = n => (st[n] = st[n] || { w: 0, l: 0, d: 0 });
  for (const g of done) {
    const a = row(nameOf(g.teamA)), b = row(nameOf(g.teamB));
    a.d += g.teamAScore - g.teamBScore; b.d += g.teamBScore - g.teamAScore;
    if (g.teamAScore > g.teamBScore) { a.w++; b.l++; } else { b.w++; a.l++; }
  }
  return Object.entries(st).sort((p, q) => (2 * q[1].w + q[1].l) - (2 * p[1].w + p[1].l) || q[1].d - p[1].d)
    .map(([n, v], i) => [i + 1, n, v.w + v.l, v.w, v.l, 2 * v.w + v.l]);
}

// ───────────────────────── Eesti korvpallikoondis (FIBA + basket.ee) ─────────────────────────

const WCQ = 'fiba-basketball-world-cup-2027-european-qualifiers';
const WC_COMP = 'MM 2027 valiksari';

async function natBasket(t) {
  const today = `${pad(t.d)}.${pad(t.m)}.${t.y}`;
  const seasonYear = t.m >= 8 ? t.y : t.y - 1;
  const [fr, sr, rr] = await Promise.allSettled([
    get(`${FIBA}${WCQ}/standings`, 9000),
    getBasket(`${BASKET}?action=schedule&chid=g12&start_date=${today}&end_date=31.12.${t.y + 1}`),
    basketAllPages(`${BASKET}?action=results&chid=g12&start_date=01.08.${seasonYear}&end_date=${today}`),
  ]);
  const panels = {}, summaries = {}, logos = {};
  let events = [], fibaOk = false;
  const nat = x => { const c = COUNTRY[x.code]; if (c) logos[c[0]] = `flag:${c[1]}`; return c ? c[0] : x.shortName; };

  if (fr.status === 'fulfilled') {
    const html = fr.value;
    const games = fibaGames(html);
    const isMe = x => x.code === 'EST';
    const mine = games.filter(g => isMe(g.teamA) || isMe(g.teamB)).sort((a, b) => a.gameDateTimeUTC.localeCompare(b.gameDateTimeUTC));
    if (mine.length) {
      fibaOk = true;
      events = mine.map(g => {
        const w = fibaWhen(g), home = isMe(g.teamA);
        const e = { team: 'ekk', date: w.date, time: w.time, title: `${nat(g.teamA)} – ${nat(g.teamB)}`, comp: WC_COMP, place: [g.venueName, city(g.hostCity)].filter(Boolean).join(', '), _round: g.round && g.round.roundCode === 'GR1' ? '1. ring' : '2. ring', _city: city(g.hostCity) };
        if (fibaDone(g)) { e.score = `${g.teamAScore}:${g.teamBScore}`; e.result = (home ? g.teamAScore > g.teamBScore : g.teamBScore > g.teamAScore) ? 'W' : 'L'; }
        else if (fibaLive(g)) e.live = fibaLiveInfo(g);
        if (!e.score) e._gid = g.gameId;
        return e;
      });
      const last = mine[mine.length - 1];
      const inGroup = games.filter(g => g.groupId === last.groupId);
      const byCode = {};
      for (const g of games) for (const x of [g.teamA, g.teamB]) byCode[x.code] = nat(x);
      const official = fibaTable(html, 'estonia');
      const rows = official && official.every(r => byCode[r.code])
        ? official.map(r => [r.pos, byCode[r.code], r.w + r.l, r.w, r.l, r.pts])
        : computeTable(inGroup.filter(fibaDone), nat);
      const left = inGroup.filter(g => !fibaDone(g) && (isMe(g.teamA) || isMe(g.teamB))).length;
      const gr2 = last.round && last.round.roundCode === 'GR2';
      panels['ekk-table'] = {
        title: `MM-valiksari · ${last.groupPairingCode}-alagrupp`, columns: ['#', 'Koondis', 'M', 'V', 'K', 'P'], rows, highlight: 'Eesti',
        cutAfter: gr2 ? 3 : null,
        note: (gr2 ? 'Kolm paremat pääsevad 2027. aasta MM-ile Katari. ' : '') + (left ? `Eestil on jäänud ${left} ${left === 1 ? 'mäng' : 'mängu'}.` : 'Kõik mängud on mängitud.'),
        games: games.map(g => { const w = fibaWhen(g); return { date: w.date, time: w.time || '', home: nat(g.teamA), away: nat(g.teamB),
          score: fibaDone(g) ? `${g.teamAScore}:${g.teamBScore}` : '', place: [g.venueName, city(g.hostCity)].filter(Boolean).join(', '),
          comp: g.round && g.round.roundCode === 'GR1' ? 'MM-valiksari · 1. ring' : 'MM-valiksari · 2. ring' }; }),
      };
      if (gr2) { try { const o = wcqOdds(games, inGroup, nat); if (o) panels['ekk-odds'] = o; } catch (_) { /* jääb välja */ } }
      const me = rows.find(r => r[1] === 'Eesti');
      if (me) summaries.ekk = { competition: `${WC_COMP} · ${last.groupPairingCode}-alagrupp`, headline: `${me[0]}. koht`, sub: `${me[3]} V · ${me[4]} K` };
    }
  }

  // basket.ee: koondise mängud mis tahes sarjas (kellaaeg Eesti aja järgi, ülekanne)
  const extra = [];
  for (const r of [sr, rr]) if (r.status === 'fulfilled') {
    for (const g of parseBasket(r.value)) {
      if (g.home !== 'EESTI' && g.away !== 'EESTI') continue;
      const nm = s => { const n = titleCase(s); if (FLAGS[n]) logos[n] = `flag:${FLAGS[n]}`; return n; };
      const e = { team: 'ekk', date: g.date, time: g.time, title: `${nm(g.home)} – ${nm(g.away)}`, comp: /MM 2027/.test(g.comp) ? WC_COMP : g.comp, place: g.place.startsWith('*') ? '' : g.place, tv: g.tv };
      if (/^\d+:\d+$/.test(g.score)) { const [x, y] = g.score.split(':').map(Number); e.score = g.score; e.result = (g.home === 'EESTI' ? x > y : y > x) ? 'W' : 'L'; }
      extra.push(e);
    }
  }
  if (!fibaOk && !extra.length) throw new Error('korvpallikoondise andmeid ei leitud');
  for (const x of extra) {
    const e = events.find(v => v.date === x.date);
    if (!e) { events.push(x); continue; }
    if (!e.time && x.time) e.time = x.time;
    if (!e.place && x.place) e.place = x.place;
    if (x.tv) e.tv = x.tv;
  }
  events.sort((a, b) => a.date.localeCompare(b.date));

  const done = events.filter(e => e.score);
  if (done.length) {
    const years = new Set(done.map(e => e.date.slice(0, 4)));
    const fmt = e => years.size > 1 ? `${dm(e.date)}.${e.date.slice(2, 4)}` : dm(e.date);
    panels['ekk-results'] = { title: fibaOk ? 'Valikmängude tulemused' : 'Tulemused', items: done.slice(-10).map(e => ({ date: fmt(e), title: e.title, note: [e._round, e._city || e.place].filter(Boolean).join(', '), score: e.score, result: e.result })) };
  }
  await fibaLiveFresh(events);
  return { panels, summaries, logos, eventSets: [{ team: 'ekk', re: fibaOk ? '.' : null, events: events.map(clean) }] };
}

// MM-valiksarja pääsemise tõenäosus: järelejäänud mängud simuleeritakse 20 000 korda.
// Tugevus = keskmine punktivahe kõigis valikmängudes; kodueelis 2,5 punkti; mängu kõikumine ±11 punkti.
// Võit 2 p, kaotus 1 p. Viigi korral FIBA reegel: omavahelised mängud (punktid, vahe, visatud), siis üldine vahe.
function wcqOdds(allGames, inGroup, nat) {
  const codes = [...new Set(inGroup.flatMap(g => [g.teamA.code, g.teamB.code]))];
  if (codes.length < 3 || !codes.includes('EST')) return null;
  const done = allGames.filter(fibaDone);
  const left = inGroup.filter(g => !fibaDone(g));
  if (!left.length) return null;
  // Kõik selle grupi meeskondade mängud mõlemas ringis (FIBA kannab 1. ringi tulemused üle)
  const rounds = new Set(inGroup.map(g => g.round && g.round.roundCode));
  const groupIds = new Set();
  for (const g of done) if (codes.includes(g.teamA.code) && codes.includes(g.teamB.code)) groupIds.add(g.groupId);
  const own = {}; // ainult sama valiksarja mängud: 1. ringi alagrupp + 2. ringi alagrupp
  for (const c of codes) own[c] = done.filter(g => (g.teamA.code === c || g.teamB.code === c));
  const rating = {};
  for (const c of codes) {
    const gs = own[c];
    rating[c] = gs.length ? gs.reduce((a, g) => a + (g.teamA.code === c ? g.teamAScore - g.teamBScore : g.teamBScore - g.teamAScore), 0) / gs.length : 0;
  }
  const base = {};
  for (const c of codes) {
    let pts = 0, diff = 0;
    for (const g of own[c]) { const a = g.teamA.code === c, x = a ? g.teamAScore : g.teamBScore, y = a ? g.teamBScore : g.teamAScore; pts += x > y ? 2 : 1; diff += x - y; }
    base[c] = { pts, diff };
  }
  const h2hBase = done.filter(g => codes.includes(g.teamA.code) && codes.includes(g.teamB.code)).map(g => [g.teamA.code, g.teamB.code, g.teamAScore, g.teamBScore]);
  const norm = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const order = (sim, extra) => {
    const pts = {}, diff = {};
    for (const c of codes) { pts[c] = base[c].pts; diff[c] = base[c].diff; }
    for (const [a, b, x, y] of extra) { pts[a] += x > y ? 2 : 1; pts[b] += y > x ? 2 : 1; diff[a] += x - y; diff[b] += y - x; }
    const all = h2hBase.concat(extra);
    const groups = {};
    for (const c of codes) (groups[pts[c]] = groups[pts[c]] || []).push(c);
    const out = [];
    for (const p of Object.keys(groups).map(Number).sort((a, b) => b - a)) {
      const tied = groups[p];
      if (tied.length === 1) { out.push(tied[0]); continue; }
      const h = {};
      for (const c of tied) h[c] = { p: 0, d: 0, f: 0 };
      for (const [a, b, x, y] of all) if (h[a] && h[b]) { h[a].p += x > y ? 2 : 1; h[b].p += y > x ? 2 : 1; h[a].d += x - y; h[b].d += y - x; h[a].f += x; h[b].f += y; }
      out.push(...tied.sort((a, b) => h[b].p - h[a].p || h[b].d - h[a].d || h[b].f - h[a].f || diff[b] - diff[a] || Math.random() - .5));
    }
    return out;
  };
  const N = 20000, Q = 3;
  const qual = Object.fromEntries(codes.map(c => [c, 0]));
  const cond = left.map(() => ({ hw: 0, hq: 0, aw: 0, aq: 0 }));
  let estTop = 0;
  for (let i = 0; i < N; i++) {
    const extra = left.map(g => {
      const exp = rating[g.teamA.code] - rating[g.teamB.code] + 2.5;
      let m = Math.round(exp + 11 * norm()); if (m === 0) m = Math.random() < .5 ? 1 : -1;
      return m > 0 ? [g.teamA.code, g.teamB.code, 80 + m, 80] : [g.teamA.code, g.teamB.code, 80, 80 - m];
    });
    const o = order(null, extra).slice(0, Q);
    for (const c of o) qual[c]++;
    const estIn = o.includes('EST');
    if (estIn) estTop++;
    extra.forEach((e, k) => { if (e[2] > e[3]) { cond[k].hw++; if (estIn) cond[k].hq++; } else { cond[k].aw++; if (estIn) cond[k].aq++; } });
  }
  const pct = x => { const v = 100 * x; return v > 0 && v < 1 ? '<1%' : v > 99 && v < 100 ? '>99%' : `${Math.round(v)}%`; };
  const games = left.map((g, k) => {
    const w = fibaWhen(g), c = cond[k];
    return {
      date: w.date, title: `${nat(g.teamA)} – ${nat(g.teamB)}`, mine: g.teamA.code === 'EST' || g.teamB.code === 'EST',
      pHome: pct(c.hw / N), ifHome: c.hw ? pct(c.hq / c.hw) : '–', ifAway: c.aw ? pct(c.aq / c.aw) : '–',
      homeName: nat(g.teamA), awayName: nat(g.teamB),
      swing: c.hw && c.aw ? Math.abs(c.hq / c.hw - c.aq / c.aw) : 0,
    };
  }).sort((a, b) => b.mine - a.mine || b.swing - a.swing || a.date.localeCompare(b.date));
  return {
    teams: codes.map(c => [nat({ code: c, shortName: c }), Math.round(1000 * qual[c] / N) / 10]).sort((a, b) => b[1] - a[1]),
    est: pct(estTop / N), games,
    note: 'Arvutus: järelejäänud mängud mängitakse läbi 20 000 korda. Koondiste tugevus on nende keskmine punktivahe valikmängudes, kodumeeskond saab 2,5 punkti eelist. Viigi korral loeb omavaheline mäng nagu FIBA reeglites.',
  };
}

// Kahe mänguga üleminekumäng (kodus ja võõrsil sama vastasega mõne päeva jooksul).
// Väravad: Poissoni mudel. Vastane on B-liiga koondis, seega tugevam: kodus Eesti 1,0 – 1,35, võõrsil 0,7 – 1,75.
// Kokkuvõttes viik → lisaaeg (30 min), siis penaltid 50/50.
function playoffOdds(events) {
  const ev = events.filter(e => e.date >= '2000');
  let pair = null;
  for (let i = 0; i < ev.length; i++) for (let j = i + 1; j < ev.length; j++) {
    const [a1, b1] = ev[i].title.split(' – '), [a2, b2] = ev[j].title.split(' – ');
    const days = (Date.parse(ev[j].date) - Date.parse(ev[i].date)) / 864e5;
    if (a1 === b2 && b1 === a2 && days > 0 && days <= 7 && (a1 === 'Eesti' || b1 === 'Eesti') && !ev[j].score) pair = [ev[i], ev[j]];
  }
  if (!pair) return null;
  const [g1, g2] = pair, opp = g1.title.split(' – ').find(n => n !== 'Eesti');
  const lam = e => (e.title.startsWith('Eesti') ? [1.0, 1.35] : [0.7, 1.75]);   // [Eesti, vastane]
  const pois = (l, k) => { let p = Math.exp(-l); for (let i = 1; i <= k; i++) p *= l / i; return p; };
  const dist = ([le, lo]) => { const out = []; for (let x = 0; x <= 9; x++) for (let y = 0; y <= 9; y++) out.push([x - y, pois(le, x) * pois(lo, y)]); return out; };
  const etWin = ([le, lo]) => { let w = 0, d = 0; for (const [df, p] of dist([le / 3, lo / 3])) { if (df > 0) w += p; else if (df === 0) d += p; } return w + d * 0.5; };
  // Eesti tõenäosus edasi pääseda, kui pärast 1. mängu on vahe d (Eesti vaates)
  const afterFirst = d => { let w = 0, tie = 0; for (const [df, p] of dist(lam(g2))) { const t = d + df; if (t > 0) w += p; else if (t === 0) tie += p; } return w + tie * etWin(lam(g2)); };
  const pct = x => { const v = 100 * x; return v > 0 && v < 1 ? '<1%' : v > 99 && v < 100 ? '>99%' : `${Math.round(v)}%`; };
  const need = d => d > 0 ? `Võõrsil võib kaotada kuni ${d - 1 ? d - 1 + ' väravaga' : '0 väravaga (viik piisab)'}${d - 1 ? '' : ''}; ${d}-väravaline kaotus viib lisaajale`
    : d === 0 ? `Võõrsil on vaja võitu; viik viib lisaajale`
    : `Võõrsil on vaja võitu vähemalt ${1 - d} väravaga; ${-d}-väravaline võit viib lisaajale`;
  const fix = t => t.replace('kaotada kuni 0 väravaga (viik piisab)', 'mängida viiki');
  let items, total;
  if (g1.score) {
    const [x, y] = g1.score.split(':').map(Number), d = g1.title.startsWith('Eesti') ? x - y : y - x;
    total = afterFirst(d);
    items = [{ label: `1. mäng ${g1.score}`, text: fix(need(d)), pct: pct(total) }];
  } else {
    let p = 0; const by = {};
    for (const [df, q] of dist(lam(g1))) { const k = Math.max(-2, Math.min(2, df)); by[k] = (by[k] || 0) + q; p += q * afterFirst(df); }
    total = p;
    const L = { 2: 'Eesti võidab 2+ väravaga', 1: 'Eesti võidab 1 väravaga', 0: 'Viik', '-1': 'Eesti kaotab 1 väravaga', '-2': 'Eesti kaotab 2+ väravaga' };
    items = [2, 1, 0, -1, -2].map(k => ({ label: `${L[k]} (${dm(g1.date)})`, text: fix(need(k)) + (k === 2 ? ' (kui vahe on suurem, võib kaotada rohkem)' : k === -2 ? ' (kui vahe on suurem, on vaja veel suuremat võitu)' : ''), pct: pct(afterFirst(k)), chance: pct(by[k]) }));
  }
  return {
    title: `Üleminekumäng · Eesti – ${opp}`, est: pct(total), estText: 'tõenäosus, et Eesti tõuseb B-liigasse',
    teams: [], games: [], scen: items,
    note: `Kaks mängu, loeb kokkuvõte; viigi korral lisaaeg ja penaltid. Võitja mängib järgmises Rahvuste liigas B-liigas. Hinnang: ${opp} on B-liiga koondis ja tugevam (Poissoni mudel: Tallinnas oodatud väravad 1,0–1,35, võõrsil 0,7–1,75).`,
  };
}

// ───────────────────────── Pärnu JK Vaprus (jalgpall.ee) ─────────────────────────

const JP = 'https://jalgpall.ee';
const VAPRUS = 'Pärnu JK Vaprus';
const VAP_TEAM = 5387, VAP_LEAGUE = 52;
const FB_SHORT = { 'Tallinna FCI Levadia': 'FCI Levadia', 'Tallinna FC Flora': 'FC Flora', 'Nõmme Kalju FC': 'Nõmme Kalju', 'Tartu JK Tammeka': 'Tartu Tammeka', 'FC Nõmme United': 'Nõmme United', 'JK Narva Trans': 'Narva Trans', 'Tabasalu Ulasabat C.F.': 'Tabasalu' };
const FB_COMP = { PL: 'Premium liiga', KV: 'Tipneri karikas' };

function parseVaprus(html) {
  const i = html.indexOf('table-01 small events');
  if (i < 0) return [];
  const out = [], seen = new Set();
  for (const row of html.slice(i).split('</table>')[0].split('<tr').slice(1)) {
    const dc = row.match(/class="date">([\s\S]*?)<\/td>/);
    if (!dc) continue;
    const m = strip(dc[1]).match(/^(.*?)\s*(\d\d)\.(\d\d)\.(\d{4})(?:\s*Kell\s*(\d\d:\d\d))?/);
    if (!m) continue;
    const side = cls => {
      const cell = (row.split(`class="team ${cls}"`)[1] || '').split('</td>')[0];
      const a = cell.match(/<a[^>]*>([^<]+)<\/a>/), alt = cell.match(/alt="([^"]+)"/), img = cell.match(/<img[^>]*src="([^"]+)"/);
      return { name: dec((a && a[1]) || (alt && alt[1]) || ''), logo: img ? img[1] : null };
    };
    const h = side('left'), a = side('right');
    if (!h.name || !a.name) continue;
    const sc = strip((row.match(/class="vs">([\s\S]*?)<\/td>/) || [])[1] || '').match(/(\d+)\s*-\s*(\d+)/);
    const date = `${m[4]}-${m[3]}-${m[2]}`;
    const key = date + h.name + a.name;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ code: m[1].trim(), date, time: m[5] && m[5] !== '00:00' ? m[5] : null, home: h, away: a, score: sc ? [Number(sc[1]), Number(sc[2])] : null });
  }
  return out.sort((x, y) => (x.date + (x.time || '')).localeCompare(y.date + (y.time || '')));
}

async function vaprus(t) {
  const seasons = [t.y - 1, t.y].concat(t.m >= 11 ? [t.y + 1] : []);
  const pages = await Promise.all(seasons.map(s => get(`${JP}/voistlused/${VAP_LEAGUE}/team/${VAP_TEAM}?season=${s}`).then(parseVaprus).catch(() => null)));
  if (pages.every(p => !p)) throw new Error('jalgpall.ee: Vapruse lehte ei saanud kätte');
  const logos = {};
  const short = x => { const n = x.name === VAPRUS ? 'Vaprus' : (FB_SHORT[x.name] || x.name); if (x.logo && x.name !== VAPRUS) logos[n] = x.logo; return n; };
  const bySeason = {};
  const events = [];
  seasons.forEach((s, i) => {
    bySeason[s] = pages[i] || [];
    for (const g of bySeason[s]) {
      const home = g.home.name === VAPRUS;
      const e = { team: 'vap', date: g.date, time: g.time, title: `${short(g.home)} – ${short(g.away)}`, comp: FB_COMP[g.code] || (/^TT/.test(g.code) ? 'Taliturniir' : g.code) || 'Jalgpall' };
      if (g.score) { const [x, y] = g.score; e.score = `${x}:${y}`; e.result = x === y ? 'D' : ((home ? x > y : y > x) ? 'W' : 'L'); }
      events.push(e);
    }
  });
  if (!events.length) throw new Error('jalgpall.ee: Vapruse mänge ei leitud');

  // Hooaeg, mille kohta tabelit ja numbreid näidata: viimane, kus liigamänge on juba mängitud
  const S = [...seasons].reverse().find(s => bySeason[s].some(g => g.code === 'PL' && g.score)) || [...seasons].reverse().find(s => bySeason[s].length);
  const pl = bySeason[S].filter(g => g.code === 'PL'), plDone = pl.filter(g => g.score);
  const finished = plDone.length > 0 && plDone.length === pl.length;
  const hasNext = events.some(e => !e.score);
  const panels = {}, summaries = {};

  const rec = arr => { let w = 0, d = 0, l = 0, gf = 0, ga = 0; for (const g of arr) { const home = g.home.name === VAPRUS; const [x, y] = home ? g.score : [g.score[1], g.score[0]]; gf += x; ga += y; if (x > y) w++; else if (x === y) d++; else l++; } return { w, d, l, gf, ga, n: arr.length }; };
  const item = g => { const home = g.home.name === VAPRUS; const [x, y] = g.score || []; return { date: dm(g.date), title: `${short(g.home)} – ${short(g.away)}`, note: home ? 'kodus' : 'võõrsil', score: g.score ? `${x}:${y}` : (g.time || ''), result: g.score ? (x === y ? 'D' : ((home ? x > y : y > x) ? 'W' : 'L')) : '' }; };
  if (plDone.length) {
    const all = rec(plDone), hm = rec(plDone.filter(g => g.home.name === VAPRUS)), aw = rec(plDone.filter(g => g.home.name !== VAPRUS));
    const c2 = x => x.toFixed(2).replace('.', ',');
    panels['vap-stats'] = { title: `Hooaeg ${S} numbrites`, callout: '', items: [
      [`${all.w}–${all.d}–${all.l}`, 'võidud–viigid–kaotused'], [`${hm.w}–${hm.d}–${hm.l}`, 'kodus'], [`${aw.w}–${aw.d}–${aw.l}`, 'võõrsil'],
      [`${all.gf}:${all.ga}`, 'väravad'], [c2(all.gf / all.n), 'löödud väravat mängus'], [c2((3 * all.w + all.d) / all.n), 'punkti mängus'],
    ] };
    panels['vap-last'] = { title: `Premium liiga · viimased ${Math.min(10, plDone.length)} mängu`, items: plDone.slice(-10).map(item) };
  }
  panels['vap-cup'] = { title: `Tipneri karikas ${S}`, items: bySeason[S].filter(g => g.code === 'KV').map(item) };

  try {
    const html = await get(`${JP}/voistlused/${VAP_LEAGUE}/liigad?season=${S}`);
    const i = html.indexOf('game-stats');
    const rows = [], ids = {};
    for (const row of (i < 0 ? '' : html.slice(i).split('</table>')[0]).split('<tr').slice(1)) {
      const c = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(m => strip(m[1]));
      if (c.length < 9 || !/^\d+$/.test(c[0])) continue;
      const img = row.match(/<img[^>]*src="([^"]+)"/);
      const tid = (row.match(/\/team\/(\d+)/) || [])[1];
      const full = dec(c[2]), name = full === VAPRUS ? VAPRUS : (FB_SHORT[full] || full);
      if (img && full !== VAPRUS) logos[name] = img[1];
      const [gf, ga] = c[7].split(':').map(Number);
      if (tid) ids[name] = Number(tid);
      rows.push([Number(c[0]), name, Number(c[3]), Number(c[4]), Number(c[5]), Number(c[6]), c[7], signed(gf - ga), Number(c[8])]);
    }
    if (rows.length) {
      panels['vap-table'] = { title: `Premium liiga ${S} · ${finished ? 'lõplik tabel' : 'tabel'}`, columns: ['#', 'Meeskond', 'M', 'V', 'Vi', 'K', 'Väravad', '+/−', 'P'], rows, highlight: VAPRUS, ids, season: S };
      const me = rows.find(r => r[1] === VAPRUS);
      if (me) summaries.vap = { competition: `Premium liiga ${S}${finished ? ' · hooaeg lõppenud' : ''}`, headline: `${me[0]}. koht`, sub: `${me[8]} punkti`, nextText: hasNext ? '' : 'Uue hooaja mängukava pole veel avaldatud' };
    }
  } catch (_) { /* tabel jääb varuandmetest */ }

  // Teiste klubide Premium liiga mängud: ainult hooaja ajal (kui Vaprusel on liigamäng tulemas)
  let football = [];
  const nextPl = Object.values(bySeason).flat().filter(g => g.code === 'PL' && !g.score).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (nextPl) {
    try { football = await footballFixtures(+nextPl.date.slice(0, 4), S, logos); } catch (_) { /* jääb tühjaks */ }
  }
  return { panels, summaries, logos, eventSets: [{ team: 'vap', re: '.', events }], fixtures: { football, footballSeason: !!nextPl } };
}

async function footballFixtures(season, prevSeason, logos) {
  let html = await get(`${JP}/voistlused/${VAP_LEAGUE}/liigad?season=${season}`).catch(() => '');
  let ids = [...new Set([...html.matchAll(/\/voistlused\/52\/team\/(\d+)/g)].map(m => +m[1]))];
  if (ids.length < 4) {
    html = await get(`${JP}/voistlused/${VAP_LEAGUE}/liigad?season=${prevSeason}`).catch(() => '');
    ids = [...new Set([...html.matchAll(/\/voistlused\/52\/team\/(\d+)/g)].map(m => +m[1]))];
  }
  ids = ids.filter(id => id !== VAP_TEAM).slice(0, 12);
  const pages = await Promise.all(ids.map(id => get(`${JP}/voistlused/${VAP_LEAGUE}/team/${id}?season=${season}`, 6000).then(parseVaprus).catch(() => [])));
  const now = Date.now(), until = now + 14 * 86400000;
  const seen = new Set(), out = [];
  const short = x => { const n = FB_SHORT[x.name] || x.name; if (x.logo) logos[n] = logos[n] || x.logo; return n; };
  for (const g of pages.flat()) {
    if (g.code !== 'PL' || g.score) continue;
    const ts = Date.parse(`${g.date}T${g.time || '12:00'}:00${tzOff(g.date)}`);
    if (ts < now - 2 * 3600e3 || ts > until) continue;
    const key = g.date + g.home.name + g.away.name;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ date: g.date, time: g.time, home: short(g.home), away: short(g.away) });
  }
  return out.sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
}

// ───────────────────────── Eesti jalgpallikoondis (jalgpall.ee) ─────────────────────────

// Turniirid, mille kohta jalgpall.ee ei ütle liigat ega alagruppi
const NAT_KNOWN = { 597: { comp: 'Rahvuste liiga C', title: 'Rahvuste liiga C · 4. alagrupp', cutAfter: 2 } };

function parseNat(html) {
  return html.split('class="event-single"').slice(1).map(raw => {
    const b = raw.split('class="actions"')[0];
    const [info, teamsPart = ''] = b.split('class="teams"');
    const ps = [...info.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map(m => m[1]);
    const d = strip(ps[1] || '').match(/(\d\d)\.(\d\d)\.(\d{4})(?:\s*(?:kell|aeg)\s*(\d\d:\d\d))?/i);
    const names = [...teamsPart.matchAll(/class="team">[\s\S]*?<p>([^<]*)<\/p>/g)].map(m => dec(m[1]));
    const flags = [...teamsPart.matchAll(/class="flag">\s*<img[^>]*src="([^"]+)"/g)].map(m => m[1]);
    const sc = strip((teamsPart.match(/class="result">([\s\S]*?)<\/div>/) || [])[1] || '').match(/(\d+)\s*-\s*(\d+)/);
    if (!d || names.length < 2) return null;
    return {
      tname: strip(ps[0] || ''), tid: ((ps[0] || '').match(/tournament\/(\d+)/) || [])[1] || null,
      date: `${d[3]}-${d[2]}-${d[1]}`, time: d[4] && d[4] !== '00:00' ? d[4] : null, place: strip(ps[2] || ''),
      home: names[0], away: names[1], flags, score: sc ? [Number(sc[1]), Number(sc[2])] : null,
    };
  }).filter(Boolean);
}

async function koondis() {
  const list = parseNat(await get(`${JP}/koondis/1/mangud`));
  if (!list.length) throw new Error('jalgpall.ee: koondise mänge ei leitud');
  const logos = {}, panels = {}, summaries = {};
  const flag = (n, src) => { if (FLAGS[n]) logos[n] = `flag:${FLAGS[n]}`; else if (src) logos[n] = src; };
  const compName = g => (NAT_KNOWN[g.tid] && NAT_KNOWN[g.tid].comp) || g.tname.replace(/^UEFA\s+/, '').replace(/^Maavõistlused.*/, 'Maavõistlus') || 'Koondisemäng';

  // Turniir: esimene (tulevastest, siis viimastest mängudest), mille lehel on tabel Eestiga
  const tids = [...new Set(list.map(g => g.tid).filter(Boolean))].slice(0, 2);
  let all = list.slice(), tour = null;
  for (const tid of tids) {
    let html;
    try { html = await get(`${JP}/koondis/1/tournament/${tid}`); } catch (_) { continue; }
    const name = strip((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '');
    const games = parseNat(html).map(g => ({ ...g, tid, tname: g.tname || name }));
    all = all.concat(games.filter(g => g.home === 'Eesti' || g.away === 'Eesti'));
    if (tour) continue;
    for (const t of html.split('<table').slice(1)) {
      if (!/points/.test(t.slice(0, 120))) continue;
      const rows = [];
      for (const row of t.split('</table>')[0].split('<tr').slice(1)) {
        const c = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(m => strip(m[1]));
        if (c.length < 10 || !/^\d+$/.test(c[0])) continue;
        flag(c[1], (row.match(/<img[^>]*src="([^"]+)"/) || [])[1]);
        if (Number(c[2]) === 0) continue;   // üleminekumängu vastane, kes alagrupis ei mänginud
        rows.push([Number(c[0]), c[1], Number(c[2]), Number(c[3]), Number(c[4]), Number(c[5]), signed(Number(c[8])), Number(c[9])]);
      }
      if (rows.some(r => r[1] === 'Eesti')) {
        const players = [];
        const pt = html.split('table-01 bold small')[1];
        if (pt) for (const row of pt.split('</table>')[0].split('<tr').slice(1)) {
          const c = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(m => strip(m[1]));
          if (c.length >= 3 && Number(c[2]) > 0) players.push([c[0], Number(c[2])]);
        }
        tour = { tid, name, rows, players, games: games.filter(g => g.home === 'Eesti' || g.away === 'Eesti'), all: games };
        break;
      }
    }
  }

  // Sama mäng võib olla mõlemas loendis
  const seen = new Set();
  const events = [];
  for (const g of all.sort((a, b) => a.date.localeCompare(b.date))) {
    const key = g.date + g.home + g.away;
    if (seen.has(key)) continue;
    seen.add(key);
    flag(g.home, g.flags[0]); flag(g.away, g.flags[1]);
    const home = g.home === 'Eesti';
    const e = { team: 'ejk', date: g.date, time: g.time, title: `${g.home} – ${g.away}`, comp: compName(g), place: g.place };
    if (g.score) { const [x, y] = g.score; e.score = `${x}:${y}`; e.result = x === y ? 'D' : ((home ? x > y : y > x) ? 'W' : 'L'); }
    events.push(e);
  }

  const done = events.filter(e => e.score);
  if (done.length) {
    const last = done.slice(-8), mixed = new Set(last.map(e => e.comp)).size > 1;
    panels['ejk-results'] = { title: mixed ? 'Tulemused' : `${last[0].comp} · tulemused`, items: last.map(e => ({ date: dm(e.date), title: e.title, note: [mixed ? e.comp : '', e.place].filter(Boolean).join(' · '), score: e.score, result: e.result })) };
  }

  if (tour) {
    const known = NAT_KNOWN[tour.tid] || {};
    const title = known.title || tour.name.replace(/^UEFA\s+/, '');
    panels['ejk-table'] = { title, columns: ['#', 'Koondis', 'M', 'V', 'Vi', 'K', '+/−', 'P'], rows: tour.rows, highlight: 'Eesti', cutAfter: known.cutAfter || null, callout: '',
      games: (tour.all || []).map(g => ({ date: g.date, time: g.time || '', home: g.home, away: g.away, score: g.score ? `${g.score[0]}:${g.score[1]}` : '', place: g.place, comp: known.comp || title })) };
    const me = tour.rows.find(r => r[1] === 'Eesti');
    if (me) summaries.ejk = { competition: title, headline: `${me[0]}. koht`, sub: `${me[7]} punkti` };
    const tg = tour.games.filter(g => g.score);
    if (tg.length) {
      let w = 0, d = 0, l = 0, gf = 0, ga = 0, cs = 0;
      for (const g of tg) { const [x, y] = g.home === 'Eesti' ? g.score : [g.score[1], g.score[0]]; gf += x; ga += y; if (y === 0) cs++; if (x > y) w++; else if (x === y) d++; else l++; }
      panels['ejk-stats'] = { title: `${(known.comp || title)} · statistika`, items: [
        [`${w}–${d}–${l}`, 'võidud–viigid–kaotused'], [`${gf}:${ga}`, 'väravad'], [String(cs), cs === 1 ? 'kuiv mäng' : 'kuiva mängu'],
        ...tour.players.sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, g]) => [String(g), `${g === 1 ? 'värav' : 'väravat'}: ${n}`]),
      ] };
    }
  }
  try { const o = playoffOdds(events); if (o) panels['ejk-odds'] = o; } catch (_) { /* jääb välja */ }
  return { panels, summaries, logos, eventSets: [{ team: 'ejk', re: '.', events }] };
}

// ───────────────────────── Ralli MM (WRC): Ott Tänak (Wikipedia) ─────────────────────────
// Kalender on teada (FIA, oktoober 2026). Tulemused ja tabelid loetakse Wikipedia hooajalehe tabelist
// "Drivers' championship": iga etapi veerus on sõitja koht. Sealt tulevad ka etappide võitjad (koht 1).

const TANAK = 'Ott Tänak';
// Eestlased MM-sarja tippklassis (Rally1); 2027: Tänak Toyotas, Virves ja Jürgenson M-Sport Fordis
const EST_CREWS = [['Ott Tänak', 'Toyota', 'täishooaeg'], ['Robert Virves', 'M-Sport Ford', '10 rallit, kõik asfaldirallid'], ['Romet Jürgenson', 'M-Sport Ford', 'pool hooaega']];
const WRC_CAL = {
  2027: [
    ['Rallye Monte-Carlo', '2027-01-21', '2027-01-24', 'Monaco', 'Segakate'],
    ['Rally Sweden', '2027-02-18', '2027-02-21', 'Rootsi', 'Lumi'],
    ['Safari Rally Kenya', '2027-03-18', '2027-03-21', 'Keenia', 'Kruus'],
    ['Croatia Rally', '2027-04-08', '2027-04-11', 'Horvaatia', 'Asfalt'],
    ['Rally Islas Canarias', '2027-05-06', '2027-05-09', 'Kanaari saared, Hispaania', 'Asfalt'],
    ['Rally Japan', '2027-06-03', '2027-06-06', 'Jaapan', 'Asfalt'],
    ['Acropolis Rally Greece', '2027-06-24', '2027-06-27', 'Kreeka', 'Kruus'],
    ["Rally d'Italia", '2027-07-08', '2027-07-11', 'Rooma, Itaalia', 'Asfalt'],
    ['Rally Estonia', '2027-07-22', '2027-07-25', 'Tartu, Eesti', 'Kruus'],
    ['Rally Finland', '2027-07-29', '2027-08-01', 'Jyväskylä, Soome', 'Kruus'],
    ['Rally USA', '2027-08-26', '2027-08-29', 'USA', 'Kruus'],
    ['Rally Scotland', '2027-09-30', '2027-10-03', 'Aberdeen, Šotimaa', 'Kruus'],
    ['Rally del Paraguay', '2027-10-21', '2027-10-24', 'Paraguay', 'Kruus'],
    ['Rally Chile Biobío', '2027-11-04', '2027-11-07', 'Tšiili', 'Kruus'],
    ['Rally Saudi Arabia', '2027-11-25', '2027-11-28', 'Saudi Araabia', 'Kruus'],
  ],
};
const WRC_FLAG = { Estonia: 'ee', Finland: 'fi', France: 'fr', Belgium: 'be', 'United Kingdom': 'gb', 'Great Britain': 'gb', Ireland: 'ie', Japan: 'jp', Spain: 'es', Sweden: 'se', Norway: 'no', 'New Zealand': 'nz', Greece: 'gr', Italy: 'it', Germany: 'de', Poland: 'pl', 'Czech Republic': 'cz', Czechia: 'cz', Latvia: 'lv', Lithuania: 'lt', Paraguay: 'py', Chile: 'cl', Bolivia: 'bo', Kenya: 'ke', Croatia: 'hr', Austria: 'at', Portugal: 'pt', 'United States': 'us', Mexico: 'mx', Brazil: 'br', Argentina: 'ar', Monaco: 'mc', Luxembourg: 'lu', Slovakia: 'sk', Ukraine: 'ua', Australia: 'au', Netherlands: 'nl', Denmark: 'dk', Switzerland: 'ch', Hungary: 'hu', Romania: 'ro', Bulgaria: 'bg', Turkey: 'tr', 'Saudi Arabia': 'sa', 'South Africa': 'za' };
const MAKER = n => /toyota/i.test(n) ? 'Toyota' : /hyundai/i.test(n) ? 'Hyundai' : /ford|m-sport/i.test(n) ? 'M-Sport Ford' : /skoda|škoda/i.test(n) ? 'Škoda' : /citro/i.test(n) ? 'Citroën' : n.replace(/\s+(World Rally Team|WRT|Rally Team)$/i, '');
const MON3 = ['jaan', 'veebr', 'märts', 'apr', 'mai', 'juuni', 'juuli', 'aug', 'sept', 'okt', 'nov', 'dets'];
function wrcRange(a, b) {
  const [, ma, da] = a.split('-').map(Number), [, mb, db] = b.split('-').map(Number);
  return ma === mb ? `${da}.–${db}. ${MON3[mb - 1]}` : `${da}. ${MON3[ma - 1]} – ${db}. ${MON3[mb - 1]}`;
}

// HTML-tabel ruudustikuks (arvestab rowspan/colspan); iga lahter: { t: tekst, h: html }
function tableGrid(html) {
  const grid = [], hold = [];
  for (const tr of html.split(/<tr[\s>]/).slice(1)) {
    const row = [], body = tr.split('</tr>')[0];
    let col = 0;
    const take = () => { while (hold[col] && hold[col].n > 0) { row[col] = hold[col].c; hold[col].n--; col++; } };
    for (const m of body.matchAll(/<(t[hd])([^>]*)>([\s\S]*?)<\/\1>/g)) {
      take();
      const attrs = m[2], h = m[3];
      const c = { t: strip(h.replace(/<sup[\s\S]*?<\/sup>/g, '').replace(/<style[\s\S]*?<\/style>/g, '')), h, th: m[1] === 'th' };
      const rs = +(attrs.match(/rowspan="?(\d+)/) || [])[1] || 1, cs = +(attrs.match(/colspan="?(\d+)/) || [])[1] || 1;
      for (let k = 0; k < cs; k++) { row[col] = c; if (rs > 1) hold[col] = { c, n: rs - 1 }; col++; }
    }
    take();
    if (row.length) grid.push(row);
  }
  return grid;
}
function findStanding(tables, who) {
  for (const t of tables) {
    const g = tableGrid(t);
    const hi = g.findIndex(r => r.some(c => /^Pos\.?$/.test(c.t)) && r.some(c => c.t === who) && r.some(c => /^(Points|Pts\.?)$/.test(c.t)));
    if (hi < 0) continue;
    const head = g[hi].map(c => c.t);
    const rows = g.slice(hi + 1).filter(r => r[0] && /^\d+$/.test(r[0].t));
    if (rows.length) return { head, rows, nameCol: head.indexOf(who), ptsCol: head.findIndex(x => /^(Points|Pts\.?)$/.test(x)) };
  }
  return null;
}
const placeOf = s => { const m = String(s).match(/^(\d+)/); return m ? +m[1] : null; };

export function parseWrc(html, year) {
  const cal = WRC_CAL[year];
  const tables = html.split(/<table[\s>]/).slice(1).map(x => x.split('</table>')[0]);
  const dr = findStanding(tables, 'Driver');
  if (!dr) throw new Error('wikipedia: sõitjate tabelit ei leitud');
  const firstRound = dr.nameCol + 1, nRounds = Math.min(cal.length, dr.ptsCol - firstRound);
  const logos = {};
  const drivers = dr.rows.map(r => {
    const name = r[dr.nameCol].t;
    const country = (r[dr.nameCol].h.match(/Flag_of_([^.\/"]+?)\.svg/) || [])[1];
    if (country) { const c = WRC_FLAG[decodeURIComponent(country).replace(/_/g, ' ').replace(/^the /, '').replace(/\s*\(.*\)$/, '')]; if (c) logos[name] = `flag:${c}`; }
    return { pos: +r[0].t, name, pts: +(r[dr.ptsCol].t.replace(/[^\d.]/g, '')) || 0, res: Array.from({ length: nRounds }, (_, i) => (r[firstRound + i] || { t: '' }).t) };
  });
  const me = drivers.find(d => d.name === TANAK);
  const winners = Array.from({ length: nRounds }, (_, i) => (drivers.find(d => placeOf(d.res[i]) === 1) || {}).name || '');

  const mk = findStanding(tables, 'Manufacturer');
  const makers = [];
  if (mk) for (const r of mk.rows) { const n = MAKER(r[mk.nameCol].t); if (!makers.some(m => m[1] === n)) makers.push([+r[0].t, n, +(r[mk.ptsCol].t.replace(/[^\d.]/g, '')) || 0]); }

  const events = [], calRows = [];
  cal.forEach(([name, a, b, place, surface], i) => {
    const raw = me && i < nRounds ? me.res[i] : '', p = placeOf(raw), done = !!winners[i];
    const score = p ? `${p}.` : /^Ret/i.test(raw) ? 'Katk.' : /^(WD|DNS|EX|DSQ)/i.test(raw) ? 'Ei lõpetanud' : '';
    const e = { team: 'wrc', date: a, end: b, title: name, comp: `WRC ${year}, ${i + 1}. etapp`, place };
    if (done && score) Object.assign(e, { score, result: p && p <= 3 ? 'W' : p && p <= 10 ? 'D' : 'L', note: winners[i] && winners[i] !== TANAK ? `Võitis ${winners[i]}` : '' });
    events.push(e);
    calRows.push([i + 1, name, wrcRange(a, b), surface, winners[i] || '', done ? (score || '–') : '']);
  });

  const panels = {
    'wrc-cal': { rows: calRows },
    'wrc-drivers': { rows: drivers.slice(0, 10).map(d => [d.pos, d.name, d.pts]), note: me && me.pos > 10 ? `Ott Tänak: ${me.pos}. koht, ${me.pts} p` : '' },
    'wrc-est': { rows: EST_CREWS.map(([n, team, prog]) => { const d = drivers.find(x => x.name === n); return [d ? d.pos : '–', n, team, prog, d ? d.pts : 0]; })
      .sort((a, b) => (typeof a[0] === 'number' ? a[0] : 99) - (typeof b[0] === 'number' ? b[0] : 99)) },
  };
  if (makers.length) panels['wrc-makers'] = { rows: makers };
  const summaries = {};
  if (me) {
    const places = me.res.map(placeOf).filter(Boolean);
    panels['wrc-stats'] = { items: [[`${me.pos}.`, 'koht'], [String(me.pts), 'punkti'], [String(places.filter(x => x === 1).length), 'võitu'], [String(places.filter(x => x <= 3).length), 'poodiumit']] };
    summaries.wrc = { headline: `${me.pos}. koht`, sub: `${me.pts} punkti`, competition: `Ralli MM ${year} · Toyota` };
  }
  return { panels, summaries, logos, eventSets: [{ team: 'wrc', re: '^WRC', events }] };
}

async function wrc(t) {
  const year = Math.max(2027, t.y);
  if (!WRC_CAL[year]) throw new Error(`WRC ${year} kalender puudub`);
  // Enne hooaja algust pole tabelit veel olemas: siis jääb data.json
  if (`${t.y}-${pad(t.m)}-${pad(t.d)}` < WRC_CAL[year][0][2]) return { panels: {}, summaries: {}, logos: {}, eventSets: [] };
  const url = `https://en.wikipedia.org/w/api.php?action=parse&page=${year}_World_Rally_Championship&prop=text&format=json&formatversion=2&redirects=1`;
  const r = await fetch(url, { headers: { 'User-Agent': 'tv-riiel/1.0 (https://tv-riiel.vercel.app; koduvaade)', 'Accept': 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`wikipedia vastas ${r.status}`);
  const j = await r.json();
  return parseWrc((j.parse && j.parse.text) || '', year);
}

// ───────────────────────── Abifunktsioonid ─────────────────────────

async function get(url, ms = 8000) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`${new URL(url).hostname} vastas ${r.status}`);
  return r.text();
}
function dec(s) {
  return String(s).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}
function strip(s) { return dec(String(s).replace(/<[^>]+>/g, ' ')); }
function pad(n) { return String(n).padStart(2, '0'); }
function dm(date) { const [, m, d] = date.split('-'); return `${d}.${m}`; }
function signed(n) { return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n); }
function cap(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }
function bySort(a, b) { return a.sort.localeCompare(b.sort); }
function clean(e) { const o = {}; for (const k in e) if (k[0] !== '_') o[k] = e[k]; return o; }
function titleCase(s) {
  return String(s).toLocaleLowerCase('et').split(' ').map(w => (w === 'ja' ? w : w.split('-').map(p => p.charAt(0).toLocaleUpperCase('et') + p.slice(1)).join('-'))).join(' ');
}
function tzOff(d) {
  const [y, m, day] = d.split('-').map(Number);
  const lastSun = mo => { const x = new Date(Date.UTC(y, mo, 0)); return x.getUTCDate() - x.getUTCDay(); };
  return ((m > 3 && m < 10) || (m === 3 && day >= lastSun(3)) || (m === 10 && day < lastSun(10))) ? '+03:00' : '+02:00';
}
function tallinnToday() {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Tallinn', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const v = k => +p.find(x => x.type === k).value;
  return { y: v('year'), m: v('month'), d: v('day') };
}

// ───────────────────────── Ühe klubi mängud (tabelis klubile vajutades) ─────────────────────────
// /api/sport?team=<nimi>&kind=bb            Eesti-Läti korvpalliliiga (basket.ee: kõik tulemused + hooaja ülejäänud kava)
// /api/sport?team=<id>&kind=fb&name=&season= Premium liiga klubi (jalgpall.ee klubi leht)
async function teamInfo(req, res) {
  const t = tallinnToday(), kind = String(req.query.kind || 'bb');
  try {
    let extra = {};
    let games = [], name = String(req.query.name || req.query.team).slice(0, 80);
    if (kind === 'fb') {
      const id = Number(req.query.team), season = Number(req.query.season) || t.y;
      if (!id) return res.status(400).json({ error: 'team' });
      const html = await get(`${JP}/voistlused/${VAP_LEAGUE}/team/${id}?season=${season}`), list = parseVaprus(html);
      try { extra = parseFbPlayers(html, season); } catch (_) { /* mängud jäävad ikka alles */ }
      const nm = x => FB_SHORT[x.name] || x.name;
      games = list.map(g => ({ date: g.date, time: g.time || '', home: nm(g.home), away: nm(g.away), score: g.score ? `${g.score[0]}:${g.score[1]}` : '',
        comp: FB_COMP[g.code] || (/^TT/.test(g.code) ? 'Taliturniir' : g.code) || 'Jalgpall', place: '', tv: '' }));
      name = FB_SHORT[name] || name;
    } else {
      const seasonYear = t.m >= 8 ? t.y : t.y - 1;
      const today = `${pad(t.d)}.${pad(t.m)}.${t.y}`;
      const [{ played }, schHtml] = await Promise.all([
        leagueMemo(t),
        basketAllPages(`${BASKET}?action=schedule&chid=g23&start_date=${today}&end_date=30.06.${seasonYear + 1}`).catch(() => ''),
      ]);
      const mine = g => g.home === name || g.away === name;
      const done = played.filter(mine), dk = new Set(done.map(g => g.date + g.home));
      const next = parseBasket(schHtml).filter(g => !/^\d+:\d+$/.test(g.score) && mine(g) && !dk.has(g.date + g.home));
      games = done.concat(next).sort(bySort).map(g => ({ date: g.date, time: g.time || '', home: g.home, away: g.away,
        score: /^\d+:\d+$/.test(g.score) ? g.score : '', comp: LG, place: g.place, tv: g.tv, gid: gidOf(g) }));
    }
    res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=1800');
    return res.status(200).json({ ok: true, name, kind, games, ...extra });
  } catch (e) {
    return res.status(502).json({ ok: false, error: String((e && e.message) || e) });
  }
}
