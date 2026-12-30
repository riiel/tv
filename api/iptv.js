// Üks IPTV funktsioon (Verceli tasuta paketis on lubatud kuni 12 funktsiooni):
// /api/iptv?f=playlist | stream | epg | logos | archive | vod | jupiter | movies | delfi | health | yt | series | img | eps | duo | sync | raku | xpick | synna
import playlist from './_iptv-playlist.js';
import stream from './_iptv-stream.js';
import epg from './_iptv-epg.js';
import logos from './_iptv-logos.js';
import archive from './_iptv-archive.js';
import vod from './_iptv-vod.js';
import jupiter from './_iptv-jupiter.js';
import movies from './_iptv-movies.js';
import delfi from './_iptv-delfi.js';
import health from './_iptv-health.js';
import yt from './_iptv-yt.js';
import series from './_iptv-series.js';
import img from './_iptv-img.js';
import eps from './_iptv-eps.js';
import duo from './_iptv-duo.js';
import sync from './_iptv-sync.js';
import raku from './_iptv-raku.js';
import xpick from './_iptv-xpick.js';
import synna from './_iptv-synna.js';

const H = { playlist, stream, epg, logos, archive, vod, jupiter, movies, delfi, health, yt, series, img, eps, duo, sync, raku, xpick, synna };

export default function handler(req, res) {
  const h = H[req.query.f];
  if (!h) return res.status(404).json({ error: 'f' });
  return h(req, res);
}
