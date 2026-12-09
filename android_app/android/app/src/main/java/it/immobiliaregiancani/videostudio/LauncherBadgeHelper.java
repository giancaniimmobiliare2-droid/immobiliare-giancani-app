package it.immobiliaregiancani.videostudio;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Bundle;

/**
 * Best-effort launcher badge helper for Samsung, Xiaomi, Sony, LG, HTC, Huawei, OPPO, ZUK, etc.
 * Android 8+ also shows the notification badge dot/count automatically via NotificationCompat.setNumber(count)
 * on notification channels with IMPORTANCE_DEFAULT+ and setShowBadge(true).
 */
public final class LauncherBadgeHelper {
    private LauncherBadgeHelper() {}

    public static void applyBadge(Context context, int rawCount) {
        if (context == null) return;
        final int count = Math.max(0, rawCount);
        final String pkg = context.getPackageName();
        final String launcherClass = getLauncherClassName(context);

        try {
            // Samsung & LG TouchWiz/OneUI fallback
            Intent iSam = new Intent("android.intent.action.BADGE_COUNT_UPDATE");
            iSam.putExtra("badge_count", count);
            iSam.putExtra("badge_count_package_name", pkg);
            if (launcherClass != null) {
                iSam.putExtra("badge_count_class_name", launcherClass);
            }
            context.sendBroadcast(iSam);
        } catch (Exception ignored) {}

        try {
            // Sony Xperia
            Intent iSony = new Intent("com.sonyericsson.home.action.UPDATE_BADGE");
            iSony.putExtra("com.sonyericsson.home.intent.extra.badge.PACKAGE_NAME", pkg);
            if (launcherClass != null) {
                iSony.putExtra("com.sonyericsson.home.intent.extra.badge.ACTIVITY_NAME", launcherClass);
            }
            iSony.putExtra("com.sonyericsson.home.intent.extra.badge.MESSAGE", count > 0 ? String.valueOf(count) : "");
            iSony.putExtra("com.sonyericsson.home.intent.extra.badge.SHOW_MESSAGE", count > 0);
            context.sendBroadcast(iSony);
        } catch (Exception ignored) {}

        try {
            // HTC Sense
            if (launcherClass != null) {
                Intent iHtc = new Intent("com.htc.launcher.action.UPDATE_SHORTCUT");
                iHtc.putExtra("packagename", pkg);
                iHtc.putExtra("count", count);
                context.sendBroadcast(iHtc);

                Intent iHtcBadge = new Intent("com.htc.launcher.action.SET_NOTIFICATION");
                iHtcBadge.putExtra("com.htc.launcher.extra.COMPONENT", new ComponentName(pkg, launcherClass).flattenToShortString());
                iHtcBadge.putExtra("com.htc.launcher.extra.COUNT", count);
                context.sendBroadcast(iHtcBadge);
            }
        } catch (Exception ignored) {}

        try {
            // Huawei EMUI
            if (launcherClass != null) {
                Bundle bun = new Bundle();
                bun.putString("package", pkg);
                bun.putString("class", launcherClass);
                bun.putInt("badgenumber", count);
                context.getContentResolver().call(
                    Uri.parse("content://com.huawei.android.launcher.settings/badge/"),
                    "change_badge",
                    null,
                    bun
                );
            }
        } catch (Exception ignored) {}

        try {
            // OPPO / ColorOS
            Bundle extras = new Bundle();
            extras.putInt("app_badge_count", count);
            context.getContentResolver().call(
                Uri.parse("content://com.android.badge/badge"),
                "setAppBadgeCount",
                null,
                extras
            );
        } catch (Exception ignored) {}
    }

    private static String getLauncherClassName(Context context) {
        try {
            PackageManager pm = context.getPackageManager();
            Intent intent = new Intent(Intent.ACTION_MAIN);
            intent.addCategory(Intent.CATEGORY_LAUNCHER);
            intent.setPackage(context.getPackageName());
            ResolveInfo info = pm.resolveActivity(intent, 0);
            if (info != null && info.activityInfo != null) {
                return info.activityInfo.name;
            }
        } catch (Exception ignored) {}
        return MainActivity.class.getName();
    }
}
