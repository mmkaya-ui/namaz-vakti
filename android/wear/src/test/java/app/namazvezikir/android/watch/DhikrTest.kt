package app.namazvezikir.android.watch

import app.namazvezikir.android.ReminderPlan
import app.namazvezikir.android.widget.Prayer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DhikrTest {
    @Test
    fun `tur 33te biter ve 1den baslar`() {
        assertEquals(0, Dhikr(0, 33).shown)
        assertFalse(Dhikr(0, 33).completes)
        assertEquals(33, Dhikr(33, 33).shown)
        assertTrue(Dhikr(33, 33).completes)
        assertEquals(1f, Dhikr(66, 33).progress, 0f)
        assertEquals(1, Dhikr(34, 33).shown)
        assertEquals(134, Dhikr(134, 0).shown)
        assertFalse(Dhikr(134, 0).completes)
    }

    @Test
    fun `hedefler sirayla doner`() {
        var count = Dhikr(5, 33)
        val seen = List(4) { count = Dhikr(5, count.nextTarget()); count.target }
        assertEquals(listOf(99, 100, 0, 33), seen)
    }

    @Test
    fun `atlanan alarm yalniz bir kez calmaz`() {
        val hour = 3_600_000L
        val day = 24 * hour
        // İmsak, güneş, öğle, ikindi, akşam, yatsı, kuşluk.
        val row = longArrayOf(5, 7, 13, 16, 19, 21, 8).map { it * hour + 100 * day }.toLongArray()
        val days = listOf(row, row.map { it + day }.toLongArray())
        val now = 100 * day + 12 * hour
        fun next(skipped: Map<Prayer, Long>): Pair<Prayer, Long> {
            val a = AlarmSettings(mapOf(Prayer.DHUHR to 15, Prayer.ASR to 0), emptyMap(), "both", skipped)
            val r = ReminderPlan.next(days, a.rules, null, now) { a.skips(it.prayer, it.prayerMs) }!!
            return r.prayer to r.prayerMs
        }
        assertEquals(Prayer.DHUHR to row[2], next(emptyMap()))
        // Vakit birkaç dakika kaysa da atlanır.
        assertEquals(Prayer.ASR to row[3], next(mapOf(Prayer.DHUHR to row[2] + 4 * 60_000)))
        assertEquals(Prayer.DHUHR to row[2] + day, next(mapOf(Prayer.DHUHR to row[2], Prayer.ASR to row[3])))
    }
}
