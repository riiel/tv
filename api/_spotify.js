// Spotify kaugjuhtimine koduvaate raadioplokis (vahekaart "Spotify").
// Muusika mängib kasutaja enda Spotify äpis (Shield, telefon, arvuti); koduvaade näitab lugu ja juhib seda.
// Sisselogimine: OAuth "Authorization Code + PKCE" (avalik klient, saladust pole vaja).
// Client ID ja tokenid on Upstash'is (mitte koodis):
//   spotify:cid   – kasutaja enda Spotify arendaja-äpi Client ID (sisestatakse lehel)
//   spotify:auth  – { refresh, access, exp }
//   spotify:pkce:<state> – sisselogimise ajutine võti (10 min)
// Kõik päringud käivad /api/radio?sp=... kaudu (Verceli funktsioonide arv on piiratud).
import crypto from 'node:crypto';
import { kv, kvCmd } from './_kv.js';

const REDIRECT = 'https://tv-riiel.vercel.app/api/radio';
const SCOPES = 'streaming user-read-email user-read-private user-read-playback-state user-modify-playback-state user-read-currently-playing user-library-read user-library-modify playlist-read-private playlist-read-collaborative';
const API = 'https://api.spotify.com/v1';

let mem = { cid: null, auth: null, uid: null, liked: {}, queue: { uri: '', next: null } };

const b64url = buf => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function getCid() {
  if (mem.cid) return mem.cid;
  mem.cid = await kvCmd(['GET', 'spotify:cid']);
  return mem.cid;
}
async function getAuth() {
  if (mem.auth) return mem.auth;
  const raw = await kvCmd(['GET', 'spotify:auth']);
  try { mem.auth = raw ? JSON.parse(raw) : null; } catch { mem.auth = null; }
  return mem.auth;
}
async function saveAuth(a) {
  mem.auth = a;
  await kvCmd(['SET', 'spotify:auth', JSON.stringify(a)]);
}

async function tokenRequest(params) {
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString()
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error_description || j.error || `token ${r.status}`), { code: j.error });
  return j;
}

async function accessToken() {
  const a = await getAuth();
  if (!a || !a.refresh) return null;
  if (a.access && a.exp > Date.now() + 30000) return a.access;
  const cid = await getCid();
  try {
    const j = await tokenRequest({ grant_type: 'refresh_token', refresh_token: a.refresh, client_id: cid });
    const next = { refresh: j.refresh_token || a.refresh, access: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000, scope: j.scope || a.scope || '' };
    await saveAuth(next);
    return next.access;
  } catch (e) {
    if (e.code === 'invalid_grant') { await kvCmd(['DEL', 'spotify:auth']); mem.auth = null; }
    throw e;
  }
}

