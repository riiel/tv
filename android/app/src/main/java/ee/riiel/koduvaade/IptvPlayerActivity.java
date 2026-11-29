package ee.riiel.koduvaade;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.LruCache;
import android.view.GestureDetector;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.ImageView;
import android.widget.TextView;

import androidx.annotation.OptIn;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.ui.PlayerView;

import org.json.JSONObject;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * IPTV pleier: /iptv/ leht annab kanalite nimekirja (KoduvaadeApp.playIptv) ja see mängib
 * kanali täisekraanil ExoPlayeriga. Mängib otse nii HLS (.m3u8) kui ka MPEG-TS (.ts) vooge.
 * Pult: ▲▼ kanal, OK info / teist korda lemmik, Tagasi = kanalite nimekiri.
 */
@OptIn(markerClass = UnstableApi.class)
public class IptvPlayerActivity extends Activity {

    /** Üks kanal: nimi, logo, grupp, aadress, number, lemmik. */
    static final class Ch {
        final String name, logo, group, url, now, next; final int num; boolean fav;
        Ch(String name, String logo, String group, String url, int num, boolean fav, String now, String next) {
            this.name = name; this.logo = logo; this.group = group; this.url = url; this.num = num; this.fav = fav;
            this.now = now; this.next = next;
        }
    }

    /** Nimekiri antakse otse edasi (Intenti jaoks võib see liiga suur olla). */
    static List<Ch> pending = new ArrayList<>();
    static final String UA = "VLC/3.0.20 LibVLC/3.0.20";

    private static final Pattern TS = Pattern.compile("\\.ts(\\?|$)", Pattern.CASE_INSENSITIVE);
    private static final Pattern M3U8 = Pattern.compile("m3u8?(\\?|$)|m3u8", Pattern.CASE_INSENSITIVE);
    private static final Pattern NUM_END = Pattern.compile("/\\d+$");
    private static final LruCache<String, Bitmap> LOGOS = new LruCache<String, Bitmap>(8 * 1024 * 1024) {
        @Override protected int sizeOf(String k, Bitmap v) { return v.getByteCount(); }
    };

    private List<Ch> list;
    private int index;
    private boolean triedHls;
    private ExoPlayer player;
    private PlayerView playerView;
    private View osd;
    private TextView error;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final Runnable hideOsd = () -> osd.setVisibility(View.GONE);
    private final Map<String, Boolean> favChanges = new LinkedHashMap<>();
    private GestureDetector gestures;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        list = pending;
        if (list == null || list.isEmpty()) { finish(); return; }
        index = saved != null ? saved.getInt("index") : getIntent().getIntExtra("index", 0);
        index = Math.max(0, Math.min(list.size() - 1, index));

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setContentView(R.layout.iptv_player);
        hideSystemUi();
        playerView = findViewById(R.id.iptv_player);
        playerView.setUseController(false);
        playerView.setShowBuffering(PlayerView.SHOW_BUFFERING_ALWAYS);
        osd = findViewById(R.id.iptv_osd);
        error = findViewById(R.id.iptv_error);
        findViewById(R.id.iptv_fav).setOnClickListener(v -> toggleFav());

