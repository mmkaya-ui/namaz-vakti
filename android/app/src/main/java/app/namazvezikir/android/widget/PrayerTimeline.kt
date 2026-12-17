package app.namazvezikir.android.widget

/**
 * Günün vakitleri, sırasıyla. [column] vakit tablosundaki sütundur. Kuşluğun kendi sütunu yoktur:
 * güneş doğduktan sonraki 45 dakika kerahat vaktidir, kuşluk onun bitiminde başlar.
 */
enum class Prayer(val key: String, private val column: Int, private val offsetMs: Long = 0L) {
    FAJR("fajr", 0),
    SUNRISE("sunrise", 1),
    DUHA("duha", 1, 45 * 60_000L),
    DHUHR("dhuhr", 2),
    ASR("asr", 3),
    MAGHRIB("maghrib", 4),
    ISHA("isha", 5);

    /** Beş vakitten biri değil, isteğe bağlı gösterilen vakit. */
    val extra: Boolean get() = this == SUNRISE || this == DUHA

    fun at(day: LongArray): Long? = day.getOrNull(column)?.plus(offsetMs)
}

class PrayerNow(
    val current: Prayer,
    val sinceMs: Long,
    val next: Prayer,
    val nextMs: Long
) {
    /** İçinde olunan vaktin geçen kısmı, 0..1. */
    fun fraction(now: Long): Float {
        val total = nextMs - sinceMs
        return if (total <= 0L) 0f else ((now - sinceMs).toFloat() / total).coerceIn(0f, 1f)
    }
}

/** Vakit tablosundan "şimdi hangi vakit, sırada ne var" hesabı. Android sınıfı kullanmaz. */
object PrayerTimeline {
    /**
     * days: her gün için altı vakit (epoch ms). İçinde olunan vakit her zaman gerçek olandır;
     * [skip] içindekiler yalnızca sıradaki vakit olarak sayılmaz.
     */
    fun at(days: List<LongArray>, now: Long, skip: Set<Prayer> = emptySet()): PrayerNow? {
        var current: Prayer? = null
        var since = Long.MIN_VALUE
        var next: Prayer? = null
        var nextAt = Long.MAX_VALUE
        for (day in days) {
            for (prayer in Prayer.values()) {
                val t = prayer.at(day) ?: continue
                if (t <= now) {
                    if (t > since) {
                        since = t
                        current = prayer
                    }
                } else if (t < nextAt && prayer !in skip) {
                    nextAt = t
                    next = prayer
                }
            }
        }
        val c = current ?: return null
        val n = next ?: return null
        return PrayerNow(c, since, n, nextAt)
    }

    /** [shown] içinden, yan yana ancak [room] tanesi sığıyorsa içinde olunan vakti de içeren bölüm. */
    fun window(shown: List<Prayer>, current: Prayer, room: Int): List<Prayer> {
        if (shown.size <= room) return shown
        val start = shown.indexOfLast { it <= current }.coerceAtLeast(0)
        return shown.drop(start.coerceAtMost(shown.size - room)).take(room)
    }
}
