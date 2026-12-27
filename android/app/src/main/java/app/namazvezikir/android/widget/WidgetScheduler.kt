package app.namazvezikir.android.widget

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import app.namazvezikir.android.Alarms
import java.util.Calendar

object WidgetUpdater {
    /** Uygulamanın web tarafının kullandığı ad ile widget. */
    class Kind(val key: String, val type: Class<out BaseWidget>, val create: () -> BaseWidget)

    val ALL = listOf(
        Kind("prayer", PrayerTimesWidget::class.java) { PrayerTimesWidget() },
        Kind("next", NextPrayerWidget::class.java) { NextPrayerWidget() },
        Kind("ayah", AyahWidget::class.java) { AyahWidget() },
        Kind("tasks", TasksWidget::class.java) { TasksWidget() },
        Kind(RamadanWidget.KEY, RamadanWidget::class.java) { RamadanWidget() },
        Kind(CalendarWidget.KEY, CalendarWidget::class.java) { CalendarWidget() },
        Kind(ClockWidget.KEY, ClockWidget::class.java) { ClockWidget() }
    )

    fun updateAll(context: Context) {
        // Sıradaki alarm çizimden önce kurulur: çizim yarıda kalsa da zincir kopmaz, çizim sürerken giren vakit de atlanmaz.
        WidgetScheduler.schedule(context)
        for (kind in ALL) update(context, kind.type)
    }

    fun update(context: Context, type: Class<out BaseWidget>) {
        val manager = AppWidgetManager.getInstance(context) ?: return
        val widget = ALL.firstOrNull { it.type == type }?.create?.invoke() ?: return
        for (id in BaseWidget.ids(context, type)) {
            try {
                widget.draw(context, manager, id)
            } catch (_: Exception) {
                // Bir widget çizilemezse diğerleri etkilenmesin.
            }
        }
    }
}

/** Bütün widget'lar için tek alarm: en yakın değişim anına kurulur, telefonu uyandırmaz. */
object WidgetScheduler {
    private const val QUARTER_MS = 15 * 60_000L

    fun schedule(context: Context) {
        val app = context.applicationContext
        val am = app.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val intent = tick(app)
        val at = nextChange(app, System.currentTimeMillis())
        if (at == null) am.cancel(intent) else Alarms.setExactNoWakeup(app, at, intent)
    }

    private fun nextChange(context: Context, now: Long): Long? {
        val prayer = BaseWidget.ids(context, PrayerTimesWidget::class.java).isNotEmpty()
        val next = BaseWidget.ids(context, NextPrayerWidget::class.java).isNotEmpty()
        val tasks = BaseWidget.ids(context, TasksWidget::class.java).isNotEmpty()
        val ayah = BaseWidget.ids(context, AyahWidget::class.java)
        val calendar = BaseWidget.ids(context, CalendarWidget::class.java).isNotEmpty()
        // Geçen süreyi çubuk veya halka ile gösterenler.
        val progress = next || listOf(RamadanWidget::class.java, ClockWidget::class.java).any { BaseWidget.ids(context, it).isNotEmpty() }
        if (!prayer && !progress && !tasks && !calendar && ayah.isEmpty()) return null

        val times = ArrayList<Long>()
        times.add(midnight(now))
        val intervals = ayah.map { WidgetConfig.of(context, it).interval }
        if (prayer || progress || calendar || WidgetConfig.INTERVAL_PRAYER in intervals) {
            WidgetStore.data(context)?.let { PrayerTimeline.at(it.days, now) }?.let { times.add(it.nextMs + 500L) }
        }
        // İlerleme çubuğu çeyrek saatte bir yenilenir; geri sayımı zaten sistem yürütür.
        if (progress) times.add((now / QUARTER_MS + 1) * QUARTER_MS)
        if (WidgetConfig.INTERVAL_HOURLY in intervals) times.add(nextHour(now))
        return times.filter { it > now }.minOrNull()
    }

    private fun midnight(now: Long): Long = Calendar.getInstance().apply {
        timeInMillis = now
        add(Calendar.DAY_OF_YEAR, 1)
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 1)
        set(Calendar.MILLISECOND, 0)
    }.timeInMillis

    private fun nextHour(now: Long): Long = Calendar.getInstance().apply {
        timeInMillis = now
        add(Calendar.HOUR_OF_DAY, 1)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 1)
        set(Calendar.MILLISECOND, 0)
    }.timeInMillis

    private fun tick(context: Context): PendingIntent = PendingIntent.getBroadcast(
        context,
        500,
        Intent(context, WidgetEventsReceiver::class.java).setAction(WidgetEventsReceiver.ACTION_TICK),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
}

/** Vakit değişimi, gece yarısı, yeniden başlatma, saat ve dil değişimi. */
class WidgetEventsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val pending = goAsync()
        Thread {
            try {
                WidgetUpdater.updateAll(context.applicationContext)
            } finally {
                pending.finish()
            }
        }.start()
    }

    companion object {
        const val ACTION_TICK = "app.namazvezikir.android.WIDGET_TICK"
    }
}
