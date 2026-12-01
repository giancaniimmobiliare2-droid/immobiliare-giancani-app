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
import android.widget.Toast;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;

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
        public void shareStoryToApp(final String base64DataUrl, final String caption, final String target) {
            try {
                String cleanB64 = base64DataUrl != null ? base64DataUrl : "";
                int commaIdx = cleanB64.indexOf(",");
                if (commaIdx >= 0) {
                    cleanB64 = cleanB64.substring(commaIdx + 1);
                }
                byte[] bytes = Base64.decode(cleanB64, Base64.DEFAULT);
                File outFile = new File(getCacheDir(), "storia_giancani_" + System.currentTimeMillis() + ".png");
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(bytes);
                    fos.flush();
                }

                final Uri contentUri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    outFile
                );

                runOnUiThread(() -> {
                    try {
                        if (caption != null && !caption.isEmpty()) {
                            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                            if (cm != null) {
                                cm.setPrimaryClip(ClipData.newPlainText("Immobiliare Giancani", caption));
                            }
                        }

                        if ("instagram_stories".equals(target) && isPackageInstalled("com.instagram.android")) {
                            Intent igStory = new Intent("com.instagram.share.ADD_TO_STORY");
                            igStory.setDataAndType(contentUri, "image/png");
                            igStory.putExtra("source_application", getPackageName());
                            igStory.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            grantUriPermission("com.instagram.android", contentUri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            if (igStory.resolveActivity(getPackageManager()) != null) {
                                startActivity(igStory);
                                return;
                            }
                            Intent igSend = new Intent(Intent.ACTION_SEND);
                            igSend.setType("image/png");
                            igSend.putExtra(Intent.EXTRA_STREAM, contentUri);
                            igSend.putExtra(Intent.EXTRA_TEXT, caption);
                            igSend.setPackage("com.instagram.android");
                            igSend.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            startActivity(igSend);
                            return;
                        }

                        if ("facebook_stories".equals(target) && isPackageInstalled("com.facebook.katana")) {
                            Intent fbStory = new Intent("com.facebook.stories.ADD_TO_STORY");
                            fbStory.setDataAndType(contentUri, "image/png");
                            fbStory.putExtra("com.facebook.platform.extra.APPLICATION_ID", "234931856561526");
                            fbStory.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            grantUriPermission("com.facebook.katana", contentUri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            if (fbStory.resolveActivity(getPackageManager()) != null) {
                                startActivity(fbStory);
                                return;
                            }
                            Intent fbSend = new Intent(Intent.ACTION_SEND);
                            fbSend.setType("image/png");
                            fbSend.putExtra(Intent.EXTRA_STREAM, contentUri);
                            fbSend.putExtra(Intent.EXTRA_TEXT, caption);
                            fbSend.setPackage("com.facebook.katana");
                            fbSend.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            startActivity(fbSend);
                            return;
                        }

                        if ("whatsapp".equals(target) || "whatsapp_channel".equals(target)) {
                            String waPkg = isPackageInstalled("com.whatsapp")
                                ? "com.whatsapp"
                                : (isPackageInstalled("com.whatsapp.w4b") ? "com.whatsapp.w4b" : null);
                            if (waPkg != null) {
                                Intent waSend = new Intent(Intent.ACTION_SEND);
                                waSend.setType("image/png");
                                waSend.putExtra(Intent.EXTRA_STREAM, contentUri);
                                waSend.putExtra(Intent.EXTRA_TEXT, caption);
                                waSend.setPackage(waPkg);
                                waSend.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                startActivity(waSend);
                                return;
                            }
                        }

                        if ("tiktok".equals(target)) {
                            String ttPkg = isPackageInstalled("com.zhiliaoapp.musically")
                                ? "com.zhiliaoapp.musically"
                                : (isPackageInstalled("com.ss.android.ugc.trill") ? "com.ss.android.ugc.trill" : null);
                            if (ttPkg != null) {
                                Intent ttSend = new Intent(Intent.ACTION_SEND);
                                ttSend.setType("image/png");
                                ttSend.putExtra(Intent.EXTRA_STREAM, contentUri);
                                ttSend.putExtra(Intent.EXTRA_TEXT, caption);
                                ttSend.setPackage(ttPkg);
                                ttSend.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                startActivity(ttSend);
                                return;
                            }
                        }

                        Intent chooser = new Intent(Intent.ACTION_SEND);
                        chooser.setType("image/png");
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
                    Toast.makeText(MainActivity.this, "Impossibile preparare l'immagine: " + e.getMessage(), Toast.LENGTH_SHORT).show()
                );
            }
        }
    }
}
