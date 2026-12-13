package it.immobiliaregiancani.videostudio;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.PowerManager;
import android.os.SystemClock;
import androidx.core.app.NotificationCompat;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Controllo periodico in background (anche ad app chiusa):
 * 1) Cacciatore di Immobili: calcola annunci privati non ancora visti/contattati e aggiorna
 *    esternamente il pallino rosso + conteggio notifiche.
 * 2) Bot Grafiche 08:00: verifica su storie_oggi.json se oggi ha effettivamente pubblicato
 *    con successo prima di mostrare la notifica esterna.
 */
public class BackgroundPollReceiver extends BroadcastReceiver {
    public static final String PREFS_MONITOR = "giancani_bg_monitor";
    public static final String KEY_LOCAL_MEM = "local_mem_json";
    public static final String KEY_PROMOSSI = "promossi_json";
    public static final String KEY_AGENZIE_ID = "agenzie_id_json";
    public static final String KEY_AGENZIE_TEL = "agenzie_tel_json";
    public static final String KEY_KNOWN_PRIVATI_IDS = "known_privati_ids_json";
    public static final String KEY_LAST_UNREAD_COUNT = "last_unread_count";
    public static final String KEY_GRAFICHE_FIRST_DATE = "grafiche_0800_first_notified_date";
    public static final String KEY_GRAFICHE_COMPLETE_DATE = "grafiche_0800_complete_notified_date";

    public static final String CHANNEL_BADGE_V2 = "annunci_badge_channel_v2";
    public static final String CHANNEL_GRAFICHE = "grafiche_0800_channel";
    public static final int NOTIF_ID_BADGE = 9001;
    public static final int NOTIF_ID_GRAFICHE = 8001;
    public static final int NOTIF_ID_GALLERY = 9102;
    private static final long MS_24_ORE = 24L * 60L * 60L * 1000L;

    private static final String URL_CACCIATORE_DB = "https://giancaniimmobiliare2-droid.github.io/cacciatori-immobili-live/cacciatore_db.json";
    private static final String URL_STORIE_OGGI_RAW = "https://raw.githubusercontent.com/giancaniimmobiliare2-droid/tv-immobiliare-giancani/main/storie_oggi.json";
    private static final String URL_STORIE_OGGI_PAGES = "https://giancaniimmobiliare2-droid.github.io/tv-immobiliare-giancani/storie_oggi.json";
    private static final long MS_15_GIORNI = 15L * 24L * 60L * 60L * 1000L;

    @Override
    public void onReceive(Context context, Intent intent) {
        final PendingResult pendingResult = goAsync();
        performBackgroundSyncAsync(context.getApplicationContext(), pendingResult);
    }

    public static void schedulePeriodicPoll(Context context) {
        if (context == null) return;
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(context, BackgroundPollReceiver.class);
            PendingIntent pi = PendingIntent.getBroadcast(
                context,
                915,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            long firstTrigger = SystemClock.elapsedRealtime() + 2 * 60 * 1000L;
            am.setInexactRepeating(
                AlarmManager.ELAPSED_REALTIME_WAKEUP,
                firstTrigger,
                AlarmManager.INTERVAL_FIFTEEN_MINUTES,
                pi
            );
        } catch (Exception ignored) {}
    }

