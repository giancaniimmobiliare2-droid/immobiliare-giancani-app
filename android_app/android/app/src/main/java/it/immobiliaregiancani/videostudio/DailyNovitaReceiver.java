package it.immobiliaregiancani.videostudio;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Sveglia mattutina post-08:00: invece di mostrare una notifica fissa alla cieca,
 * interroga realmente storie_oggi.json e cacciatore_db.json e notifica SOLO se il
 * Bot Grafiche 08:00 ha pubblicato con successo (oppure aggiorna il badge Cacciatori).
 */
public class DailyNovitaReceiver extends BroadcastReceiver {
    public static final int NOTIF_ID_NOVITA = 8001;

    @Override
    public void onReceive(Context context, Intent intent) {
        final PendingResult pendingResult = goAsync();
        BackgroundPollReceiver.performBackgroundSyncAsync(context.getApplicationContext(), pendingResult);
    }
}
