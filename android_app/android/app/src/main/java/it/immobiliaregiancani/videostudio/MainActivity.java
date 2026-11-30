package it.immobiliaregiancani.videostudio;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.util.Calendar;

public class MainActivity extends BridgeActivity {
    private static final String CHANNEL_BADGE = "annunci_badge_channel";
    private static final int NOTIF_ID_BADGE = 9001;
    private static final int REQ_POST_NOTIF = 1001;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        requestNotificationPermissionIfNeeded();
        createNotificationChannels();
        scheduleDailyNovitaAlarm(8, 40);

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new GiancaniNativeBridge(), "GiancaniNative");
        }
    }

    private void requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                    this,
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    REQ_POST_NOTIF
                );
            }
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

    public class GiancaniNativeBridge {
        @JavascriptInterface
        public void updateAnnunciBadge(int count) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            if (count <= 0) {
                nm.cancel(NOTIF_ID_BADGE);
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
        public void scheduleDailyNovita(int hour, int minute) {
            scheduleDailyNovitaAlarm(hour, minute);
        }

        @JavascriptInterface
        public String getAppVersion() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "2026.11.30";
            }
        }
    }
}
