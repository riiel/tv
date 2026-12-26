package ee.riiel.koduvaade;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * Koduvaade: avab tv-riiel.vercel.app otse täisekraanil, ilma brauseri ja aadressiribata.
 * Puldi nooled ja OK jõuavad lehe enda puldijuhtimiseni; tagasi-nupp liigub lehe ajaloos
 * (nt spordilehelt koduvaatesse) ja koduvaates paneb rakenduse kinni.
 */
public class MainActivity extends Activity {
    private static final String HOME_URL = "https://tv-riiel.vercel.app/";
    private static final String HOST = "tv-riiel.vercel.app";

    private static final int REQ_LOCATION = 1;

    private WebView web;
    private static MainActivity inst;

    /** IPTV pleier (oma ülesandes / väikese aknana) annab lõpus info lehele: viimane kanal, lemmikud, salvestuse koht. */
    static void fromPlayer(String json) {
        MainActivity a = inst;
        if (a == null || a.web == null) return;
        a.runOnUiThread(() -> a.web.evaluateJavascript("window.iptvFromApp && iptvFromApp(" + org.json.JSONObject.quote(json) + ")", null));
    }
    private final Handler handler = new Handler(Looper.getMainLooper());
    private String pendingGeoOrigin;
    private GeolocationPermissions.Callback pendingGeoCallback;
    /** Kas lehe raadio mängib (leht teatab ise KoduvaadeApp.radio kaudu). */
    private volatile boolean radioPlaying;
    private boolean inBackground;

    /** Leht annab teada raadio olekust; teenus hoiab raadio taustal korralikult käimas. */
    private class AppBridge {
        @JavascriptInterface
        public void radio(boolean playing, String station, String title) {
            handler.post(() -> {
                boolean was = radioPlaying;
                radioPlaying = playing;
                // Android 13+: küsi korra luba teatisele (sealt saab raadio peatada ja näeb lugu)
                if (playing && !was && android.os.Build.VERSION.SDK_INT >= 33
                        && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED
                        && !getPreferences(MODE_PRIVATE).getBoolean("notifAsked", false)) {
                    getPreferences(MODE_PRIVATE).edit().putBoolean("notifAsked", true).apply();
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 2);
                }
                RadioService.update(MainActivity.this, playing, station, title);
                // Raadio peatati taustal (nt teatisest): nüüd võib lehe magama panna
                if (was && !playing && inBackground) sleepPage();
            });
        }

        /** /iptv/ leht (vana kuju): [[nimi, logo, grupp, url, nr, lemmik], ...] */
        @JavascriptInterface
        public void playIptv(String json, int index) {
            try {
                org.json.JSONObject o = new org.json.JSONObject();
                o.put("ch", new org.json.JSONArray(json));
                o.put("i", index);
                playIptv2(o.toString());
            } catch (Exception ignored) {}
        }

