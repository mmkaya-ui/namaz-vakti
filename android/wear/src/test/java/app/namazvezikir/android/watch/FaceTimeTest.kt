package app.namazvezikir.android.watch

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.TimeZone

class FaceTimeTest {
    private val zone = TimeZone.getDefault()

    @After
    fun back() = TimeZone.setDefault(zone)

    /** 28 Mart 2027'de Almanya'da saat 02:00'den 03:00'e geçer. */
    @Test
    fun `yaz saatine gecilen gunde kalan sure kaymaz`() {
        TimeZone.setDefault(TimeZone.getTimeZone("Europe/Berlin"))
        val day = java.time.LocalDate.of(2027, 3, 28).toEpochDay()
        fun at(hour: Int, minute: Int) = java.time.LocalDate.ofEpochDay(day).atTime(hour, minute).atZone(java.time.ZoneId.of("Europe/Berlin")).toInstant().toEpochMilli()
        val now = at(12, 0)
        // Kadran şu anki saati 12 * 60 olarak bilir.
        assertEquals(12L * 60, localMinute(now, now) - day * 1440)
        assertEquals(17L * 60 + 4, localMinute(at(17, 4), now) - day * 1440)
        assertEquals(30L, localMinute(at(0, 30)) - day * 1440)
    }
}
