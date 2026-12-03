// GET /api/iptv?f=vod&key=<publicViewKey>&pin=...  → { url }
// Küsib AmazerTV-lt salvestuse mängimise aadressi (sama päring, mida teeb amazertv.com: POST /api/stream/url).
// f=vodtest (ilma PIN-ita) annab ainult olekukoodid veaotsinguks, mitte võtmeid ega aadresse.
import { checkPin } from './_iptv.js';

function auth() {
  const q = new URLSearchParams((process.env.IPTV_AUTH || '').trim().replace(/^\?/, ''));
  return { q, token: q.get('leisertvToken') || '', streamKey: q.get('streamkey') || '', email: q.get('email') || '' };
}
const HDR = (token) => ({ Authorization: token, Accept: 'application/json', 'Content-Type': 'application/json',
  Origin: 'https://www.amazertv.com', Referer: 'https://www.amazertv.com/', 'User-Agent': 'Mozilla/5.0 Koduvaade' });

async function streamUrl(key, a, channelId = null, dvr = false, quality = 'high') {
  const r = await fetch('https://www.amazertv.com/api/stream/url', {
    method: 'POST', headers: HDR(a.token),
    body: JSON.stringify({ userSelectedServerId: null, channelId, quality, dvr,
      email: a.email, streamKey: a.streamKey, failedStreamServerId: null, viewKey: key })
  });
  const txt = await r.text();
  let j = null; try { j = JSON.parse(txt); } catch {}
  return { status: r.status, json: j, text: txt };
}

// Otsekanali aadress AmazerTV kaudu (kasutab ka kanalite kontroll)
export async function liveUrl(id) {
  const a = auth(); if (!a.token) return '';
  try {
    let s = await streamUrl(null, a, id);
    let u = s.json && (s.json.url || s.json.streamUrl);
    const qs = (s.json && s.json.supportedQualities) || [];
    if ((!u || (qs.length && !qs.includes('high'))) && qs.length) {
      const s2 = await streamUrl(null, a, id, false, qs.includes('medium') ? 'medium' : qs[0]);
      u = (s2.json && (s2.json.url || s2.json.streamUrl)) || u;
    }
    return u || '';
  } catch { return ''; }
}

