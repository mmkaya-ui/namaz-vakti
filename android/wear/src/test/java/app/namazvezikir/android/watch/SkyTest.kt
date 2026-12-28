package app.namazvezikir.android.watch

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.Instant

/** Beklenen değerler telefondaki hesapla (src/services) aynıdır. */
class SkyTest {
    @Test
    fun qiblaMatchesPhone() {
        assertEquals(151.514, Sky.qibla(41.0082, 28.9784), 0.002)
        assertEquals(136.577, Sky.qibla(52.52, 13.405), 0.002)
        assertEquals(58.396, Sky.qibla(40.7128, -74.006), 0.002)
        assertEquals(295.025, Sky.qibla(-6.2088, 106.8456), 0.002)
        // Kâbe'nin yanı ve tam karşısı: sonuç yine bir sayıdır.
        assertEquals(0.0, Sky.turnTo(180.0, Sky.qibla(21.5225241, 39.8261818)), 0.01)
        assertEquals(false, Sky.qibla(-21.4225241, -140.1738182).isNaN())
        assertEquals(false, Sky.qibla(21.4225241, 39.8261818).isNaN())
    }

    /** PyEphem değerleri: telefondaki denemeyle aynı satırlar. */
    @Test
    fun sunIsWhereItShouldBe() {
        fun check(lat: Double, lng: Double, at: String, azimuth: Double, altitude: Double) {
            val sun = Sky.sun(Instant.parse(at).toEpochMilli(), lat, lng)
            assertEquals(at, 0.0, Sky.turnTo(azimuth, sun.azimuth), 0.06)
            assertEquals(at, altitude, sun.altitude, 0.03)
        }
        check(41.0082, 28.9784, "2026-12-27T11:06:00Z", 195.32, 24.17)
        check(52.52, 13.405, "2027-05-17T17:20:00Z", 285.35, 12.8)
        check(-33.9249, 18.4241, "2028-09-03T14:00:00Z", 302.27, 28.32)
        check(40.7128, -74.006, "2028-09-03T14:00:00Z", 118.44, 38.68)
    }

    @Test
    fun turnIsSigned() {
        assertEquals(20.0, Sky.turnTo(350.0, 10.0), 1e-9)
        assertEquals(-20.0, Sky.turnTo(10.0, 350.0), 1e-9)
    }
}
