package it.immobiliaregiancani.videostudio;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.ContactsContract;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final String CHANNEL_BADGE = "annunci_badge_channel";
    private static final int NOTIF_ID_BADGE = 9001;
    private static final int REQ_PERMISSIONS = 1001;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        requestAppPermissionsIfNeeded();
        createNotificationChannels();
        scheduleDailyNovitaAlarm(8, 40);

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new GiancaniNativeBridge(), "GiancaniNative");
        }
    }

    private void requestAppPermissionsIfNeeded() {
        List<String> needed = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS);
            }
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_CONTACTS)
                != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.READ_CONTACTS);
        }
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), REQ_PERMISSIONS);
        }
    }

    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            NotificationChannel badgeChannel = new NotificationChannel(
                CHANNEL_BADGE,
                "Annunci Non Visti (Badge)",
                NotificationManager.IMPORTANCE_LOW
            );
            badgeChannel.setDescription("Mostra il fumetto rosso con il numero di annunci immobiliari non ancora visti o contattati");
            badgeChannel.setShowBadge(true);
            nm.createNotificationChannel(badgeChannel);
        }
    }

    private void scheduleDailyNovitaAlarm(int hour, int minute) {
        AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        Intent intent = new Intent(this, DailyNovitaReceiver.class);
        PendingIntent pi = PendingIntent.getBroadcast(
            this,
            840,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, hour);
        cal.set(Calendar.MINUTE, minute);
        cal.set(Calendar.SECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis()) {
            cal.add(Calendar.DAY_OF_YEAR, 1);
        }

        am.setInexactRepeating(
            AlarmManager.RTC_WAKEUP,
            cal.getTimeInMillis(),
            AlarmManager.INTERVAL_DAY,
            pi
        );
    }

    private boolean isPackageInstalled(String pkg) {
        try {
            getPackageManager().getPackageInfo(pkg, 0);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private void evalJsOnUi(final String script) {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        final WebView wv = getBridge().getWebView();
        wv.post(() -> wv.evaluateJavascript(script, null));
    }

    private static byte[] readAllBytes(InputStream is) throws IOException {
        if (is == null) return new byte[0];
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = is.read(buf)) != -1) {
            baos.write(buf, 0, n);
        }
        return baos.toByteArray();
    }

    private static class HttpFetchResult {
        int statusCode;
        String contentType;
        byte[] body;
    }

    private static HttpFetchResult followGetRedirects(String urlStr) throws IOException {
        String current = urlStr;
        for (int hop = 0; hop < 6; hop++) {
            HttpURLConnection c = (HttpURLConnection) new URL(current).openConnection();
            c.setRequestMethod("GET");
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(25000);
            c.setReadTimeout(60000);
            c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36");
            int code = c.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307 || code == 308) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                if (loc == null || loc.trim().isEmpty()) {
                    HttpFetchResult err = new HttpFetchResult();
                    err.statusCode = code;
                    err.contentType = "";
                    err.body = new byte[0];
                    return err;
                }
                current = new URL(new URL(current), loc).toString();
                continue;
            }
            HttpFetchResult res = new HttpFetchResult();
            res.statusCode = code;
            res.contentType = c.getContentType() != null ? c.getContentType() : "";
            InputStream stream = code >= 400 ? c.getErrorStream() : c.getInputStream();
            res.body = readAllBytes(stream);
            if (stream != null) stream.close();
            c.disconnect();
            return res;
        }
        throw new IOException("Troppi redirect HTTP");
    }

    public class GiancaniNativeBridge {
        @JavascriptInterface
        public void updateAnnunciBadge(int count) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            if (count <= 0) {
                nm.cancel(NOTIF_ID_BADGE);
                nm.cancelAll();
                return;
            }

            Intent openIntent = new Intent(MainActivity.this, MainActivity.class);
            openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(
                MainActivity.this,
                1,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            NotificationCompat.Builder builder = new NotificationCompat.Builder(MainActivity.this, CHANNEL_BADGE)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle("🏠 " + count + " nuovi annunci da vedere")
                .setContentText("Hai " + count + " immobili non ancora visti o contattati. — Immobiliare Giancani")
                .setNumber(count)
                .setBadgeIconType(NotificationCompat.BADGE_ICON_SMALL)
                .setOngoing(false)
                .setAutoCancel(true)
                .setContentIntent(pi);

            nm.notify(NOTIF_ID_BADGE, builder.build());
        }

        @JavascriptInterface
        public void clearSeenNotification(String type) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if ("novita".equals(type)) {
                nm.cancel(DailyNovitaReceiver.NOTIF_ID_NOVITA);
            } else {
                nm.cancel(NOTIF_ID_BADGE);
                nm.cancelAll();
            }
        }

        @JavascriptInterface
        public boolean hasContactsPermission() {
            return ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.READ_CONTACTS)
                == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public void askContactsPermission() {
            runOnUiThread(() -> ActivityCompat.requestPermissions(
                MainActivity.this,
                new String[]{Manifest.permission.READ_CONTACTS},
                REQ_PERMISSIONS
            ));
        }

        @JavascriptInterface
        public String lookupContactNameByPhone(String phone) {
            if (phone == null || phone.trim().isEmpty()) return "";
            if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.READ_CONTACTS)
                    != PackageManager.PERMISSION_GRANTED) {
                return "";
            }
            try {
                Uri uri = Uri.withAppendedPath(
                    ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
                    Uri.encode(phone.trim())
                );
                try (Cursor cursor = getContentResolver().query(
                        uri,
                        new String[]{ContactsContract.PhoneLookup.DISPLAY_NAME},
                        null,
                        null,
                        null)) {
                    if (cursor != null && cursor.moveToFirst()) {
                        String name = cursor.getString(0);
                        return name != null ? name : "";
                    }
                }
            } catch (Exception ignored) {}
            return "";
        }

        @JavascriptInterface
        public void scheduleDailyNovita(int hour, int minute) {
            scheduleDailyNovitaAlarm(hour, minute);
        }

        @JavascriptInterface
        public String getAppVersion() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "2026.12.01";
            }
        }

        @JavascriptInterface
        public void uploadJsonToGasWithProgress(final String reqId, final String gasUrl, final String jsonBody) {
            new Thread(() -> {
                HttpURLConnection conn = null;
                try {
                    byte[] bytes = (jsonBody != null ? jsonBody : "{}").getBytes(StandardCharsets.UTF_8);
                    int total = bytes.length;
                    long startNs = System.nanoTime();
                    long lastEmitMs = 0;

                    conn = (HttpURLConnection) new URL(gasUrl).openConnection();
                    conn.setRequestMethod("POST");
                    conn.setInstanceFollowRedirects(false);
                    conn.setDoOutput(true);
                    conn.setConnectTimeout(30000);
                    conn.setReadTimeout(240000);
                    conn.setRequestProperty("Content-Type", "text/plain;charset=utf-8");
                    conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14)");
                    conn.setFixedLengthStreamingMode(total);

                    try (OutputStream os = conn.getOutputStream()) {
                        int offset = 0;
                        int chunkSize = 16384;
                        while (offset < total) {
                            int len = Math.min(chunkSize, total - offset);
                            os.write(bytes, offset, len);
                            offset += len;
                            long nowMs = System.currentTimeMillis();
                            if (nowMs - lastEmitMs >= 120 || offset >= total) {
                                lastEmitMs = nowMs;
                                double elapsedSec = Math.max(0.1, (System.nanoTime() - startNs) / 1_000_000_000.0);
                                double speedBps = offset / elapsedSec;
                                evalJsOnUi("window.__onNativeUploadProgress && window.__onNativeUploadProgress("
                                    + JSONObject.quote(reqId) + "," + offset + "," + total + "," + speedBps + ");");
                            }
                        }
                        os.flush();
                    }

                    int status = conn.getResponseCode();
                    int finalStatus = status;
                    byte[] respBytes;

                    if (status == HttpURLConnection.HTTP_MOVED_PERM
                            || status == HttpURLConnection.HTTP_MOVED_TEMP
                            || status == HttpURLConnection.HTTP_SEE_OTHER
                            || status == 307 || status == 308) {
                        String loc = conn.getHeaderField("Location");
                        conn.disconnect();
                        conn = null;
                        if (loc != null && !loc.trim().isEmpty()) {
                            String nextUrl = new URL(new URL(gasUrl), loc).toString();
                            HttpFetchResult r = followGetRedirects(nextUrl);
                            finalStatus = r.statusCode;
                            respBytes = r.body;
                        } else {
                            respBytes = "{\"success\":false,\"error\":\"Redirect vuoto dal server Apps Script\"}".getBytes(StandardCharsets.UTF_8);
                        }
                    } else {
                        InputStream is = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
                        respBytes = readAllBytes(is);
                        if (is != null) is.close();
                        conn.disconnect();
                        conn = null;
                    }

                    boolean ok = (finalStatus >= 200 && finalStatus < 300);
                    String b64Resp = Base64.encodeToString(respBytes, Base64.NO_WRAP);
                    evalJsOnUi("window.__onNativeUploadDone && window.__onNativeUploadDone("
                        + JSONObject.quote(reqId) + "," + ok + "," + JSONObject.quote(b64Resp) + ");");
                } catch (Exception ex) {
                    String errMsg = ex.getMessage() != null ? ex.getMessage() : ex.toString();
                    String b64Err = Base64.encodeToString(errMsg.getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP);
                    evalJsOnUi("window.__onNativeUploadDone && window.__onNativeUploadDone("
                        + JSONObject.quote(reqId) + ",false," + JSONObject.quote(b64Err) + ");");
                } finally {
                    if (conn != null) {
                        try { conn.disconnect(); } catch (Exception ignored) {}
                    }
                }
            }).start();
        }

        @JavascriptInterface
        public void fetchUrlAsync(final String reqId, final String urlStr, final boolean asDataUrl) {
            new Thread(() -> {
                try {
                    HttpFetchResult r = followGetRedirects(urlStr);
                    if (r.statusCode >= 200 && r.statusCode < 300 && r.body != null && r.body.length > 0) {
                        if (asDataUrl) {
                            String ctype = (r.contentType != null ? r.contentType : "").toLowerCase();
                            int semi = ctype.indexOf(';');
                            if (semi >= 0) ctype = ctype.substring(0, semi).trim();
                            if (ctype.startsWith("image/") || ctype.startsWith("audio/") || ctype.startsWith("video/")) {
                                String b64 = Base64.encodeToString(r.body, Base64.NO_WRAP);
                                String dataUrl = "data:" + ctype + ";base64," + b64;
                                evalJsOnUi("window.__onNativeFetchDone && window.__onNativeFetchDone("
                                    + JSONObject.quote(reqId) + ",true," + JSONObject.quote(dataUrl) + ");");
                                return;
                            }
                            evalJsOnUi("window.__onNativeFetchDone && window.__onNativeFetchDone("
                                + JSONObject.quote(reqId) + ",false,\"\");");
                            return;
                        } else {
                            String b64Text = Base64.encodeToString(r.body, Base64.NO_WRAP);
                            evalJsOnUi("window.__onNativeFetchDone && window.__onNativeFetchDone("
                                + JSONObject.quote(reqId) + ",true," + JSONObject.quote(b64Text) + ");");
                            return;
                        }
                    }
                } catch (Exception ignored) {}
                evalJsOnUi("window.__onNativeFetchDone && window.__onNativeFetchDone("
                    + JSONObject.quote(reqId) + ",false,\"\");");
            }).start();
        }

        @JavascriptInterface
        public void shareStoryToApp(final String base64DataUrl, final String caption, final String target) {
            try {
                String raw = base64DataUrl != null ? base64DataUrl : "";
                boolean isVideo = raw.startsWith("data:video/");
                boolean isJpeg = raw.startsWith("data:image/jpeg") || raw.startsWith("data:image/jpg");
                String mimeType = isJpeg ? "image/jpeg" : "image/png";
                String ext = isJpeg ? ".jpg" : ".png";
                if (isVideo) {
                    int semi = raw.indexOf(';');
                    String headerMime = (semi > 5) ? raw.substring(5, semi).toLowerCase() : "video/mp4";
                    if (headerMime.contains("webm")) {
                        mimeType = "video/webm";
                        ext = ".webm";
                    } else {
                        mimeType = "video/mp4";
                        ext = ".mp4";
                    }
                }

                String cleanB64 = raw;
                int commaIdx = cleanB64.indexOf(",");
                if (commaIdx >= 0) {
                    cleanB64 = cleanB64.substring(commaIdx + 1);
                }
                byte[] bytes = Base64.decode(cleanB64, Base64.DEFAULT);
                File outFile = new File(getCacheDir(), "storia_giancani_" + System.currentTimeMillis() + ext);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(bytes);
                    fos.flush();
                }

                final Uri contentUri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    outFile
                );
                final String finalMime = mimeType;

                runOnUiThread(() -> {
                    try {
                        if (caption != null && !caption.isEmpty()) {
                            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                            if (cm != null) {
                                cm.setPrimaryClip(ClipData.newPlainText("Immobiliare Giancani", caption));
                            }
                        }

                        if ("instagram_stories".equals(target) && isPackageInstalled("com.instagram.android")) {
                            if (!"video/webm".equals(finalMime)) {
                                try {
                                    Intent igStory = new Intent("com.instagram.share.ADD_TO_STORY");
                                    igStory.setDataAndType(contentUri, finalMime);
                                    igStory.putExtra("source_application", getPackageName());
                                    igStory.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                    grantUriPermission("com.instagram.android", contentUri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                    if (igStory.resolveActivity(getPackageManager()) != null) {
                                        startActivity(igStory);
                                        return;
                                    }
                                } catch (Exception ignored) {}
                            }
                            try {
                                Intent igSend = new Intent(Intent.ACTION_SEND);
                                igSend.setType(finalMime);
                                igSend.putExtra(Intent.EXTRA_STREAM, contentUri);
                                igSend.putExtra(Intent.EXTRA_TEXT, caption);
                                igSend.setPackage("com.instagram.android");
                                igSend.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                grantUriPermission("com.instagram.android", contentUri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                startActivity(igSend);
                                return;
                            } catch (Exception ignored) {}
                        }

                        if ("facebook_stories".equals(target) && isPackageInstalled("com.facebook.katana")) {
                            try {
                                Intent fbSend = new Intent(Intent.ACTION_SEND);
                                fbSend.setType(finalMime);
                                fbSend.putExtra(Intent.EXTRA_STREAM, contentUri);
                                fbSend.putExtra(Intent.EXTRA_TEXT, caption);
                                fbSend.setPackage("com.facebook.katana");
                                fbSend.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                grantUriPermission("com.facebook.katana", contentUri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                startActivity(fbSend);
                                return;
                            } catch (Exception ignored) {}
                        }

                        if ("whatsapp".equals(target) || "whatsapp_channel".equals(target)) {
                            String waPkg = isPackageInstalled("com.whatsapp")
                                ? "com.whatsapp"
                                : (isPackageInstalled("com.whatsapp.w4b") ? "com.whatsapp.w4b" : null);
                            if (waPkg != null) {
                                try {
                                    Intent waSend = new Intent(Intent.ACTION_SEND);
                                    waSend.setType(finalMime);
                                    waSend.putExtra(Intent.EXTRA_STREAM, contentUri);
                                    waSend.putExtra(Intent.EXTRA_TEXT, caption);
                                    waSend.setPackage(waPkg);
                                    waSend.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                    grantUriPermission(waPkg, contentUri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                    startActivity(waSend);
                                    return;
                                } catch (Exception ignored) {}
                            }
                        }

                        if ("tiktok".equals(target)) {
                            String ttPkg = isPackageInstalled("com.zhiliaoapp.musically")
                                ? "com.zhiliaoapp.musically"
                                : (isPackageInstalled("com.ss.android.ugc.trill") ? "com.ss.android.ugc.trill" : null);
                            if (ttPkg != null) {
                                try {
                                    Intent ttSend = new Intent(Intent.ACTION_SEND);
                                    ttSend.setType(finalMime);
                                    ttSend.putExtra(Intent.EXTRA_STREAM, contentUri);
                                    ttSend.putExtra(Intent.EXTRA_TEXT, caption);
                                    ttSend.setPackage(ttPkg);
                                    ttSend.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                    grantUriPermission(ttPkg, contentUri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                    startActivity(ttSend);
                                    return;
                                } catch (Exception ignored) {}
                            }
                        }

                        Intent chooser = new Intent(Intent.ACTION_SEND);
                        chooser.setType(finalMime);
                        chooser.putExtra(Intent.EXTRA_STREAM, contentUri);
                        chooser.putExtra(Intent.EXTRA_TEXT, caption);
                        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(Intent.createChooser(chooser, "Pubblica Storia — Immobiliare Giancani"));
                    } catch (Exception ex) {
                        Toast.makeText(MainActivity.this, "Errore condivisione: " + ex.getMessage(), Toast.LENGTH_SHORT).show();
                    }
                });
            } catch (Exception e) {
                runOnUiThread(() ->
                    Toast.makeText(MainActivity.this, "Impossibile preparare il file storia: " + e.getMessage(), Toast.LENGTH_SHORT).show()
                );
            }
        }
    }
}
