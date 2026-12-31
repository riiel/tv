// Jälgitavad klubid ja koondised (aken „Seaded” → „Klubid”). Ühine koduvaatele, spordilehele ja IPTV-le.
// Valik on seadmes (localStorage `koduvaade_valik`), nii et igas seadmes ja igal inimesel võib olla oma. Vaikimisi BC Pärnu, Vaprus, koondised ja ralli.
// Valik.lae() → { d, L, ok }: varuandmed (sport/data.json) + otseandmed (/api/sport) + valitud klubide mängud (/api/sport?team=…).
//   d.teams = ainult valitud, kuvamise järjekorras; d.lig = liigatabelid (alles ka siis, kui ühtki klubi ei jälgita).
// Võtmed: BC Pärnu = bcp, Vaprus = vap (neil on lisaks eurosari, koosseis jms), teised `bb:<nimi>` ja `fb:<nimi>`.
// Kui valik muutub, tuleb aknale sündmus `valik` (ka teises raamis tehtud muudatusest).
(function () {
  const VOTI = 'koduvaade_valik', MAX = 8, ERI = { 'BC Pärnu': 'bcp', 'Pärnu JK Vaprus': 'vap' };
  const loe = (k, v) => { try { return JSON.parse(localStorage.getItem(k)) || v; } catch (e) { return v; } };
  const pane = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* privaatrežiim */ } };
  const get = () => { const p = Object.assign({ bb: ['BC Pärnu'], fb: ['Pärnu JK Vaprus'], ekk: 1, ejk: 1, wrc: 1 }, loe(VOTI, {})); for (const l of ['bb', 'fb']) if (!Array.isArray(p[l])) p[l] = []; return p; };
  const teata = () => window.dispatchEvent(new Event('valik'));
  const on = (l, n) => { const p = get(); return n ? p[l].includes(n) : !!p[l]; };
  // Lülita klubi (l = bb/fb, n = nimi) või koondis/ralli (l = ekk/ejk/wrc). Tagastab false, kui klubisid on juba liiga palju.
  function vaheta(l, n) {
    const p = get();
    if (!n) p[l] = p[l] ? 0 : 1;
    else if (p[l].includes(n)) p[l] = p[l].filter(x => x !== n);
    else { if (p.bb.length + p.fb.length >= MAX) return false; p[l] = p[l].concat(n); }
    pane(VOTI, p); teata(); return true;
  }
  window.addEventListener('storage', e => { if (e.key === VOTI) teata(); });

  const voti = (l, n) => ERI[n] || l + ':' + n;
  const ala = k => k === 'wrc' ? 'wrc' : k === 'ekk' || k === 'bcp' || String(k).startsWith('bb:') ? 'bb' : 'fb';
  function* walk(ps) { for (const p of ps || []) { if (p.type === 'stack') yield* walk(p.panels); else yield p; } }
  const flat = t => { const m = {}; for (const p of walk(t && t.panels)) if (p.key) m[p.key] = p; return m; };

  // Otseandmed kirjutatakse varuandmete peale
  function applyLive(d, L) {
    if (!L || !L.ok) return false;
    const P = {}; for (const t of Object.values(d.teams || {})) Object.assign(P, flat(t));
    for (const [k, patch] of Object.entries(L.panels || {})) if (P[k]) Object.assign(P[k], patch);
    for (const [k, s] of Object.entries(L.summaries || {})) if (d.teams[k]) d.teams[k].summary = Object.assign({}, d.teams[k].summary, s);
    for (const g of L.eventSets || []) {
      if (!g.events || !g.events.length) continue;
      const re = g.re ? new RegExp(g.re) : null, dates = new Set(g.events.map(e => e.date));
      d.events = d.events.filter(e => !(e.team === g.team && (re ? re.test(e.comp || '') : dates.has(e.date)))).concat(g.events);
    }
    d.logos = Object.assign({}, L.logos || {}, d.logos || {});
    return true;
  }

  const json = async (u, ms, opt) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(u, Object.assign({ signal: c.signal }, opt)); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); } };

  // Ühe klubi mängud. Viimane õnnestunud vastus on ka seadmes: leht avaneb kohe ja uuendab taustal.
  const MEM = {};
  async function klubi(l, n, lig) {
    const k = voti(l, n), sk = 'koduvaade_klubi:' + k, vana = MEM[k] || loe(sk, null);
    if (vana && Date.now() - vana.at < 6e5) return vana.g;
    const kysi = async () => {
      let g = [];
      if (l === 'bb') { const r = await json('/api/sport?team=' + encodeURIComponent(n) + '&kind=bb', 30000); if (!r.ok) throw 0; g = r.games; }
      else {
        const id = lig.ids[n], s = +lig.season || new Date().getFullYear(), y = new Date().getFullYear(), m = new Date().getMonth(); if (!id) throw 0;
        const hs = [...new Set([s, y > s ? y : m >= 10 ? s + 1 : s])];   // talvel ka uue hooaja kava, kui see on juba olemas
        const rs = await Promise.all(hs.map(h => json(`/api/sport?team=${id}&kind=fb&name=${encodeURIComponent(n)}&season=${h}`, 30000).catch(() => null)));
        if (!rs.some(r => r && r.ok)) throw 0;
        g = rs.flatMap(r => r && r.ok ? r.games : []);
      }
      const o = { at: Date.now(), g }; MEM[k] = o; pane(sk, o); return g;
    };
    if (vana) { MEM[k] = { at: Date.now(), g: vana.g }; kysi().then(g => { if (JSON.stringify(g) !== JSON.stringify(vana.g)) teata(); }).catch(() => { MEM[k] = vana; }); return vana.g; }
    return kysi().catch(() => []);
  }

  async function lae() {
    const [d, L] = await Promise.all([json('/sport/data.json?t=' + Date.now(), 15000, { cache: 'no-store' }), json('/api/sport', 20000).catch(() => null)]);
    const ok = applyLive(d, L), B = flat(d.teams.bcp), V = flat(d.teams.vap), p = get();
    d.lig = { bb: B['lg-table'], kml: B['lg-kml'], rival: B['lg-rival'], fb: V['vap-table'] };
    // jalgpalliklubide numbrid tulevad tabelist; viimati nähtud jäävad meelde
    if (d.lig.fb) { if (d.lig.fb.ids) pane('koduvaade_fbids', { ids: d.lig.fb.ids, season: d.lig.fb.season }); else Object.assign(d.lig.fb, loe('koduvaade_fbids', {})); }
    const F = ok && L.fixtures || {}, mk = g => g.date + '|' + g.home + '|' + g.away, lv = new Map(), fin = new Map();
    for (const g of F.basket || []) if (g.live) lv.set(mk(g), g);
    for (const g of F.basketDone || []) if (g.score) fin.set(mk(g), g.score);

    const teams = {}, events = [], vota = k => { if (d.teams[k]) { teams[k] = d.teams[k]; events.push(...d.events.filter(e => e.team === k)); } };
    const klubid = l => Promise.all(p[l].map(async n => {
      const k = voti(l, n); if (ERI[n]) return { k };
      const T = d.lig[l], gs = await klubi(l, n, { ids: T && T.ids || {}, season: T && T.season });
      const r = T && T.rows.find(x => x[1] === n), fb = l === 'fb', saal = {};
      const ev = gs.map(g => {
        const e = { team: k, date: g.date, time: g.time || null, title: `${g.home} – ${g.away}`.replace('Pärnu JK Vaprus', 'Vaprus'), comp: g.comp, place: g.place, tv: g.tv, gid: g.gid }, sc = g.score || fin.get(mk(g)), x = lv.get(mk(g));
        if (g.home === n && g.place) saal[g.place] = (saal[g.place] || 0) + 1;
        if (sc) { const [a, b] = sc.split(':').map(Number), me = g.home === n ? a : b, op = g.home === n ? b : a; e.score = sc; e.result = me > op ? 'W' : me < op ? 'L' : 'D'; }
        else if (x) { e.live = x.live; e.stats = x.stats; }
        return e;
      });
      const kodu = Object.entries(saal).sort((a, b) => b[1] - a[1])[0], S = T && T.season;
      return { k, ev, t: { name: n, klubi: l, summary: { competition: fb ? `Premium liiga ${S || ''}`.trim() : 'Eesti-Läti liiga', headline: r ? `${r[0]}. koht` : '–', sub: r ? fb ? `${r[8]} punkti` : `${r[3]} V · ${r[4]} K` : '', nextText: fb ? 'Uue hooaja mängukava pole veel avaldatud' : '' },
        facts: [['Sari', fb ? 'Premium liiga' : 'Eesti-Läti liiga']].concat(kodu ? [['Kodusaal', kodu[0]]] : []), panels: [] } };
    }));
    const [bb, fb] = await Promise.all([klubid('bb'), klubid('fb')]), lisa = c => { if (!c.t) return vota(c.k); teams[c.k] = c.t; events.push(...c.ev); };
    bb.forEach(lisa); if (p.ekk) vota('ekk'); fb.forEach(lisa); if (p.ejk) vota('ejk'); if (p.wrc) vota('wrc');
    d.koik = { bb: (d.lig.bb ? d.lig.bb.rows : []).map(r => r[1]), fb: (d.lig.fb ? d.lig.fb.rows : []).map(r => r[1]) };
    d.teams = teams; d.events = events;
    if (ok) L.live = events.some(e => e.live);   // tihedam küsimine ainult siis, kui mängib keegi valitutest
    api.d = d; return { d, L, ok };
  }
  // Sama mäng tuleb kaks korda, kui jälgid mõlemat klubi: jäta esimene
  const kordaMitte = l => { const n = new Set(); return l.filter(e => { const k = e.date + '|' + e.title; if (n.has(k)) return false; n.add(k); return true; }); };
  function logo(n) { const d = api.d; if (!d || !d.logos) return ''; const u = d.logos[(d.logoAliases && d.logoAliases[n]) || n] || ''; return u.startsWith('flag:') ? '' : u; }
  const api = window.Valik = { get, on, vaheta, voti, ala, lae, flat, kordaMitte, logo, MAX, EST: ['Bigbank/Kalev', 'BC Pärnu', 'Keila Basket', 'Keila KK', 'TalTech/ALEXELA', 'Tartu Ülikool Maks & Moorits', 'Viimsi'], d: null };
})();
