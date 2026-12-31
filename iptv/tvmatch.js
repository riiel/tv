// Ühine abiline spordilehele ja koduvaatele: leiab telekavast kanali, kus mäng/ralli tuleb.
// Kasutus: const epg = await TVMatch.load(); const m = TVMatch.find(event, startMs, epg);
// m = { id, name, title } või null. Link: TVMatch.link(m.id) → /iptv/?ch=<id>
(function () {
  const SPORT = {
    bcp: /korvpall|basket/i, ekk: /korvpall|basket/i,
    vap: /jalgpall|football|soccer/i, ejk: /jalgpall|football|soccer/i,
    wrc: /\bwrc\b|ralli|rally/i
  };
  const ALIAS = {
    'bc pärnu': ['pärnu'], 'pärnu sadam': ['pärnu'], 'pärnu jk vaprus': ['vaprus'], 'vaprus': ['vaprus'],
    'eesti': ['eesti', 'estonia']
  };
  const norm = (s) => String(s || '').toLowerCase().normalize('NFC');
  const words = (side) => {
    const k = norm(side).trim();
    if (ALIAS[k]) return ALIAS[k];
    return k.split(/[\s/]+/).filter(w => w.length >= 4 && !/^(club|klubi|team|united|city)$/.test(w));
  };

  let cache = null, cacheAt = 0;
  async function load() {
    if (cache && Date.now() - cacheAt < 10 * 60 * 1000) return cache;
    try {
      const r = await fetch('/api/iptv?f=epg');
      if (r.ok) { cache = await r.json(); cacheAt = Date.now(); }
    } catch (e) {}
    return cache || {};
  }

  function byTv(tv, epg) {
    // Kui spordiandmetes on kirjas ülekandekanal (nt "Go3 Sport 1"), otsi see kanalite nimedest
    const names = (epg && epg.__names) || {};
    const t = norm(tv).replace(/[^a-z0-9õäöü+ ]/g, '');
    if (!t) return null;
    for (const [id, n] of Object.entries(names)) {
      const nn = norm(n).replace(/[^a-z0-9õäöü+ ]/g, '');
      if (nn && (t.includes(nn) || nn.includes(t))) return { id, name: n, title: '' };
    }
    return null;
  }

  function find(e, start, epg) {
    if (!epg || !e) return null;
    const names = epg.__names || {};
    const sides = String(e.title || '').split(/\s[–-]\s/).map(words).filter(w => w.length);
    const sport = SPORT[e.team] || SPORT[/^bb:/.test(e.team) ? 'bcp' : /^fb:/.test(e.team) ? 'vap' : ''] || /./;   // bb:/fb: = seadetes valitud klubi
    let best = null, bestScore = 0;
    for (const id of Object.keys(epg)) {
      if (id === '__names' || !names[id]) continue;
      for (const p of epg[id]) {
        // Saade peab katma mängu algust (±30 min)
        if (!(p[0] <= start + 30 * 6e4 && p[1] >= start + 10 * 6e4)) continue;
        const t = norm(p[2]);
        let score = 0;
        if (e.team === 'wrc') { if (sport.test(t)) score = 3; }
        else {
          const hits = sides.filter(ws => ws.some(w => t.includes(w))).length;
          const sp = sport.test(t);
          if (hits >= 2) score = 4 + (sp ? 1 : 0);
          else if (hits === 1 && sp) score = 2;
        }
        if (score > bestScore) { bestScore = score; best = { id, name: names[id], title: p[2] }; }
      }
    }
    return best || (e.tv ? byTv(e.tv, epg) : null);
  }

  const link = (id) => '/iptv/?ch=' + encodeURIComponent(id);
  window.TVMatch = { load, find, link };
})();
