package app.namazvezikir.android

import app.namazvezikir.android.widget.HijriCal
import app.namazvezikir.android.widget.HolyDay
import app.namazvezikir.android.widget.Prayer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.util.TimeZone

class ReminderPlanTest {
    private val zone = TimeZone.getDefault()

    /** Aşağıdaki vakitler saat dilimsiz yazıldığı için test her bilgisayarda aynı dilimde çalışır. */
    @Before
    fun sameZoneEverywhere() = TimeZone.setDefault(TimeZone.getTimeZone("UTC"))

    @After
    fun restoreZone() = TimeZone.setDefault(zone)

    private val day = 24 * 60 * 60_000L
    private fun clock(h: Int, m: Int) = (h * 60L + m) * 60_000L
    private val days = List(2) { d ->
        longArrayOf(clock(6, 30), clock(8, 0), clock(13, 5), clock(15, 20), clock(17, 40), clock(19, 5)).map { it + d * day }.toLongArray()
    }

    private fun next(minutes: Map<Prayer, Int>, after: Long) = ReminderPlan.next(days, ReminderRules(minutes), null, after)
    private fun due(minutes: Map<Prayer, Int>, from: Long, to: Long) = ReminderPlan.due(days, ReminderRules(minutes), null, from, to)

    @Test
    fun `sirada en yakin hatirlatma var`() {
        val minutes = mapOf(Prayer.MAGHRIB to 15, Prayer.ISHA to 0, Prayer.DUHA to 5)
        val next = next(minutes, clock(17, 0))!!
        assertEquals(Prayer.MAGHRIB, next.prayer)
        assertEquals(clock(17, 25), next.atMs)
        assertEquals(15, next.minutes)
        assertEquals(Prayer.ISHA, next(minutes, clock(17, 25))!!.prayer)
        assertEquals(day + clock(8, 40), next(minutes, clock(19, 5))!!.atMs)
    }

    @Test
    fun `kapali vakit calmaz, tablo bitince bos doner`() {
        assertNull(next(emptyMap(), 0))
        assertNull(next(mapOf(Prayer.FAJR to 10), 3 * day))
    }

    @Test
    fun `ayni hatirlatma iki kez gosterilmez`() {
        val minutes = mapOf(Prayer.ASR to 10)
        assertEquals(1, due(minutes, clock(15, 0), clock(15, 10)).size)
        assertTrue(due(minutes, clock(15, 10), clock(15, 30)).isEmpty())
    }

    // ---- Ramazan ve mübarek günler: 2. gün Ramazan'ın ilk günü, 4. gün bayram ----

    private val eid = HolyDay("eidFitr", 4, 3, "Ramazan Bayramı", "", "{n}", "1", "Bugün", "Yarın")
    private val calendar = HijriCal(
        "tr", listOf(longArrayOf(0, 2, 1448, 8), longArrayOf(2, 2, 1448, 9), longArrayOf(4, 30, 1448, 10)),
        List(12) { "ay$it" }, listOf(eid), List(12) { "" }, List(12) { "" }, List(7) { "" }, List(7) { "" }
    )
    private val month = List(7) { d ->
        longArrayOf(clock(6, 30), clock(8, 0), clock(13, 5), clock(15, 20), clock(17, 40), clock(19, 5)).map { it + d * day }.toLongArray()
    }

    @Test
    fun `sahur ve iftar yalnizca Ramazanda calar, aksamin yerine gecer`() {
        val rules = ReminderRules(mapOf(Prayer.MAGHRIB to 0), suhoor = 45, iftar = 10)
        val all = ReminderPlan.due(month, rules, calendar, -1, 7 * day)
        assertEquals(listOf(2L, 3L), all.filter { it.kind == Reminder.Kind.SUHOOR }.map { it.atMs / day })
        assertEquals(listOf(clock(17, 30), clock(17, 30)), all.filter { it.kind == Reminder.Kind.IFTAR }.map { it.atMs % day })
        assertEquals(listOf(0L, 1L, 4L, 5L, 6L), all.filter { it.kind == Reminder.Kind.PRAYER }.map { it.atMs / day })
        // Takvim henüz yazılmadıysa akşam hatırlatması sürer.
        assertEquals(7, ReminderPlan.due(month, rules, null, -1, 7 * day).size)
    }

    @Test
    fun `mubarek gun bir kez, bir gun once aksam veya o sabah calar`() {
        val before = ReminderPlan.due(month, ReminderRules(emptyMap(), holyDays = ReminderRules.Holy.BEFORE), calendar, -1, 7 * day)
        assertEquals(listOf(3 * day + clock(20, 0)), before.map { it.atMs })
        assertEquals(Reminder.Kind.HOLY_TOMORROW, before.single().kind)
        val morning = ReminderPlan.due(month, ReminderRules(emptyMap(), holyDays = ReminderRules.Holy.MORNING), calendar, -1, 7 * day)
        assertEquals(listOf(4 * day + clock(9, 0)), morning.map { it.atMs })
    }
}
