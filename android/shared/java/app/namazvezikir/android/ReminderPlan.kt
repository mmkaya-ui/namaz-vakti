package app.namazvezikir.android

import app.namazvezikir.android.widget.Days
import app.namazvezikir.android.widget.HijriCal
import app.namazvezikir.android.widget.HolyDay
import app.namazvezikir.android.widget.Prayer

/** Bir hatırlatma: [atMs] anında çalar; vakit [prayerMs] anında girer, mübarek günde o gün başlar. */
class Reminder(
    val prayer: Prayer,
    val atMs: Long,
    val prayerMs: Long,
    val kind: Kind = Kind.PRAYER,
    val holyDay: HolyDay? = null
) {
    enum class Kind { PRAYER, SUHOOR, IFTAR, HOLY_TOMORROW, HOLY_TODAY }

    val minutes: Int get() = ((prayerMs - atMs) / 60_000L).toInt()
}

/**
 * Kullanıcının seçtikleri. [minutes]: açık olan vakitler ve kaç dakika önce çalacakları (0: vakit girince).
 * [suhoor] ve [iftar] yalnızca Ramazan günlerinde çalışır; null kapalıdır.
 */
class ReminderRules(
    val minutes: Map<Prayer, Int>,
    val suhoor: Int? = null,
    val iftar: Int? = null,
    val holyDays: Holy = Holy.OFF
) {
    enum class Holy { OFF, BEFORE, MORNING }
}

/** Vakit tablosundan ve hicri takvimden hatırlatma anları. Android sınıfı kullanmaz. */
object ReminderPlan {
    private const val EVENING_HOUR = 20
    private const val MORNING_HOUR = 9

    private fun all(days: List<LongArray>, rules: ReminderRules, calendar: HijriCal?): List<Reminder> = days.flatMap { day ->
        // Gün, öğle vaktinin yerel tarihine göre bulunur.
        val date = Prayer.DHUHR.at(day)?.let { Days.of(it) }
        val ramadan = date != null && calendar?.isRamadan(date) == true
        val list = ArrayList<Reminder>()
        fun add(prayer: Prayer, before: Int, kind: Reminder.Kind) {
            prayer.at(day)?.let { list.add(Reminder(prayer, it - before * 60_000L, it, kind)) }
        }
        for ((prayer, before) in rules.minutes) {
            // İftar hatırlatması akşam hatırlatmasının yerine geçer.
            if (!(ramadan && prayer == Prayer.MAGHRIB && rules.iftar != null)) add(prayer, before, Reminder.Kind.PRAYER)
        }
        if (ramadan) {
            rules.suhoor?.let { add(Prayer.FAJR, it, Reminder.Kind.SUHOOR) }
            rules.iftar?.let { add(Prayer.MAGHRIB, it, Reminder.Kind.IFTAR) }
        }
        if (date != null && calendar != null && rules.holyDays != ReminderRules.Holy.OFF) {
            val before = rules.holyDays == ReminderRules.Holy.BEFORE
            val holy = if (before) date + 1 else date
            calendar.next(holy)?.takeIf { it.day == holy }?.let {
                list.add(
                    Reminder(
                        Prayer.ISHA,
                        Days.at(date, if (before) EVENING_HOUR else MORNING_HOUR),
                        Days.at(holy, 0),
                        if (before) Reminder.Kind.HOLY_TOMORROW else Reminder.Kind.HOLY_TODAY,
                        it
                    )
                )
            }
        }
        list
    }

    fun next(days: List<LongArray>, rules: ReminderRules, calendar: HijriCal?, after: Long, skip: (Reminder) -> Boolean = { false }): Reminder? =
        all(days, rules, calendar).filter { it.atMs > after && !skip(it) }.minByOrNull { it.atMs }

    /** [from] ile [to] arasında çalması gerekenler ([from] dahil değil). */
    fun due(days: List<LongArray>, rules: ReminderRules, calendar: HijriCal?, from: Long, to: Long): List<Reminder> =
        all(days, rules, calendar).filter { it.atMs > from && it.atMs <= to }.sortedBy { it.atMs }
}
