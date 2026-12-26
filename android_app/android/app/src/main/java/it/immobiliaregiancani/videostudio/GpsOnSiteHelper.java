package it.immobiliaregiancani.videostudio;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.Looper;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import org.json.JSONObject;

public class GpsOnSiteHelper {

    public static final int REQ_LOCATION_PERMS = 1009;
    private static LocationListener activeListener = null;

    public static boolean hasPermission(Context ctx) {
        if (ctx == null) return false;
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    public static void stopGps(Context ctx) {
        if (ctx == null) return;
        try {
            LocationManager lm = (LocationManager) ctx.getSystemService(Context.LOCATION_SERVICE);
            if (lm != null && activeListener != null) {
                lm.removeUpdates(activeListener);
            }
        } catch (Exception ignored) {}
        activeListener = null;
    }

    private static void emit(final WebView wv, double lat, double lon, float acc, boolean live) {
        if (wv == null) return;
        try {
            final JSONObject o = new JSONObject();
            o.put("ok", true);
            o.put("lat", lat);
            o.put("lon", lon);
            o.put("acc", (double) acc);
            o.put("live", live);
            final String js = "window.__onNativeGpsUpdate && window.__onNativeGpsUpdate(" + o.toString() + ");";
            wv.post(() -> wv.evaluateJavascript(js, null));
        } catch (Exception ignored) {}
    }

    private static void emitErr(final WebView wv, String msg) {
        if (wv == null) return;
        try {
            final JSONObject o = new JSONObject();
            o.put("ok", false);
            o.put("error", msg != null ? msg : "Errore GPS");
            final String js = "window.__onNativeGpsUpdate && window.__onNativeGpsUpdate(" + o.toString() + ");";
            wv.post(() -> wv.evaluateJavascript(js, null));
        } catch (Exception ignored) {}
    }

    public static void requestGps(final Activity act, final WebView wv, final boolean live) {
        if (act == null) return;
        if (!hasPermission(act)) {
            ActivityCompat.requestPermissions(
                act,
                new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION},
                REQ_LOCATION_PERMS
            );
            return;
        }
        act.runOnUiThread(() -> {
            try {
                LocationManager lm = (LocationManager) act.getSystemService(Context.LOCATION_SERVICE);
                if (lm == null) {
                    emitErr(wv, "Servizio GPS non disponibile sul dispositivo");
                    return;
                }
                Location best = null;
                String[] providers = new String[]{
                    LocationManager.GPS_PROVIDER,
                    LocationManager.NETWORK_PROVIDER,
                    LocationManager.PASSIVE_PROVIDER
                };
                for (String p : providers) {
                    try {
                        Location l = lm.getLastKnownLocation(p);
                        if (l != null && (best == null || l.getTime() > best.getTime())) {
                            best = l;
                        }
                    } catch (SecurityException | IllegalArgumentException ignored) {}
                }
                if (best != null) {
                    emit(wv, best.getLatitude(), best.getLongitude(), best.getAccuracy(), live);
                }

                stopGps(act);
                activeListener = new LocationListener() {
                    @Override
                    public void onLocationChanged(Location loc) {
                        if (loc != null) {
                            emit(wv, loc.getLatitude(), loc.getLongitude(), loc.getAccuracy(), live);
                            if (!live) {
                                stopGps(act);
                            }
                        }
                    }
                    @Override public void onStatusChanged(String provider, int status, Bundle extras) {}
                    @Override public void onProviderEnabled(String provider) {}
                    @Override public void onProviderDisabled(String provider) {}
                };

                boolean anyEnabled = false;
                try {
                    if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                        lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1500L, 1.5f, activeListener, Looper.getMainLooper());
                        anyEnabled = true;
                    }
                } catch (SecurityException | IllegalArgumentException ignored) {}
                try {
                    if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                        lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 1500L, 1.5f, activeListener, Looper.getMainLooper());
                        anyEnabled = true;
                    }
                } catch (SecurityException | IllegalArgumentException ignored) {}

                if (!anyEnabled && best == null) {
                    emitErr(wv, "Attiva la Posizione (GPS) dal menu rapido del telefono per vedere l'immobile dove ti trovi.");
                }
            } catch (Exception ex) {
                emitErr(wv, ex.getMessage());
            }
        });
    }
}