export default async function handler(req, res) {
  const a = auth();
  if (!a.token) return res.status(400).json({ error: 'auth' });
  if (req.query.f === 'dvrtest') {
    // Veaotsing: kas otsepilti saab tagasi kerida (dvr) ja kas jooksval saatel on salvestus
    const out = {};
    const info = async (u) => {
      try {
        const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        let t = await r.text();
        if (/#EXT-X-STREAM-INF/.test(t)) {        // master → esimene alamplaylist
          const sub = t.split('\n').find(l => l && !l.startsWith('#'));
          if (sub) { const r2 = await fetch(new URL(sub.trim(), r.url), { headers: { 'User-Agent': 'Mozilla/5.0' } }); t = await r2.text(); }
        }
        return { st: r.status, segs: (t.match(/#EXTINF/g) || []).length, type: (t.match(/#EXT-X-PLAYLIST-TYPE:(\w+)/) || [])[1] || '', td: (t.match(/#EXT-X-TARGETDURATION:(\d+)/) || [])[1] || '' };
      } catch (e) { return { err: String(e.message || e) }; }
    };
    for (const id of ['eestikanal', 'kanal2']) {
      for (const dvr of [false, true]) {
        try {
          const s = await streamUrl(null, a, id, dvr);
          const u = s.json && (s.json.url || s.json.streamUrl);
          out[id + (dvr ? '_dvr' : '')] = { post: s.status, keys: s.json ? Object.keys(s.json) : [], msg: s.json && s.json.message,
            path: u ? new URL(u).pathname : null, pl: u ? await info(u) : null };
        } catch (e) { out[id + (dvr ? '_dvr' : '')] = { err: String(e.message || e) }; }
      }
    }
    try {
      const day = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Tallinn' });
      const g = await fetch('https://www.amazertv.com/api/guide/forday/' + day, { headers: HDR(a.token) });
      const data = await g.json();
      const now = Date.now();
      out.liveKeys = {};
      for (const c of data || []) {
        const p = (c.programs || []).find(x => Date.parse(x.startTime) <= now && now < Date.parse(x.endTime));
        if (p && ['etv', 'kanal2', 'tv3', 'eestikanal'].includes(c.id)) {
          const o = out.liveKeys[c.id] = { key: !!p.publicViewKey, rec: p.isRecorded, min: Math.round((now - Date.parse(p.startTime)) / 6e4) };
          // Kas jooksva saate salvestus on juba mängitav (algusest vaatamine)?
          if (p.publicViewKey) {
            const sv = await streamUrl(p.publicViewKey, a);
            const u = sv.json && (sv.json.url || sv.json.streamUrl);
            o.post = sv.status; o.pl = u ? await info(u) : null;
          }
        }
      }
    } catch (e) { out.guideErr = String(e.message || e); }
    return res.status(200).json(out);
  }
  if (req.query.f === 'vodtest') {
    const out = {};
    try {
      const day = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Tallinn' });
      const g = await fetch('https://www.amazertv.com/api/guide/forday/' + day, { headers: HDR(a.token) });
      const data = await g.json();
      const ch = (data || []).find(c => c.id === 'kanal2') || {};
      const p = (ch.programs || []).find(x => x.publicViewKey && Date.parse(x.endTime) < Date.now());
      out.found = !!p;
      if (p) {
        const direct = `https://wowza1.amazertv.com/vod/${p.publicViewKey}.mp4/playlist.m3u8?${a.q}`;
        const d = await fetch(direct, { headers: { 'User-Agent': 'Mozilla/5.0', Origin: 'https://tv-riiel.vercel.app' } });
        out.direct = d.status; out.directCors = d.headers.get('access-control-allow-origin');
        out.directBody = (await d.text()).slice(0, 80).replace(/\?[^\s]*/g, '?…');
        const s = await streamUrl(p.publicViewKey, a);
        out.post = s.status; out.postKeys = s.json ? Object.keys(s.json) : [];
        const u = s.json && (s.json.url || s.json.streamUrl);
        out.postHost = u ? new URL(u).host + new URL(u).pathname.replace(p.publicViewKey, 'KEY') : null;
        if (u) {
          const d2 = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } });
          out.after = d2.status; out.afterBody = (await d2.text()).slice(0, 80).replace(/\?[^\s]*/g, '?…');
        }
      }
    } catch (e) { out.err = String(e && e.message || e); }
    return res.status(200).json(out);
  }
  if (req.query.f === 'chtest') {
    // Veaotsing (ilma võtmeteta): kas otsekanal mängib meie lingiga ja mida annab AmazerTV ise
    const out = {};
    const ids = String(req.query.ids || 'penthousegold,brazzers,nubilesfhd,hustler').split(',').slice(0, 6);
    for (const id of ids) {
      const o = out[id] = {};
      try {
        const own = await fetch(`https://wowza1.amazertv.com/live/${id}.stream/playlist.m3u8?${a.q}`, { headers: { 'User-Agent': 'VLC/3.0.20 LibVLC/3.0.20' } });
        const t = await own.text();
        o.own = own.status; o.ownCodecs = (t.match(/CODECS="([^"]+)"/g) || []).slice(0, 2); o.ownRes = (t.match(/RESOLUTION=\w+/g) || []).slice(0, 3);
        const s = await streamUrl(null, a, id);
        const u = s.json && (s.json.url || s.json.streamUrl);
        o.post = s.status; o.q = s.json && s.json.supportedQualities; o.msg = s.json && s.json.message;
        if (u) {
          o.path = new URL(u).host + new URL(u).pathname;
          const r2 = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } });
          const t2 = await r2.text();
          o.api = r2.status; o.apiCodecs = (t2.match(/CODECS="([^"]+)"/g) || []).slice(0, 2);
        }
      } catch (e) { o.err = String(e.message || e); }
    }
    return res.status(200).json(out);
  }
  if (!checkPin(req, res)) return;
  if (req.query.ch) {
    // Otsekanal AmazerTV enda kaudu (õige server ja kvaliteet), kui tavaline link ei mängi
    const id = String(req.query.ch);
    if (!/^[a-z0-9_-]{2,40}$/i.test(id)) return res.status(400).json({ error: 'ch' });
    try {
      let s = await streamUrl(null, a, id);
      let u = s.json && (s.json.url || s.json.streamUrl);
      const qs = (s.json && s.json.supportedQualities) || [];
      if ((!u || (qs.length && !qs.includes('high'))) && qs.length) {
        const q = qs.includes('medium') ? 'medium' : qs[0];
        const s2 = await streamUrl(null, a, id, false, q);
        u = (s2.json && (s2.json.url || s2.json.streamUrl)) || u;
      }
      res.setHeader('Cache-Control', 'no-store');
      if (!u) return res.status(502).json({ error: 'upstream', status: s.status });
      return res.status(200).json({ url: u });
    } catch { return res.status(502).json({ error: 'fetch' }); }
  }
  const key = String(req.query.key || '');
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(key)) return res.status(400).json({ error: 'key' });
  // q=low|medium: väiksema kvaliteediga aadress (kerimisriba eelvaate jaoks, laeb kiiremini)
  const ql = ['low', 'medium'].includes(String(req.query.q)) ? String(req.query.q) : 'high';
  try {
    const s = await streamUrl(key, a, null, false, ql);
    const u = s.json && (s.json.url || s.json.streamUrl);
    if (ql !== 'high') { res.setHeader('Cache-Control', 'no-store'); return res.status(u ? 200 : 502).json(u ? { url: u, qs: s.json.supportedQualities || null } : { error: 'upstream', status: s.status }); }
    if (!u) return res.status(502).json({ error: 'upstream', status: s.status });
    res.setHeader('Cache-Control', 'no-store');
    // Kontrolli, kas salvestus on juba mängitav (värske saate puhul annab server alguses 503/404)
    let st = 0;
    try { const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } }); st = r.status; } catch {}
    return res.status(200).json({ url: u, ready: st === 200, st });
  } catch (e) {
    return res.status(502).json({ error: 'fetch' });
  }
}
