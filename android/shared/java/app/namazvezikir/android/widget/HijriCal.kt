package app.namazvezikir.android.widget

import java.util.Calendar
import java.util.TimeZone

/** Takvim günleri, 1 Ocak 1970'ten sayılır. Saat dilimi ve yaz saati gün sayısını etkilemez. */
object Days {
    private const val DAY_MS = 86_400_000L

    fun of(ms: Long, zone: TimeZone = TimeZone.getDefault()): Long = (ms + zone.getOffset(ms)).floorDiv(DAY_MS)

    private fun utc(day: Long) = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply { timeInMillis = day * DAY_MS }

    fun year(day: Long): Int = utc(day).get(Calendar.YEAR)

    /** 0 = Ocak. */
    fun month(day: Long): Int = utc(day).get(Calendar.MONTH)
    fun dayOfMonth(day: Long): Int = utc(day).get(Calendar.DAY_OF_MONTH)

    /** 0 = Pazartesi. */
    fun weekday(day: Long): Int = (day + 3).mod(7L).toInt()

    /** [day] gününün ayından [shift] ay sonrasının ilk günü. */
    fun firstOfMonth(day: Long, shift: Int = 0): Long = utc(day).apply {
        set(Calendar.DAY_OF_MONTH, 1)
        add(Calendar.MONTH, shift)
    }.timeInMillis / DAY_MS

    /** O günün yerel saatle [hour]:00 anı. */
    fun at(day: Long, hour: Int): Long = Calendar.getInstance().apply {
        clear()
        set(year(day), month(day), dayOfMonth(day), hour, 0, 0)
    }.timeInMillis
}

class Hijri(val year: Int, val month: Int, val day: Int, val length: Int, val monthName: String)

/** Kandil, Ramazan başlangıcı, bayram gibi bir gün. Yazılar uygulamanın dilinde hazır gelir. */
class HolyDay(
    val id: String,
    val day: Long,
    val span: Int,
    val name: String,
    val whenText: String,
    private val left: String,
    private val leftOne: String,
    val todayText: String,
    val tomorrowText: String
) {
    /** Arefe ay görünümünde işaretlenir, "sıradaki gün" sayılmaz. */
    val minor: Boolean get() = id.startsWith("arefe")

    fun leftText(today: Long): String = when (val n = day - today) {
        in Long.MIN_VALUE..0L -> todayText
        1L -> leftOne
        else -> left.replace("{n}", "$n")
    }
}

class Fasting(val iftar: Boolean, val fromMs: Long, val toMs: Long) {
    fun fraction(now: Long): Float = ((now - fromMs).toFloat() / (toMs - fromMs)).coerceIn(0f, 1f)
}

/** Uygulamanın yazdığı hicri aylar ve mübarek günler. Android sınıfı kullanmaz. */
class HijriCal(
    private val lang: String,
    /** Her satır: başlangıç günü, uzunluk, hicri yıl, hicri ay. */
    private val months: List<LongArray>,
    private val names: List<String>,
    private val events: List<HolyDay>,
    private val monthsLong: List<String>,
    private val monthsShort: List<String>,
    private val weekdaysLong: List<String>,
    private val weekdaysShort: List<String>
) {
    fun of(day: Long): Hijri? {
        val m = months.firstOrNull { day >= it[0] && day < it[0] + it[1] } ?: return null
        return Hijri(m[2].toInt(), m[3].toInt(), (day - m[0]).toInt() + 1, m[1].toInt(), names[m[3].toInt() - 1])
    }

    fun isRamadan(day: Long): Boolean = of(day)?.month == RAMADAN

    fun on(day: Long): List<HolyDay> = events.filter { day >= it.day && day < it.day + it.span }

    /** Bugün sürenler ve sıradakiler. Üç ayların ilk günü Regaip'e denk gelirse yalnızca Regaip yazılır. */
    fun upcoming(day: Long, count: Int): List<HolyDay> {
        val list = events.filter { !it.minor && it.day + it.span > day }
        return list.filterIndexed { i, e -> list.getOrNull(i + 1)?.day != e.day }.take(count)
    }

    fun next(day: Long): HolyDay? = upcoming(day, 1).firstOrNull()

    /** Ramazan'da gündüz iftara, gece imsaka kalan süre. Vakitler: dünün, bugünün ve yarının satırı. */
    fun fasting(today: Long, yesterdayTimes: LongArray?, times: LongArray, tomorrowTimes: LongArray?, now: Long): Fasting? {
        val fajr = Prayer.FAJR.at(times) ?: return null
        val maghrib = Prayer.MAGHRIB.at(times) ?: return null
        if (now >= maghrib) {
            val next = tomorrowTimes?.let { Prayer.FAJR.at(it) } ?: return null
            return if (isRamadan(today + 1)) Fasting(false, maghrib, next) else null
        }
        if (!isRamadan(today)) return null
        if (now >= fajr) return Fasting(true, fajr, maghrib)
        val evening = yesterdayTimes?.let { Prayer.MAGHRIB.at(it) } ?: return null
        return Fasting(false, evening, fajr)
    }

    // ---- Yazılar --------------------------------------------------------------

    private fun ordinal(day: Int) = if (lang == "de") "$day." else "$day"

    /** "9 Recep 1448", "9. Radschab 1448"; [withYear] kapalıysa "9 Recep". */
    fun hijriText(day: Long, withYear: Boolean = true): String =
        of(day)?.let { "${ordinal(it.day)} ${it.monthName}" + if (withYear) " ${it.year}" else "" }.orEmpty()

    fun monthName(day: Long): String = monthsLong[Days.month(day)]
    fun monthShort(day: Long): String = monthsShort[Days.month(day)]
    fun weekday(day: Long): String = weekdaysLong[Days.weekday(day)]
    fun weekdayShort(index: Int): String = weekdaysShort[index]

    /** "18 Aralık", "18. Dezember". */
    fun date(day: Long): String = "${ordinal(Days.dayOfMonth(day))} ${monthName(day)}"
    fun dateShort(day: Long): String = "${ordinal(Days.dayOfMonth(day))} ${monthShort(day)}"

    /** "18 Aralık Cuma", "Friday, 18 December". */
    fun fullDate(day: Long): String = if (lang == "tr") "${date(day)} ${weekday(day)}" else "${weekday(day)}, ${date(day)}"

    /** Aynı günün uzundan kısaya yazılışları; widget'a okunur boyutta sığan ilki kullanılır. */
    fun dates(day: Long): List<String> = listOf(fullDate(day), date(day), dateShort(day))

    /** "4 Ocak Pazartesi akşamı", "Monday evening, 4 January"; yer yoksa yalnızca tarih. */
    fun holyDates(e: HolyDay): List<String> = listOf(
        if (lang == "tr") "${date(e.day)} ${e.whenText}" else "${e.whenText}, ${date(e.day)}", date(e.day), dateShort(e.day)
    )

    /** Bir miladi ayın içindeki hicri aylar: "Recep – Şaban 1448". */
    fun hijriRange(first: Long, last: Long): String {
        val a = of(first) ?: return ""
        val b = of(last) ?: return ""
        val name = if (a.month == b.month) a.monthName else "${a.monthName} – ${b.monthName}"
        return "$name ${if (a.year == b.year) "${a.year}" else "${a.year}/${b.year}"}"
    }

    companion object {
        const val RAMADAN = 9
    }
}
