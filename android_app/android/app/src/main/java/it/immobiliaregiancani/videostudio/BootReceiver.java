package it.immobiliaregiancani.videostudio;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.util.Calendar;

/**
 * Riattiva i controlli in background (badge Cacciatori e notifica Bot Grafiche 08:00)
 * dopo il riavvio del telefono o dopo un aggiornamento dell'APK.
 */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        BackgroundPollReceiver.ensureChannels(context);
        BackgroundPollReceiver.schedulePeriodicPoll(context);

        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am != null) {
                Intent iNovita = new Intent(context, DailyNovitaReceiver.class);
                PendingIntent pi = PendingIntent.getBroadcast(
                    context,
                    840,
                    iNovita,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                Calendar cal = Calendar.getInstance();
                cal.set(Calendar.HOUR_OF_DAY, 8);
                cal.set(Calendar.MINUTE, 15);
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
        } catch (Exception ignored) {}

        final PendingResult pr = goAsync();
        BackgroundPollReceiver.performBackgroundSyncAsync(context.getApplicationContext(), pr);
    }
}
