// Üks IPTV funktsioon (Verceli tasuta paketis on lubatud kuni 12 funktsiooni):
// /api/iptv?f=playlist | stream | epg | logos
import playlist from './_iptv-playlist.js';
import stream from './_iptv-stream.js';
import epg from './_iptv-epg.js';
import logos from './_iptv-logos.js';

const H = { playlist, stream, epg, logos };

export default function handler(req, res) {
  const h = H[req.query.f];
  if (!h) return res.status(404).json({ error: 'f' });
  return h(req, res);
}
