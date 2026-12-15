package it.immobiliaregiancani.videostudio;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageDecoder;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.ContactsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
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
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final String CHANNEL_BADGE = BackgroundPollReceiver.CHANNEL_BADGE_V2;
    private static final int NOTIF_ID_BADGE = BackgroundPollReceiver.NOTIF_ID_BADGE;
    private static final int REQ_PERMISSIONS = 1001;
    private static final int REQ_GALLERY_PERMS = 1002;
    private static final int REQ_PICK_GPHOTOS = 1003;
    private static WeakReference<MainActivity> activeInstance = new WeakReference<>(null);
    private PowerManager.WakeLock prepWakeLock;
    private volatile int pendingNavStep = -1;
    private volatile String pendingNavSub = "";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        activeInstance = new WeakReference<>(this);
        captureNavIntent(getIntent());

        requestAppPermissionsIfNeeded();
        createNotificationChannels();
        scheduleDailyNovitaAlarm(8, 15);
        BackgroundPollReceiver.schedulePeriodicPoll(this);

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new GiancaniNativeBridge(), "GiancaniNative");
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureNavIntent(intent);
        if (pendingNavStep >= 0) {
            int s = pendingNavStep;
            String sub = pendingNavSub != null ? pendingNavSub : "";
            pendingNavStep = -1;
            pendingNavSub = "";
            evalJsOnUi("window.__onNativeNavigate && window.__onNativeNavigate("
                + s + "," + JSONObject.quote(sub) + ");");
        }
    }

    private void captureNavIntent(Intent intent) {
        if (intent == null) return;
        int step = intent.getIntExtra("openStep", -1);
        String sub = intent.getStringExtra("openSub");
        if (step >= 0) {
            pendingNavStep = step;
            pendingNavSub = sub != null ? sub : "";
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_GALLERY_PERMS) {
            boolean granted = hasGalleryAccess(this);
            String mode = getGalleryAccessModeStatic(this);
            evalJsOnUi("window.__onGalleryPermissionResult && window.__onGalleryPermissionResult(" + granted + "," + JSONObject.quote(mode) + ");");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_PICK_GPHOTOS) {
            if (resultCode != RESULT_OK || data == null) {
                evalJsOnUi("window.__onGalleryScanProgress && window.__onGalleryScanProgress({\"phase\":\"done\",\"pct\":100,\"cancelled\":true});");
                return;
            }
            final List<Uri> pickedUris = new ArrayList<>();
            try {
                ClipData clip = data.getClipData();
                if (clip != null) {
                    for (int i = 0; i < clip.getItemCount(); i++) {
                        Uri u = clip.getItemAt(i).getUri();
                        if (u != null) pickedUris.add(u);
                    }
                } else if (data.getData() != null) {
                    pickedUris.add(data.getData());
                }
            } catch (Exception ignored) {}

            new Thread(() -> processGooglePhotosPickedUris(pickedUris)).start();
        }
    }

    private void processGooglePhotosPickedUris(List<Uri> pickedUris) {
        try {
            int total = pickedUris != null ? pickedUris.size() : 0;
            if (total == 0) {
                evalJsOnUi("window.__onGalleryScanProgress && window.__onGalleryScanProgress({\"phase\":\"done\",\"pct\":100,\"cancelled\":true});");
                return;
            }
            class GPic {
                String id, uri, name;
                long ts, size;
            }
            List<GPic> items = new ArrayList<>();
            SimpleDateFormat exifFmt = new SimpleDateFormat("yyyy:MM:dd HH:mm:ss", Locale.US);
            for (int i = 0; i < total; i++) {
                Uri u = pickedUris.get(i);
                try {
                    getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                } catch (Exception ignored) {}

                String name = "google_foto_" + (i + 1) + ".jpg";
                long sz = 0L;
                long ts = 0L;
                try (Cursor c = getContentResolver().query(u, null, null, null, null)) {
                    if (c != null && c.moveToFirst()) {
                        int iName = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                        int iSize = c.getColumnIndex(OpenableColumns.SIZE);
                        int iMod = c.getColumnIndex("last_modified");
                        int iTaken = c.getColumnIndex(MediaStore.Images.Media.DATE_TAKEN);
                        if (iName >= 0 && c.getString(iName) != null) name = c.getString(iName);
                        if (iSize >= 0) sz = c.getLong(iSize);
                        if (iTaken >= 0 && c.getLong(iTaken) > 1000000000000L) ts = c.getLong(iTaken);
                        else if (iMod >= 0 && c.getLong(iMod) > 0) ts = c.getLong(iMod);
                    }
                } catch (Exception ignored) {}

                if (ts <= 0L) {
                    try (InputStream is = getContentResolver().openInputStream(u)) {
                        if (is != null) {
                            ExifInterface exif = new ExifInterface(is);
                            String dt = exif.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL);
                            if (dt == null) dt = exif.getAttribute(ExifInterface.TAG_DATETIME);
                            if (dt != null) {
                                Date d = exifFmt.parse(dt.trim());
                                if (d != null) ts = d.getTime();
                            }
                        }
                    } catch (Exception ignored) {}
                }
                if (ts <= 0L) ts = System.currentTimeMillis() - ((long) (total - i) * 1000L);

                GPic gp = new GPic();
                gp.id = "gphoto_" + Math.abs((u.toString() + "_" + sz).hashCode());
                gp.uri = u.toString();
                gp.name = name;
                gp.size = sz;
                gp.ts = ts;
                items.add(gp);

                int pct = Math.min(95, Math.max(5, Math.round(((i + 1) * 90f) / total)));
                evalJsOnUi("window.__onGalleryScanProgress && window.__onGalleryScanProgress("
                    + "{\"phase\":\"gphoto\",\"pct\":" + pct + ",\"scanned\":" + (i + 1) + ",\"total\":" + total + ",\"folder\":\"Google Foto Cloud\"});");
            }

            Collections.sort(items, (a, b) -> Long.compare(a.ts, b.ts));
            List<List<GPic>> sessions = new ArrayList<>();
            List<GPic> cur = new ArrayList<>();
            long gapMs = 45L * 60L * 1000L;
            for (GPic g : items) {
                if (cur.isEmpty()) {
                    cur.add(g);
                } else {
                    GPic prev = cur.get(cur.size() - 1);
                    if (Math.abs(g.ts - prev.ts) <= gapMs) cur.add(g);
                    else {
                        sessions.add(cur);
                        cur = new ArrayList<>();
                        cur.add(g);
                    }
                }
            }
            if (!cur.isEmpty()) sessions.add(cur);
            Collections.reverse(sessions);

            JSONArray outGroups = new JSONArray();
            for (List<GPic> grp : sessions) {
                JSONArray arr = new JSONArray();
                for (GPic p : grp) {
                    JSONObject po = new JSONObject();
                    po.put("id", p.id);
                    po.put("uri", p.uri);
                    po.put("name", p.name);
                    po.put("ts", p.ts);
                    po.put("size", p.size);
                    arr.put(po);
                }
                GPic first = grp.get(0);
                GPic last = grp.get(grp.size() - 1);
                JSONObject go = new JSONObject();
                go.put("groupId", "GP_" + first.id + "_" + grp.size());
                go.put("bucket", "Google Foto Cloud");
                go.put("folderName", "Google Foto Cloud");
                go.put("startTs", first.ts);
                go.put("endTs", last.ts);
                go.put("count", grp.size());
                go.put("unseenCount", grp.size());
                go.put("photos", arr);
                outGroups.put(go);
            }

            JSONObject stats = new JSONObject();
            stats.put("totalCursor", total);
            stats.put("validPhotos", items.size());
            stats.put("rawGroupsFound", outGroups.length());
            stats.put("alreadySeenGroups", 0);
            stats.put("accessMode", "google_photos");

            JSONObject payload = new JSONObject();
            payload.put("ok", true);
            payload.put("source", "google_photos");
            payload.put("permissionGranted", true);
            payload.put("groups", outGroups);
            payload.put("stats", stats);
            evalJsOnUi("window.__onGalleryScanSessions && window.__onGalleryScanSessions(" + JSONObject.quote(payload.toString()) + ");");
        } catch (Exception ex) {
            try {
                JSONObject errObj = new JSONObject();
                errObj.put("ok", false);
                errObj.put("error", ex.getMessage() != null ? ex.getMessage() : ex.toString());
                evalJsOnUi("window.__onGalleryScanSessions && window.__onGalleryScanSessions(" + JSONObject.quote(errObj.toString()) + ");");
            } catch (Exception ignored) {}
        }
    }

    public static String getGalleryAccessModeStatic(Context ctx) {
        if (ctx == null) return "none";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_IMAGES) == PackageManager.PERMISSION_GRANTED) {
                return "full";
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE
                    && ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED) == PackageManager.PERMISSION_GRANTED) {
                return "limited";
            }
            return "none";
        }
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED
            ? "full" : "none";
    }

    public static boolean hasGalleryAccess(Context ctx) {
        return !"none".equals(getGalleryAccessModeStatic(ctx));
    }

    public static JSONArray scanGallerySessionsSync(Context ctx, int maxDays, int minPhotosPerGroup, Set<String> seenIds) {
        return scanGallerySessionsWithStats(ctx, maxDays, minPhotosPerGroup, seenIds, null, false);
    }

    private static void emitNativeScanProgress(String phase, int pct, int scanned, int total, int valid, String folder, int groupsCount) {
        MainActivity act = activeInstance != null ? activeInstance.get() : null;
        if (act == null) return;
        try {
            JSONObject p = new JSONObject();
            p.put("phase", phase);
            p.put("pct", Math.max(0, Math.min(100, pct)));
            p.put("scanned", scanned);
            p.put("total", total);
            p.put("valid", valid);
            p.put("folder", folder != null ? folder : "");
            p.put("groups", groupsCount);
            act.evalJsOnUi("window.__onGalleryScanProgress && window.__onGalleryScanProgress(" + p.toString() + ");");
        } catch (Exception ignored) {}
    }

    public static JSONArray scanGallerySessionsWithStats(Context ctx, int maxDays, int minPhotosPerGroup, Set<String> seenIds, JSONObject outStats, boolean emitProgress) {
        long cutoffMs = System.currentTimeMillis() - (Math.max(1, maxDays) * 24L * 60L * 60L * 1000L);
        return scanGallerySessionsRangeWithStats(ctx, cutoffMs, 0L, minPhotosPerGroup, seenIds, outStats, emitProgress);
    }

    public static JSONArray scanGallerySessionsRangeWithStats(Context ctx, long startMs, long endMs, int minPhotosPerGroup, Set<String> seenIds, JSONObject outStats, boolean emitProgress) {
        JSONArray outGroups = new JSONArray();
        if (ctx == null || !hasGalleryAccess(ctx)) return outGroups;
        int totalCursor = 0;
        int skippedScreenshot = 0;
        int skippedSmall = 0;
        int skippedOld = 0;
        int rawGroupsFound = 0;
        int alreadySeenGroups = 0;
        Set<String> bucketsVisited = new HashSet<>();
        try {
            if (emitProgress) emitNativeScanProgress("init", 4, 0, 0, 0, "Ricerca in Galleria...", 0);
            long cutoffMs = startMs > 0L ? startMs : (System.currentTimeMillis() - (3650L * 24L * 60L * 60L * 1000L));
            long cutoffSec = cutoffMs / 1000L;
            List<String> projList = new ArrayList<>();
            projList.add(MediaStore.Images.Media._ID);
            projList.add(MediaStore.Images.Media.DISPLAY_NAME);
            projList.add(MediaStore.Images.Media.BUCKET_DISPLAY_NAME);
            projList.add(MediaStore.Images.Media.DATE_TAKEN);
            projList.add(MediaStore.Images.Media.DATE_MODIFIED);
            projList.add(MediaStore.Images.Media.DATE_ADDED);
            projList.add(MediaStore.Images.Media.SIZE);
            projList.add(MediaStore.Images.Media.WIDTH);
            projList.add(MediaStore.Images.Media.HEIGHT);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                projList.add(MediaStore.Images.Media.RELATIVE_PATH);
            }
            String selection = MediaStore.Images.Media.DATE_TAKEN + " >= ? OR "
                + MediaStore.Images.Media.DATE_MODIFIED + " >= ? OR "
                + MediaStore.Images.Media.DATE_ADDED + " >= ?";
            String[] selArgs = new String[]{ String.valueOf(cutoffMs), String.valueOf(cutoffSec), String.valueOf(cutoffSec) };

            class PhotoRec {
                long id, ts, size;
                int w, h;
                String name, bucket, uri;
            }
            List<PhotoRec> allPhotos = new ArrayList<>();
            try (Cursor cur = ctx.getContentResolver().query(
                    MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                    projList.toArray(new String[0]),
                    selection,
                    selArgs,
                    MediaStore.Images.Media.DATE_MODIFIED + " ASC")) {
                if (cur != null) {
                    totalCursor = cur.getCount();
                    int cId = cur.getColumnIndex(MediaStore.Images.Media._ID);
                    int cName = cur.getColumnIndex(MediaStore.Images.Media.DISPLAY_NAME);
                    int cBucket = cur.getColumnIndex(MediaStore.Images.Media.BUCKET_DISPLAY_NAME);
                    int cTaken = cur.getColumnIndex(MediaStore.Images.Media.DATE_TAKEN);
                    int cMod = cur.getColumnIndex(MediaStore.Images.Media.DATE_MODIFIED);
                    int cAdd = cur.getColumnIndex(MediaStore.Images.Media.DATE_ADDED);
                    int cSize = cur.getColumnIndex(MediaStore.Images.Media.SIZE);
                    int cW = cur.getColumnIndex(MediaStore.Images.Media.WIDTH);
                    int cH = cur.getColumnIndex(MediaStore.Images.Media.HEIGHT);
                    int cRel = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ? cur.getColumnIndex(MediaStore.Images.Media.RELATIVE_PATH) : -1;

                    int rowIdx = 0;
                    while (cur.moveToNext()) {
                        rowIdx++;
                        long id = (cId >= 0) ? cur.getLong(cId) : 0L;
                        String name = (cName >= 0 && cur.getString(cName) != null) ? cur.getString(cName) : ("foto_" + id + ".jpg");
                        String bucket = (cBucket >= 0 && cur.getString(cBucket) != null) ? cur.getString(cBucket) : "Galleria";
                        String relPath = (cRel >= 0 && cur.getString(cRel) != null) ? cur.getString(cRel) : "";
                        String lowCheck = (bucket + " " + relPath + " " + name).toLowerCase(Locale.ROOT);
                        if (lowCheck.contains("screenshot") || lowCheck.contains("schermate") || lowCheck.contains("trashed")) {
                            skippedScreenshot++;
                            continue;
                        }
                        long sz = (cSize >= 0) ? cur.getLong(cSize) : 0L;
                        int w = (cW >= 0) ? cur.getInt(cW) : 0;
                        int h = (cH >= 0) ? cur.getInt(cH) : 0;
                        if (sz > 0 && sz < 10000) { skippedSmall++; continue; }
                        if (w > 0 && h > 0 && w < 200 && h < 200) { skippedSmall++; continue; }

                        long dtTaken = (cTaken >= 0) ? cur.getLong(cTaken) : 0L;
                        if (dtTaken > 1000000000L && dtTaken < 1000000000000L) dtTaken *= 1000L;
                        long dtMod = (cMod >= 0) ? cur.getLong(cMod) * 1000L : 0L;
                        long dtAdd = (cAdd >= 0) ? cur.getLong(cAdd) * 1000L : 0L;
                        long ts = (dtTaken > 1000000000000L) ? dtTaken : (dtMod > 1000000000000L ? dtMod : dtAdd);
                        if (ts > 0 && (ts < cutoffMs || (endMs > 0L && ts > endMs))) { skippedOld++; continue; }
                        if (ts <= 0) ts = System.currentTimeMillis();

                        bucketsVisited.add(bucket);
                        PhotoRec pr = new PhotoRec();
                        pr.id = id;
                        pr.ts = ts;
                        pr.size = sz;
                        pr.w = w;
                        pr.h = h;
                        pr.name = name;
                        pr.bucket = bucket;
                        pr.uri = ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id).toString();
                        allPhotos.add(pr);

                        if (emitProgress && (rowIdx == 1 || rowIdx % 30 == 0 || rowIdx == totalCursor)) {
                            int pct = totalCursor > 0 ? Math.min(82, 8 + Math.round((rowIdx * 74f) / totalCursor)) : 45;
                            emitNativeScanProgress("scan", pct, rowIdx, totalCursor, allPhotos.size(), bucket, 0);
                        }
                    }
                }
            }

            // Riordina sempre in Java per (Cartella, Timestamp reale) così le foto senza EXIF DATE_TAKEN non rompono le sequenze
            Collections.sort(allPhotos, (a, b) -> {
                int bc = a.bucket.compareToIgnoreCase(b.bucket);
                if (bc != 0) return bc;
                return Long.compare(a.ts, b.ts);
            });

            if (emitProgress) emitNativeScanProgress("group", 88, totalCursor, totalCursor, allPhotos.size(), "Analisi sequenze >4 foto...", 0);

            List<List<PhotoRec>> groups = new ArrayList<>();
            List<PhotoRec> current = new ArrayList<>();
            long gapMaxMs = 45L * 60L * 1000L; // max 45 min tra scatti consecutivi nella stessa cartella/immobile
            for (PhotoRec pr : allPhotos) {
                if (current.isEmpty()) {
                    current.add(pr);
                } else {
                    PhotoRec prev = current.get(current.size() - 1);
                    boolean sameBucket = pr.bucket.equalsIgnoreCase(prev.bucket);
                    long delta = Math.abs(pr.ts - prev.ts);
                    if (sameBucket && delta <= gapMaxMs) {
                        current.add(pr);
                    } else {
                        if (current.size() >= minPhotosPerGroup) groups.add(current);
                        current = new ArrayList<>();
                        current.add(pr);
                    }
                }
            }
            if (current.size() >= minPhotosPerGroup) groups.add(current);
            rawGroupsFound = groups.size();

            // Ordina i gruppi dal più recente al più vecchio (fino a 1 anno fa)
            Collections.sort(groups, (g1, g2) -> Long.compare(g2.get(g2.size() - 1).ts, g1.get(g1.size() - 1).ts));

            for (List<PhotoRec> grp : groups) {
                int unseenCount = 0;
                JSONArray photosArr = new JSONArray();
                for (PhotoRec pr : grp) {
                    String pid = String.valueOf(pr.id);
                    if (seenIds == null || !seenIds.contains(pid)) {
                        unseenCount++;
                    }
                    JSONObject po = new JSONObject();
                    po.put("id", pid);
                    po.put("uri", pr.uri);
                    po.put("name", pr.name);
                    po.put("ts", pr.ts);
                    po.put("size", pr.size);
                    po.put("w", pr.w);
                    po.put("h", pr.h);
                    photosArr.put(po);
                }
                if (unseenCount == 0) {
                    alreadySeenGroups++;
                    continue; // Gruppo già esaminato in passato: non ripresentarlo più
                }
                PhotoRec first = grp.get(0);
                PhotoRec last = grp.get(grp.size() - 1);
                JSONObject go = new JSONObject();
                go.put("groupId", "GRP_" + first.id + "_" + last.id + "_" + grp.size());
                go.put("bucket", first.bucket);
                go.put("folderName", first.bucket);
                go.put("startTs", first.ts);
                go.put("endTs", last.ts);
                go.put("count", grp.size());
                go.put("unseenCount", unseenCount);
                go.put("photos", photosArr);
                outGroups.put(go);
                if (outGroups.length() >= 120) break;
            }
            if (outStats != null) {
                outStats.put("totalCursor", totalCursor);
                outStats.put("validPhotos", allPhotos.size());
                outStats.put("skippedScreenshot", skippedScreenshot);
                outStats.put("skippedSmall", skippedSmall);
                outStats.put("skippedOld", skippedOld);
                outStats.put("rawGroupsFound", rawGroupsFound);
                outStats.put("alreadySeenGroups", alreadySeenGroups);
                outStats.put("bucketsCount", bucketsVisited.size());
                outStats.put("accessMode", getGalleryAccessModeStatic(ctx));
            }
            if (emitProgress) emitNativeScanProgress("done", 100, totalCursor, totalCursor, allPhotos.size(), "Controllo completato", outGroups.length());
        } catch (Exception ignored) {}
        return outGroups;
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
        BackgroundPollReceiver.ensureChannels(this);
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

    static void emitBgUploadEvent(final String jsFn, final String jsonPayload) {
        MainActivity act = activeInstance.get();
        if (act == null || act.isFinishing()) return;
        act.evalJsOnUi("if(" + jsFn + "){" + jsFn + "(" + JSONObject.quote(jsonPayload) + ");}");
    }

    private void releasePrepLockInternal() {
        try {
            if (prepWakeLock != null && prepWakeLock.isHeld()) {
                prepWakeLock.release();
            }
        } catch (Exception ignored) {}
    }

    @Override
    public void onDestroy() {
        releasePrepLockInternal();
        if (activeInstance.get() == this) {
            activeInstance = new WeakReference<>(null);
        }
        super.onDestroy();
    }

    public class GiancaniNativeBridge {
        @JavascriptInterface
        public void updateAnnunciBadge(int count) {
            int safeCount = Math.max(0, count);
            try {
                getSharedPreferences(BackgroundPollReceiver.PREFS_MONITOR, Context.MODE_PRIVATE)
                    .edit()
                    .putInt(BackgroundPollReceiver.KEY_LAST_UNREAD_COUNT, safeCount)
                    .apply();
            } catch (Exception ignored) {}
            BackgroundPollReceiver.ensureChannels(MainActivity.this);
            BackgroundPollReceiver.postOrClearCacciatoriBadge(
                MainActivity.this,
                safeCount,
                0,
                "",
                "",
                false
            );
        }

        @JavascriptInterface
        public void syncCacciatoriMonitorState(String localMemJson, String promossiJson, String agenzieIdJson, String agenzieTelJson) {
            try {
                getSharedPreferences(BackgroundPollReceiver.PREFS_MONITOR, Context.MODE_PRIVATE)
                    .edit()
                    .putString(BackgroundPollReceiver.KEY_LOCAL_MEM, localMemJson != null ? localMemJson : "{}")
                    .putString(BackgroundPollReceiver.KEY_PROMOSSI, promossiJson != null ? promossiJson : "[]")
                    .putString(BackgroundPollReceiver.KEY_AGENZIE_ID, agenzieIdJson != null ? agenzieIdJson : "[]")
                    .putString(BackgroundPollReceiver.KEY_AGENZIE_TEL, agenzieTelJson != null ? agenzieTelJson : "[]")
                    .apply();
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public String consumePendingRoute() {
            if (pendingNavStep < 0) return "";
            try {
                JSONObject obj = new JSONObject();
                obj.put("step", pendingNavStep);
                obj.put("sub", pendingNavSub != null ? pendingNavSub : "");
                pendingNavStep = -1;
                pendingNavSub = "";
                return obj.toString();
            } catch (Exception ex) {
                return "";
            }
        }

        @JavascriptInterface
        public void triggerBackgroundPollNow() {
            BackgroundPollReceiver.performBackgroundSyncAsync(getApplicationContext(), null);
        }

        @JavascriptInterface
        public void clearSeenNotification(String type) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if ("novita".equals(type) || "grafiche".equals(type)) {
                nm.cancel(DailyNovitaReceiver.NOTIF_ID_NOVITA);
            } else {
                nm.cancel(NOTIF_ID_BADGE);
                LauncherBadgeHelper.applyBadge(MainActivity.this, 0);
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
        public boolean hasGalleryPermission() {
            return hasGalleryAccess(MainActivity.this);
        }

        @JavascriptInterface
        public String getGalleryAccessMode() {
            return getGalleryAccessModeStatic(MainActivity.this);
        }

        @JavascriptInterface
        public void askGalleryPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                    ActivityCompat.requestPermissions(
                        MainActivity.this,
                        new String[]{
                            Manifest.permission.READ_MEDIA_IMAGES,
                            Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED
                        },
                        REQ_GALLERY_PERMS
                    );
                } else {
                    String perm = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU)
                        ? Manifest.permission.READ_MEDIA_IMAGES
                        : Manifest.permission.READ_EXTERNAL_STORAGE;
                    ActivityCompat.requestPermissions(MainActivity.this, new String[]{perm}, REQ_GALLERY_PERMS);
                }
            });
        }

        @JavascriptInterface
        public void openGooglePhotosPickerAsync() {
            runOnUiThread(() -> {
                try {
                    Intent intent;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        intent = new Intent(MediaStore.ACTION_PICK_IMAGES);
                        intent.setType("image/*");
                        intent.putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, 100);
                    } else {
                        intent = new Intent(Intent.ACTION_GET_CONTENT);
                        intent.setType("image/*");
                        intent.addCategory(Intent.CATEGORY_OPENABLE);
                        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                    }
                    startActivityForResult(intent, REQ_PICK_GPHOTOS);
                } catch (Exception ex) {
                    try {
                        Intent fallback = new Intent(Intent.ACTION_GET_CONTENT);
                        fallback.setType("image/*");
                        fallback.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                        startActivityForResult(Intent.createChooser(fallback, "Scegli foto da Google Foto"), REQ_PICK_GPHOTOS);
                    } catch (Exception ex2) {
                        Toast.makeText(MainActivity.this, "Impossibile aprire Google Foto: " + ex2.getMessage(), Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }

        @JavascriptInterface
        public void openAmazonPhotosPickerAsync() {
            runOnUiThread(() -> {
                try {
                    Intent docIntent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    docIntent.setType("image/*");
                    docIntent.addCategory(Intent.CATEGORY_OPENABLE);
                    docIntent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    docIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                    startActivityForResult(Intent.createChooser(docIntent, "Scegli foto da Amazon Photos / Cloud"), REQ_PICK_GPHOTOS);
                } catch (Exception ex) {
                    try {
                        Intent fb = new Intent(Intent.ACTION_GET_CONTENT);
                        fb.setType("image/*");
                        fb.addCategory(Intent.CATEGORY_OPENABLE);
                        fb.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                        startActivityForResult(Intent.createChooser(fb, "Scegli foto da Amazon Photos / Cloud"), REQ_PICK_GPHOTOS);
                    } catch (Exception ex2) {
                        Toast.makeText(MainActivity.this, "Impossibile aprire Amazon Photos: " + ex2.getMessage(), Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }

        @JavascriptInterface
        public void scanGalleryRangeAsync(final long startMs, final long endMs, final int minPhotos, final String seenIdsJson) {
            new Thread(() -> {
                try {
                    Set<String> seenSet = new HashSet<>();
                    if (seenIdsJson != null && !seenIdsJson.trim().isEmpty()) {
                        JSONArray arr = new JSONArray(seenIdsJson);
                        for (int i = 0; i < arr.length(); i++) {
                            seenSet.add(String.valueOf(arr.get(i)));
                        }
                    }
                    syncGallerySeenIds(seenIdsJson);
                    JSONObject stats = new JSONObject();
                    JSONArray groups = scanGallerySessionsRangeWithStats(
                        MainActivity.this,
                        startMs,
                        endMs,
                        minPhotos > 0 ? minPhotos : 5,
                        seenSet,
                        stats,
                        true
                    );
                    JSONObject payload = new JSONObject();
                    payload.put("ok", true);
                    payload.put("source", "mediastore_range");
                    payload.put("permissionGranted", hasGalleryAccess(MainActivity.this));
                    payload.put("groups", groups);
                    payload.put("stats", stats);
                    evalJsOnUi("window.__onGalleryScanSessions && window.__onGalleryScanSessions(" + JSONObject.quote(payload.toString()) + ");");
                } catch (Exception ex) {
                    try {
                        JSONObject errObj = new JSONObject();
                        errObj.put("ok", false);
                        errObj.put("error", ex.getMessage() != null ? ex.getMessage() : ex.toString());
                        evalJsOnUi("window.__onGalleryScanSessions && window.__onGalleryScanSessions(" + JSONObject.quote(errObj.toString()) + ");");
                    } catch (Exception ignored) {}
                }
            }).start();
        }

        @JavascriptInterface
        public void syncGallerySeenIds(String seenIdsJson) {
            try {
                getSharedPreferences(BackgroundPollReceiver.PREFS_MONITOR, Context.MODE_PRIVATE)
                    .edit()
                    .putString("gallery_seen_ids_json", seenIdsJson != null ? seenIdsJson : "[]")
                    .apply();
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void scanGalleryLastYearAsync(final int maxDays, final int minPhotos, final String seenIdsJson) {
            new Thread(() -> {
                try {
                    Set<String> seenSet = new HashSet<>();
                    if (seenIdsJson != null && !seenIdsJson.trim().isEmpty()) {
                        JSONArray arr = new JSONArray(seenIdsJson);
                        for (int i = 0; i < arr.length(); i++) {
                            seenSet.add(String.valueOf(arr.get(i)));
                        }
                    }
                    syncGallerySeenIds(seenIdsJson);
                    JSONObject stats = new JSONObject();
                    JSONArray groups = scanGallerySessionsWithStats(
                        MainActivity.this,
                        maxDays > 0 ? maxDays : 365,
                        minPhotos > 0 ? minPhotos : 5,
                        seenSet,
                        stats,
                        true
                    );
                    JSONObject payload = new JSONObject();
                    payload.put("ok", true);
                    payload.put("source", "mediastore");
                    payload.put("permissionGranted", hasGalleryAccess(MainActivity.this));
                    payload.put("groups", groups);
                    payload.put("stats", stats);
                    final String outStr = payload.toString();
                    evalJsOnUi("window.__onGalleryScanSessions && window.__onGalleryScanSessions(" + JSONObject.quote(outStr) + ");");
                } catch (Exception ex) {
                    try {
                        JSONObject errObj = new JSONObject();
                        errObj.put("ok", false);
                        errObj.put("error", ex.getMessage() != null ? ex.getMessage() : ex.toString());
                        final String errStr = errObj.toString();
                        evalJsOnUi("window.__onGalleryScanSessions && window.__onGalleryScanSessions(" + JSONObject.quote(errStr) + ");");
                    } catch (Exception ignored) {}
                }
            }).start();
        }

        @JavascriptInterface
        public String getGalleryPhotoBase64(String contentUriStr, int maxDim, int quality) {
            if (contentUriStr == null || contentUriStr.trim().isEmpty() || !hasGalleryAccess(MainActivity.this)) {
                return "";
            }
            try {
                Uri uri = Uri.parse(contentUriStr);
                int targetDim = Math.max(120, Math.min(2000, maxDim > 0 ? maxDim : 320));
                int q = Math.max(40, Math.min(95, quality > 0 ? quality : 78));
                Bitmap bmp = null;

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    ImageDecoder.Source src = ImageDecoder.createSource(getContentResolver(), uri);
                    bmp = ImageDecoder.decodeBitmap(src, (decoder, info, source) -> {
                        int w = info.getSize().getWidth();
                        int h = info.getSize().getHeight();
                        int longest = Math.max(w, h);
                        if (longest > targetDim && longest > 0) {
                            float ratio = (float) targetDim / (float) longest;
                            decoder.setTargetSize(Math.max(1, Math.round(w * ratio)), Math.max(1, Math.round(h * ratio)));
                        }
                        decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                    });
                } else {
                    BitmapFactory.Options bounds = new BitmapFactory.Options();
                    bounds.inJustDecodeBounds = true;
                    try (InputStream is1 = getContentResolver().openInputStream(uri)) {
                        BitmapFactory.decodeStream(is1, null, bounds);
                    }
                    int sample = 1;
                    int longest = Math.max(bounds.outWidth, bounds.outHeight);
                    while (longest / sample > targetDim * 2) sample *= 2;
                    BitmapFactory.Options opts = new BitmapFactory.Options();
                    opts.inSampleSize = sample;
                    try (InputStream is2 = getContentResolver().openInputStream(uri)) {
                        bmp = BitmapFactory.decodeStream(is2, null, opts);
                    }
                    if (bmp != null) {
                        int bw = bmp.getWidth();
                        int bh = bmp.getHeight();
                        int bl = Math.max(bw, bh);
                        if (bl > targetDim && bl > 0) {
                            float r = (float) targetDim / (float) bl;
                            Bitmap scaled = Bitmap.createScaledBitmap(bmp, Math.max(1, Math.round(bw * r)), Math.max(1, Math.round(bh * r)), true);
                            if (scaled != bmp) bmp.recycle();
                            bmp = scaled;
                        }
                    }
                }
                if (bmp == null) return "";
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                bmp.compress(Bitmap.CompressFormat.JPEG, q, baos);
                bmp.recycle();
                String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                return "data:image/jpeg;base64," + b64;
            } catch (Exception ex) {
                return "";
            }
        }

        private String normalizeSmsPhone(String raw) {
            if (raw == null) return "";
            String trimmed = raw.trim();
            boolean hasPlus = trimmed.startsWith("+");
            String digits = trimmed.replaceAll("[^0-9]", "");
            if (digits.isEmpty()) return "";
            if (hasPlus) return "+" + digits;
            if (digits.length() == 10 && digits.startsWith("3")) return "+39" + digits;
            if (digits.startsWith("39") && digits.length() >= 11) return "+" + digits;
            return digits;
        }

        @JavascriptInterface
        public void openSmsComposer(final String phoneNumber, final String message) {
            final String dest = normalizeSmsPhone(phoneNumber);
            runOnUiThread(() -> {
                try {
                    Intent smsIntent = new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + Uri.encode(dest)));
                    smsIntent.putExtra("sms_body", message != null ? message : "");
                    smsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(smsIntent);
                } catch (Exception ex) {
                    Toast.makeText(MainActivity.this, "Impossibile aprire app SMS: " + ex.getMessage(), Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void openWhatsAppShare(final String phoneNumber, final String message) {
            final String rawDigits = phoneNumber != null ? phoneNumber.replaceAll("[^0-9]", "") : "";
            final String normalizedWa = (!rawDigits.isEmpty() && rawDigits.length() == 10 && rawDigits.startsWith("3"))
                ? ("39" + rawDigits)
                : rawDigits;
            final String msgText = message != null ? message : "";
            runOnUiThread(() -> {
                try {
                    if (!normalizedWa.isEmpty()) {
                        Uri waUri = Uri.parse("https://wa.me/" + normalizedWa + "?text=" + Uri.encode(msgText));
                        Intent waIntent = new Intent(Intent.ACTION_VIEW, waUri);
                        waIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(waIntent);
                        return;
                    }
                    String waPkg = isPackageInstalled("com.whatsapp")
                        ? "com.whatsapp"
                        : (isPackageInstalled("com.whatsapp.w4b") ? "com.whatsapp.w4b" : null);
                    Intent sendIntent = new Intent(Intent.ACTION_SEND);
                    sendIntent.setType("text/plain");
                    sendIntent.putExtra(Intent.EXTRA_TEXT, msgText);
                    if (waPkg != null) sendIntent.setPackage(waPkg);
                    sendIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(waPkg != null ? sendIntent : Intent.createChooser(sendIntent, "Condividi PDF su WhatsApp"));
                } catch (Exception ex) {
                    Toast.makeText(MainActivity.this, "Impossibile aprire WhatsApp: " + ex.getMessage(), Toast.LENGTH_SHORT).show();
                }
            });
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
                            UploadForegroundService.HttpFetchResult r = UploadForegroundService.followGetRedirects(nextUrl);
                            finalStatus = r.statusCode;
                            respBytes = r.body;
                        } else {
                            respBytes = "{\"success\":false,\"error\":\"Redirect vuoto dal server Apps Script\"}".getBytes(StandardCharsets.UTF_8);
                        }
                    } else {
                        InputStream is = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
                        respBytes = UploadForegroundService.readAllBytes(is);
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
                    UploadForegroundService.HttpFetchResult r = UploadForegroundService.followGetRedirects(urlStr);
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
        public void acquireUploadPrepLock() {
            try {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm == null) return;
                if (prepWakeLock == null) {
                    prepWakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "giancani:UploadPrepWakeLock");
                    prepWakeLock.setReferenceCounted(false);
                }
                prepWakeLock.acquire(3 * 60 * 1000L);
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void releaseUploadPrepLock() {
            releasePrepLockInternal();
        }

        @JavascriptInterface
        public void clearBackgroundUploadQueue() {
            try {
                File dir = UploadForegroundService.getQueueDir(MainActivity.this);
                File[] existing = dir.listFiles();
                if (existing != null) {
                    for (File f : existing) {
                        f.delete();
                    }
                }
                UploadForegroundService.saveState(MainActivity.this, new JSONObject());
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public String enqueueBackgroundUploadItem(int idx, String fileName, long displayBytes, String folderName, String gasUrl, String payloadJson) {
            try {
                File dir = UploadForegroundService.getQueueDir(MainActivity.this);
                File outFile = new File(dir, String.format(Locale.US, "%04d_item.json", idx));
                JSONObject wrapper = new JSONObject();
                wrapper.put("idx", idx);
                wrapper.put("fileName", fileName != null ? fileName : ("file_" + idx));
                wrapper.put("displayBytes", displayBytes);
                wrapper.put("folderName", folderName != null ? folderName : "Immobile");
                wrapper.put("gasUrl", gasUrl);
                wrapper.put("payloadJson", payloadJson);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(wrapper.toString().getBytes(StandardCharsets.UTF_8));
                    fos.flush();
                }
                return "OK";
            } catch (Exception ex) {
                return ex.getMessage() != null ? ex.getMessage() : ex.toString();
            }
        }

        @JavascriptInterface
        public void startBackgroundUploadService(String folderName) {
            Intent svc = new Intent(MainActivity.this, UploadForegroundService.class);
            svc.putExtra("folderName", folderName != null ? folderName : "Immobile");
            ContextCompat.startForegroundService(MainActivity.this, svc);
            releasePrepLockInternal();
        }

        @JavascriptInterface
        public String getBackgroundUploadStatus() {
            return UploadForegroundService.loadState(MainActivity.this);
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
