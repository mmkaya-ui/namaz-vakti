package app.namazvezikir.android.widget

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.AlarmClock

/** Telefonun kendi saat ve takvim uygulaması. */
object PhoneApps {
    /** Varsa saat uygulamasının açılış ekranı; hangisi olduğu belli değilse telefon sorar. */
    private fun clock(context: Context): Intent {
        val alarms = Intent(AlarmClock.ACTION_SHOW_ALARMS)
        val app = find(context, alarms)
        return app?.let { context.packageManager.getLaunchIntentForPackage(it) } ?: alarms
    }

    private fun calendar(context: Context, day: Long): Intent {
        val view = Intent(Intent.ACTION_VIEW, Uri.parse("content://com.android.calendar/time/${Days.at(day, 12)}"))
        return if (view.resolveActivity(context.packageManager) != null) view
        else Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_CALENDAR)
    }

    private fun find(context: Context, intent: Intent): String? = try {
        context.packageManager.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName?.takeIf { it != "android" }
    } catch (_: Exception) {
        null
    }

    private fun open(context: Context, code: Int, intent: Intent): PendingIntent = PendingIntent.getActivity(
        context, code, intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    fun openClock(context: Context): PendingIntent = open(context, 41, clock(context))
    fun openCalendar(context: Context, day: Long): PendingIntent = open(context, 42, calendar(context, day))
}
