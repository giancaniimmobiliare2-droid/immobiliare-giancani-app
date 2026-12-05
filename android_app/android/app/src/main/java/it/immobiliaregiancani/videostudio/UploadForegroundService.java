package it.immobiliaregiancani.videostudio;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;
import org.json.JSONObject;

public class UploadForegroundService extends Service {
    public static final String CHANNEL_UPLOAD = "drive_upload_bg_channel";
    public static final int NOTIF_ID_UPLOAD = 9101;
    public static final int NOTIF_ID_DONE = 9102;
    public static final String PREFS_NAME = "giancani_bg_upload";
    public static final String PREFS_KEY_STATE = "last_state";

    private ExecutorService executor;
    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;
    private final AtomicBoolean isProcessing = new AtomicBoolean(false);

    static class HttpFetchResult {
        int statusCode;
        String contentType;
        byte[] body;
    }

    static byte[] readAllBytes(InputStream is) throws IOException {
        if (is == null) return new byte[0];
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = is.read(buf)) != -1) {
            baos.write(buf, 0, n);
        }
        return baos.toByteArray();
    }

    static HttpFetchResult followGetRedirects(String urlStr) throws IOException {
        String current = urlStr;
        for (int hop = 0; hop < 6; hop++) {
            HttpURLConnection c = (HttpURLConnection) new URL(current).openConnection();
            c.setRequestMethod("GET");
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(30000);
            c.setReadTimeout(240000);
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

    static File getQueueDir(Context ctx) {
        File dir = new File(ctx.getFilesDir(), "upload_queue");
        if (!dir.exists()) {
            dir.mkdirs();
        }
        return dir;
    }

    static void saveState(Context ctx, JSONObject state) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            sp.edit().putString(PREFS_KEY_STATE, state.toString()).apply();
        } catch (Exception ignored) {}
    }

    static String loadState(Context ctx) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            return sp.getString(PREFS_KEY_STATE, "{}");
        } catch (Exception ignored) {
            return "{}";
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        executor = Executors.newSingleThreadExecutor();
        createUploadChannel();
        startForegroundNotification("📤 Preparazione caricamento su Google Drive...", 0, true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String folderName = intent != null ? intent.getStringExtra("folderName") : "Immobile";
        if (folderName == null || folderName.trim().isEmpty()) folderName = "Immobile";
        startForegroundNotification("📤 Caricamento in corso: " + folderName, 2, false);

        if (isProcessing.compareAndSet(false, true)) {
            acquireLocks();
            final String finalFolder = folderName;
            executor.execute(() -> processQueue(finalFolder));
        }
        return START_REDELIVER_INTENT;
    }

    @Override
    public void onTimeout(int startId, int fgsType) {
        releaseLocks();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_DETACH);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        releaseLocks();
        if (executor != null) {
            executor.shutdownNow();
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void createUploadChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_UPLOAD,
                "Caricamento Foto e Video su Drive",
                NotificationManager.IMPORTANCE_LOW
            );
            ch.setDescription("Mantiene attivo il caricamento su Google Drive anche a schermo spento o app chiusa");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
    }

    private PendingIntent getOpenAppIntent() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(
            this,
            9101,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private void startForegroundNotification(String text, int pct, boolean indeterminate) {
        Notification notif = buildProgressNotification("📤 Upload Google Drive (Background)", text, pct, indeterminate);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID_UPLOAD, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(NOTIF_ID_UPLOAD, notif);
        }
    }

    private void updateProgressNotification(String title, String text, int pct) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        nm.notify(NOTIF_ID_UPLOAD, buildProgressNotification(title, text, pct, false));
    }

    private Notification buildProgressNotification(String title, String text, int pct, boolean indeterminate) {
        return new NotificationCompat.Builder(this, CHANNEL_UPLOAD)
            .setSmallIcon(android.R.drawable.stat_sys_upload)
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setProgress(100, Math.max(0, Math.min(100, pct)), indeterminate)
            .setContentIntent(getOpenAppIntent())
            .build();
    }

    private void showCompletionNotification(String title, String text) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        Notification doneNotif = new NotificationCompat.Builder(this, CHANNEL_UPLOAD)
            .setSmallIcon(android.R.drawable.stat_sys_upload_done)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setOngoing(false)
            .setAutoCancel(true)
            .setContentIntent(getOpenAppIntent())
            .build();
        nm.notify(NOTIF_ID_DONE, doneNotif);
    }

    private void acquireLocks() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "giancani:DriveUploadWakeLock");
                wakeLock.setReferenceCounted(false);
                wakeLock.acquire(30 * 60 * 1000L);
            }
        } catch (Exception ignored) {}

        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                wifiLock = wm.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "giancani:DriveUploadWifiLock");
                wifiLock.setReferenceCounted(false);
                wifiLock.acquire();
            }
        } catch (Exception ignored) {}
    }

    private void releaseLocks() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        } catch (Exception ignored) {}
        try {
            if (wifiLock != null && wifiLock.isHeld()) wifiLock.release();
        } catch (Exception ignored) {}
    }

    private static String readFileUtf8(File f) throws IOException {
        try (FileInputStream fis = new FileInputStream(f)) {
            return new String(readAllBytes(fis), StandardCharsets.UTF_8);
        }
    }

    private String postJsonWithProgress(String gasUrl, String jsonBody, long itemBytes, UploadProgressListener listener) throws IOException {
        byte[] bytes = (jsonBody != null ? jsonBody : "{}").getBytes(StandardCharsets.UTF_8);
        int total = bytes.length;
        long startNs = System.nanoTime();
        long lastEmitMs = 0;

        HttpURLConnection conn = null;
        try {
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
                    if (nowMs - lastEmitMs >= 250 || offset >= total) {
                        lastEmitMs = nowMs;
                        double elapsedSec = Math.max(0.1, (System.nanoTime() - startNs) / 1_000_000_000.0);
                        double speedBps = offset / elapsedSec;
                        double approxItemSpeed = itemBytes > 0 ? ((double) itemBytes * ((double) offset / Math.max(1, total))) / elapsedSec : speedBps;
                        int pct = (int) Math.min(99, Math.round((offset * 100.0) / Math.max(1, total)));
                        if (listener != null) listener.onProgress(pct, Math.max(speedBps, approxItemSpeed));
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
                    throw new IOException("Redirect vuoto dal server Apps Script");
                }
            } else {
                InputStream is = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
                respBytes = readAllBytes(is);
                if (is != null) is.close();
                conn.disconnect();
                conn = null;
            }

            if (finalStatus < 200 || finalStatus >= 300) {
                throw new IOException("HTTP " + finalStatus);
            }
            return new String(respBytes, StandardCharsets.UTF_8);
        } finally {
            if (conn != null) {
                try { conn.disconnect(); } catch (Exception ignored) {}
            }
        }
    }

    private interface UploadProgressListener {
        void onProgress(int itemPct, double speedBps);
    }

    private void processQueue(String initialFolder) {
        long batchStartMs = System.currentTimeMillis();
        String folderName = initialFolder;
        File qDir = getQueueDir(this);

        File[] rawFiles = qDir.listFiles((dir, name) -> name.endsWith(".json"));
        if (rawFiles == null || rawFiles.length == 0) {
            isProcessing.set(false);
            releaseLocks();
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
            stopSelf();
            return;
        }

        Arrays.sort(rawFiles, Comparator.comparing(File::getName));
        List<File> queueFiles = new ArrayList<>(Arrays.asList(rawFiles));
        int total = queueFiles.size();
        long totalBytesAll = 0;

        JSONArray itemsState = new JSONArray();
        for (int i = 0; i < total; i++) {
            try {
                JSONObject qObj = new JSONObject(readFileUtf8(queueFiles.get(i)));
                long db = qObj.optLong("displayBytes", 0);
                totalBytesAll += db;
                JSONObject st = new JSONObject();
                st.put("idx", qObj.optInt("idx", i));
                st.put("name", qObj.optString("fileName", "file_" + (i + 1)));
                st.put("bytes", db);
                st.put("status", "pending");
                st.put("stanza", "");
                st.put("url", "");
                st.put("tipo", "foto");
                st.put("error", "");
                itemsState.put(st);
            } catch (Exception e) {
                JSONObject st = new JSONObject();
                try {
                    st.put("idx", i);
                    st.put("name", queueFiles.get(i).getName());
                    st.put("bytes", 0);
                    st.put("status", "pending");
                } catch (Exception ignored) {}
                itemsState.put(st);
            }
        }

        int successCount = 0;
        int failCount = 0;
        long completedBytesBefore = 0;
        double speedSum = 0;
        int speedSamples = 0;
        String lastTabName = "";
        String lastFolderUrl = "";
        String lastSheetUrl = "";

        for (int i = 0; i < queueFiles.size(); i++) {
            File qFile = queueFiles.get(i);
            JSONObject itemState = itemsState.optJSONObject(i);
            String fileName = itemState != null ? itemState.optString("name", "file") : "file";
            long itemBytes = itemState != null ? itemState.optLong("bytes", 0) : 0;

            try {
                if (itemState != null) itemState.put("status", "uploading");
                JSONObject qObj = new JSONObject(readFileUtf8(qFile));
                String gasUrl = qObj.optString("gasUrl", "");
                String payloadJson = qObj.optString("payloadJson", "{}");
                String qFolder = qObj.optString("folderName", "");
                if (!qFolder.isEmpty()) folderName = qFolder;

                final int curI = i;
                final long curBytesBefore = completedBytesBefore;
                final long curTotalBytes = totalBytesAll;
                final String curFileName = fileName;
                final String curFolderFinal = folderName;

                UploadProgressListener listener = (itemPct, speedBps) -> {
                    int globalPct = (int) Math.min(99, Math.round(((curI + (itemPct / 100.0)) / Math.max(1, total)) * 100.0));
                    String speedTxt = speedBps >= 1048576.0
                        ? String.format(Locale.US, "%.2f MB/s", speedBps / 1048576.0)
                        : String.format(Locale.US, "%.0f KB/s", speedBps / 1024.0);
                    updateProgressNotification(
                        "📤 Drive (" + (curI + 1) + "/" + total + "): " + curFolderFinal,
                        curFileName + " • " + itemPct + "% (" + speedTxt + ")",
                        globalPct
                    );
                    try {
                        JSONObject snap = buildStateJson(true, false, curFolderFinal, total, curI,
                            0, 0, curTotalBytes, curBytesBefore + Math.round(itemBytes * (itemPct / 100.0)),
                            speedBps, (System.currentTimeMillis() - batchStartMs) / 1000.0,
                            "", "", "", itemsState, curI, itemPct, speedBps);
                        MainActivity.emitBgUploadEvent("window.__onBgUploadProgress", snap.toString());
                    } catch (Exception ignored) {}
                };

                String respText;
                try {
                    respText = postJsonWithProgress(gasUrl, payloadJson, itemBytes, listener);
                } catch (IOException firstNetErr) {
                    if (payloadJson.length() > 4 * 1024 * 1024) {
                        throw firstNetErr;
                    }
                    respText = postJsonWithProgress(gasUrl, payloadJson, itemBytes, listener);
                }

                String trimmedResp = respText != null ? respText.trim() : "";
                if (!trimmedResp.startsWith("{")) {
                    throw new IOException("Risposta non valida dal server Drive (" + trimmedResp.substring(0, Math.min(80, trimmedResp.length())).replaceAll("\\s+", " ") + ")");
                }
                JSONObject respJson = new JSONObject(trimmedResp);
                if (respJson.optBoolean("success", false)) {
                    successCount++;
                    String stanza = respJson.optString("stanza", "");
                    String fileUrl = respJson.optString("url", "");
                    String tipoMedia = respJson.optString("tipo", "foto");
                    if (!respJson.optString("tabName", "").isEmpty()) lastTabName = respJson.optString("tabName");
                    if (!respJson.optString("cartellaImmobileUrl", "").isEmpty()) lastFolderUrl = respJson.optString("cartellaImmobileUrl");
                    if (!respJson.optString("sheetUrl", "").isEmpty()) lastSheetUrl = respJson.optString("sheetUrl");
                    if (itemState != null) {
                        itemState.put("status", "ok");
                        itemState.put("stanza", stanza);
                        itemState.put("url", fileUrl);
                        itemState.put("tipo", tipoMedia);
                    }
                } else {
                    failCount++;
                    String errMsg = respJson.optString("error", "Errore Apps Script");
                    if (itemState != null) {
                        itemState.put("status", "fail");
                        itemState.put("error", errMsg);
                    }
                }
            } catch (Exception ex) {
                failCount++;
                String errMsg = ex.getMessage() != null ? ex.getMessage() : ex.toString();
                if (itemState != null) {
                    try {
                        itemState.put("status", "fail");
                        itemState.put("error", errMsg);
                    } catch (Exception ignored) {}
                }
            } finally {
                completedBytesBefore += itemBytes;
                double elapsedItem = Math.max(0.2, (System.currentTimeMillis() - batchStartMs) / 1000.0);
                double avgSoFar = completedBytesBefore / elapsedItem;
                speedSum += avgSoFar;
                speedSamples++;
                try { qFile.delete(); } catch (Exception ignored) {}

                try {
                    JSONObject stepState = buildStateJson(true, false, folderName, total, i + 1,
                        successCount, failCount, totalBytesAll, completedBytesBefore,
                        speedSamples > 0 ? (speedSum / speedSamples) : 0,
                        (System.currentTimeMillis() - batchStartMs) / 1000.0,
                        lastTabName, lastFolderUrl, lastSheetUrl, itemsState, i, 100, avgSoFar);
                    saveState(this, stepState);
                    MainActivity.emitBgUploadEvent("window.__onBgUploadProgress", stepState.toString());
                } catch (Exception ignored) {}
            }
        }

        double totalSec = Math.max(0.2, (System.currentTimeMillis() - batchStartMs) / 1000.0);
        double avgSpeed = speedSamples > 0 ? (speedSum / speedSamples) : (totalBytesAll / totalSec);

        try {
            JSONObject finalState = buildStateJson(false, true, folderName, total, total,
                successCount, failCount, totalBytesAll, totalBytesAll,
                avgSpeed, totalSec, lastTabName, lastFolderUrl, lastSheetUrl,
                itemsState, total - 1, 100, avgSpeed);
            saveState(this, finalState);
            MainActivity.emitBgUploadEvent("window.__onBgUploadComplete", finalState.toString());
        } catch (Exception ignored) {}

        String doneTitle = failCount == 0
            ? "✅ Upload Drive completato (" + successCount + "/" + total + ")"
            : "⚠️ Upload Drive parziale (" + successCount + "/" + total + " OK)";
        String doneBody = failCount == 0
            ? "Tutti i " + total + " file sono stati salvati su Google Drive per " + folderName + ". — Immobiliare Giancani"
            : successCount + " caricati, " + failCount + " non caricati per " + folderName + ". Apri l'app per riprovare. — Immobiliare Giancani";

        isProcessing.set(false);
        releaseLocks();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        showCompletionNotification(doneTitle, doneBody);
        stopSelf();
    }

    private JSONObject buildStateJson(
            boolean running, boolean finished, String folderName,
            int total, int doneCount, int successCount, int failCount,
            long totalBytes, long uploadedBytes, double avgSpeedBps, double elapsedSec,
            String lastTabName, String lastFolderUrl, String lastSheetUrl,
            JSONArray items, int currentIdx, int currentPct, double currentSpeedBps) throws Exception {
        JSONObject obj = new JSONObject();
        obj.put("running", running);
        obj.put("finished", finished);
        obj.put("folderName", folderName);
        obj.put("total", total);
        obj.put("doneCount", doneCount);
        obj.put("successCount", successCount);
        obj.put("failCount", failCount);
        obj.put("totalBytes", totalBytes);
        obj.put("uploadedBytes", uploadedBytes);
        obj.put("avgSpeedBps", avgSpeedBps);
        obj.put("elapsedSec", elapsedSec);
        obj.put("lastTabName", lastTabName);
        obj.put("lastFolderUrl", lastFolderUrl);
        obj.put("lastSheetUrl", lastSheetUrl);
        obj.put("items", items);
        obj.put("currentIdx", currentIdx);
        obj.put("currentPct", currentPct);
        obj.put("currentSpeedBps", currentSpeedBps);
        obj.put("updatedAt", System.currentTimeMillis());
        return obj;
    }
}
