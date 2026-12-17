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
    fun `tablo bittiyse bos doner`() {
        assertNull(PrayerTimeline.at(table(2), 5 * day))
        assertNull(PrayerTimeline.at(emptyList(), 0))
    }
}
