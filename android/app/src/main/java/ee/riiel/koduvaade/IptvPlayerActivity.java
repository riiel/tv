package ee.riiel.koduvaade;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Dialog;
import android.app.PictureInPictureParams;
import android.app.UiModeManager;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.os.Build;
import android.util.Rational;
import android.content.SharedPreferences;
import android.widget.Toast;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.LruCache;
import android.view.GestureDetector;
import android.view.KeyEvent;
import android.view.LayoutInflater;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.AbsListView;
import android.widget.BaseAdapter;
import android.widget.ImageView;
import android.widget.ListView;
import android.widget.TextView;

import androidx.annotation.OptIn;
import androidx.media3.common.C;
import androidx.media3.common.Format;
import androidx.media3.common.MediaItem;
import androidx.media3.common.TrackSelectionOverride;
import androidx.media3.common.TrackSelectionParameters;
import androidx.media3.common.Tracks;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.ui.PlayerView;
import androidx.media3.exoplayer.DefaultLoadControl;
import androidx.media3.ui.TrackSelectionDialogBuilder;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.Set;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * IPTV pleier: /iptv/ leht annab kanalite nimekirja (KoduvaadeApp.playIptv2) ja see mängib
 * kanali täisekraanil ExoPlayeriga (HLS ja MPEG-TS otse).
 * Pult: ▲▼ kanal, OK nupuriba (◀ ▶ valib nupu), ▶ kanalite nimekiri paremal, Tagasi sulgeb.
 */
@OptIn(markerClass = UnstableApi.class)
public class IptvPlayerActivity extends Activity {

    /** Üks saade: algus, lõpp (ms), pealkiri, kirjeldus. */
    static final class Prog {
        final long s, e; final String t, d;
        Prog(long s, long e, String t, String d) { this.s = s; this.e = e; this.t = t; this.d = d; }
    }

    /** Üks kanal. */
    static final class Ch {
        final String name, logo, group, url; final int num; boolean fav;
        final List<Prog> progs = new ArrayList<>();
        Ch(String name, String logo, String group, String url, int num, boolean fav) {
            this.name = name; this.logo = logo; this.group = group; this.url = url; this.num = num; this.fav = fav;
        }
        Prog now(long t) { for (Prog p : progs) if (p.s <= t && t < p.e) return p; return null; }
        Prog next(long t) { for (Prog p : progs) if (p.s > t) return p; return null; }
    }

    /** Andmed antakse otse edasi (Intenti jaoks võib nimekiri liiga suur olla). */
    static List<Ch> pending = new ArrayList<>();
    static String pendingGroup = "";
    static boolean pendingVod = false;
    static long pendingPos = 0;
    static String pendingKey = "";

    /** Meeldetuletused lehelt: {kanali id, url, algus (ms), pealkiri, kanali nimi} */
    static final List<String[]> REMS = new ArrayList<>();
    static final Set<String> FIRED = new HashSet<>();
    static void setReminders(String json) {
        try {
            JSONArray a = new JSONArray(json);
            synchronized (REMS) {
                REMS.clear();
                for (int i = 0; i < a.length(); i++) {
                    JSONArray r = a.getJSONArray(i);
                    REMS.add(new String[]{ r.optString(0), r.optString(1), String.valueOf(r.optLong(2)), r.optString(3), r.optString(4) });
                }
            }
        } catch (Exception ignored) {}
    }

    /** Loeb lehelt tulnud JSON-i: {"g": grupp, "i": index, "ch": [[nimi, logo, grupp, url, nr, lemmik, [[algus, lõpp, pealkiri, kirjeldus], ...]], ...]} */
    static int load(String json) throws Exception {
        JSONObject o = new JSONObject(json);
        JSONArray arr = o.getJSONArray("ch");
        List<Ch> list = new ArrayList<>();
        for (int i = 0; i < arr.length(); i++) {
            JSONArray a = arr.getJSONArray(i);
            Ch c = new Ch(a.optString(0), a.optString(1), a.optString(2), a.optString(3), a.optInt(4, i + 1), a.optInt(5, 0) == 1);
            JSONArray ps = a.optJSONArray(6);
            if (ps != null) for (int j = 0; j < ps.length(); j++) {
                JSONArray p = ps.optJSONArray(j);
                if (p != null) c.progs.add(new Prog(p.optLong(0), p.optLong(1), p.optString(2, ""), p.optString(3, "")));
            }
            list.add(c);
        }
        pending = list;
        pendingGroup = o.optString("g", "");
        pendingVod = o.optInt("vod", 0) == 1;
        pendingPos = o.optLong("pos", 0);
        pendingKey = o.optString("k", "");
        return o.optInt("i", 0);
    }

    static final String UA = "VLC/3.0.20 LibVLC/3.0.20";
    static final String ALL = "Kõik kanalid", FAVS = "Lemmikud";

    private static final Pattern TS = Pattern.compile("\\.ts(\\?|$)", Pattern.CASE_INSENSITIVE);
    private static final Pattern M3U8 = Pattern.compile("m3u8", Pattern.CASE_INSENSITIVE);
    private static final Pattern NUM_END = Pattern.compile("/\\d+$");
    // Rakuten TV tasuta kanal: "raku:<kanal>:<vanusekategooria>" – video aadress küsitakse siit seadmest (Eesti aadress)
    private static final Pattern RAKU = Pattern.compile("^raku:([A-Za-z0-9_.-]+):(\\d+)$");
    private int rakuSeq = 0;
    private static final LruCache<String, Bitmap> LOGOS = new LruCache<String, Bitmap>(8 * 1024 * 1024) {
        @Override protected int sizeOf(String k, Bitmap v) { return v.getByteCount(); }
    };
    private static final SimpleDateFormat HM = new SimpleDateFormat("HH:mm", Locale.getDefault());

