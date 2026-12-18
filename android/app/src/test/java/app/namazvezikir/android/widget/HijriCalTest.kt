package app.namazvezikir.android.widget

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.TimeZone

class HijriCalTest {
    /** 18 Aralık 2026 Cuma, 9 Recep 1448. */
    private val today = 20805L
    private fun holy(id: String, day: Long, span: Int = 1) = HolyDay(id, day, span, id, "", "$id {n} gün", "$id 1 gün", "bugün", "yarın")
    private val calendar = HijriCal(
        "tr",
        listOf(longArrayOf(20797, 30, 1448, 7), longArrayOf(20827, 30, 1448, 8), longArrayOf(20857, 29, 1448, 9), longArrayOf(20886, 30, 1448, 10)),
        listOf("Muharrem", "Safer", "Rebiülevvel", "Rebiülahir", "Cemaziyelevvel", "Cemaziyelahir", "Recep", "Şaban", "Ramazan", "Şevval", "Zilkade", "Zilhicce"),
        listOf(holy("threeMonths", 20797), holy("regaip", 20797), holy("miraj", 20822), holy("ramadan", 20857), holy("arefeFitr", 20885), holy("eidFitr", 20886, 3)),
        listOf("Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"),
        List(12) { "" },
        listOf("Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"),
        List(7) { "" }
    )

    @Test
    fun `gun ve ay hesabi`() {
        val ist = TimeZone.getTimeZone("Europe/Istanbul")
        assertEquals(today, Days.of(1_797_541_200_000L, ist)) // 18 Aralık 2026 00.00
        assertEquals(today - 1, Days.of(1_797_541_199_000L, ist))
        assertEquals("18 Aralık Cuma", calendar.fullDate(today))
        assertEquals("9 Recep 1448", calendar.hijriText(today))
        assertEquals(1, Days.dayOfMonth(Days.firstOfMonth(today, 2)))
        assertEquals(1, Days.month(Days.firstOfMonth(today, 2)))
        assertEquals("Recep – Şaban 1448", calendar.hijriRange(Days.firstOfMonth(today, 1), Days.firstOfMonth(today, 2) - 1))
    }

    @Test
    fun `siradaki mubarek gun`() {
        assertEquals("regaip", calendar.next(20797)!!.id)
        assertEquals("miraj 17 gün", calendar.next(today)!!.leftText(today))
        assertEquals("miraj 1 gün", calendar.next(20821)!!.leftText(20821))
        assertEquals("bugün", calendar.next(20888)!!.leftText(20888))
        assertEquals(listOf("miraj", "ramadan", "eidFitr"), calendar.upcoming(today, 9).map { it.id })
        assertEquals(listOf("arefeFitr"), calendar.on(20885).map { it.id })
    }

    @Test
    fun `oruc ilk sahurdan bayram gecesine`() {
        val hour = 3_600_000L
        val times = longArrayOf(6 * hour, 8 * hour, 13 * hour, 16 * hour, 18 * hour, 20 * hour)
        fun at(day: Long, h: Int) = calendar.fasting(day, times.map { it - 24 * hour }.toLongArray(), times, times.map { it + 24 * hour }.toLongArray(), h * hour)
        assertNull(at(20856, 14))
        assertEquals(false, at(20856, 22)!!.iftar)
        assertEquals(false, at(20857, 4)!!.iftar)
        assertTrue(at(20857, 14)!!.iftar)
        assertTrue(at(20885, 14)!!.iftar)
        assertNull(at(20885, 22))
    }
}
