// Aastavahetuse ilutulestik koduvaatele (kasutaja soov 30.12.2026). index.html laeb selle ainult 27.12–1.01.
// 31.12 alates 9:00 üksikud raketid, iga tunniga tihedamini ja rohkem korraga (TUNNID), viimasel minutil loendus, südaööl 15 minutit ilutulestikku.
// 1.01 kell 00:05–06:00 ootab ekraanil nupp „Alusta saluuti” (pere on südaööl õues): loendus ja 3 minutit ilutulestikku. Kuni 02:00 lisaks üksikud raketid.
// Raketid.demo() = lühike eelvaade (nupp aknas „Seaded”), saluut() = täispikk, saalv(n) = n raketti, tekst(ms) = teade kaardi kohal.
(() => {
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), vali = a => a[Math.floor(Math.random() * a.length)];
  const PUN = '#FF2A3F', KULD = '#FFB520', ROH = '#27E065', SIN = '#2F86FF', LIL = '#A34DFF', ROO = '#FF5CBB', VAL = '#FFF3D6', TYR = '#1FE0DA', ORA = '#FF7A1F', KOIK = [PUN, KULD, ROH, SIN, LIL, ROO, TYR, ORA];
  const css = document.createElement('style');
  css.textContent = `#rak { position: fixed; left: 0; top: 0; width: 100vw; height: calc(100vh - 27.8rem); z-index: 100; pointer-events: none; background: rgba(5,10,18,0); transition: background-color 1.2s; } #rak.oo { background: rgba(5,10,18,.62); } #rak[hidden] { display: none; }
    #rak-t { position: fixed; left: 0; right: 0; top: 0; height: calc(100vh - 27.8rem); z-index: 101; pointer-events: none; display: grid; place-content: center; text-align: center; color: #fff; font-weight: 900; line-height: 1; letter-spacing: -.03em; text-shadow: 0 0 2rem rgba(5,10,18,.8), 0 0 5rem rgba(5,10,18,.8); } #rak-t[hidden] { display: none; }
    #rak-t b { font-size: 46rem; font-weight: 900; display: block; animation: raklugu 1s ease-out both; } #rak-t span { font-size: 11rem; display: block; animation: raktekst 1.2s ease-out both; } #rak-t small { font-size: 4.4rem; font-weight: 700; letter-spacing: 0; display: block; margin-bottom: 1rem; }
    #rak-t.all { place-content: end center; padding-bottom: 5rem; }
    #rak-n { position: fixed; left: 50%; top: calc(100vh - 27.8rem - 16rem); transform: translateX(-50%); z-index: 102; font: inherit; font-size: 4.6rem; font-weight: 900; color: #10191C; background: #FFD166; border: 0; border-radius: 6rem; padding: 2rem 5rem; box-shadow: 0 0 0 1rem rgba(255,209,102,.25), 0 1.5rem 5rem rgba(5,10,18,.6); cursor: pointer; } #rak-n[hidden] { display: none; }
    #rak-n.vaike { font-size: 2.6rem; font-weight: 700; padding: 1rem 2.6rem; top: auto; bottom: 29.4rem; left: auto; right: 4rem; transform: none; background: rgba(16,25,28,.85); color: #fff; box-shadow: none; }
    @keyframes raklugu { from { transform: scale(1.35); opacity: 0; } 25% { opacity: 1; } to { transform: scale(1); } } @keyframes raktekst { from { transform: translateY(3rem); opacity: 0; } }
    @media (max-width: 760px) { #rak, #rak-t { height: 100vh; height: 100dvh; } #rak-t b { font-size: 34rem; } #rak-t span { font-size: 7.4rem; } #rak-t.all { padding-bottom: 14rem; } #rak-n { top: auto; bottom: 5rem; white-space: nowrap; } #rak-n.vaike { bottom: 3rem; right: 3rem; } }
    @media (prefers-reduced-motion: reduce) { #rak-t b, #rak-t span { animation: none; } }`;
  document.head.append(css);
  const cv = document.createElement('canvas'), tx = document.createElement('div'); cv.id = 'rak'; cv.hidden = true; cv.setAttribute('aria-hidden', 'true'); tx.id = 'rak-t'; tx.hidden = true; document.body.append(cv, tx);
  const g = cv.getContext('2d'), rahulik = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let kirjaks = '', W = 0, HH = 0, U = 1, P = [], R = [], kuni = 0, vahe = 900, jargm = 0, jrk = [], kott = [], jookseb = false, enne = 0, q = 1, aegl = 0, hajuta = 0;

  // Helendav täpp igale värvile (valmis pilt on teleris palju kiirem kui varjud)
  const tapid = {};
  function tapp(v) {
    if (tapid[v]) return tapid[v];
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), r = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, '#fff'); r.addColorStop(.05, '#fff'); r.addColorStop(.16, v); r.addColorStop(.32, v); r.addColorStop(.52, v + '55'); r.addColorStop(1, v + '00'); x.fillStyle = r; x.fillRect(0, 0, 32, 32); return tapid[v] = c;
  }
  // Osake: kiirus vx/vy (U/s), elu s, suurus, ohutakistus k, raskus gr, l = särin, siht = [x, y] (kirja jaoks)
  const osa = (x, y, vx, vy, v, elu, o = {}) => { P.push({ x, y, vx, vy, t: tapp(v), elu, e0: elu, s: o.s || 1.5, k: o.k ?? 1.5, gr: o.gr ?? 9, l: o.l || 0, viiv: o.viiv || 0, siht: o.siht, x0: x, y0: y, lahku: o.lahku }); };
  const kera = (n, f) => { for (let i = 0; i < n * q; i++) { const a = Math.random() * TAU, z = Math.sqrt(1 - rnd(-1, 1) ** 2); f(Math.cos(a) * z, Math.sin(a) * z, i); } };
  const kuju = (x, y, pts, v, m) => pts.forEach(([a, b]) => osa(x, y, a * m, b * m, v, rnd(1.5, 1.9), { k: 1.6, gr: 5, s: 1.7 }));

  const TYYBID = {
    pojeng(x, y) { const a = vali(KOIK), b = vali(KOIK); kera(90, (c, s) => osa(x, y, c * 42, s * 42, a, rnd(1.1, 1.7))); kera(34, (c, s) => osa(x, y, c * 20, s * 20, b, rnd(.9, 1.3))); },
    krysanteem(x, y) { const a = vali(KOIK); kera(110, (c, s) => { const m = rnd(38, 50); osa(x, y, c * m, s * m, a, rnd(1.4, 2.1), { k: 1.3, s: 1.3 }); }); kera(20, (c, s) => osa(x, y, c * 44, s * 44, VAL, 2, { l: 1 })); },
    paju(x, y) { kera(80, (c, s) => osa(x, y, c * 30, s * 30 - 6, KULD, rnd(2.4, 3.4), { k: .9, gr: 12, s: 1.2, l: .4 })); },
    rongas(x, y) { const a = vali(KOIK), b = vali(KOIK), kalle = rnd(-.6, .6), n = Math.round(46 * q); for (let i = 0; i < n; i++) { const f = i / n * TAU, c = Math.cos(f) * 46, s = Math.sin(f) * 18; osa(x, y, c * Math.cos(kalle) - s * Math.sin(kalle), c * Math.sin(kalle) + s * Math.cos(kalle), a, 1.7, { s: 1.7 }); } kera(40, (c, s) => osa(x, y, c * 22, s * 22, b, rnd(1, 1.5))); },
    syda(x, y) { const p = []; for (let i = 0; i < 60; i++) { const t = i / 60 * TAU; p.push([Math.sin(t) ** 3 * 16, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]); } kuju(x, y, p, vali([PUN, ROO]), 2.5); },
    taht(x, y) { const p = [], n = 5, a0 = rnd(-.2, .2) - Math.PI / 2; for (let i = 0; i < n * 2; i++) { const r0 = i % 2 ? .42 : 1, r1 = i % 2 ? 1 : .42, a = a0 + i * Math.PI / n, b = a + Math.PI / n; for (let j = 0; j < 7; j++) { const f = j / 7; p.push([(Math.cos(a) * r0 * (1 - f) + Math.cos(b) * r1 * f), (Math.sin(a) * r0 * (1 - f) + Math.sin(b) * r1 * f)]); } } kuju(x, y, p, vali([KULD, TYR, VAL]), 46); },
    palm(x, y) { const n = 9, a0 = Math.random(); for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, m = rnd(36, 46); for (let j = 0; j < 9 * q; j++) { const f = 1 - j * .055; osa(x, y, Math.cos(a) * m * f, Math.sin(a) * m * f - 8, j < 2 ? VAL : ORA, rnd(1.7, 2.3), { k: 1, gr: 14, s: 2.1 - j * .12 }); } } },
    sarin(x, y) { kera(50, (c, s) => osa(x, y, c * 34, s * 34, KULD, rnd(.8, 1.1))); kera(90, (c, s) => { const m = rnd(14, 46); osa(x, y, c * m, s * m, VAL, rnd(1.5, 2.6), { l: 1, viiv: .7, k: 1.9, gr: 6, s: 1.7 }); }); },
    kaheastmeline(x, y) { const a = vali(KOIK); kera(9, (c, s) => osa(x, y, c * 44, s * 44, VAL, rnd(.65, .95), { s: 2, gr: 5, lahku: a })); kera(40, (c, s) => osa(x, y, c * 24, s * 24, a, 1.1)); },
    lipp(x, y) { kera(170, (c, s) => osa(x, y, c * 48, s * 48, s < -.3 ? '#2F8CFF' : s < .3 ? '#59646E' : '#FFFFFF', rnd(1.7, 2.1), { k: 1.6, gr: 4, s: 1.6 })); },
    aasta(x, y) {   // aastaarv või nimi (pidu) täppidest
      const c = document.createElement('canvas'), w = 260, h = 90, k = c.getContext('2d', { willReadFrequently: true }); c.width = w; c.height = h; const kiri = kirjaks || String(uusAasta()), font = z => k.font = `900 ${z}px "Red Hat Display", Arial, sans-serif`; font(92); const laius = k.measureText(kiri).width; if (laius > w - 4) font(Math.max(30, 92 * (w - 4) / laius)); k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(kiri, w / 2, h / 2 + 4);
      const d = k.getImageData(0, 0, w, h).data, m = Math.min(108, W / U * .86) / w, samm = kirjaks && laius > w ? 4 : q < .7 ? 7 : 5; x = W / 2; y = Math.max(HH * .3, 30 * U);
      for (let j = 0; j < h; j += samm) for (let i = 0; i < w; i += samm) if (d[(j * w + i) * 4 + 3] > 120) osa(x, y, 0, 0, i < w / 2 ? KULD : VAL, rnd(4, 4.9), { s: 1.5, gr: 7, k: 1, siht: [x + (i - w / 2) * m * U, y + (j - h / 2) * m * U] });
    }
  };
  const NIMED = Object.keys(TYYBID).filter(n => n !== 'aasta' && n !== 'lipp');
  const uusAasta = () => { const d = new Date(); return d.getMonth() > 5 ? d.getFullYear() + 1 : d.getFullYear(); };
  // Järjekord: kõik liigid käivad läbi, enne kui mõni kordub
  function liik() { if (jrk.length) return jrk.shift(); if (!kott.length) kott = [...NIMED, 'lipp'].sort(() => Math.random() - .5); return kott.pop(); }

  function lase(n) {
    const kitsas = W < HH, x = n === 'aasta' ? W / 2 : rnd(kitsas ? .2 : .14, kitsas ? .8 : .86) * W, y = rnd(kitsas ? .14 : .2, kitsas ? .46 : .52) * HH, t = rnd(.85, 1.15);
    R.push({ n, x0: x + rnd(-.05, .05) * W, x, y, t: 0, T: t, v: tapp(vali([KULD, VAL, ORA])) });
  }
  function moot() { const d = Math.min(1.25, devicePixelRatio || 1), b = cv.getBoundingClientRect(); W = cv.width = Math.round(b.width * d); HH = cv.height = Math.round(b.height * d); U = Math.min(W * (W < HH ? 1.35 : 1), HH * 1.25) / 100; }
  function kaader(nyyd) {
    if (!jookseb) return; const dt = Math.min(.05, (nyyd - enne) / 1000 || .016); enne = nyyd;
    aegl = aegl * .95 + dt * .05; if (aegl > .034 && q > .45) q -= .01; else if (aegl < .022 && q < 1) q += .002;   // aeglasel seadmel vähem täppe
    if ((Date.now() < kuni || jrk.length) && nyyd >= jargm && P.length < 1100) { lase(liik()); if (vahe < 780 && Math.random() < .35) lase(liik()); jargm = nyyd + vahe * rnd(.6, 1.4) * (rahulik ? 2 : 1); }
    // saba hajub: iga ~2 kaadri järel korraga, muidu jäävad ümardamise tõttu nõrgad jäljed ekraanile
    hajuta += dt; if (hajuta > .03) { g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.fillStyle = `rgba(0,0,0,${1 - Math.pow(.0016, hajuta)})`; g.fillRect(0, 0, W, HH); hajuta = 0; } g.globalCompositeOperation = 'lighter';
    R = R.filter(r => {
      r.t += dt; const f = Math.min(1, r.t / r.T), e = 1 - (1 - f) ** 2, x = r.x0 + (r.x - r.x0) * e, y = HH + (r.y - HH) * e, s = 2.6 * U; g.globalAlpha = 1 - f * .4; g.drawImage(r.v, x - s / 2, y - s / 2, s, s);
      if (Math.random() < .5) osa(x, y, rnd(-2, 2), rnd(2, 8), ORA, rnd(.2, .5), { s: .8 });
      if (f < 1) return true; g.globalAlpha = .55; const h = 26 * U; g.drawImage(tapp(VAL), r.x - h / 2, r.y - h / 2, h, h); TYYBID[r.n](r.x, r.y); return false;
    });
    const uued = [];
    P = P.filter(p => {
      p.elu -= dt; if (p.elu <= 0) { if (p.lahku) uued.push(p); return false; }
      const vanus = p.e0 - p.elu;
      if (p.siht && vanus < 2.6) { const e = 1 - (1 - Math.min(1, vanus / .7)) ** 3; p.x = p.x0 + (p.siht[0] - p.x0) * e; p.y = p.y0 + (p.siht[1] - p.y0) * e; }
      else { const h = Math.exp(-p.k * dt); p.vx *= h; p.vy = p.vy * h + p.gr * dt; p.x += p.vx * U * dt; p.y += p.vy * U * dt; }
      if (vanus < p.viiv) return true;
      const a = Math.min(1, p.elu / (p.e0 * .45)); if (p.l && Math.random() < p.l * .6) return true;
      const s = p.s * U * (p.siht ? 1 : .55 + .45 * a) * (p.l === 1 ? 1.25 : 1); g.globalAlpha = a; g.drawImage(p.t, p.x - s / 2, p.y - s / 2, s, s); return p.y < HH + 20;
    });
    for (const p of uued) kera(16, (c, s) => osa(p.x, p.y, c * 17, s * 17, p.lahku, rnd(.6, 1), { s: 1.3 }));
    if (Date.now() >= kuni && !R.length && !P.length && !jrk.length) return lopeta();
    requestAnimationFrame(kaader);
  }
  function lopeta() { cv.classList.remove('oo'); setTimeout(() => { if (!cv.classList.contains('oo')) { jookseb = false; g.clearRect(0, 0, W, HH); cv.hidden = true; } }, 1300); jookseb = false; g.clearRect(0, 0, W, HH); }
  function show(ms, v, nimekiri) {
    kuni = Math.max(kuni, Date.now() + ms); vahe = v; if (nimekiri) jrk = nimekiri.slice(); if (jookseb) return;
    jookseb = true; cv.hidden = false; moot(); void cv.offsetWidth; cv.classList.add('oo'); enne = performance.now(); jargm = enne + 300; requestAnimationFrame(kaader);
  }
  let tKey = ''; function kirjuta(h, all) { const k = h + !!all; if (k === tKey) return; tKey = k; tx.hidden = !h; tx.classList.toggle('all', !!all); tx.innerHTML = h; }
  const loendus = n => kirjuta(n > 10 ? `<small>Aasta ${uusAasta()} algab</small><b style="animation:none">${n}</b>` : `<b>${n}</b>`), onn = () => kirjuta('<span>Head uut aastat!</span>', true);
  const FINAAL = ['aasta', 'lipp', 'pojeng', 'syda', 'paju', 'taht', 'krysanteem', 'rongas', 'palm', 'kaheastmeline', 'sarin'];

  // n raketti järjest (n = 1…8)
  function saalv(n) { if (jookseb || Date.now() < demoKuni) return; const l = []; for (let i = 0; i < n; i++) l.push(liik()); show(0, n > 4 ? 600 : 1000, l); }

  // Nupp pärast südaööd: pult jääb kohe selle peale, OK alustab
  const nupp = document.createElement('button'); nupp.id = 'rak-n'; nupp.type = 'button'; nupp.hidden = true; document.body.append(nupp);
  let kaib = 0, olnud = false;
  function naita(on) {
    const t = kaib ? 'Lõpeta' : olnud ? 'Veel üks saluut' : 'Alusta saluuti'; if (nupp.textContent !== t) { nupp.textContent = t; nupp.classList.toggle('vaike', !!kaib); }
    if (nupp.hidden === !on) return; nupp.hidden = !on;
    const a = document.activeElement; if (on && !document.querySelector('.modal:not([hidden])') && a && a.tagName !== 'IFRAME') nupp.focus({ preventScroll: true });
  }
  function lopetaSaluut() { clearInterval(kaib); kaib = 0; demoKuni = 0; kuni = 0; jrk = []; kirjuta(''); olnud = true; }
  function saluut() {
    if (kaib) return lopetaSaluut(); if (Date.now() < demoKuni) return;
    const a = Date.now() + 10200, z = a + 180000; let algas = false, lopp = false; demoKuni = z + 4000; kuni = 0; jrk = [];
    kaib = setInterval(() => {
      const now = Date.now(), n = Math.ceil((a - now) / 1000); if (n > 0) return loendus(n);
      if (!algas) { algas = true; show(180000, 520, FINAAL); }
      if (!lopp && now > z - 14000) { lopp = true; vahe = 260; jrk = ['aasta', 'paju', 'lipp', 'krysanteem', 'syda', 'sarin', 'paju', 'krysanteem']; }   // tihe lõpp
      if (now < a + 15000 || lopp && now < z) onn(); else kirjuta(''); if (now > z + 3000) lopetaSaluut();
    }, 100); naita(true);
  }
  nupp.onclick = saluut;

  // Sünnipäeva saluut (synnipaev.js): nimi täppidest ja „Palju õnne”
  function pidu(nimi, ms = 60000) {
    if (kaib) lopetaSaluut(); clearInterval(pidu.t); const a = Date.now(), z = a + ms; demoKuni = z + 5000; kirjaks = String(nimi).toUpperCase().slice(0, 12); let lopp = false; const e = String(nimi).replace(/[&<>"]/g, '');
    kuni = 0; jrk = []; show(ms, 620, ['aasta', 'syda', 'pojeng', 'taht', 'krysanteem', 'paju', 'rongas', 'palm', 'sarin']);
    pidu.t = setInterval(() => { const n = Date.now(); if (!lopp && n > z - 11000) { lopp = true; vahe = 300; jrk = ['aasta', 'syda', 'krysanteem', 'paju', 'syda', 'pojeng']; } kirjuta(n < a + 14000 || n > z - 10000 && n < z + 3000 ? `<span>Palju õnne, ${e}!</span>` : '', true); if (n > z + 4000) { clearInterval(pidu.t); kirjuta(''); kirjaks = ''; demoKuni = 0; } }, 150);
  }

  // ---- Kellaaja järgi ----
  // 31. detsember: tund → [mitme minuti tagant, mitu raketti korraga]
  const TUNNID = { 9: [40, 1], 10: [30, 1], 11: [25, 1], 12: [20, 1], 13: [17, 2], 14: [14, 2], 15: [12, 2], 16: [10, 3], 17: [8, 3], 18: [6, 3], 19: [5, 4], 20: [4, 4], 21: [3, 5], 22: [2, 6], 23: [1, 7] };
  let peatatud = false, demoKuni = 0, tehtud = false, viimane = 0;
  function uusHetk(now) { const d = new Date(now); return new Date(d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear(), 0, 1).getTime(); }
  function samm() {
    const now = Date.now(), kell = new Date(now), ootab = !peatatud && kell.getMonth() === 0 && kell.getDate() === 1 && kell.getHours() < 6 && now - uusHetk(now) > 5 * 60000; naita(!!kaib || ootab); if (now < demoKuni) return; const d = kell, eve = d.getMonth() === 11 && d.getDate() === 31, uus = d.getMonth() === 0 && d.getDate() === 1;
    if (peatatud || document.hidden || !(eve || uus)) { if (!eve && !uus || peatatud) kirjuta(''); return; }
    const dt = now - uusHetk(now), M = 60000;
    if (dt >= -M && dt < 0) return loendus(Math.ceil(-dt / 1000));
    if (dt >= 0 && dt < 15 * M) { if (!tehtud) { tehtud = true; show(15 * M - dt, 560, dt < M ? FINAAL : null); } if (dt < 5 * M) onn(); else kirjuta(''); return; }
    kirjuta(''); const [min, n] = eve ? (dt > -10 * M ? [.5, 8] : TUNNID[d.getHours()] || [0, 0]) : dt < 120 * M ? [1, 3] : [0, 0];
    if (min && now - viimane > min * M && !(dt > -M * 1.3 && dt < 0) && !document.querySelector('.modal:not([hidden])')) { viimane = now; saalv(n); }
  }
  setInterval(samm, 200);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { P = []; R = []; } else enne = performance.now(); });
  addEventListener('resize', () => { if (jookseb) moot(); });

  function demo() {
    if (Date.now() < demoKuni) return; const a = Date.now() + 5400; demoKuni = a + 36000; tehtud = false;
    const t = setInterval(() => { const n = Math.ceil((a - Date.now()) / 1000); if (n > 0) return loendus(n); onn(); if (!tehtud) { tehtud = true; show(24000, 650, FINAAL); } if (Date.now() > a + 9000) { clearInterval(t); kirjuta(''); tehtud = false; } }, 100);
  }
  window.Raketid = {
    demo, saluut, saalv, pidu, lyliti: v => { peatatud = !v; if (!v) { if (kaib) lopetaSaluut(); kuni = 0; jrk = []; } },
    tekst(now) { const d = new Date(now), T = uusHetk(now) - now; return d.getMonth() === 0 && d.getDate() === 1 ? ['Head uut aastat!', `Algas aasta ${d.getFullYear()}`] : d.getMonth() === 11 && d.getDate() === 31 ? ['Aastavahetuseni', T >= 3600000 ? `${Math.floor(T / 3600000)} t ${Math.floor(T % 3600000 / 60000)} min` : `${Math.max(1, Math.ceil(T / 60000))} min`] : null; },
    _: () => ({ p: P.length, r: R.length, jookseb, q, nupp: nupp.hidden ? '' : nupp.textContent, foc: document.activeElement === nupp, tekst: tx.innerText, hidden: cv.hidden })
  };
})();
