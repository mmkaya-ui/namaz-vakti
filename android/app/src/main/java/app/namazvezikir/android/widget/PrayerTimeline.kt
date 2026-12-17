package app.namazvezikir.android.widget

/** Vakit tablosundan "şimdi hangi vakit, sırada ne var" hesabı. Android sınıfı kullanmaz. */
enum class Prayer(val key: String) {
    FAJR("fajr"),
    SUNRISE("sunrise"),
    DHUHR("dhuhr"),
    ASR("asr"),
    MAGHRIB("maghrib"),
    ISHA("isha")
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

object PrayerTimeline {
    /** days: her gün için altı vakit (epoch ms), Prayer sırasıyla. */
    fun at(days: List<LongArray>, now: Long): PrayerNow? {
        val order = Prayer.values()
        var current: Prayer? = null
        var since = Long.MIN_VALUE
        var next: Prayer? = null
        var nextAt = Long.MAX_VALUE
        for (day in days) {
            for (i in order.indices) {
                val t = day.getOrNull(i) ?: continue
                if (t <= now) {
                    if (t > since) {
                        since = t
                        current = order[i]
                    }
                } else if (t < nextAt) {
                    nextAt = t
                    next = order[i]
                }
            }
        }
        val c = current ?: return null
        val n = next ?: return null
        return PrayerNow(c, since, n, nextAt)
    }
}
