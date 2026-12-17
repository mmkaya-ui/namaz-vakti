package app.namazvezikir.android

import app.namazvezikir.android.widget.Prayer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ReminderPlanTest {
    private val day = 24 * 60 * 60_000L
    private fun clock(h: Int, m: Int) = (h * 60L + m) * 60_000L
    private val days = List(2) { d ->
        longArrayOf(clock(6, 30), clock(8, 0), clock(13, 5), clock(15, 20), clock(17, 40), clock(19, 5)).map { it + d * day }.toLongArray()
    }

    @Test
    fun `sirada en yakin hatirlatma var`() {
        val minutes = mapOf(Prayer.MAGHRIB to 15, Prayer.ISHA to 0, Prayer.DUHA to 5)
        val next = ReminderPlan.next(days, minutes, clock(17, 0))!!
        assertEquals(Prayer.MAGHRIB, next.prayer)
        assertEquals(clock(17, 25), next.atMs)
        assertEquals(15, next.minutes)
        assertEquals(Prayer.ISHA, ReminderPlan.next(days, minutes, clock(17, 25))!!.prayer)
        assertEquals(day + clock(8, 40), ReminderPlan.next(days, minutes, clock(19, 5))!!.atMs)
    }

    @Test
    fun `kapali vakit calmaz, tablo bitince bos doner`() {
        assertNull(ReminderPlan.next(days, emptyMap(), 0))
        assertNull(ReminderPlan.next(days, mapOf(Prayer.FAJR to 10), 3 * day))
    }

    @Test
    fun `ayni hatirlatma iki kez gosterilmez`() {
        val minutes = mapOf(Prayer.ASR to 10)
        assertEquals(1, ReminderPlan.due(days, minutes, clock(15, 0), clock(15, 10)).size)
        assertTrue(ReminderPlan.due(days, minutes, clock(15, 10), clock(15, 30)).isEmpty())
    }
}