    private List<Ch> all;               // kõik kanalid
    private List<Ch> list;              // praegune grupp (selle järgi vahetub kanal ▲▼)
    private final List<String> groups = new ArrayList<>();
    private String group = ALL;
    private Ch current;
    private boolean triedHls, muted, vod;
    private ExoPlayer player;
    private PlayerView playerView;
    private View osd, ovl;
    private TextView error;
    private ListView ovlList;
    private final List<TextView> btns = new ArrayList<>();
    private int btnIdx = 1;
    private boolean compact;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final Runnable hideOsd = () -> { osd.setVisibility(View.GONE); markBtns(); };
    private final Runnable hideOvl = this::closeOvl;
    private final Map<String, Boolean> favChanges = new LinkedHashMap<>();
    private GestureDetector gestures;
    private final OvlAdapter ovlAdapter = new OvlAdapter();
    private long startPos;
    private int vodRetry;
    private String vodKey = "", remUrl, remPlay;
    private final List<String> firedNow = new ArrayList<>();
    private TextView remView;
    private final Runnable hideRem = () -> { if (remView != null) remView.setVisibility(View.GONE); remUrl = null; };
    private final Runnable remTick = new Runnable() {
        @Override public void run() { checkRem(); ui.postDelayed(this, 15000); }
    };

    static IptvPlayerActivity cur;

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (pending == null || pending.isEmpty()) return;
        sendResult();                       // eelmise vaatamise info lehele
        resultSent = false; favChanges.clear(); firedNow.clear(); remPlay = null;
        all = pending;
        vod = pendingVod;
        startPos = vod ? pendingPos : 0;
        vodKey = vod ? pendingKey : "";
        current = all.get(Math.max(0, Math.min(all.size() - 1, intent.getIntExtra("index", 0))));
        buildGroups();
        setGroup(groups.contains(pendingGroup) && inGroup(current, pendingGroup) ? pendingGroup : ALL);
        if (player != null) play(current, null);
        updateBtns();
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (cur != null && cur != this) cur.finish();
        cur = this;
        all = pending;
        vod = pendingVod;
        startPos = vod ? pendingPos : 0;
        vodKey = vod ? pendingKey : "";
        if (all == null || all.isEmpty()) { finish(); return; }
        int start = Math.max(0, Math.min(all.size() - 1, getIntent().getIntExtra("index", 0)));
        current = all.get(start);
        if (saved != null) {
            String u = saved.getString("url");
            for (Ch c : all) if (c.url.equals(u)) current = c;
        }
        buildGroups();
        setGroup(groups.contains(pendingGroup) && inGroup(current, pendingGroup) ? pendingGroup : ALL);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setContentView(R.layout.iptv_player);
        hideSystemUi();
        playerView = findViewById(R.id.iptv_player);
        playerView.setUseController(false);
        playerView.setShowBuffering(PlayerView.SHOW_BUFFERING_ALWAYS);
        osd = findViewById(R.id.iptv_osd);
        ovl = findViewById(R.id.iptv_ovl);
        error = findViewById(R.id.iptv_error);
        remView = findViewById(R.id.iptv_rem);
        remView.setOnClickListener(v -> acceptRem());
        ovlList = findViewById(R.id.iptv_ovl_list);
        ovlList.setAdapter(ovlAdapter);
        ovlList.setOnItemClickListener((p, v, pos, id) -> {
            Ch c = list.get(pos);
            closeOvl();
            if (c != current) play(c, null); else showOsd();
        });
        ovlList.setOnScrollListener(new AbsListView.OnScrollListener() {
            @Override public void onScrollStateChanged(AbsListView v, int s) { touchOvl(); }
            @Override public void onScroll(AbsListView v, int a, int b, int c) { }
        });
        findViewById(R.id.iptv_ovl_prev).setOnClickListener(v -> switchGroup(-1));
        findViewById(R.id.iptv_ovl_next).setOnClickListener(v -> switchGroup(1));

        int[] ids = { R.id.iptv_b_prev, R.id.iptv_b_play, R.id.iptv_b_next, R.id.iptv_b_mute, R.id.iptv_b_tracks, R.id.iptv_b_pip, R.id.iptv_b_fav, R.id.iptv_b_list };
        // Telefonis (kitsas ekraan): lühemad nupud, et kõik mahuks ritta
        compact = getResources().getConfiguration().screenWidthDp < 1000 && !isTv();
        for (int id : ids) {
            TextView b = findViewById(id);
            if (compact) {
                int pad = Math.round(10 * getResources().getDisplayMetrics().density);
                b.setPadding(pad, 0, pad, 0);
                ViewGroup.MarginLayoutParams lp = (ViewGroup.MarginLayoutParams) b.getLayoutParams();
                lp.rightMargin = Math.round(6 * getResources().getDisplayMetrics().density);
                b.setLayoutParams(lp);
                if (id == R.id.iptv_b_tracks) b.setText("⚙  Valikud");
                if (id == R.id.iptv_b_pip) b.setText("⧉  Väiksemaks");
                if (id == R.id.iptv_b_list) b.setText("☰  Kanalid");
            }
            if (id == R.id.iptv_b_pip && !canPip()) { b.setVisibility(View.GONE); continue; }
            btns.add(b);
            b.setOnClickListener(v -> { btnIdx = btns.indexOf(b); act(btnIdx); });
        }

