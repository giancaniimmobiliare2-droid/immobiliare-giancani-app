package it.immobiliaregiancani.videostudio;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;

public class DailyNovitaReceiver extends BroadcastReceiver {
    public static final String CHANNEL_NOVITA = "novita_grafiche_channel";
    public static final int NOTIF_ID_NOVITA = 8400;

    @Override
    public void onReceive(Context context, Intent intent) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_NOVITA,
                "Novità Grafiche Giornaliere (08:40)",
                NotificationManager.IMPORTANCE_HIGH
            );
            ch.setDescription("Notifica giornaliera alle 08:40 con le nuove grafiche generate dal bot GitHub");
            ch.setShowBadge(true);
            nm.createNotificationChannel(ch);
        }

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(
            context,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_NOVITA)
            .setSmallIcon(android.R.drawable.ic_menu_gallery)
            .setContentTitle("🎨 Novità Grafiche Pronte — Immobiliare Giancani")
            .setContentText("Le nuove grafiche di oggi sono pronte! Tocca per aprirle e pubblicarle sui social.")
            .setStyle(new NotificationCompat.BigTextStyle()
                .bigText("Le nuove grafiche giornaliere generate dal bot GitHub per tutti gli immobili sono pronte! Tocca per aprire l'app e pubblicarle manualmente sui social. — Immobiliare Giancani"))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pi);

        nm.notify(NOTIF_ID_NOVITA, builder.build());
    }
}
