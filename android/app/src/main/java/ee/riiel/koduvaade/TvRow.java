package ee.riiel.koduvaade;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;

import androidx.tvprovider.media.tv.PreviewChannel;
import androidx.tvprovider.media.tv.PreviewChannelHelper;
import androidx.tvprovider.media.tv.PreviewProgram;
import androidx.tvprovider.media.tv.TvContractCompat;

import org.json.JSONArray;

/**
 * Android TV avalehe rida "Koduvaade": lemmikkanalite praegused saated ja meeldetuletused.
 * Klõps avab äpi ja paneb kanali kohe mängima (koduvaade://iptv?ch=<id>).
 */
final class TvRow {
    private TvRow() {}

    /** items: [[pealkiri, kirjeldus, pildi url, kanali id], ...] */
    static void publish(Context ctx, String json) {
        if (Build.VERSION.SDK_INT < 26) return;
        final Context app = ctx.getApplicationContext();
        new Thread(() -> {
            try {
                if (!app.getPackageManager().hasSystemFeature("android.software.leanback")) return;
                JSONArray items = new JSONArray(json);
                SharedPreferences sp = app.getSharedPreferences("tvrow", Context.MODE_PRIVATE);
                PreviewChannelHelper helper = new PreviewChannelHelper(app);
                long chId = sp.getLong("channel", -1);
                if (chId != -1) {
                    boolean exists = false;
                    try { exists = helper.getPreviewChannel(chId) != null; } catch (Exception ignored) {}
                    if (!exists) chId = -1;
                }
                if (chId == -1) {
                    Bitmap logo = BitmapFactory.decodeResource(app.getResources(), R.mipmap.ic_launcher);
                    PreviewChannel.Builder b = new PreviewChannel.Builder()
                            .setDisplayName("Koduvaade")
                            .setDescription("Lemmikkanalid praegu")
                            .setAppLinkIntentUri(Uri.parse("koduvaade://iptv"))
                            .setInternalProviderId("koduvaade-iptv");
                    if (logo != null) b.setLogo(logo);
                    chId = helper.publishDefaultChannel(b.build());
                    sp.edit().putLong("channel", chId).apply();
                }
                // Vanad saated maha, uued asemele
                String old = sp.getString("programs", "");
                for (String s : old.split(",")) {
                    if (s.isEmpty()) continue;
                    try { helper.deletePreviewProgram(Long.parseLong(s)); } catch (Exception ignored) {}
                }
                StringBuilder ids = new StringBuilder();
                for (int i = 0; i < items.length() && i < 20; i++) {
                    JSONArray a = items.getJSONArray(i);
                    PreviewProgram.Builder pb = new PreviewProgram.Builder();
                    pb.setChannelId(chId)
                            .setType(TvContractCompat.PreviewPrograms.TYPE_CLIP)
                            .setTitle(a.optString(0))
                            .setDescription(a.optString(1))
                            .setIntentUri(Uri.parse("koduvaade://iptv?ch=" + Uri.encode(a.optString(3))))
                            .setPosterArtAspectRatio(TvContractCompat.PreviewPrograms.ASPECT_RATIO_16_9)
                            .setLive(true)
                            .setWeight(1000 - i);
                    String img = a.optString(2);
                    if (!img.isEmpty()) pb.setPosterArtUri(Uri.parse(img));
                    long pid = helper.publishPreviewProgram(pb.build());
                    if (ids.length() > 0) ids.append(',');
                    ids.append(pid);
                }
                sp.edit().putString("programs", ids.toString()).apply();
            } catch (Throwable ignored) {}
        }).start();
    }
}
