// Pere sünnipäevad koduvaatel (kasutaja soov 30.12.2026). Nimed ja kuupäevad sisestab kasutaja aknas „Seaded”; need on Upstash'is IPTV PIN-i taga
// (/api/iptv?f=synna, api/_iptv-synna.js) ja seadmes (localStorage „synna”). Hoidla on avalik: nimesid ega kuupäevi siia EI kirjutata.
// Sünnipäeval: vanik üleval, tort kella kõrval, hommikul 6–11 suur tort „Puhu küünlad ära” → saluut nimega (raketid.js pidu), igal täistunnil teema (7–22).
// Nädal enne loendus, kaks nädalat enne kingituse meeldetuletus (ainult seadmes, kus see on sisse lülitatud).
(() => {
  const TEEMAD = { pallid: 'Õhupallid', lilled: 'Lilled', mang: 'Jalgpall ja mängud', ralli: 'Ralli' }, KUUD = ['jaanuar', 'veebruar', 'märts', 'aprill', 'mai', 'juuni', 'juuli', 'august', 'september', 'oktoober', 'november', 'detsember'];
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), vali = a => a[Math.floor(Math.random() * a.length)], esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ls = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const $ = id => document.getElementById(id), app = $('app'), K = () => window.koduSynna || {};
  const VARV = { pallid: ['#FF5C7A', '#FFC94D', '#4DB8FF', '#6BE08A', '#B98CFF'], lilled: ['#FF9CC2', '#FFD1E3', '#FFE08A', '#E77BB0', '#FFFFFF'], mang: ['#4DE88A', '#4DB8FF', '#FFD23F', '#FF5C7A', '#FFFFFF'], ralli: ['#FFD23F', '#FFFFFF', '#4DA3FF', '#FF6B3D', '#9AA7AD'] };

  const css = document.createElement('style');
  css.textContent = `#syn { position: fixed; left: 0; top: 0; width: 100vw; height: calc(100vh - 27.8rem); z-index: 55; display: grid; place-content: center; justify-items: center; text-align: center; background: rgba(10,18,26,.78); animation: synsisse .6s both; } #syn[hidden] { display: none; }
    #syn h2 { font-size: 9rem; font-weight: 900; line-height: 1.05; letter-spacing: -.02em; margin: 0; max-width: 170rem; } #syn p { font-size: 3.2rem; margin: .6rem 0 0; opacity: .85; } #syn .tort { width: 46rem; height: 41rem; margin: 1rem 0 1.4rem; overflow: visible; }
    #syn .syn-n { display: flex; gap: 1.6rem; align-items: center; } #syn button { font: inherit; border: 0; width: auto; height: auto; white-space: nowrap; cursor: pointer; border-radius: 5rem; padding: 1.5rem 3.4rem; font-size: 3rem; font-weight: 700; background: #22384D; color: #fff; } #syn .syn-p { background: #FFD166; color: #10191C; font-weight: 900; font-size: 3.6rem; padding: 1.7rem 4.4rem; }
    #syn.puhub .syn-n { visibility: hidden; } .leek { transform-box: fill-box; transform-origin: 50% 100%; animation: leek .5s ease-in-out infinite alternate; } .leek:nth-of-type(2n) { animation-duration: .37s; } .kyynal.kustus .leek { display: none; } .suits { opacity: 0; } .kyynal.kustus .suits { animation: suits 1.6s ease-out both; }
    @keyframes leek { from { transform: scale(1, .9) rotate(-3deg); } to { transform: scale(.88, 1.1) rotate(4deg); } } @keyframes suits { from { opacity: .7; transform: translateY(0); } to { opacity: 0; transform: translateY(-34px); } } @keyframes synsisse { from { opacity: 0; } }
    #syn-c { position: fixed; left: 0; top: 0; width: 100vw; height: calc(100vh - 27.8rem); z-index: 56; pointer-events: none; } #syn-c[hidden] { display: none; }
    #syn-v { position: absolute; left: 0; right: 0; top: 0; height: 3.2rem; z-index: 3; pointer-events: none; background-repeat: repeat-x; background-size: auto 100%; } #syn-v[hidden] { display: none; }
    #syn-tort { position: absolute; left: 57.4rem; top: 16rem; width: 8.4rem; height: 8rem; padding: 0; background: none; border: 0; cursor: pointer; z-index: 2; border-radius: 1.6rem; } #syn-tort svg { width: 100%; height: 100%; overflow: visible; display: block; } #syn-tort[hidden], #app.sportis #syn-tort, #app.siin #syn-tort { display: none; }
    @media (min-width: 761px) { #app.ilmavaade #syn-tort, #app[data-layer="elekter"] #syn-tort { display: none; } }
    .srida { background: #16293A; border-radius: 2.2rem; padding: 1.8rem; margin-bottom: 1.6rem; display: grid; grid-template-columns: 1.6fr .7fr 1.1fr; gap: 1.2rem; } .srida input, .srida select { font: inherit; font-size: 2.6rem; min-width: 0; width: 100%; height: 6.4rem; border-radius: 1.4rem; border: .2rem solid #35506A; background: #0B1926; color: #fff; padding: 0 1.4rem; box-sizing: border-box; } .srida .lai { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr 1.6fr; gap: 1.2rem; } .srida .nr { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 1rem; } .srida .nr .nupp { min-height: 5.6rem; padding: 0 2.2rem; font-size: 2.3rem; } .srida .nupp[aria-pressed="true"] { background: #fff; color: #10191C; }
    @media (max-width: 760px) { #syn, #syn-c { height: 100vh; height: 100dvh; } #syn h2 { font-size: 7rem; max-width: 56rem; } #syn .syn-n { flex-direction: column; } #syn-tort { left: auto; right: 1.4rem; top: 17.4rem; width: 8rem; height: 7.6rem; } #syn-v { height: 2.2rem; } .srida { grid-template-columns: 1fr 1.6fr; } .srida .nimi { grid-column: 1 / -1; } .srida .lai { grid-template-columns: 1fr; } .srida input, .srida select { font-size: 3.2rem; height: 8rem; } .srida .nr .nupp { min-height: 7rem; font-size: 2.8rem; } }
    @media (prefers-reduced-motion: reduce) { .leek, #syn { animation: none; } }`;
  document.head.append(css);

  // ================= Tort (SVG, oma joonistus) =================
  const lill = (x, y, r, v) => `<g transform="translate(${x} ${y})">${[0, 1, 2, 3, 4].map(i => `<ellipse rx="${r * .5}" ry="${r * .72}" cy="${-r * .66}" transform="rotate(${i * 72})" fill="${v}"/>`).join('')}<circle r="${r * .36}" fill="#FFC94D"/></g>`;
  const pall = (x, y, r) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="#fff"/><path d="M0 ${-r * .36}L${r * .34} ${-r * .11}L${r * .21} ${r * .29}L${-r * .21} ${r * .29}L${-r * .34} ${-r * .11}Z" fill="#18242B"/>${[0, 72, 144, 216, 288].map(a => `<path transform="rotate(${a})" d="M0 ${-r * .36}V${-r * .66}M${-r * .24} ${-r * .95}L0 ${-r * .66}L${r * .24} ${-r * .95}" stroke="#18242B" stroke-width="${r * .08}" fill="none"/><path transform="rotate(${a})" d="M${-r * .27} ${-r * .95}L0 ${-r * .68}L${r * .27} ${-r * .95}Q0 ${-r * 1.03} ${-r * .27} ${-r * .95}" fill="#18242B"/>`).join('')}</g>`;
  const pult = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-20" y="-11" width="40" height="22" rx="11" fill="#2B3B57"/><path d="M-12 -4v8M-16 0h8" stroke="#fff" stroke-width="3" stroke-linecap="round"/><circle cx="9" cy="3" r="3" fill="#FF5C7A"/><circle cx="15" cy="-3" r="3" fill="#4DE88A"/></g>`;
  function tort(t, mini) {
    const P = { pallid: ['#FF8FB1', '#FFE3EC', '#7BC4FF'], lilled: ['#F7A8C8', '#FFF1F6', '#FBD3E2'], mang: ['#37B26C', '#EAFBF0', '#2E6FD8'], ralli: ['#2F7BE8', '#FFD23F', '#E9EEF0'] }[t] || [];
    const glas = (x, y, w, v) => { let d = `M${x} ${y}h${w}v14`; const n = Math.round(w / 26), s = w / n; for (let i = 0; i < n; i++) d += `q${-s / 2} ${i % 2 ? 26 : 12} ${-s} 0`; return `<path d="${d}Z" fill="${v}"/>`; };
    const ruut = (x, y, w) => { let o = ''; for (let i = 0; i < w / 12; i++) for (let j = 0; j < 2; j++) o += `<rect x="${x + i * 12}" y="${y + j * 12}" width="12" height="12" fill="${(i + j) % 2 ? '#fff' : '#10191C'}"/>`; return o; };
    const kaun = t === 'lilled' ? [60, 108, 160, 212, 260].map((x, i) => lill(x, 236, 15, i % 2 ? '#fff' : '#E7599A')).join('') + [112, 160, 208].map((x, i) => lill(x, 160, 11, i % 2 ? '#E7599A' : '#FFE08A')).join('')
      : t === 'mang' ? pall(92, 236, 19) + pult(160, 236, 1.05) + pall(228, 236, 19) + [116, 144, 172, 200].map((x, i) => `<rect x="${x - 6}" y="152" width="12" height="12" fill="${VARV.mang[i]}"/>`).join('')
      : t === 'ralli' ? ruut(40, 226, 240) + `<circle cx="160" cy="160" r="15" fill="#fff"/><text x="160" y="167" text-anchor="middle" font-size="20" font-weight="900" fill="#10191C" font-family="Red Hat Display, Arial">1</text>`
      : [56, 90, 125, 160, 195, 230, 264].map((x, i) => `<circle cx="${x}" cy="238" r="7" fill="${VARV.pallid[i % 5]}"/>`).join('') + [114, 137, 160, 183, 206].map((x, i) => `<circle cx="${x}" cy="160" r="5.5" fill="${VARV.pallid[(i + 2) % 5]}"/>`).join('');
    const kyy = [110, 135, 160, 185, 210].map((x, i) => `<g class="kyynal"><rect x="${x - 4}" y="78" width="8" height="38" rx="2" fill="${VARV[t][i % 5]}"/><path d="M${x - 4} 90l8-6M${x - 4} 102l8-6" stroke="#fff" stroke-width="2.4" opacity=".75"/><path class="suits" d="M${x} 74q-7-8 0-16t0-16" fill="none" stroke="#C9D3D8" stroke-width="3" stroke-linecap="round"/><g class="leek"><path d="M${x} 52c8 10 8 24 0 24s-8-14 0-24z" fill="#FFB020"/><path d="M${x} 62c4 5 4 12 0 12s-4-7 0-12z" fill="#FFF3B0"/></g></g>`).join('');
    return `<svg class="tort" viewBox="${mini ? '26 44 268 238' : '0 40 320 246'}" aria-hidden="true"><ellipse cx="160" cy="270" rx="146" ry="11" fill="#DCE5E8"/><rect x="40" y="190" width="240" height="78" rx="10" fill="${P[0]}"/>${glas(40, 188, 240, P[1])}<rect x="88" y="116" width="144" height="74" rx="9" fill="${P[2]}"/>${glas(88, 114, 144, P[1])}${kaun}${kyy}</svg>`;
  }

  // ================= Langevad ja lendavad asjad =================
  const cv = document.createElement('canvas'); cv.id = 'syn-c'; cv.hidden = true; cv.setAttribute('aria-hidden', 'true'); document.body.append(cv); const g = cv.getContext('2d');
  const svgPilt = (w, h, sisu) => { const im = new Image(); im.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * 3}" height="${h * 3}" viewBox="0 0 ${w} ${h}">${sisu}</svg>`); return im; };
  const PALL = svgPilt(44, 44, `<g transform="translate(22 22)">${pall(0, 0, 21)}<circle r="21" fill="none" stroke="#18242B" stroke-width="1.4"/></g>`), PULT = svgPilt(44, 26, pult(22, 13, 1));
  const LILL = VARV.lilled.slice(0, 4).map(v => svgPilt(36, 36, lill(18, 19, 12, v)));
  const AUTO = svgPilt(150, 62, `<path d="M8 40q-2-12 8-15l22-4 20-15q4-3 10-3h26q7 0 12 5l13 13 18 4q9 2 9 11v8q0 4-5 4H13q-5 0-5-8z" fill="#FFD23F"/><path d="M62 9l-15 13h32V7H70q-5 0-8 2zM85 7v15h28L102 10q-3-3-8-3z" fill="#17303F"/><path d="M8 33h132v6H8z" fill="#2F7BE8"/><path d="M2 12h26v5H2zM10 16h5v10h-5z" fill="#17303F"/><circle cx="82" cy="31" r="8.5" fill="#fff"/><text x="82" y="35.6" text-anchor="middle" font-size="13" font-weight="900" font-family="Arial" fill="#10191C">1</text><path d="M134 25q8 1 10 6h-9z" fill="#FFF6C8"/><circle cx="34" cy="47" r="14" fill="#0E1A21"/><circle cx="115" cy="47" r="14" fill="#0E1A21"/>`);
  const RATAS = svgPilt(28, 28, `<circle cx="14" cy="14" r="12.5" fill="#1B2A33"/><circle cx="14" cy="14" r="7.5" fill="#E9EEF0"/>${[0, 72, 144, 216, 288].map(a => `<path transform="rotate(${a} 14 14)" d="M14 14V7.4" stroke="#1B2A33" stroke-width="2.4"/>`).join('')}`);
  // Pikslipildid (oma joonistused)
  const PIX = [['#FF4D6D', '.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'], ['#FFD23F', '...#...', '...#...', '#######', '.#####.', '.##.##.', '#.....#'], ['#4DE8E0', '.#####.', '#######', '.#####.', '..###..', '...#...'], ['#FFB020', '#..#..#', '#.###.#', '#######', '#######', '#######'], ['#7CF29A', '....##.', '...##..', '..####.', '....##.', '...##..', '..#....']].map(([v, ...r]) => { const c = document.createElement('canvas'); c.width = 7; c.height = r.length; const x = c.getContext('2d'); x.fillStyle = v; r.forEach((l, j) => [...l].forEach((m, i) => m === '#' && x.fillRect(i, j, 1, 1))); return c; });
  let W = 0, H = 0, U = 1, A = [], kuni = 0, tihe = 1, teema = 'pallid', jookseb = false, enne = 0, algus = 0, jargm = {};
  const moot = () => { const d = Math.min(1.5, devicePixelRatio || 1), b = cv.getBoundingClientRect(); W = cv.width = Math.round(b.width * d); H = cv.height = Math.round(b.height * d); U = Math.min(W * .9, H) / 100; };
  const pane = (k, o) => { if (A.length < 260) A.push({ k, x: rnd(0, W), y: -6 * U, vx: 0, vy: 0, a: rnd(0, TAU), va: rnd(-2, 2), f: rnd(0, TAU), s: 1, e: 0, ...o }); };
  const konf = (x, y, n, j = 1) => { for (let i = 0; i < n; i++) { const a = rnd(-Math.PI, 0), m = rnd(20, 75) * j; pane('konf', { x, y, vx: Math.cos(a) * m, vy: Math.sin(a) * m, v: vali(VARV[teema]), s: rnd(1, 1.7), va: rnd(-9, 9) }); } };
  const iga = (k, sek, f) => { const n = performance.now(); if (n >= (jargm[k] || 0)) { jargm[k] = n + sek * 1000 / tihe * rnd(.6, 1.4); f(); } };
  function loo() {
    if (teema === 'lilled') { iga('kroon', .09, () => pane('kroon', { v: vali(VARV.lilled), s: rnd(1.6, 3), vy: rnd(7, 13) })); iga('lill', .55, () => pane('pilt', { im: vali(LILL), s: rnd(6, 10), vy: rnd(8, 13), va: rnd(-1, 1) })); }
    else if (teema === 'mang') { iga('pall', 1.1, () => { const v = Math.random() < .5; pane('pall', { x: v ? -8 * U : W + 8 * U, y: rnd(.1, .5) * H, vx: (v ? 1 : -1) * rnd(26, 46), vy: rnd(-20, 5), s: rnd(8, 12) }); }); iga('pix', .16, () => pane('pix', { im: vali(PIX), s: vali([.7, .9, 1.1]), vy: rnd(12, 20) })); iga('pult', 2.4, () => pane('pilt', { im: PULT, s: 11, vy: 13, va: rnd(-1.4, 1.4) })); }
    else if (teema === 'ralli') { iga('auto', 4.6, () => pane('auto', { x: -34 * U, vx: rnd(44, 56), s: rnd(26, 32), y: H * rnd(.58, .82), f: rnd(0, 6) })); iga('konf', .14, () => pane('konf', { v: vali(VARV.ralli), s: rnd(1, 1.6), vy: rnd(8, 16), va: rnd(-6, 6) })); }
    else { iga('ohk', .5, () => pane('ohk', { y: H + 12 * U, v: vali(VARV.pallid), s: rnd(7, 11), vy: -rnd(13, 21) })); iga('konf', .1, () => pane('konf', { v: vali(VARV.pallid), s: rnd(1, 1.7), vy: rnd(8, 16), va: rnd(-6, 6) })); }
  }
  function kaader(n) {
    if (!jookseb) return; const dt = Math.min(.05, (n - enne) / 1000 || .016); enne = n; if (Date.now() < kuni) loo(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.imageSmoothingEnabled = true;
    const juurde = [];
    A = A.filter(p => {
      p.e += dt; p.a += p.va * dt; const S = p.s * U;
      if (p.k === 'konf') { p.vx *= Math.exp(-1.6 * dt); p.vy += (14 - p.vy) * 1.6 * dt; p.x += (p.vx + Math.sin(p.f + p.e * 3) * 4) * U * dt; p.y += p.vy * U * dt; g.setTransform(Math.cos(p.a) * Math.cos(p.e * 5 + p.f), Math.sin(p.a) * Math.cos(p.e * 5 + p.f), -Math.sin(p.a), Math.cos(p.a), p.x, p.y); g.fillStyle = p.v; g.fillRect(-S * .5, -S * .8, S, S * 1.6); return p.y < H + 5 * U; }
      if (p.k === 'kroon') { p.x += Math.sin(p.f + p.e * 1.4) * 9 * U * dt; p.y += p.vy * U * dt; const z = .35 + .65 * Math.abs(Math.cos(p.e * 1.7 + p.f)); g.setTransform(Math.cos(p.a), Math.sin(p.a), -Math.sin(p.a) * z, Math.cos(p.a) * z, p.x, p.y); g.fillStyle = p.v; g.beginPath(); g.moveTo(0, -S); g.quadraticCurveTo(S, -S * .5, S * .45, S * .8); g.quadraticCurveTo(0, S * 1.1, -S * .45, S * .8); g.quadraticCurveTo(-S, -S * .5, 0, -S); g.fill(); return p.y < H + 5 * U; }
      if (p.k === 'pix') { p.y += p.vy * U * dt; const c = S * .9, q = Math.max(1, Math.round(c)); g.setTransform(1, 0, 0, 1, Math.round(p.x / q) * q, Math.round(p.y / q / 2) * q * 2); g.imageSmoothingEnabled = false; g.drawImage(p.im, 0, 0, p.im.width * q, p.im.height * q); g.imageSmoothingEnabled = true; return p.y < H + 5 * U; }
      if (p.k === 'pilt') { p.x += Math.sin(p.f + p.e) * 5 * U * dt; p.y += p.vy * U * dt; g.setTransform(Math.cos(p.a), Math.sin(p.a), -Math.sin(p.a), Math.cos(p.a), p.x, p.y); if (p.im.complete) g.drawImage(p.im, -S / 2, -S / 2 * p.im.height / p.im.width, S, S * p.im.height / p.im.width); return p.y < H + 10 * U; }
      if (p.k === 'ohk') { p.x += Math.sin(p.f + p.e * 1.2) * 3.5 * U * dt; p.y += p.vy * U * dt; const k = Math.sin(p.f + p.e * 1.2) * .08; g.setTransform(1, k, -k, 1, p.x, p.y); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1, .25 * U); g.beginPath(); g.moveTo(0, S * .62); g.quadraticCurveTo(S * .2, S * 1.1, 0, S * 1.7); g.stroke(); g.fillStyle = p.v; g.beginPath(); g.ellipse(0, 0, S * .5, S * .6, 0, 0, TAU); g.moveTo(-S * .08, S * .68); g.lineTo(S * .08, S * .68); g.lineTo(0, S * .56); g.fill(); g.fillStyle = 'rgba(255,255,255,.38)'; g.beginPath(); g.ellipse(-S * .17, -S * .24, S * .09, S * .17, .5, 0, TAU); g.fill(); return p.y > -22 * U; }
      if (p.k === 'pall') { p.vy += 62 * dt; p.x += p.vx * U * dt; p.y += p.vy * U * dt; p.a += p.vx / p.s * 2 * dt; const pr = H - S * .5; if (p.y > pr) { p.y = pr; p.vy = -Math.abs(p.vy) * .82; if (p.vy > -14) p.vy = -30; } g.setTransform(Math.cos(p.a), Math.sin(p.a), -Math.sin(p.a), Math.cos(p.a), p.x, p.y); if (PALL.complete) g.drawImage(PALL, -S / 2, -S / 2, S, S); return p.x > -12 * U && p.x < W + 12 * U; }
      if (p.k === 'tolm') { p.x += p.vx * U * dt; p.y += p.vy * U * dt; const z = 1 - p.e / .9; if (z <= 0) return false; g.setTransform(1, 0, 0, 1, p.x, p.y); g.globalAlpha = z * .4; g.fillStyle = '#D9C9A6'; g.beginPath(); g.arc(0, 0, S * (1.4 - z * .7), 0, TAU); g.fill(); g.globalAlpha = 1; return true; }
      if (p.k === 'auto') {   // hüpped üle küngaste; õhus nina üles, maandudes tolm ja konfetti
        p.x += p.vx * U * dt; const f = (p.x / U / 46 + p.f) % 1, h = f < .55 ? Math.sin(f / .55 * Math.PI) : 0, y = p.y - h * 15 * U, a = f < .55 ? -Math.cos(f / .55 * Math.PI) * .2 : Math.sin(p.e * 30) * .012, k = S / 150;
        if (!h && Math.random() < dt * 40) juurde.push(['tolm', { x: p.x - S * .4, y: y + S * .15, vx: -rnd(4, 14), vy: -rnd(1, 6), s: rnd(2, 4) }]); if (Math.random() < dt * 26) juurde.push(['konf', { x: p.x - S * .45, y: y - S * .05, vx: -rnd(5, 25), vy: -rnd(15, 45), v: vali(VARV.ralli), s: rnd(1, 1.7), va: rnd(-9, 9) }]);
        g.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), p.x, y); if (AUTO.complete) { g.drawImage(AUTO, -S / 2, -S * .22, S, S * 62 / 150); for (const wx of [34, 115]) { g.save(); g.translate((wx - 75) * k, 47 * k - S * .22 + h * 2.2 * k); g.rotate(p.x / (12.5 * k)); g.drawImage(RATAS, -13 * k, -13 * k, 26 * k, 26 * k); g.restore(); } } return p.x < W + 36 * U;
      }
    });
    juurde.forEach(([k, o]) => pane(k, o)); if (Date.now() >= kuni && !A.length) { jookseb = false; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); cv.hidden = true; return; }
    requestAnimationFrame(kaader);
  }
  function lenda(t, ms, kui = 1, pauk) { teema = VARV[t] ? t : 'pallid'; tihe = kui * (matchMedia('(prefers-reduced-motion: reduce)').matches ? .4 : 1); kuni = Date.now() + ms; jargm = {}; if (!jookseb) { jookseb = true; cv.hidden = false; moot(); enne = performance.now(); requestAnimationFrame(kaader); } if (pauk) { konf(W * .12, H * .95, 45, 1.5); konf(W * .88, H * .95, 45, 1.5); } }
  addEventListener('resize', () => { if (jookseb) moot(); });

  // ================= Andmed =================
  let L = ls.get('synna', { l: [], at: 0 }), olek = ''; if (!L || !Array.isArray(L.l)) L = { l: [], at: 0 };
  const pin = () => ls.get('iptv.pin', '');
  async function synk() {   // uuem võidab; ilma PIN-ita jääb ainult seadmesse
    if (!pin()) { olek = 'pinita'; return; } const u = '/api/iptv?f=synna&pin=' + encodeURIComponent(pin());
    try { let r = await fetch(u, { cache: 'no-store' }), d = await r.json(); if (!r.ok) { olek = d.error === 'pin' ? 'pinita' : 'viga'; return; }
      if ((L.at || 0) > (d.at || 0)) { r = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(L) }); if (!r.ok) { olek = 'viga'; return; } d = await r.json(); }
      olek = 'ok'; if ((d.at || 0) >= (L.at || 0) && Array.isArray(d.l)) { L = { l: d.l, at: d.at }; ls.set('synna', L); } } catch (e) { olek = 'viga'; }
    joonista();
  }
  const pohi = ms => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const mitu = (p, now = Date.now()) => { const a = pohi(now), d = new Date(a); let t = new Date(d.getFullYear(), p.k - 1, p.d).getTime(); if (t < a) t = new Date(d.getFullYear() + 1, p.k - 1, p.d).getTime(); return Math.round((t - a) / 864e5); };
  const tana = now => L.l.filter(p => mitu(p, now) === 0);
  const nadal = now => { if (tana(now).length) return tana(now)[0]; const jarg = L.l.filter(p => mitu(p, now) <= 4)[0], eile = L.l.filter(p => { const m = mitu(p, now); return m >= 361; })[0]; return jarg && eile && mitu(jarg, now) + 365 - mitu(eile, now) <= 5 ? jarg : null; };   // kahe lähedase sünnipäeva vahel jäävad vanikud üles
  const aasta = () => new Date().getFullYear(), tehtud = id => ls.get('synna_puhus', {})[id] === aasta(), marki = (k, id, v) => { const o = ls.get(k, {}); o[id] = v; ls.set(k, o); };

  // ================= Vanik, tort kella kõrval, suur tort =================
  const vanik = document.createElement('div'), nupp = document.createElement('button'), syn = document.createElement('div'); vanik.id = 'syn-v'; vanik.hidden = true; nupp.id = 'syn-tort'; nupp.type = 'button'; nupp.hidden = true; syn.id = 'syn'; syn.hidden = true; syn.setAttribute('role', 'dialog'); app.append(vanik); (document.querySelector('#app .top') || app).append(nupp); document.body.append(syn);
  let key = '', kes = null, ajad = [];
  function joonista() {
    const n = nadal(), t = tana()[0], k = JSON.stringify([n && [n.id, n.t], t && [t.id, t.n, t.t]]); if (k !== key) { key = k;
      vanik.hidden = !n; if (n) { const v = VARV[n.t], s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 32"><path d="M0 2Q150 12 300 2" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.6"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => { const x = 6 + i * 30, y = 2 + 5 * Math.sin((x + 9) / 300 * Math.PI) * 1.1; return `<path d="M${x} ${y}h20l-10 21z" fill="${v[i % 5]}"/>`; }).join('')}</svg>`; vanik.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(s)}")`; }
      nupp.hidden = !t; if (t) { nupp.innerHTML = tort(t.t, true); nupp.setAttribute('aria-label', `Palju õnne, ${t.n}! Ava tort`); nupp.onclick = () => stseen(t); } K().teated && K().teated(); }
  }
  const sulge = () => { ajad.forEach(clearTimeout); ajad = []; if (syn.hidden) return; syn.hidden = true; syn.className = ''; kuni = Math.min(kuni, Date.now() + 500); const f = nupp.hidden ? document.querySelector('.pages a') : nupp; if (f) f.focus({ preventScroll: true }); };
  const JUTT = { pallid: 'Soovi midagi ja puhu küünlad ära', lilled: 'Kõige ilusamat sünnipäeva! Soovi midagi', mang: 'Uus tase on avatud! Soovi midagi', ralli: 'Uus aasta, uus kiiruskatse. Soovi midagi' };
  function stseen(p, ette) {
    kes = p; ajad.forEach(clearTimeout); ajad = []; syn.className = ''; syn.innerHTML = `<h2>Palju õnne, ${esc(p.n)}!</h2><p>${JUTT[p.t]}</p>${tort(p.t)}<div class="syn-n"><button class="syn-p" data-puhu>Puhu küünlad ära</button>${p.s && K().lugu ? '<button data-lugu>Mängi lemmiklugu</button>' : ''}<button data-sulge>${ette ? 'Sulge' : 'Hiljem'}</button></div>`;
    syn.hidden = false; lenda(p.t, 25000, 1, true); syn.dataset.ette = ette ? 1 : ''; setTimeout(() => { const b = syn.querySelector('.syn-p'); if (b && !syn.hidden) b.focus({ preventScroll: true }); }, 60);
  }
  function puhu() {
    if (syn.classList.contains('puhub')) return; syn.classList.add('puhub'); const k = [...syn.querySelectorAll('.kyynal')], p = kes, ette = syn.dataset.ette; k.forEach((x, i) => ajad.push(setTimeout(() => x.classList.add('kustus'), 250 + i * 330)));
    ajad.push(setTimeout(() => { if (!ette) marki('synna_puhus', p.id, aasta()); sulge(); raketid().then(R => R && R.pidu(p.n, ette ? 25000 : 60000)); lenda(p.t, ette ? 22000 : 40000, .7); }, 250 + k.length * 330 + 1500));
  }
  syn.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if ('puhu' in b.dataset) puhu(); else if ('lugu' in b.dataset) { K().lugu(kes.s); b.textContent = 'Lugu mängib'; } else if ('sulge' in b.dataset) { if (!syn.dataset.ette) marki('synna_puhus', kes.id, aasta()); sulge(); } });
  document.addEventListener('keydown', e => { if (!syn.hidden && (e.key === 'Escape' || e.key === 'Backspace')) { e.preventDefault(); e.stopPropagation(); sulge(); } }, true);
  const raketid = () => window.Raketid ? Promise.resolve(window.Raketid) : new Promise(ok => { const s = document.createElement('script'); s.src = '/raketid.js'; s.onload = () => ok(window.Raketid); s.onerror = () => ok(null); document.body.append(s); });
  let tund = -1, paev0 = '';
  function samm() {
    const d = new Date(), h = d.getHours(), p = tana()[0], dk = d.toDateString(); if (dk !== paev0) { paev0 = dk; joonista(); }
    if (!p || document.hidden || !syn.hidden || document.querySelector('.modal:not([hidden])')) return;
    if (h >= 6 && h < 11 && !tehtud(p.id)) return stseen(p);
    if (h >= 7 && h < 22 && h !== tund && d.getMinutes() === 0) { tund = h; lenda(p.t, 12000, .8); }
  }

  // Teated kaardi kohal: [tähtsus, värv, ikoon, silt, tekst, tegevus]
  function teated(now) {
    const o = [], SEES = ls.get('synna_kink', {}), OLE = ls.get('synna_kinkolemas', {});
    for (const p of L.l) { const m = mitu(p, now), pr = m === 1 ? 'Homme' : `${m} päeva pärast`;
      if (!m) o.push([98, '#FF9CC8', 'cake', `Palju õnne, ${p.n}!`, 'Puhu küünlad ära', () => stseen(p)]);
      else if (m <= 7) o.push([m === 1 ? 86 : 48, '#FF9CC8', 'cake', `Sünnipäev: ${p.n}`, pr, null]);
      if (m && m <= 14 && SEES[p.id] && OLE[p.id] !== new Date(now + m * 864e5).getFullYear()) o.push([m <= 3 ? 87 : 50, '#FFD166', 'gift', `Kingitus: ${p.n}`, `${pr}, vajuta kui olemas`, () => { marki('synna_kinkolemas', p.id, new Date(Date.now() + m * 864e5).getFullYear()); K().teated && K().teated(); }]); }
    return o;
  }

  // ================= Sisestamine (aknas „Seaded”) =================
  let V = [];
  const lugu = s => { const m = String(s || '').match(/(?:track[/:])([A-Za-z0-9]{10,40})/); return m ? 'spotify:track:' + m[1] : ''; };
  function vorm(b, tagasi) {
    if (!V.length) V = [{ id: Math.random().toString(36).slice(2, 10), n: '', d: 1, k: new Date().getMonth() + 1, t: 'pallid', s: '' }];
    const S = ls.get('synna_kink', {});
    b.innerHTML = `<p>${pin() ? 'Nimed ja kuupäevad salvestuvad sinu IPTV PIN-i taha. Võõras lehe külastaja neid ei näe.' : 'Selles seadmes pole IPTV PIN-i sisestatud, seega jäävad sünnipäevad ainult siia. Et need jõuaksid ka telekasse, sisesta PIN IPTV lehel.'} Kõige lihtsam on sisestada telefonis.</p>` + V.map((p, i) => `<div class="srida" data-i="${i}"><input class="nimi" data-f="n" maxlength="20" placeholder="Nimi" aria-label="Nimi" value="${esc(p.n)}"><select data-f="d" aria-label="Päev">${Array.from({ length: 31 }, (_, j) => `<option value="${j + 1}"${p.d === j + 1 ? ' selected' : ''}>${j + 1}.</option>`).join('')}</select><select data-f="k" aria-label="Kuu">${KUUD.map((k, j) => `<option value="${j + 1}"${p.k === j + 1 ? ' selected' : ''}>${k}</option>`).join('')}</select><div class="lai"><select data-f="t" aria-label="Teema">${Object.entries(TEEMAD).map(([k, v]) => `<option value="${k}"${p.t === k ? ' selected' : ''}>${v}</option>`).join('')}</select><input data-f="s" placeholder="Lemmiklugu: Spotify link" aria-label="Lemmikloo Spotify link" value="${esc(p.s ? 'https://open.spotify.com/track/' + p.s.split(':')[2] : '')}"></div><div class="nr"><button class="nupp" data-s="ette">Vaata ette</button><button class="nupp" data-s="kink" aria-pressed="${!!S[p.id]}">Kingituse meeldetuletus siin: ${S[p.id] ? 'sees' : 'väljas'}</button><button class="nupp" data-s="kustuta">Kustuta</button></div></div>`).join('') + `<div class="seg"><button data-s="lisa">Lisa inimene</button><button data-s="salvesta" aria-pressed="true">Salvesta</button><button data-s="tagasi">Tagasi</button></div><p id="syn-olek" role="status"></p>`;
    b.oninput = b.onchange = e => { const r = e.target.closest('.srida'), f = e.target.dataset.f; if (!r || !f) return; const v = e.target.value; V[+r.dataset.i][f] = f === 'd' || f === 'k' ? +v : f === 's' ? lugu(v) : v; };
    b.onclick = async e => { const n = e.target.closest('[data-s]'); if (!n) return; const r = n.closest('.srida'), i = r ? +r.dataset.i : -1, p = V[i], a = n.dataset.s;
      if (a === 'ette') { const q = { ...p, n: p.n.trim() || 'sünnipäevalaps' }; K().sulge(); setTimeout(() => stseen(q, true), 350); }
      else if (a === 'kink') { marki('synna_kink', p.id, !S[p.id]); vorm(b, tagasi); b.querySelector(`[data-i="${i}"] [data-s=kink]`).focus(); K().teated && K().teated(); }
      else if (a === 'kustuta') { V.splice(i, 1); vorm(b, tagasi); }
      else if (a === 'lisa') { V.push({ id: Math.random().toString(36).slice(2, 10), n: '', d: 1, k: 1, t: 'pallid', s: '' }); vorm(b, tagasi); [...b.querySelectorAll('.nimi')].pop().focus(); }
      else if (a === 'tagasi') { b.oninput = b.onchange = b.onclick = null; tagasi(); }
      else if (a === 'salvesta') { const o = $('syn-olek'); if (V.some(x => !x.n.trim()) && V.length > 1 || V.some(x => x.n.trim() && x.d > new Date(2028, x.k, 0).getDate())) { o.textContent = V.some(x => !x.n.trim()) ? 'Ühel real on nimi puudu.' : 'Sellist kuupäeva ei ole, kontrolli päeva ja kuud.'; return; }
        L = { l: V.filter(x => x.n.trim()).map(x => ({ ...x, n: x.n.trim() })), at: Date.now() }; ls.set('synna', L); o.textContent = 'Salvestan…'; joonista(); await synk(); K().teated && K().teated();
        if ($('syn-olek')) $('syn-olek').textContent = olek === 'ok' ? 'Salvestatud. Teised seadmed saavad selle ise, kui neis on IPTV PIN sisestatud.' : olek === 'pinita' ? 'Salvestatud ainult selles seadmes, sest IPTV PIN puudub või ei kehti.' : 'Salvestatud selles seadmes. Teistesse saatmine ei õnnestunud, proovin hiljem uuesti.'; } };
  }
  const ava = async (b, tagasi) => { b.innerHTML = '<p>Laen…</p>'; await synk(); V = L.l.map(x => ({ ...x })); vorm(b, tagasi); };

  joonista(); synk(); setInterval(synk, 30 * 60000); setInterval(samm, 5000); setTimeout(samm, 1500);
  window.Synna = { ava, teated, stseen, sulge, lahti: () => !syn.hidden, _: () => ({ L, olek, asju: A.length, jookseb, vanik: !vanik.hidden, tort: !nupp.hidden, syn: syn.hidden ? '' : syn.innerText.replace(/\n+/g, ' | ') }) };
  K().teated && K().teated();
})();