async function sp(method, path, body) {
  const tok = await accessToken();
  if (!tok) throw Object.assign(new Error('not_logged_in'), { status: 401 });
  const r = await fetch(API + path, {
    method,
    headers: { Authorization: 'Bearer ' + tok, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  if (r.status === 204) return null;
  const text = await r.text();
  let j = null; try { j = text ? JSON.parse(text) : null; } catch {}
  if (!r.ok) throw Object.assign(new Error((j && j.error && (j.error.message || j.error.reason)) || `spotify ${r.status}`), { status: r.status, reason: j && j.error && j.error.reason });
  return j;
}

const img = (images, want = 300) => {
  if (!images || !images.length) return '';
  const s = [...images].sort((a, b) => Math.abs((a.width || want) - want) - Math.abs((b.width || want) - want));
  return s[0].url;
};

async function isLiked(uri) {
  if (!uri) return false;
  if (uri in mem.liked) return mem.liked[uri];
  try {
    const j = await sp('GET', `/me/library/contains?uris=${encodeURIComponent(uri)}`);
    mem.liked = { [uri]: !!(Array.isArray(j) ? j[0] : false) };
  } catch { mem.liked = { [uri]: false }; }
  return mem.liked[uri];
}

async function devices() {
  const j = await sp('GET', '/me/player/devices');
  return (j && j.devices || []).map(d => ({ id: d.id, name: d.name, type: d.type, active: d.is_active, volume: d.volume_percent, restricted: d.is_restricted }));
}
// Kui ükski seade ei mängi: eelista telerit (Shield), siis arvutit, siis telefoni
function pickDevice(list, want) {
  if (want) return list.find(d => d.id === want) || null;
  return list.find(d => d.active) || list.find(d => /tv|cast/i.test(d.type) || /shield/i.test(d.name)) || list.find(d => /computer/i.test(d.type)) || list[0] || null;
}

async function state(withDevices) {
  const p = await sp('GET', '/me/player?additional_types=episode');
  const out = { loggedIn: true, playing: false };
  if (p && p.item) {
    const it = p.item, ep = it.type === 'episode';
    out.playing = !!p.is_playing;
    out.progress = p.progress_ms || 0;
    out.shuffle = !!p.shuffle_state;
    out.track = {
      uri: it.uri, name: it.name,
      artists: ep ? (it.show && it.show.name) || '' : (it.artists || []).map(a => a.name).join(', '),
      album: ep ? '' : (it.album && it.album.name) || '',
      image: img(ep ? it.images : it.album && it.album.images),
      duration: it.duration_ms || 0
    };
    out.track.liked = await isLiked(it.uri);
    // Järgmine lugu järjekorrast (küsime ainult siis, kui lugu vahetus)
    if (mem.queue.uri !== it.uri) {
      mem.queue = { uri: it.uri, next: null };
      try {
        const qj = await sp('GET', '/me/player/queue');
        const n = qj && qj.queue && qj.queue[0];
        if (n) mem.queue.next = { name: n.name, artists: (n.artists || []).map(a => a.name).join(', ') || (n.show && n.show.name) || '' };
      } catch {}
    }
    out.next = mem.queue.next;
    out.context = p.context ? { uri: p.context.uri, type: p.context.type } : null;
  }
  if (p && p.device) out.device = { id: p.device.id, name: p.device.name, type: p.device.type, volume: p.device.volume_percent };
  if (withDevices || !out.device) { try { out.devices = await devices(); } catch { out.devices = []; } }
  return out;
}

async function playLiked(deviceId) {
  const q = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : '';
  if (!mem.uid) { const me = await sp('GET', '/me'); mem.uid = me && me.id; }
  try {
    await sp('PUT', '/me/player/play' + q, { context_uri: `spotify:user:${mem.uid}:collection` });
  } catch (e) {
    // Varuvariant: 50 viimati meeldivaks märgitud lugu, järjest
    const j = await sp('GET', '/me/tracks?limit=50');
    const uris = (j && j.items || []).map(x => x.track && x.track.uri).filter(Boolean);
    if (!uris.length) throw e;
    await sp('PUT', '/me/player/play' + q, { uris });
  }
  await sequential(deviceId);
}
// Kasutaja eelistab järjest mängimist: uue loendi alustamisel lülita juhuslik järjekord välja
async function sequential(deviceId) {
  try { await sp('PUT', `/me/player/shuffle?state=false${deviceId ? '&device_id=' + encodeURIComponent(deviceId) : ''}`); } catch {}
}

export async function spotifyHandler(req, res) {
  const q = req.query;
  const send = (code, obj) => res.status(code).json(obj);
  try {
    // Tagasi Spotify sisselogimiselt
    if (q.code || (q.error && q.state)) {
      const back = (msg) => { res.setHeader('Location', '/?spotify=' + encodeURIComponent(msg)); return res.status(302).end(); };
      if (q.error) return back(String(q.error));
      const verifier = await kvCmd(['GET', 'spotify:pkce:' + q.state]);
      if (!verifier) return back('aegus');
      await kvCmd(['DEL', 'spotify:pkce:' + q.state]);
      const cid = await getCid();
      const j = await tokenRequest({ grant_type: 'authorization_code', code: q.code, redirect_uri: REDIRECT, client_id: cid, code_verifier: verifier });
      await saveAuth({ refresh: j.refresh_token, access: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000, scope: j.scope || '' });
      mem.uid = null; mem.liked = {};
      return back('ok');
    }

    const a = q.sp;
    if (a === 'status') {
      const cid = await getCid(), auth = await getAuth();
      return send(200, { configured: !!cid, loggedIn: !!(auth && auth.refresh), streaming: !!(auth && /\bstreaming\b/.test(auth.scope || '')), redirect: REDIRECT, kv: !!kv() });
    }
    if (a === 'setup') {
      const cid = String(q.cid || '').trim();
      if (!/^[0-9a-f]{32}$/i.test(cid)) return send(400, { error: 'Client ID peab olema 32 märki (0-9, a-f)' });
      const auth = await getAuth();
      if (auth && auth.refresh && !q.force) return send(409, { error: 'Juba ühendatud' });
      await kvCmd(['SET', 'spotify:cid', cid]); mem.cid = cid;
      return send(200, { ok: true });
    }
    if (a === 'login') {
      const cid = await getCid();
      if (!cid) return send(400, { error: 'Client ID puudub' });
      const verifier = b64url(crypto.randomBytes(48));
      const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
      const st = 'sp_' + b64url(crypto.randomBytes(12));
      await kvCmd(['SET', 'spotify:pkce:' + st, verifier, 'EX', 600]);
      const u = new URL('https://accounts.spotify.com/authorize');
      Object.entries({ client_id: cid, response_type: 'code', redirect_uri: REDIRECT, code_challenge_method: 'S256', code_challenge: challenge, scope: SCOPES, state: st })
        .forEach(([k, v]) => u.searchParams.set(k, v));
      res.setHeader('Location', u.toString());
      return res.status(302).end();
    }
    if (a === 'logout') { await kvCmd(['DEL', 'spotify:auth']); mem.auth = null; return send(200, { ok: true }); }

    const auth = await getAuth();
    if (!auth || !auth.refresh) return send(200, { loggedIn: false, configured: !!(await getCid()) });

    if (a === 'state') return send(200, await state(!!q.dev));
    // Arvuti brauseris mängimiseks (Spotify Web Playback SDK) on vaja lühiajalist tokenit
    if (a === 'token') { const t = await accessToken(); const au = await getAuth(); return send(200, { token: t, exp: au && au.exp }); }
    if (a === 'devices') return send(200, { devices: await devices() });
    // Lugude nimekiri: meeldivad lood või esitusloend (50 kaupa) + järjekord
    if (a === 'tracks') {
      const ctx = String(q.ctx || ''), off = Math.max(0, Number(q.off) || 0);
      const map = t => t && t.uri ? { uri: t.uri, name: t.name, artists: (t.artists || []).map(x => x.name).join(', '), image: img(t.album && t.album.images, 64), duration: t.duration_ms || 0 } : null;
      let j, items = [];
      if (!ctx || /:collection$/.test(ctx)) {
        j = await sp('GET', `/me/tracks?limit=50&offset=${off}`);
        items = (j && j.items || []).map(x => map(x.track || x.item));
      } else {
        const id = (ctx.match(/^spotify:playlist:([A-Za-z0-9]+)$/) || [])[1];
        if (!id) return send(400, { error: 'ctx' });
        try { j = await sp('GET', `/playlists/${id}/items?limit=50&offset=${off}`); }
        catch (e) { j = await sp('GET', `/playlists/${id}/tracks?limit=50&offset=${off}`); }
        items = (j && j.items || []).map(x => map(x.item || x.track));
      }
      let queue = [];
      if (!off) { try { const qj = await sp('GET', '/me/player/queue'); queue = (qj && qj.queue || []).slice(0, 5).map(map).filter(Boolean); } catch {} }
      return send(200, { items: items.filter(Boolean), total: j && j.total || 0, offset: off, queue });
    }
    if (a === 'playlists') {
      const j = await sp('GET', '/me/playlists?limit=30');
      return send(200, { playlists: (j && j.items || []).filter(Boolean).map(p => ({ name: p.name, uri: p.uri, image: img(p.images, 120), count: (p.items || p.tracks || {}).total })) });
    }

    // Juhtimine
    let dev = q.dev ? String(q.dev) : '';
    const needDevice = ['play', 'liked', 'ctx', 'playat', 'lugu'].includes(a);
    if (needDevice && !dev) {
      const st = await sp('GET', '/me/player').catch(() => null);
      if (!st || !st.device) {
        const d = pickDevice(await devices());
        if (!d) return send(409, { error: 'no_device' });
        dev = d.id;
      }
    }
    const dq = dev ? `device_id=${encodeURIComponent(dev)}` : '';
    switch (a) {
      case 'play': await sp('PUT', `/me/player/play${dq ? '?' + dq : ''}`); break;
      case 'pause': await sp('PUT', '/me/player/pause'); break;
      case 'next': await sp('POST', '/me/player/next'); break;
      case 'prev': await sp('POST', '/me/player/previous'); break;
      case 'vol': await sp('PUT', `/me/player/volume?volume_percent=${Math.max(0, Math.min(100, Number(q.v) || 0))}`); break;
      case 'shuffle': await sp('PUT', `/me/player/shuffle?state=${q.on === '1'}`); break;
      case 'seek': await sp('PUT', `/me/player/seek?position_ms=${Math.max(0, Number(q.ms) || 0)}`); break;
      case 'transfer': await sp('PUT', '/me/player', { device_ids: [dev], play: true }); break;
      case 'like':
      case 'unlike': {
        const uri = String(q.uri || '');
        if (!/^spotify:(track|episode):[A-Za-z0-9]+$/.test(uri)) return send(400, { error: 'uri' });
        await sp(a === 'like' ? 'PUT' : 'DELETE', `/me/library?uris=${encodeURIComponent(uri)}`);
        mem.liked = { [uri]: a === 'like' };
        break;
      }
      case 'liked': await playLiked(dev); break;
      case 'playat': {   // mängi kindel lugu nimekirjast (sama esitusloendi sees)
        const uri = String(q.uri || ''), ctx = String(q.ctx || '');
        if (!/^spotify:track:[A-Za-z0-9]+$/.test(uri)) return send(400, { error: 'uri' });
        const path = `/me/player/play${dq ? '?' + dq : ''}`;
        let ctxUri = ctx;
        if (!ctx || /:collection$/.test(ctx)) {
          if (!mem.uid) { const me = await sp('GET', '/me'); mem.uid = me && me.id; }
          ctxUri = `spotify:user:${mem.uid}:collection`;
        }
        try { await sp('PUT', path, { context_uri: ctxUri, offset: { uri } }); }
        catch (e) { await sp('PUT', path, { uris: [uri] }); }
        break;
      }
      case 'lugu': {   // üks kindel lugu (sünnipäeva lemmiklugu)
        const uri = String(q.uri || '');
        if (!/^spotify:track:[A-Za-z0-9]+$/.test(uri)) return send(400, { error: 'uri' });
        await sp('PUT', `/me/player/play${dq ? '?' + dq : ''}`, { uris: [uri] });
        break;
      }
      case 'ctx': {
        const uri = String(q.uri || '');
        if (!/^spotify:(playlist|album|artist|show):[A-Za-z0-9]+$/.test(uri)) return send(400, { error: 'uri' });
        await sp('PUT', `/me/player/play${dq ? '?' + dq : ''}`, { context_uri: uri });
        await sequential(dev);
        break;
      }
      default: return send(400, { error: 'tundmatu käsk' });
    }
    return send(200, { ok: true });
  } catch (e) {
    return send(e.status === 401 ? 200 : 502, { error: String(e.message || e), reason: e.reason || '', loggedIn: e.message !== 'not_logged_in' });
  }
}
