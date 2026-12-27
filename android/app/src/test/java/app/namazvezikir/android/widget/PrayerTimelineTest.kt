package app.namazvezikir.android.widget

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PrayerTimelineTest {
    private val day = 24 * 60 * 60_000L
    private fun clock(h: Int, m: Int) = (h * 60L + m) * 60_000L
    private fun table(days: Int) = List(days) { d ->
        longArrayOf(clock(6, 30), clock(8, 0), clock(13, 5), clock(15, 20), clock(17, 40), clock(19, 5))
            .map { it + d * day }.toLongArray()
    }

    @Test
    fun `gun icinde simdiki ve sonraki vakit`() {
        val at = PrayerTimeline.at(table(3), day + clock(15, 30))!!
        assertEquals(Prayer.ASR, at.current)
        assertEquals(Prayer.MAGHRIB, at.next)
        assertEquals(day + clock(17, 40), at.nextMs)
    }

    @Test
    fun `gece yarisindan sonra yatsi surer, sonraki sabahtir`() {
        val at = PrayerTimeline.at(table(3), 2 * day + clock(1, 0))!!
        assertEquals(Prayer.ISHA, at.current)
        assertEquals(day + clock(19, 5), at.sinceMs)
        assertEquals(Prayer.FAJR, at.next)
        assertEquals(2 * day + clock(6, 30), at.nextMs)
    }

    @Test
    fun `vaktin tam aninda yeni vakit baslar`() {
        val at = PrayerTimeline.at(table(2), clock(13, 5))!!
        assertEquals(Prayer.DHUHR, at.current)
        assertEquals(0f, at.fraction(clock(13, 5)), 0.0001f)
    }

    @Test
    fun `kusluk sutunu olmayan eski tabloda 45 dakika sonra baslar`() {
        val before = PrayerTimeline.at(table(2), clock(8, 10))!!
        assertEquals(Prayer.SUNRISE, before.current)
        assertEquals(Prayer.DUHA, before.next)
        assertEquals(clock(8, 45), before.nextMs)
        val after = PrayerTimeline.at(table(2), clock(8, 45))!!
        assertEquals(Prayer.DUHA, after.current)
        assertEquals(Prayer.DHUHR, after.next)
    }

    @Test
    fun `kusluk secilen kerahat suresinden sonra baslar`() {
        val days = table(2).map { it + (it[1] + 30 * 60_000L) }
        assertEquals(clock(8, 30), PrayerTimeline.at(days, clock(8, 10))!!.nextMs)
        assertEquals(Prayer.DUHA, PrayerTimeline.at(days, clock(8, 30))!!.current)
    }

    @Test
    fun `istenmeyen vakte geri sayilmaz ama simdiki vakit dogru kalir`() {
        val dawn = PrayerTimeline.at(table(2), clock(7, 0), setOf(Prayer.SUNRISE, Prayer.DUHA))!!
        assertEquals(Prayer.FAJR, dawn.current)
        assertEquals(Prayer.DHUHR, dawn.next)
        val morning = PrayerTimeline.at(table(2), clock(9, 0), setOf(Prayer.SUNRISE, Prayer.DUHA))!!
        assertEquals(Prayer.DUHA, morning.current)
    }

    @Test
    fun `dar widget icinde olunan vakti kapsayan bolumu gosterir`() {
        val all = Prayer.values().toList()
        assertEquals(all, PrayerTimeline.window(all, Prayer.ASR, 7))
        assertEquals(listOf(Prayer.FAJR, Prayer.SUNRISE, Prayer.DUHA, Prayer.DHUHR, Prayer.ASR), PrayerTimeline.window(all, Prayer.FAJR, 5))
        assertEquals(listOf(Prayer.DUHA, Prayer.DHUHR, Prayer.ASR, Prayer.MAGHRIB, Prayer.ISHA), PrayerTimeline.window(all, Prayer.ISHA, 5))
        val daily = all.filter { !it.extra }
        assertEquals(listOf(Prayer.FAJR, Prayer.DHUHR, Prayer.ASR), PrayerTimeline.window(daily, Prayer.DUHA, 3))
    }

    @Test
    fun `tablo bittiyse bos doner`() {
        assertNull(PrayerTimeline.at(table(2), 5 * day))
        assertNull(PrayerTimeline.at(emptyList(), 0))
    }
}
