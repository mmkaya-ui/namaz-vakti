package app.namazvezikir.android.watch

import kotlin.math.PI
import kotlin.math.asin
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.tan

/** Kıble yönü ve güneşin yeri. Telefondaki src/services/sky.ts ve qibla.ts ile aynı hesap. Dereceler gerçek kuzeyden saat yönündedir. */
object Sky {
    private const val KAABA_LAT = 21.4225241
    private const val KAABA_LNG = 39.8261818
    private const val RAD = PI / 180

    /** Güneş bu yükseklikten aşağıdaysa gölge uzun ve silik olur, yön okunmaz. */
    const val LOW_SUN = 5.0

    class Point(val azimuth: Double, val altitude: Double)

    private fun s(deg: Double) = sin(deg * RAD)
    private fun c(deg: Double) = cos(deg * RAD)
    private fun t(deg: Double) = tan(deg * RAD)

    fun turn(deg: Double): Double = ((deg % 360) + 360) % 360

    /** -180..180: artı sağa, eksi sola. */
    fun turnTo(from: Double, to: Double): Double = turn(to - from + 180) - 180

    fun qibla(lat: Double, lng: Double): Double {
        val d = KAABA_LNG - lng
        return turn(atan2(s(d), c(lat) * t(KAABA_LAT) - s(lat) * c(d)) / RAD)
    }

    fun sun(ms: Long, lat: Double, lng: Double): Point {
        val days = ms / 86_400_000.0 + 2440587.5 - 2451545
        val anomaly = 357.5291 + 0.98560028 * days
        val lon = 280.4665 + 0.98564736 * days + 1.9146 * s(anomaly) + 0.02 * s(2 * anomaly) - 0.0057
        val tilt = 23.4393 - 3.563e-7 * days
        val ascension = atan2(s(lon) * c(tilt), c(lon)) / RAD
        val declination = asin(s(lon) * s(tilt)) / RAD
        val hour = turn(280.46061837 + 360.98564736629 * days) + lng - ascension
        val altitude = asin(s(lat) * s(declination) + c(lat) * c(declination) * c(hour)) / RAD
        val azimuth = atan2(-s(hour), t(declination) * c(lat) - s(lat) * c(hour)) / RAD
        val bent = if (altitude < -1) 0.0 else 1.02 / t(altitude + 10.3 / (altitude + 5.11)) / 60
        return Point(turn(azimuth), altitude + bent)
    }
}
