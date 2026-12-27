package app.namazvezikir.android.watch

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import androidx.wear.tiles.TileService
import androidx.wear.watchface.complications.datasource.ComplicationDataSourceUpdateRequester
import app.namazvezikir.android.widget.Days

/** Kadrandaki elementleri, kutucuğu ve alarmı günceller. Sıradaki vakit girince ve gece yarısı kendisi çalışır. */
object Refresh {
    fun all(context: Context) {
        val app = context.applicationContext
        WatchStore.data(app)
        for (source in Elements.ALL) {
            ComplicationDataSourceUpdateRequester.create(app, ComponentName(app, source)).requestUpdateAll()
        }
        TileService.getUpdater(app).requestUpdate(TimesTile::class.java)
        PrayerAlarm.schedule(app)
        scheduleTurn(app)
    }

    /** Hicri gün gece yarısı değişir; o yüzden gün dönümünde de yenilenir. */
    private fun scheduleTurn(context: Context) {
        val now = System.currentTimeMillis()
        val next = WatchStore.data(context).value?.now(now)?.nextMs ?: return
        val at = minOf(next, Days.at(Days.of(now) + 1, 0)) + 500
        val manager = context.getSystemService(AlarmManager::class.java)
        val intent = PendingIntent.getBroadcast(
            context, 1, Intent(context, TurnReceiver::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        exact(manager, at, intent)
    }

    fun exact(manager: AlarmManager, at: Long, intent: PendingIntent) {
        try {
            manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
        } catch (_: SecurityException) {
            manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
        }
    }
}

/** Vakit girince; saat açılınca, güncellenince ve saat ayarı değişince. */
class TurnReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Refresh.all(context)
        if (intent.action == Intent.ACTION_MY_PACKAGE_REPLACED || intent.action == Intent.ACTION_BOOT_COMPLETED) PhoneLink.ask(context)
    }
}
