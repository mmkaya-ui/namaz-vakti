package app.namazvezikir.android

import app.namazvezikir.android.widget.Prayer

/** Bir vaktin hatırlatması: [atMs] anında çalar, vakit [prayerMs] anında girer. */
class Reminder(val prayer: Prayer, val atMs: Long, val prayerMs: Long) {
    val minutes: Int get() = ((prayerMs - atMs) / 60_000L).toInt()
}

/**
 * Vakit tablosundan hatırlatma anları. Android sınıfı kullanmaz.
 * minutes: açık olan vakitler ve kaç dakika önce çalacakları (0: vakit girince).
 */
object ReminderPlan {
    private fun all(days: List<LongArray>, minutes: Map<Prayer, Int>): List<Reminder> = days.flatMap { day ->
        minutes.mapNotNull { (prayer, before) -> prayer.at(day)?.let { Reminder(prayer, it - before * 60_000L, it) } }
    }

    fun next(days: List<LongArray>, minutes: Map<Prayer, Int>, after: Long): Reminder? =
        all(days, minutes).filter { it.atMs > after }.minByOrNull { it.atMs }

    /** [from] ile [to] arasında çalması gerekenler ([from] dahil değil). */
    fun due(days: List<LongArray>, minutes: Map<Prayer, Int>, from: Long, to: Long): List<Reminder> =
        all(days, minutes).filter { it.atMs > from && it.atMs <= to }.sortedBy { it.atMs }
}