        /** /iptv/ leht: {"g": grupp, "i": index, "ch": [[nimi, logo, grupp, url, nr, lemmik, [[algus, lõpp, pealkiri, kirjeldus], ...]], ...]} */
        @JavascriptInterface
        public void playIptv2(String json) {
            final int index;
            try { index = IptvPlayerActivity.load(json); } catch (Exception e) { return; }
            if (IptvPlayerActivity.pending.isEmpty()) return;
            handler.post(() -> startActivity(
                    new android.content.Intent(MainActivity.this, IptvPlayerActivity.class).putExtra("index", index)
                            .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)));
        }

        /** Lühike teade ekraanil (meeldetuletus jms). */
        /** Äpp oskab Rakuteni kanaleid mängida (veebileht näitab neid ainult siis). */
        @JavascriptInterface
        public String rakuOk() { return "1"; }
    /** Uus pleier oskab „web:” kanali (veebimängija leht) puhul lehele tagasi anda (leht mängib selle ise). */
    @JavascriptInterface
    public String webOk() { return "1"; }

        @JavascriptInterface
        public void toast(String text) {
            handler.post(() -> android.widget.Toast.makeText(MainActivity.this, text, android.widget.Toast.LENGTH_LONG).show());
        }

        /** Meeldetuletused pleierile: [[kanali id, url, algus, pealkiri, kanali nimi], ...] */
        @JavascriptInterface
        public void setReminders(String json) {
            IptvPlayerActivity.setReminders(json);
        }

        /** Android TV avalehe rida: [[pealkiri, kirjeldus, pilt, kanali id], ...] */
        @JavascriptInterface
        public void tvRow(String json) {
            TvRow.publish(MainActivity.this, json);
        }

        /** Äpi versioon (sama number mis GitHubi väljalaskel koduvaade-N). */
        @JavascriptInterface
        public int appVersion() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Exception e) { return 0; }
        }

        /** Uuenda äppi: laeb uue APK alla ja avab Androidi paigaldusakna. */
        @JavascriptInterface
        public void updateApp(String url) {
            handler.post(() -> startUpdate(url));
        }
    }

    // ---------- Äpi uuendamine koduvaate lehelt ----------
    private volatile boolean updating;

    private void updJs(String state, String arg) {
        String js = "window.koduUpdate && koduUpdate(" + org.json.JSONObject.quote(state) + "," + org.json.JSONObject.quote(arg == null ? "" : arg) + ")";
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
    }

    private void startUpdate(String url) {
        if (updating) return;
        if (url == null || !url.startsWith("https://")) url = "https://github.com/riiel/tv/releases/latest/download/koduvaade.apk";
        // Android 8+: Koduvaade peab saama rakendusi paigaldada (üks kord seadetes lubada)
        if (android.os.Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            updJs("perm", "");
            try {
                startActivity(new android.content.Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())));
            } catch (Exception e) {
                android.widget.Toast.makeText(this, "Luba seadetes: Rakendused → Koduvaade → Tundmatute rakenduste installimine", android.widget.Toast.LENGTH_LONG).show();
            }
            return;
        }
        updating = true;
        final String src = url;
        new Thread(() -> {
            java.io.File dir = new java.io.File(getCacheDir(), "update");
            java.io.File out = new java.io.File(dir, "koduvaade.apk");
            try {
                dir.mkdirs();
                java.net.HttpURLConnection c = null;
                String u = src;
                for (int hop = 0; hop < 6; hop++) {   // GitHub suunab failiserverisse edasi
                    c = (java.net.HttpURLConnection) new java.net.URL(u).openConnection();
                    c.setInstanceFollowRedirects(false);
                    c.setConnectTimeout(15000); c.setReadTimeout(30000);
                    c.setRequestProperty("User-Agent", "Koduvaade");
                    int code = c.getResponseCode();
                    if (code >= 300 && code < 400 && c.getHeaderField("Location") != null) { u = new java.net.URL(new java.net.URL(u), c.getHeaderField("Location")).toString(); c.disconnect(); continue; }
                    if (code != 200) throw new java.io.IOException("HTTP " + code);
                    break;
                }
                long total = c.getContentLengthLong(), done = 0; int last = -1;
                try (java.io.InputStream in = c.getInputStream(); java.io.FileOutputStream fo = new java.io.FileOutputStream(out)) {
                    byte[] buf = new byte[64 * 1024]; int n;
                    while ((n = in.read(buf)) > 0) {
                        fo.write(buf, 0, n); done += n;
                        int pct = total > 0 ? (int) (done * 100 / total) : -1;
                        if (pct != last && pct % 5 == 0) { last = pct; updJs("progress", String.valueOf(pct)); }
                    }
                }
                updJs("install", "");
                runOnUiThread(() -> installApk(out));
            } catch (Exception e) {
                updJs("error", e.getMessage());
            } finally {
                updating = false;
            }
        }).start();
    }

    private void installApk(java.io.File f) {
        try {
            Uri u = androidx.core.content.FileProvider.getUriForFile(this, getPackageName() + ".files", f);
            android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_VIEW)
                    .setDataAndType(u, "application/vnd.android.package-archive")
                    .addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION | android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) {
            updJs("error", e.getMessage());
        }
    }

    private static final int REQ_IPTV = 3;

    /** koduvaade://iptv?ch=<id> → /iptv/?ch=<id> (kanal hakkab kohe mängima) */
    private String deepLink(android.content.Intent i) {
        Uri d = i == null ? null : i.getData();
        if (d == null || !"koduvaade".equals(d.getScheme())) return null;
        String ch = d.getQueryParameter("ch");
        return HOME_URL + "iptv/" + (ch != null && !ch.isEmpty() ? "?ch=" + Uri.encode(ch) : "");
    }

    @Override
    protected void onNewIntent(android.content.Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String u = deepLink(intent);
        if (u != null && web != null) {
            finishActivity(REQ_IPTV);
            web.loadUrl(u);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, android.content.Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_IPTV || data == null) return;
        String r = data.getStringExtra("iptv");
        if (r == null) return;
        web.evaluateJavascript("window.iptvFromApp && iptvFromApp(" + org.json.JSONObject.quote(r) + ")", null);
    }

    private boolean hasLocationPermission() {
        if (android.os.Build.VERSION.SDK_INT < 23) return true;
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        inst = this;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0d1117"));
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        setContentView(web);
        hideSystemUi();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);              // teema, asukoht jm jäävad meelde
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setGeolocationEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(s.getUserAgentString() + " KoduvaadeTV/1.0");

        web.addJavascriptInterface(new AppBridge(), "KoduvaadeApp");
        RadioService.onToggle = () -> handler.post(() ->
                web.evaluateJavascript("window.koduRadio && koduRadio.state().playing && koduRadio.toggle()", null));

        // APK lingile vajutamine (nt koduvaate "Uuenda äppi") → äpp laeb ja paigaldab ise
        web.setDownloadListener((url, ua, cd, mime, len) -> {
            if ((url != null && url.contains(".apk")) || "application/vnd.android.package-archive".equals(mime)) startUpdate(url);
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                // Telefonis küsi Androidilt asukohaluba; Shieldil pole GPS-i ja leht kasutab siis IP-d
                if (hasLocationPermission()) {
                    callback.invoke(origin, true, false);
                } else if (android.os.Build.VERSION.SDK_INT >= 23) {
                    pendingGeoOrigin = origin;
                    pendingGeoCallback = callback;
                    requestPermissions(new String[]{
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOCATION);
                } else {
                    callback.invoke(origin, false, false);
                }
            }
        });

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (u == null || HOST.equalsIgnoreCase(u.getHost())) return false;
                // Võõras link, millele kasutaja vajutas (nt „Statistika otse”, uudis): ava telefoni brauseris.
                // Muud võõrad laadimised jäävad nagu enne ära.
                String sc = u.getScheme();
                if (request.isForMainFrame() && ("https".equals(sc) || "http".equals(sc))) {
                    try {
                        startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, u)
                                .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK));
                    } catch (Exception e) {
                        android.widget.Toast.makeText(MainActivity.this, "Seda linki ei saa siin avada", android.widget.Toast.LENGTH_SHORT).show();
                    }
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                // Kui internet on maas (nt pärast teleri käivitumist), proovi 10 s pärast uuesti
                if (request.isForMainFrame()) {
                    handler.removeCallbacksAndMessages(null);
                    handler.postDelayed(() -> web.loadUrl(HOME_URL), 10000);
                }
            }
        });

        String link = deepLink(getIntent());
        if (link != null) web.loadUrl(link);
        else if (savedInstanceState != null) web.restoreState(savedInstanceState);
        else web.loadUrl(HOME_URL);
        web.requestFocus();
    }

    private void hideSystemUi() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUi();
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && web.canGoBack()) {
            web.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_LOCATION || pendingGeoCallback == null) return;
        boolean granted = false;
        for (int r : grantResults) if (r == PackageManager.PERMISSION_GRANTED) granted = true;
        pendingGeoCallback.invoke(pendingGeoOrigin, granted, false);
        pendingGeoCallback = null;
        pendingGeoOrigin = null;
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
    }

    @Override
    protected void onResume() {
        super.onResume();
        inBackground = false;
        web.onResume();
        web.resumeTimers();
        // Leht värskendab ärgates kohe elektrihinna jm (taustal olid taimerid peatatud)
        web.evaluateJavascript("window.dispatchEvent(new Event('koduresume'))", null);
    }

    @Override
    protected void onPause() {
        inBackground = true;
        // Kui raadio mängib, jääb leht ärkvel ja raadio mängib avaekraanil edasi (teenus hoiab seda).
        // Muidu pannakse leht magama, et taustal midagi ei jookseks.
        if (!radioPlaying) sleepPage();
        super.onPause();
    }

    private void sleepPage() {
        web.onPause();
        web.pauseTimers();
    }

    @Override
    protected void onDestroy() {
        if (inst == this) inst = null;
        handler.removeCallbacksAndMessages(null);
        RadioService.onToggle = null;
        stopService(new android.content.Intent(this, RadioService.class));
        web.destroy();
        super.onDestroy();
    }
}