    public static void ensureChannels(Context context) {
        if (context == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel badgeChannel = new NotificationChannel(
            CHANNEL_BADGE_V2,
            "Nuovi Immobili Cacciatori (Badge)",
            NotificationManager.IMPORTANCE_DEFAULT
        );
        badgeChannel.setDescription("Mostra il pallino rosso e il numero di nuovi annunci del Cacciatore di Immobili anche ad app chiusa");
        badgeChannel.setShowBadge(true);
        badgeChannel.setSound(null, null);
        badgeChannel.enableVibration(false);
        badgeChannel.enableLights(true);
        badgeChannel.setLightColor(Color.RED);
        nm.createNotificationChannel(badgeChannel);

        NotificationChannel graficheChannel = new NotificationChannel(
            CHANNEL_GRAFICHE,
            "Bot Grafiche 08:00 Pubblicato",
            NotificationManager.IMPORTANCE_HIGH
        );
        graficheChannel.setDescription("Notifica esterna quando il Bot Grafiche delle 08:00 pubblica con successo");
        graficheChannel.setShowBadge(true);
        graficheChannel.enableVibration(true);
        graficheChannel.enableLights(true);
        graficheChannel.setLightColor(Color.parseColor("#F59E0B"));
        nm.createNotificationChannel(graficheChannel);
    }

    public static void performBackgroundSyncAsync(final Context ctx, final PendingResult pendingResult) {
        new Thread(() -> {
            PowerManager.WakeLock wl = null;
            try {
                PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "giancani:BgPollLock");
                    wl.setReferenceCounted(false);
                    wl.acquire(20000L);
                }
                ensureChannels(ctx);
                checkCacciatoriFeed(ctx);
                checkGrafiche0800Status(ctx);
                checkGallery24hScan(ctx);
            } catch (Exception ignored) {
            } finally {
                if (wl != null && wl.isHeld()) {
                    try { wl.release(); } catch (Exception ignored) {}
                }
                if (pendingResult != null) {
                    try { pendingResult.finish(); } catch (Exception ignored) {}
                }
            }
        }).start();
    }

    private static void checkCacciatoriFeed(Context ctx) {
        try {
            UploadForegroundService.HttpFetchResult res = UploadForegroundService.followGetRedirects(
                URL_CACCIATORE_DB + "?ts=" + System.currentTimeMillis()
            );
            if (res.statusCode < 200 || res.statusCode >= 300 || res.body == null || res.body.length == 0) {
                return;
            }
            JSONObject root = new JSONObject(new String(res.body, StandardCharsets.UTF_8));
            JSONObject immobili = root.optJSONObject("immobili");
            if (immobili == null) return;

            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_MONITOR, Context.MODE_PRIVATE);
            JSONObject mem = new JSONObject();
            JSONObject cloudMem = root.optJSONObject("memoria_invii_30gg");
            if (cloudMem != null) {
                Iterator<String> ck = cloudMem.keys();
                while (ck.hasNext()) {
                    String k = ck.next();
                    mem.put(k, cloudMem.opt(k));
                }
            }
            String localMemStr = prefs.getString(KEY_LOCAL_MEM, "{}");
            try {
                JSONObject localMem = new JSONObject(localMemStr);
                Iterator<String> lk = localMem.keys();
                while (lk.hasNext()) {
                    String k = lk.next();
                    mem.put(k, localMem.opt(k));
                }
            } catch (Exception ignored) {}

            Set<String> promossiSet = parseStringSet(prefs.getString(KEY_PROMOSSI, "[]"));
            Set<String> agenzieIdSet = parseStringSet(prefs.getString(KEY_AGENZIE_ID, "[]"));
            Set<String> agenzieTelSet = parseStringSet(prefs.getString(KEY_AGENZIE_TEL, "[]"));
            agenzieTelSet.add("3284670316");

            Set<String> prevKnownIds = parseStringSet(prefs.getString(KEY_KNOWN_PRIVATI_IDS, "[]"));
            boolean hadBaseline = !prevKnownIds.isEmpty();
            Set<String> currentPrivIds = new HashSet<>();

            long nowMs = System.currentTimeMillis();
            int unreadCount = 0;
            int newlyArrivedCount = 0;
            String latestTitle = "";
            String latestComune = "";

            Iterator<String> keys = immobili.keys();
            while (keys.hasNext()) {
                String keyId = keys.next();
                JSONObject raw = immobili.optJSONObject(keyId);
                if (raw == null) continue;
                String id = raw.optString("id", keyId).trim();
                if (id.isEmpty()) continue;

                String catRaw = raw.optString("categoria_classificazione", raw.optString("cat", "")).toLowerCase(Locale.ROOT);
                String cat = "privato";
                if ("agenzia".equals(catRaw) || (raw.has("is_privato") && !raw.optBoolean("is_privato", true))) {
                    cat = "agenzia";
                } else if ("sospetto_agenzia".equals(catRaw) || raw.optBoolean("is_sospetto_agenzia", false)) {
                    cat = "sospetto_agenzia";
                }

                String telRawFull = raw.optString("telefono", "").replaceAll("\\D", "");
                String telClean = normalizePhoneKey(telRawFull);
                String emailClean = raw.optString("email_contatto", raw.optString("email", "")).toLowerCase(Locale.ROOT).trim();

                if (promossiSet.contains(id)) {
                    cat = "privato";
                }
                if (agenzieIdSet.contains(id) || (telClean.length() >= 8 && agenzieTelSet.contains(telClean))) {
                    cat = "agenzia";
                }

                if (!"privato".equals(cat)) continue;

                if (isBlockedByMemory15gg(mem, id, telClean, telRawFull, emailClean, nowMs)) {
                    continue;
                }

                unreadCount++;
                currentPrivIds.add(id);
                if (hadBaseline && !prevKnownIds.contains(id)) {
                    newlyArrivedCount++;
                    if (latestTitle.isEmpty()) {
                        latestTitle = raw.optString("titolo", "Nuovo immobile privato");
                        latestComune = raw.optString("comune", "");
                    }
                }
            }

            JSONArray arrIds = new JSONArray();
            for (String pid : currentPrivIds) arrIds.put(pid);

            int prevCount = prefs.getInt(KEY_LAST_UNREAD_COUNT, -1);
            prefs.edit()
                .putString(KEY_KNOWN_PRIVATI_IDS, arrIds.toString())
                .putInt(KEY_LAST_UNREAD_COUNT, unreadCount)
                .apply();

            boolean shouldAlert = (newlyArrivedCount > 0) || (prevCount == 0 && unreadCount > 0);
            postOrClearCacciatoriBadge(ctx, unreadCount, newlyArrivedCount, latestTitle, latestComune, shouldAlert);
        } catch (Exception ignored) {}
    }

    public static void postOrClearCacciatoriBadge(
        Context ctx,
        int unreadCount,
        int newlyArrivedCount,
        String latestTitle,
        String latestComune,
        boolean shouldAlert
    ) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        LauncherBadgeHelper.applyBadge(ctx, unreadCount);
        if (unreadCount <= 0) {
            nm.cancel(NOTIF_ID_BADGE);
            return;
        }

        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        openIntent.putExtra("openStep", 1);
        PendingIntent pi = PendingIntent.getActivity(
            ctx,
            101,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String title;
        String text;
        if (newlyArrivedCount > 0) {
            title = "🔴 +" + newlyArrivedCount + " nuov" + (newlyArrivedCount == 1 ? "o" : "i") + " immobil" + (newlyArrivedCount == 1 ? "e" : "i") + " Cacciatori (" + unreadCount + " tot.)";
            text = (!latestTitle.isEmpty() ? latestTitle + (latestComune.isEmpty() ? "" : " (" + latestComune + ")") + " • " : "")
                + unreadCount + " annunci privati da vedere — Immobiliare Giancani";
        } else {
            title = "🔴 " + unreadCount + " annunci Cacciatori da vedere";
            text = "Hai " + unreadCount + " immobili privati non ancora visti o contattati — Immobiliare Giancani";
        }

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_BADGE_V2)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setColor(0xFFDC2626)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setNumber(unreadCount)
            .setBadgeIconType(NotificationCompat.BADGE_ICON_SMALL)
            .setOnlyAlertOnce(!shouldAlert)
            .setOngoing(false)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(pi);

        nm.notify(NOTIF_ID_BADGE, builder.build());
    }

    private static void checkGrafiche0800Status(Context ctx) {
        try {
            SimpleDateFormat sdfHour = new SimpleDateFormat("HH", Locale.ITALY);
            sdfHour.setTimeZone(TimeZone.getTimeZone("Europe/Rome"));
            int hourRome = Integer.parseInt(sdfHour.format(new Date()));
            if (hourRome < 8) return;

            SimpleDateFormat sdfDate = new SimpleDateFormat("yyyy-MM-dd", Locale.ITALY);
            sdfDate.setTimeZone(TimeZone.getTimeZone("Europe/Rome"));
            String todayRome = sdfDate.format(new Date());

            UploadForegroundService.HttpFetchResult res = UploadForegroundService.followGetRedirects(
                URL_STORIE_OGGI_RAW + "?ts=" + System.currentTimeMillis()
            );
            if (res.statusCode < 200 || res.statusCode >= 300 || res.body == null || res.body.length == 0) {
                res = UploadForegroundService.followGetRedirects(URL_STORIE_OGGI_PAGES + "?ts=" + System.currentTimeMillis());
            }
            if (res.statusCode < 200 || res.statusCode >= 300 || res.body == null || res.body.length == 0) {
                return;
            }

            JSONObject feed = new JSONObject(new String(res.body, StandardCharsets.UTF_8));
            String feedDate = feed.optString("data", "").trim();
            if (!todayRome.equals(feedDate)) return;

            JSONArray storie = feed.optJSONArray("storie");
            if (storie == null || storie.length() == 0) return;

            int okCount = 0;
            String firstOkTitle = "";
            for (int i = 0; i < storie.length(); i++) {
                JSONObject st = storie.optJSONObject(i);
                if (st == null) continue;
                boolean caricatoOk = st.optBoolean("caricato_ok", false)
                    || st.optString("status_fb", "").startsWith("OK")
                    || st.optString("status_ig", "").startsWith("OK")
                    || st.optString("status_yt", "").startsWith("OK")
                    || st.optString("status_antonio", "").startsWith("OK");
                if (caricatoOk) {
                    okCount++;
                    if (firstOkTitle.isEmpty()) {
                        firstOkTitle = st.optString("titolo", "Immobile del giorno");
                    }
                }
            }
            if (okCount <= 0) return;

            boolean completato = feed.optBoolean("completato", false);
            int totalePrevisti = feed.optInt("totale_previsti", okCount);
            String aggiornato = feed.optString("aggiornato", "");

            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_MONITOR, Context.MODE_PRIVATE);
            String notifiedFirstDate = prefs.getString(KEY_GRAFICHE_FIRST_DATE, "");
            String notifiedCompleteDate = prefs.getString(KEY_GRAFICHE_COMPLETE_DATE, "");

            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            if (!todayRome.equals(notifiedFirstDate)) {
                prefs.edit().putString(KEY_GRAFICHE_FIRST_DATE, todayRome).apply();
                postGraficheSuccessNotification(
                    ctx,
                    nm,
                    "🎨 Bot Grafiche 08:00 Pubblicato con Successo!",
                    "Prima grafica pubblicata oggi (" + okCount + "/" + totalePrevisti + ": " + firstOkTitle + ") • Agg. " + aggiornato + ". Tocca per aprire! — Immobiliare Giancani"
                );
            } else if (completato && !todayRome.equals(notifiedCompleteDate)) {
                prefs.edit().putString(KEY_GRAFICHE_COMPLETE_DATE, todayRome).apply();
                postGraficheSuccessNotification(
                    ctx,
                    nm,
                    "✅ Bot Grafiche 08:00 Completato Oggi!",
                    "Tutte le " + okCount + " grafiche/storie di oggi pubblicate con successo sui canali ufficiali (" + aggiornato + "). — Immobiliare Giancani"
                );
            }
        } catch (Exception ignored) {}
    }

    private static void postGraficheSuccessNotification(Context ctx, NotificationManager nm, String title, String body) {
        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        openIntent.putExtra("openStep", 3);
        openIntent.putExtra("openSub", "grafiche0840");
        PendingIntent pi = PendingIntent.getActivity(
            ctx,
            801,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_GRAFICHE)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setColor(0xFFF59E0B)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pi);

        nm.notify(NOTIF_ID_GRAFICHE, builder.build());
    }

    private static void checkGallery24hScan(Context ctx) {
        try {
            if (!MainActivity.hasGalleryAccess(ctx)) return;
            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_MONITOR, Context.MODE_PRIVATE);
            long lastScanTs = prefs.getLong("gallery_last_24h_notif_ts", 0L);
            long nowMs = System.currentTimeMillis();
            if (lastScanTs > 0 && (nowMs - lastScanTs) < MS_24_ORE) {
                return;
            }
            Set<String> seenSet = parseStringSet(prefs.getString("gallery_seen_ids_json", "[]"));
            JSONArray groups = MainActivity.scanGallerySessionsSync(ctx, 365, 5, seenSet);
            if (groups.length() <= 0) return;

            prefs.edit().putLong("gallery_last_24h_notif_ts", nowMs).apply();
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            Intent openIntent = new Intent(ctx, MainActivity.class);
            openIntent.putExtra("openStep", 3);
            openIntent.putExtra("openSub", "galleryscanner");
            openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(
                ctx,
                9102,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            String title = "📸 " + groups.length() + (groups.length() == 1 ? " Nuova Sessione Foto Case" : " Nuove Sessioni Foto Case");
            String body = "Trovati scatti di possibili immobili in galleria. Tocca per selezionare e caricare — Immobiliare Giancani";
            NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_GRAFICHE)
                .setSmallIcon(android.R.drawable.ic_menu_gallery)
                .setColor(0xFF059669)
                .setContentTitle(title)
                .setContentText(body)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setContentIntent(pi);
            nm.notify(NOTIF_ID_GALLERY, builder.build());
        } catch (Exception ignored) {}
    }

    private static Set<String> parseStringSet(String jsonStr) {
        Set<String> set = new HashSet<>();
        if (jsonStr == null || jsonStr.trim().isEmpty()) return set;
        try {
            JSONArray arr = new JSONArray(jsonStr);
            for (int i = 0; i < arr.length(); i++) {
                String v = arr.optString(i, "").trim();
                if (!v.isEmpty()) set.add(v);
            }
        } catch (Exception ignored) {}
        return set;
    }

    private static String normalizePhoneKey(String rawDigits) {
        if (rawDigits == null) return "";
        String d = rawDigits.replaceAll("\\D", "");
        if (d.startsWith("0039") && d.length() >= 12) d = d.substring(4);
        else if (d.startsWith("39") && d.length() >= 11) d = d.substring(2);
        return d;
    }

    private static boolean isBlockedByMemory15gg(
        JSONObject mem,
        String id,
        String telClean,
        String telRaw,
        String emailClean,
        long nowMs
    ) {
        JSONObject rec = mem.optJSONObject(id);
        if (rec == null && telClean.length() >= 8) rec = mem.optJSONObject("TEL_" + telClean);
        if (rec == null && telRaw.length() >= 8) rec = mem.optJSONObject("TEL_" + telRaw);
        if (rec == null && !emailClean.isEmpty()) rec = mem.optJSONObject("EMAIL_" + emailClean);
        if (rec == null) return false;
        long ts = rec.optLong("timestamp_ms", 0L);
        if (ts <= 0L) return false;
        return (nowMs - ts) < MS_15_GIORNI;
    }
}
