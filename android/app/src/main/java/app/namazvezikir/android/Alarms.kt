package app.namazvezikir.android

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.os.Build

/** Kesin alarm izni varsa tam saatinde, yoksa sistemin izin verdiği en yakın anda çalışır. */
object Alarms {
    private fun manager(context: Context) = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager

    fun canBeExact(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
        return manager(context)?.canScheduleExactAlarms() == true
    }

    /** Ekran kapalıyken de çalışır; yalnızca kullanıcının başlattığı süreli zikir için. */
    fun setExactWakeup(context: Context, atMs: Long, intent: PendingIntent) {
        val am = manager(context) ?: return
        try {
            when {
                Build.VERSION.SDK_INT < Build.VERSION_CODES.M -> am.setExact(AlarmManager.RTC_WAKEUP, atMs, intent)
                canBeExact(context) -> am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, intent)
                else -> am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, intent)
            }
        } catch (_: SecurityException) {
            am.set(AlarmManager.RTC_WAKEUP, atMs, intent)
        }
    }

    /**
     * Telefonu uyandırmaz: telefon uyuyorsa ekran açıldığında çalışır. Widget'lar için.
     * "AllowWhileIdle" olmayan alarmı pil tasarrufu, ekran açıkken bile bekletir ve widget eski vakitte kalır.
     */
    fun setExactNoWakeup(context: Context, atMs: Long, intent: PendingIntent) {
        val am = manager(context) ?: return
        try {
            when {
                Build.VERSION.SDK_INT < Build.VERSION_CODES.M -> am.setExact(AlarmManager.RTC, atMs, intent)
                canBeExact(context) -> am.setExactAndAllowWhileIdle(AlarmManager.RTC, atMs, intent)
                else -> am.setAndAllowWhileIdle(AlarmManager.RTC, atMs, intent)
            }
        } catch (_: SecurityException) {
            am.set(AlarmManager.RTC, atMs, intent)
        }
    }
}