        gestures = new GestureDetector(this, new GestureDetector.SimpleOnGestureListener() {
            @Override public boolean onDown(MotionEvent e) { return true; }
            @Override public boolean onSingleTapConfirmed(MotionEvent e) {
                // Nupule / nimekirjale vajutus käib nende enda kaudu
                if (inside(osd, e) || inside(ovl, e) || inside(remView, e)) return false;
                if (ovl.getVisibility() == View.VISIBLE) closeOvl();
                else if (osd.getVisibility() == View.VISIBLE) { osd.setVisibility(View.GONE); markBtns(); }
                else showOsd();
                return true;
            }
            @Override public boolean onFling(MotionEvent e1, MotionEvent e2, float vx, float vy) {
                if (e1 == null || inside(ovl, e1) || inside(osd, e1)) return false;   // nimekirja kerimine ei vaheta kanalit
                if (Math.abs(vy) > Math.abs(vx) && Math.abs(vy) > 800) { zap(vy < 0 ? 1 : -1); return true; }
                if (Math.abs(vx) > 800 && vx < 0) { openOvl(); return true; }
                return false;
            }
        });
    }

    private static boolean inside(View v, MotionEvent e) {
        if (v == null || v.getVisibility() != View.VISIBLE) return false;
        int[] p = new int[2];
        v.getLocationOnScreen(p);
        float x = e.getRawX(), y = e.getRawY();
        return x >= p[0] && x < p[0] + v.getWidth() && y >= p[1] && y < p[1] + v.getHeight();
    }

    /** Puudutused (telefonis): PlayerView neelab need ise, seega loeme žeste enne teisi vaateid. */
    @Override
    public boolean dispatchTouchEvent(MotionEvent ev) {
        if (gestures != null) gestures.onTouchEvent(ev);
        return super.dispatchTouchEvent(ev);
    }

    // ---------- Grupid ----------
    private void buildGroups() {
        groups.clear();
        boolean anyFav = false;
        for (Ch c : all) if (c.fav) anyFav = true;
        if (anyFav) groups.add(FAVS);
        groups.add(ALL);
        for (Ch c : all) if (!groups.contains(c.group)) groups.add(c.group);
    }
    private boolean inGroup(Ch c, String g) {
        return ALL.equals(g) || (FAVS.equals(g) ? c.fav : g.equals(c.group));
    }
    private void setGroup(String g) {
        group = g;
        List<Ch> l = new ArrayList<>();
        for (Ch c : all) if (inGroup(c, g)) l.add(c);
        if (l.isEmpty()) { group = ALL; l = new ArrayList<>(all); }
        list = l;
    }
    private void switchGroup(int d) {
        buildGroups();
        int i = groups.indexOf(group);
        i = ((i < 0 ? 0 : i) + d + groups.size()) % groups.size();
        setGroup(groups.get(i));
        refreshOvl(true);
        touchOvl();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (current != null) out.putString("url", current.url);
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (all == null || all.isEmpty()) return;
        DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
                .setUserAgent(UA)
                .setAllowCrossProtocolRedirects(true)
                .setConnectTimeoutMs(15000)
                .setReadTimeoutMs(20000);
        // Kehv internet: salvestusel kogub rohkem ette (kuni 2 min) ja pärast kinnijäämist ootab 15 s puhvrit enne jätkamist,
        // et ei jääks iga natukese aja tagant seisma. Otse-kanalil väiksem, et ei jääks liiga palju taha.
        DefaultLoadControl load = vod
                ? new DefaultLoadControl.Builder().setBufferDurationsMs(30000, 120000, 2500, 15000).build()
                : new DefaultLoadControl.Builder().setBufferDurationsMs(15000, 50000, 2500, 8000).build();
        player = new ExoPlayer.Builder(this)
                .setMediaSourceFactory(new DefaultMediaSourceFactory(this).setDataSourceFactory(http))
                .setLoadControl(load)
                .build();
        player.setVolume(muted ? 0f : 1f);
        playerView.setPlayer(player);
        player.addListener(new Player.Listener() {
            @Override public void onPlayerError(PlaybackException e) { handleError(e); }
            @Override public void onPlaybackStateChanged(int state) {
                if (state == Player.STATE_READY) { error.setVisibility(View.GONE); vodRetry = 0; }
            }
            @Override public void onIsPlayingChanged(boolean playing) { updateBtns(); if (!playing) reportPos(); }
        });
        play(current, null);
        ui.postDelayed(remTick, 3000);
        if (vod) ui.postDelayed(posTick, 60000);
    }

    /** Salvestuse koht lehele ka vaatamise ajal (paus, iga minut, teler magama), et teises seadmes saaks jätkata. */
    private void reportPos() {
        if (!vod || vodKey.isEmpty() || player == null) return;
        long pos = player.getCurrentPosition(), dur = player.getDuration();
        if (pos <= 0 || dur <= 0) return;
        try {
            JSONObject v = new JSONObject();
            v.put("k", vodKey); v.put("pos", pos); v.put("dur", dur);
            JSONObject r = new JSONObject();
            r.put("p", 1); r.put("vpos", v);
            MainActivity.fromPlayer(r.toString());
        } catch (Exception ignored) {}
    }
    private final Runnable posTick = new Runnable() {
        @Override public void run() {
            if (player != null && player.isPlaying()) reportPos();
            ui.postDelayed(this, 60000);
        }
    };

    @Override
    protected void onStop() {
        super.onStop();
        if (player != null) {
            lastPos = player.getCurrentPosition(); lastDur = player.getDuration();
            reportPos();
            // Teler läks magama: ärgates jätka samast kohast (mitte algusest)
            if (vod && lastPos > 0) startPos = lastPos;
        }
        ui.removeCallbacksAndMessages(null);
        if (player != null) { player.release(); player = null; }
    }

    private boolean resultSent;
    private long lastPos = -1, lastDur = -1;
    @Override
    public void finish() {
        sendResult();
        super.finish();
    }
    @Override
    protected void onDestroy() {
        sendResult();   // väike aken suleti ristiga (finish() ei käivitu)
        if (cur == this) cur = null;
        super.onDestroy();
    }
    /** Anna lehele teada viimane kanal, muudetud lemmikud, salvestuse koht jms. */
    private void sendResult() {
        if (resultSent) return;
        resultSent = true;
        try {
            JSONObject r = new JSONObject();
            if (current != null) r.put("last", current.url);
            JSONObject f = new JSONObject();
            for (Map.Entry<String, Boolean> e : favChanges.entrySet()) f.put(e.getKey(), e.getValue());
            r.put("fav", f);
            long pos = player != null ? player.getCurrentPosition() : lastPos, dur = player != null ? player.getDuration() : lastDur;
            if (vod && !vodKey.isEmpty() && pos >= 0) {
                JSONObject v = new JSONObject();
                v.put("k", vodKey); v.put("pos", pos); v.put("dur", dur);
                r.put("vpos", v);
            }
            if (!firedNow.isEmpty()) r.put("remFired", new JSONArray(firedNow));
            if (remPlay != null) r.put("play", remPlay);
            MainActivity.fromPlayer(r.toString());
        } catch (Exception ignored) {}
    }

    // ---------- Mängimine ----------
    private void play(Ch c, String overrideUrl) {
        if (player == null || c == null) return;
        current = c;
        if (overrideUrl == null) triedHls = false;
        String url = overrideUrl != null ? overrideUrl : c.url;
        // Veebimängija leht (nt ESTLAT): pleier seda mängida ei saa → tagasi lehele, leht näitab selle ise
        if (url.startsWith("web:")) { remPlay = c.url; finish(); return; }
        Matcher rk = RAKU.matcher(url);
        if (rk.matches()) { rakuOpen(c, rk.group(1), rk.group(2)); return; }
        MediaItem.Builder b = new MediaItem.Builder().setUri(url);
        if (c.url.startsWith("raku:")) b.setMimeType(MimeTypes.APPLICATION_M3U8);
        if (!vod) b.setLiveConfiguration(new MediaItem.LiveConfiguration.Builder().setTargetOffsetMs(8000).build());
        if (M3U8.matcher(url).find()) b.setMimeType(MimeTypes.APPLICATION_M3U8);
        error.setVisibility(View.GONE);
        try { player.setTrackSelectionParameters(trackParams()); } catch (Exception ignored) {}
        player.setMediaItem(b.build());
        player.prepare();
        if (vod && startPos > 0) {
            player.seekTo(startPos);
            Toast.makeText(this, "Jätkan kohast " + tfmt(startPos) + "  (◀ kerib tagasi)", Toast.LENGTH_LONG).show();
            startPos = 0;
        }
        player.setPlayWhenReady(true);
        showOsd();
    }

    /** Rakuteni kanali video aadress (POST gizmo.rakuten.tv) taustalõimes, siis mängi. */
    private void rakuOpen(Ch c, String id, String cls) {
        final int seq = ++rakuSeq;
        error.setVisibility(View.GONE);
        showOsd();
        new Thread(() -> {
            String got = null, err = null;
            try {
                URL u = new URL("https://gizmo.rakuten.tv/v3/avod/streamings?classification_id=" + cls
                    + "&device_identifier=web&device_stream_audio_quality=2.0&device_stream_hdr_type=NONE"
                    + "&device_stream_video_quality=FHD&disable_dash_legacy_packages=false&locale=en&market_code=ee");
                HttpURLConnection h = (HttpURLConnection) u.openConnection();
                h.setConnectTimeout(10000); h.setReadTimeout(12000);
                h.setRequestMethod("POST"); h.setDoOutput(true);
                h.setRequestProperty("Content-Type", "application/json");
                h.setRequestProperty("Accept", "application/json");
                h.setRequestProperty("Origin", "https://www.rakuten.tv");
                h.setRequestProperty("Referer", "https://www.rakuten.tv/");
                h.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36");
                JSONObject body = new JSONObject();
                body.put("audio_language", "ENG"); body.put("audio_quality", "2.0"); body.put("classification_id", cls);
                body.put("content_id", id); body.put("content_type", "live_channels"); body.put("device_serial", "not implemented");
                body.put("player", "web:HLS-NONE:NONE"); body.put("strict_video_quality", false);
                body.put("subtitle_language", "MIS"); body.put("video_type", "stream");
                h.getOutputStream().write(body.toString().getBytes("UTF-8"));
                int code = h.getResponseCode();
                InputStream is = code < 400 ? h.getInputStream() : h.getErrorStream();
                java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                byte[] buf = new byte[8192]; int n;
                if (is != null) while ((n = is.read(buf)) > 0) bo.write(buf, 0, n);
                String txt = bo.toString("UTF-8");
                if (code >= 400) err = "Rakuten " + code + " " + txt.substring(0, Math.min(160, txt.length()));
                else {
                    JSONObject f = new JSONObject(txt).getJSONObject("data").getJSONArray("stream_infos").getJSONObject(0);
                    if (f.optString("license_url", "").length() > 0 && !"null".equals(f.optString("license_url"))) err = "DRM-iga, meie pleier ei mängi";
                    else got = f.getString("url");
                }
            } catch (Exception ex) { err = "Rakuten: " + ex.getClass().getSimpleName() + " " + ex.getMessage(); }
            final String fu = got, fe = err;
            ui.post(() -> {
                if (seq != rakuSeq || player == null || current != c) return;
                if (fu != null) play(c, fu);
                else { error.setText("Rakuteni kanal ei avanenud.\n" + fe); error.setVisibility(View.VISIBLE); showOsd(); }
            });
        }).start();
    }

    private void handleError(PlaybackException e) {
        if (player == null) return;
        if (e.errorCode == PlaybackException.ERROR_CODE_BEHIND_LIVE_WINDOW) {
            player.seekToDefaultPosition(); player.prepare(); return;
        }
        // Salvestus + internet katkes: proovi 3 korda uuesti samast kohast (mitte algusest)
        if (vod && vodRetry < 3 && e.errorCode >= 2000 && e.errorCode < 3000) {
            vodRetry++;
            long at = player.getCurrentPosition();
            if (at > startPos) startPos = at;
            error.setText("Internet katkes – proovin uuesti (" + vodRetry + "/3)…");
            error.setVisibility(View.VISIBLE);
            final Ch c0 = current;
            ui.postDelayed(() -> { if (player != null && current == c0) play(c0, null); }, 3000);
            return;
        }
        // Xtream .ts ei käivitu → proovi sama kanalit HLS-ina
        if (!triedHls) {
            String hls = null;
            Matcher m = TS.matcher(current.url);
            if (m.find()) hls = m.replaceFirst(".m3u8$1");
            else if (NUM_END.matcher(current.url).find()) hls = current.url + ".m3u8";
            if (hls != null) { triedHls = true; play(current, hls); return; }
        }
        error.setText("Kanal ei mängi praegu.\n" + e.getErrorCodeName());
        error.setVisibility(View.VISIBLE);
        showOsd();
    }

    private void zap(int d) {
        if (vod) { seekBy(d * 30); return; }
        if (list.isEmpty()) return;
        int i = list.indexOf(current);
        if (i < 0) i = 0; else i = ((i + d) % list.size() + list.size()) % list.size();
        play(list.get(i), null);
    }

    // ---------- Salvestuse kerimine ----------
    private void seekBy(int sec) {
        if (player == null) return;
        long dur = player.getDuration();
        long pos = Math.max(0, player.getCurrentPosition() + sec * 1000L);
        if (dur > 0) pos = Math.min(dur - 1000, pos);
        player.seekTo(pos);
        showOsd();
    }
    private static String tfmt(long ms) {
        long x = Math.max(0, ms / 1000), h = x / 3600, m = (x / 60) % 60, s = x % 60;
        return h > 0 ? String.format(Locale.US, "%d:%02d:%02d", h, m, s) : String.format(Locale.US, "%d:%02d", m, s);
    }
    private final Runnable tickOsd = new Runnable() {
        @Override public void run() {
            if (vod && osd != null && osd.getVisibility() == View.VISIBLE && player != null) {
                long d = player.getDuration();
                ((TextView) findViewById(R.id.iptv_sub)).setText("Salvestus  ·  " + tfmt(player.getCurrentPosition()) + (d > 0 ? " / " + tfmt(d) : ""));
                ui.postDelayed(this, 1000);
            }
        }
    };

    // ---------- Inforiba ja nupud ----------
    private void showOsd() {
        if (current == null) return;
        Ch c = current;
        long t = System.currentTimeMillis();
        ((TextView) findViewById(R.id.iptv_name)).setText(c.name);
        ((TextView) findViewById(R.id.iptv_sub)).setText(vod ? c.group : "Nr " + c.num + "  ·  " + c.group);
        Prog now = vod && !c.progs.isEmpty() ? c.progs.get(0) : c.now(t), next = vod ? null : c.next(t);
        setText(R.id.iptv_now, now == null ? "" : HM.format(new Date(now.s)) + "  " + now.t);
        setText(R.id.iptv_desc, now == null ? "" : now.d);
        setText(R.id.iptv_next, next == null ? "" : "Järgmisena " + HM.format(new Date(next.s)) + "  " + next.t);
        TextView ini = findViewById(R.id.iptv_initials);
        ini.setText(initials(c.name));
        loadLogo(c.logo, findViewById(R.id.iptv_logo), ini);
        updateBtns();
        osd.setVisibility(View.VISIBLE);
        markBtns();
        ui.removeCallbacks(hideOsd);
        ui.postDelayed(hideOsd, 5000);
        if (vod) { ui.removeCallbacks(tickOsd); ui.post(tickOsd); }
    }
    private void setText(int id, String s) {
        TextView v = findViewById(id);
        v.setText(s);
        v.setVisibility(s == null || s.isEmpty() ? View.GONE : View.VISIBLE);
    }
    private void updateBtns() {
        if (btns.isEmpty()) return;
        boolean playing = player != null && player.getPlayWhenReady();
        boolean c = compact;
        btns.get(1).setText(playing ? (c ? "❚❚" : "❚❚  Paus") : (c ? "▶" : "▶  Mängi"));
        btns.get(0).setText(vod ? "−30 s" : "▲");
        btns.get(2).setText(vod ? "+30 s" : "▼");
        btns.get(3).setText(muted ? (c ? "🔇" : "Heli: väljas") : (c ? "🔊" : "Heli: sees"));
        boolean fav = current != null && current.fav;
        ((TextView) findViewById(R.id.iptv_b_fav)).setText(fav ? (c ? "★" : "★  Lemmik") : (c ? "☆" : "☆  Lisa lemmikuks"));
    }
    private void markBtns() {
        boolean vis = osd.getVisibility() == View.VISIBLE;
        for (int i = 0; i < btns.size(); i++) btns.get(i).setSelected(vis && i == btnIdx);
    }
    private void act(int i) {
        if (i < 0 || i >= btns.size()) return;
        int id = btns.get(i).getId();
        if (id == R.id.iptv_b_prev) { zap(-1); return; }
        else if (id == R.id.iptv_b_play) { if (player != null) player.setPlayWhenReady(!player.getPlayWhenReady()); }
        else if (id == R.id.iptv_b_next) { zap(1); return; }
        else if (id == R.id.iptv_b_mute) { muted = !muted; if (player != null) player.setVolume(muted ? 0f : 1f); }
        else if (id == R.id.iptv_b_tracks) { showTracks(); return; }
        else if (id == R.id.iptv_b_pip) { enterPip(true); return; }
        else if (id == R.id.iptv_b_fav) toggleFav();
        else if (id == R.id.iptv_b_list) { if (vod) finish(); else openOvl(); return; }
        showOsd();
    }

    // ---------- Väike aken (pilt-pildis): video mängib nurgas, menüü on all näha ----------
    private boolean canPip() {
        return Build.VERSION.SDK_INT >= 26 && getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE);
    }
    private boolean isTv() {
        UiModeManager m = (UiModeManager) getSystemService(UI_MODE_SERVICE);
        return m != null && m.getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION;
    }
    private void enterPip(boolean showMenu) {
        if (!canPip() || player == null) return;
        try {
            boolean ok = enterPictureInPictureMode(new PictureInPictureParams.Builder().setAspectRatio(new Rational(16, 9)).build());
            if (ok && showMenu) {
                // Too Koduvaate menüü pildi alla
                startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT));
            }
        } catch (Exception ignored) {}
    }
    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        // Telefonis: koju minnes jääb video väikese aknana mängima
        if (!isTv() && player != null && player.isPlaying() && !isFinishing()) enterPip(false);
    }
    @Override
    public void onPictureInPictureModeChanged(boolean inPip, Configuration cfg) {
        super.onPictureInPictureModeChanged(inPip, cfg);
        if (inPip) {
            ui.removeCallbacks(hideOsd);
            osd.setVisibility(View.GONE); ovl.setVisibility(View.GONE);
            if (remView != null) remView.setVisibility(View.GONE);
            markBtns();
        } else hideSystemUi();
    }

    // ---------- Heli, subtiitrid, kvaliteet ----------
    private SharedPreferences prefs() { return getSharedPreferences("iptv", MODE_PRIVATE); }
    private TrackSelectionParameters trackParams() {
        SharedPreferences sp = prefs();
        TrackSelectionParameters.Builder b = player.getTrackSelectionParameters().buildUpon().clearOverrides();
        String aud = sp.getString("aud", ""), sub = sp.getString("sub", "");
        b.setPreferredAudioLanguage(aud.isEmpty() ? null : aud);
        if ("off".equals(sub)) b.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true);
        else { b.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false); b.setPreferredTextLanguage(sub.isEmpty() ? null : sub); }
        // Vaikimisi alati parim kvaliteet (q = 0); madalam valik = parim kuni selle kõrguseni
        int q = sp.getInt("q", 0);
        if (q > 0) b.setMaxVideoSize(Integer.MAX_VALUE, q); else b.clearVideoSizeConstraints();
        b.setForceHighestSupportedBitrate(true);
        return b.build();
    }
    private static int trackCount(Tracks tr, int type) {
        int n = 0;
        for (Tracks.Group g : tr.getGroups()) if (g.getType() == type) n += g.length;
        return n;
    }
    private void showTracks() {
        if (player == null) return;
        Tracks tr = player.getCurrentTracks();
        final List<String> names = new ArrayList<>();
        final List<Integer> types = new ArrayList<>();
        if (trackCount(tr, C.TRACK_TYPE_VIDEO) > 1) { names.add("Kvaliteet"); types.add(C.TRACK_TYPE_VIDEO); }
        if (trackCount(tr, C.TRACK_TYPE_AUDIO) > 1) { names.add("Heli"); types.add(C.TRACK_TYPE_AUDIO); }
        if (trackCount(tr, C.TRACK_TYPE_TEXT) > 0) { names.add("Subtiitrid"); types.add(C.TRACK_TYPE_TEXT); }
        if (names.isEmpty()) {
            Toast.makeText(this, "Sellel kanalil pole valitavat heli, subtiitreid ega kvaliteeti.", Toast.LENGTH_LONG).show();
            return;
        }
        ui.removeCallbacks(hideOsd);
        osd.setVisibility(View.GONE); markBtns();
        if (names.size() == 1) { openTrackDialog(types.get(0), names.get(0)); return; }
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("Valikud")
                .setItems(names.toArray(new String[0]), (d, w) -> openTrackDialog(types.get(w), names.get(w)))
                .show();
    }
    private void openTrackDialog(int type, String title) {
        if (player == null) return;
        TrackSelectionDialogBuilder b = new TrackSelectionDialogBuilder(this, title, player, type);
        b.setShowDisableOption(type == C.TRACK_TYPE_TEXT);
        b.setAllowAdaptiveSelections(false);
        b.setTheme(android.R.style.Theme_DeviceDefault_Dialog_Alert);
        Dialog dlg = b.build();
        dlg.setOnDismissListener(x -> ui.postDelayed(this::saveTrackPrefs, 600));
        dlg.show();
    }
    /** Valik jääb meelde ka teistel kanalitel. */
    private void saveTrackPrefs() {
        if (player == null) return;
        TrackSelectionParameters p = player.getTrackSelectionParameters();
        boolean textOff = p.disabledTrackTypes.contains(C.TRACK_TYPE_TEXT);
        String aud = "", sub = textOff ? "off" : "";
        for (Tracks.Group g : player.getCurrentTracks().getGroups()) {
            for (int i = 0; i < g.length; i++) {
                if (!g.isTrackSelected(i)) continue;
                Format f = g.getTrackFormat(i);
                if (g.getType() == C.TRACK_TYPE_AUDIO && f.language != null) aud = f.language;
                if (g.getType() == C.TRACK_TYPE_TEXT && !textOff && f.language != null) sub = f.language;
            }
        }
        int q = 0;
        for (TrackSelectionOverride o : p.overrides.values()) {
            if (o.getType() == C.TRACK_TYPE_VIDEO && !o.trackIndices.isEmpty()) {
                q = o.mediaTrackGroup.getFormat(o.trackIndices.get(0)).height;
                // Kõrgeim valik = "parim" → 0, et ka paremaga videotel tuleks parim
                int max = 0;
                for (int k = 0; k < o.mediaTrackGroup.length; k++) max = Math.max(max, o.mediaTrackGroup.getFormat(k).height);
                if (q >= max) q = 0;
            }
        }
        prefs().edit().putString("aud", aud).putString("sub", sub).putInt("q", Math.max(0, q)).apply();
    }

    // ---------- Meeldetuletused ----------
    private void checkRem() {
        long now = System.currentTimeMillis();
        synchronized (REMS) {
            for (String[] r : REMS) {
                long s;
                try { s = Long.parseLong(r[2]); } catch (Exception e) { continue; }
                String key = r[0] + "@" + r[2];
                if (FIRED.contains(key) || s - now > 60000 || now > s + 10 * 60000) continue;
                FIRED.add(key); firedNow.add(key);
                if (!vod && current != null && r[1].equals(current.url)) continue;   // juba vaatab
                remUrl = r[1];
                remView.setText("🔔  " + (s > now ? "Algab " : "Algas ") + HM.format(new Date(s)) + "  ·  " + r[4]
                        + "\n" + r[3] + "\nOK vaata  ·  Tagasi sulge");
                remView.setVisibility(View.VISIBLE);
                ui.removeCallbacks(hideRem);
                ui.postDelayed(hideRem, 45000);
                return;
            }
        }
    }
    private void acceptRem() {
        String u = remUrl;
        hideRem.run();
        ui.removeCallbacks(hideRem);
        if (u == null) return;
        if (vod) { remPlay = u; finish(); return; }
        for (Ch c : all) if (c.url.equals(u)) {
            if (!inGroup(c, group)) setGroup(ALL);
            play(c, null);
            return;
        }
    }
    private void toggleFav() {
        if (current == null) return;
        current.fav = !current.fav;
        favChanges.put(current.url, current.fav);
    }

    // ---------- Kanalite nimekiri paremal ----------
    private void openOvl() {
        if (vod) return;
        ui.removeCallbacks(hideOsd);
        osd.setVisibility(View.GONE);
        markBtns();
        refreshOvl(true);
        ovl.setVisibility(View.VISIBLE);
        ovlList.requestFocus();
        touchOvl();
    }
    private void closeOvl() {
        ui.removeCallbacks(hideOvl);
        ovl.setVisibility(View.GONE);
    }
    private void touchOvl() {
        ui.removeCallbacks(hideOvl);
        ui.postDelayed(hideOvl, 20000);
    }
    private void refreshOvl(boolean select) {
        ((TextView) findViewById(R.id.iptv_ovl_group)).setText(group);
        ovlAdapter.notifyDataSetChanged();
        if (select) {
            int i = Math.max(0, list.indexOf(current));
            ovlList.setSelection(i);
        }
    }

    private class OvlAdapter extends BaseAdapter {
        @Override public int getCount() { return list == null ? 0 : list.size(); }
        @Override public Object getItem(int p) { return list.get(p); }
        @Override public long getItemId(int p) { return p; }
        @Override public View getView(int p, View v, ViewGroup parent) {
            if (v == null) v = LayoutInflater.from(IptvPlayerActivity.this).inflate(R.layout.iptv_row, parent, false);
            Ch c = list.get(p);
            ((TextView) v.findViewById(R.id.r_num)).setText(String.valueOf(c.num));
            TextView nm = v.findViewById(R.id.r_name);
            nm.setText(c.fav ? "★ " + c.name : c.name);
            nm.setTextColor(c == current ? 0xFF58A6FF : 0xFFE6EDF3);
            Prog now = c.now(System.currentTimeMillis());
            TextView ep = v.findViewById(R.id.r_epg);
            ep.setText(now == null ? "" : HM.format(new Date(now.s)) + "  " + now.t);
            ep.setVisibility(now == null ? View.GONE : View.VISIBLE);
            TextView ini = v.findViewById(R.id.r_initials);
            ini.setText(initials(c.name));
            loadLogo(c.logo, v.findViewById(R.id.r_logo), ini);
            return v;
        }
    }

    // ---------- Pult ----------
    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        // Meeldetuletus ekraanil: OK lülitab kanalile, Tagasi sulgeb
        if (remView != null && remView.getVisibility() == View.VISIBLE) {
            int k = event.getKeyCode();
            if (k == KeyEvent.KEYCODE_DPAD_CENTER || k == KeyEvent.KEYCODE_ENTER || k == KeyEvent.KEYCODE_NUMPAD_ENTER || k == KeyEvent.KEYCODE_BACK) {
                if (event.getAction() == KeyEvent.ACTION_UP) {
                    if (k == KeyEvent.KEYCODE_BACK) { ui.removeCallbacks(hideRem); hideRem.run(); } else acceptRem();
                }
                return true;
            }
        }
        // Nimekiri lahti: ◀ ▶ vahetab gruppi, Tagasi sulgeb; ▲▼ ja OK teeb ListView ise
        if (ovl != null && ovl.getVisibility() == View.VISIBLE) {
            int k = event.getKeyCode();
            if (k == KeyEvent.KEYCODE_DPAD_LEFT || k == KeyEvent.KEYCODE_DPAD_RIGHT || k == KeyEvent.KEYCODE_BACK) {
                if (event.getAction() == KeyEvent.ACTION_DOWN) {
                    touchOvl();
                    if (k == KeyEvent.KEYCODE_BACK) closeOvl();
                    else switchGroup(k == KeyEvent.KEYCODE_DPAD_LEFT ? -1 : 1);
                }
                return true;
            }
            if (event.getAction() == KeyEvent.ACTION_DOWN) touchOvl();
        }
        return super.dispatchKeyEvent(event);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (ovl.getVisibility() == View.VISIBLE) return super.onKeyDown(keyCode, event);
        boolean osdOn = osd.getVisibility() == View.VISIBLE;
        if (vod) {
            switch (keyCode) {
                case KeyEvent.KEYCODE_DPAD_LEFT: case KeyEvent.KEYCODE_MEDIA_REWIND:
                    if (!osdOn || keyCode == KeyEvent.KEYCODE_MEDIA_REWIND) { seekBy(-30); return true; } break;
                case KeyEvent.KEYCODE_DPAD_RIGHT: case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD:
                    if (!osdOn || keyCode == KeyEvent.KEYCODE_MEDIA_FAST_FORWARD) { seekBy(30); return true; } break;
                case KeyEvent.KEYCODE_DPAD_UP: seekBy(300); return true;
                case KeyEvent.KEYCODE_DPAD_DOWN: seekBy(-300); return true;
            }
        }
        switch (keyCode) {
            case KeyEvent.KEYCODE_DPAD_UP:
            case KeyEvent.KEYCODE_CHANNEL_DOWN:
            case KeyEvent.KEYCODE_PAGE_UP:
                zap(-1); return true;
            case KeyEvent.KEYCODE_DPAD_DOWN:
            case KeyEvent.KEYCODE_CHANNEL_UP:
            case KeyEvent.KEYCODE_PAGE_DOWN:
                zap(1); return true;
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER:
                if (osdOn) act(btnIdx); else { btnIdx = 1; showOsd(); }
                return true;
            case KeyEvent.KEYCODE_DPAD_LEFT:
                if (osdOn) btnIdx = (btnIdx - 1 + btns.size()) % btns.size();
                showOsd();
                return true;
            case KeyEvent.KEYCODE_DPAD_RIGHT:
                if (osdOn) { btnIdx = (btnIdx + 1) % btns.size(); showOsd(); } else openOvl();
                return true;
            case KeyEvent.KEYCODE_INFO:
                showOsd(); return true;
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
                act(1); return true;
            case KeyEvent.KEYCODE_BACK:
                if (osdOn) { ui.removeCallbacks(hideOsd); osd.setVisibility(View.GONE); markBtns(); return true; }
                break;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUi();
    }

    private void hideSystemUi() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }

    private static String initials(String name) {
        StringBuilder sb = new StringBuilder();
        for (String w : name.replaceAll("[^\\p{L}\\p{N} ]", "").trim().split("\\s+")) {
            if (!w.isEmpty() && sb.length() < 2) sb.append(Character.toUpperCase(w.charAt(0)));
        }
        return sb.toString();
    }

    private void loadLogo(String url, ImageView iv, TextView ini) {
        iv.setTag(url);
        iv.setImageDrawable(null);
        ini.setVisibility(View.VISIBLE);
        if (url == null || url.isEmpty()) return;
        Bitmap hit = LOGOS.get(url);
        if (hit != null) { iv.setImageBitmap(hit); ini.setVisibility(View.INVISIBLE); return; }
        new Thread(() -> {
            Bitmap bmp = null;
            try {
                HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
                con.setConnectTimeout(8000); con.setReadTimeout(10000);
                con.setRequestProperty("User-Agent", UA);
                con.setInstanceFollowRedirects(true);
                try (InputStream in = con.getInputStream()) { bmp = BitmapFactory.decodeStream(in); }
            } catch (Exception ignored) {}
            if (bmp == null) return;
            LOGOS.put(url, bmp);
            final Bitmap b = bmp;
            ui.post(() -> {
                if (url.equals(iv.getTag())) { iv.setImageBitmap(b); ini.setVisibility(View.INVISIBLE); }
            });
        }).start();
    }
}