        gestures = new GestureDetector(this, new GestureDetector.SimpleOnGestureListener() {
            @Override public boolean onDown(MotionEvent e) { return true; }
            @Override public boolean onSingleTapConfirmed(MotionEvent e) {
                if (osd.getVisibility() == View.VISIBLE) osd.setVisibility(View.GONE); else showOsd();
                return true;
            }
            @Override public boolean onFling(MotionEvent e1, MotionEvent e2, float vx, float vy) {
                if (Math.abs(vy) > Math.abs(vx) && Math.abs(vy) > 800) { zap(vy < 0 ? 1 : -1); return true; }
                return false;
            }
        });
        findViewById(R.id.iptv_root).setOnTouchListener((v, ev) -> gestures.onTouchEvent(ev));
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putInt("index", index);
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (list == null || list.isEmpty()) return;
        DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
                .setUserAgent(UA)
                .setAllowCrossProtocolRedirects(true)
                .setConnectTimeoutMs(15000)
                .setReadTimeoutMs(20000);
        player = new ExoPlayer.Builder(this)
                .setMediaSourceFactory(new DefaultMediaSourceFactory(this).setDataSourceFactory(http))
                .build();
        playerView.setPlayer(player);
        player.addListener(new Player.Listener() {
            @Override public void onPlayerError(PlaybackException e) { handleError(e); }
            @Override public void onPlaybackStateChanged(int state) {
                if (state == Player.STATE_READY) error.setVisibility(View.GONE);
            }
        });
        play(index, null);
    }

    @Override
    protected void onStop() {
        super.onStop();
        ui.removeCallbacksAndMessages(null);
        if (player != null) { player.release(); player = null; }
    }

    @Override
    public void finish() {
        // Anna lehele teada viimane kanal ja muudetud lemmikud
        try {
            JSONObject r = new JSONObject();
            if (list != null && !list.isEmpty()) r.put("last", list.get(index).url);
            JSONObject f = new JSONObject();
            for (Map.Entry<String, Boolean> e : favChanges.entrySet()) f.put(e.getKey(), e.getValue());
            r.put("fav", f);
            setResult(RESULT_OK, new Intent().putExtra("iptv", r.toString()));
        } catch (Exception ignored) {}
        super.finish();
    }

    private void play(int i, String overrideUrl) {
        if (player == null) return;
        index = i;
        Ch c = list.get(i);
        if (overrideUrl == null) triedHls = false;
        String url = overrideUrl != null ? overrideUrl : c.url;
        MediaItem.Builder b = new MediaItem.Builder().setUri(url)
                .setLiveConfiguration(new MediaItem.LiveConfiguration.Builder().setTargetOffsetMs(8000).build());
        if (M3U8.matcher(url).find()) b.setMimeType(MimeTypes.APPLICATION_M3U8);
        error.setVisibility(View.GONE);
        player.setMediaItem(b.build());
        player.prepare();
        player.setPlayWhenReady(true);
        showOsd();
    }

    private void handleError(PlaybackException e) {
        if (player == null) return;
        if (e.errorCode == PlaybackException.ERROR_CODE_BEHIND_LIVE_WINDOW) {
            player.seekToDefaultPosition(); player.prepare(); return;
        }
        // Xtream .ts ei käivitu → proovi sama kanalit HLS-ina
        Ch c = list.get(index);
        if (!triedHls) {
            String hls = null;
            Matcher m = TS.matcher(c.url);
            if (m.find()) hls = m.replaceFirst(".m3u8$1");
            else if (NUM_END.matcher(c.url).find()) hls = c.url + ".m3u8";
            if (hls != null) { triedHls = true; play(index, hls); return; }
        }
        error.setText("Kanal ei mängi praegu.\n" + e.getErrorCodeName());
        error.setVisibility(View.VISIBLE);
        showOsd();
    }

    private void zap(int d) {
        play(((index + d) % list.size() + list.size()) % list.size(), null);
    }

    private void showOsd() {
        Ch c = list.get(index);
        ((TextView) findViewById(R.id.iptv_name)).setText(c.name);
        ((TextView) findViewById(R.id.iptv_sub)).setText("Nr " + c.num + "  ·  " + c.group);
        TextView now = findViewById(R.id.iptv_now), next = findViewById(R.id.iptv_next);
        now.setText(c.now); now.setVisibility(c.now.isEmpty() ? View.GONE : View.VISIBLE);
        next.setText(c.next); next.setVisibility(c.next.isEmpty() ? View.GONE : View.VISIBLE);
        TextView ini = findViewById(R.id.iptv_initials);
        ini.setText(initials(c.name));
        loadLogo(c.logo, findViewById(R.id.iptv_logo), ini);
        ((TextView) findViewById(R.id.iptv_fav)).setText(c.fav ? "★  Lemmik" : "☆  OK = lisa lemmikuks");
        osd.setVisibility(View.VISIBLE);
        ui.removeCallbacks(hideOsd);
        ui.postDelayed(hideOsd, 4500);
    }

    private void toggleFav() {
        Ch c = list.get(index);
        c.fav = !c.fav;
        favChanges.put(c.url, c.fav);
        showOsd();
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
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
                if (osd.getVisibility() == View.VISIBLE) toggleFav(); else showOsd();
                return true;
            case KeyEvent.KEYCODE_DPAD_LEFT:
            case KeyEvent.KEYCODE_DPAD_RIGHT:
            case KeyEvent.KEYCODE_INFO:
                showOsd(); return true;
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
                if (player != null) player.setPlayWhenReady(!player.getPlayWhenReady());
                return true;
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
