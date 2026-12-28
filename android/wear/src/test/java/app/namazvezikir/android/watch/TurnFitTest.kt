package app.namazvezikir.android.watch

import app.namazvezikir.android.TurnFit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Random
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

/** Elde dönen, hafif sallanan bir aygıtın benzetimi. Beklenen alan İstanbul'dakine yakındır. */
class TurnFitTest {
    private val horizontal = 25.0
    private val down = 41.0

    private fun times(a: DoubleArray, b: DoubleArray) = doubleArrayOf(
        a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
        a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]
    )

    private fun about(axis: Int, deg: Double) = DoubleArray(4).also {
        val half = Math.toRadians(deg) / 2
        it[0] = cos(half)
        it[axis] = sin(half)
    }

    /**
     * [north]: manyetik kuzeyin jiroskop eksenlerindeki yönü. [device]: aygıtın kendi mıknatıslığı. [around]: çevredeki metalin alanı.
     * Dönüş hızı değişir; alan sensörü duruşla aynı anda ölçmez.
     */
    private fun turn(north: Double, device: DoubleArray, around: DoubleArray = DoubleArray(3), degrees: Double = 372.0, seed: Long = 1): TurnFit {
        val random = Random(seed)
        val fit = TurnFit()
        fun yaw(t: Double) = degrees * (t / 12 - 0.12 * sin(2 * Math.PI * t / 12) / (2 * Math.PI) * 2)
        fun pose(t: Double) = times(about(3, -yaw(t)), times(about(1, 6 + 5 * sin(t * 1.7)), about(2, 4 * sin(t * 2.3))))
        val a = Math.toRadians(north)
        val world = doubleArrayOf(horizontal * sin(a) + around[0], horizontal * cos(a) + around[1], -down + around[2])
        for (i in 0 until 600) {
            val t = i * 0.02
            fit.pose((t * 1e9).toLong(), pose(t))
            val at = t + 0.013
            val q = pose(at)
            val back = times(times(doubleArrayOf(q[0], -q[1], -q[2], -q[3]), doubleArrayOf(0.0, world[0], world[1], world[2])), q)
            fit.field((at * 1e9).toLong(), back[1] + device[0] + random.nextGaussian() * 0.6, back[2] + device[1] + random.nextGaussian() * 0.6, back[3] + device[2] + random.nextGaussian() * 0.6)
        }
        return fit
    }

    @Test
    fun `aygitin kendi miknatisligi ayrilir`() {
        for ((north, device) in listOf(0.0 to doubleArrayOf(0.0, 0.0, 0.0), 77.0 to doubleArrayOf(15.0, -9.0, 4.0), -140.0 to doubleArrayOf(-30.0, 22.0, -12.0))) {
            val result = turn(north, device).solve(horizontal, down)!!
            assertEquals(0.0, Sky.turnTo(north, result.north), 0.6)
            assertTrue("${result.error}", result.error < 4)
        }
    }

    @Test
    fun `cevredeki metal hata payina yazilir`() {
        val result = turn(20.0, doubleArrayOf(5.0, 5.0, 0.0), doubleArrayOf(6.0, 14.0, 5.0)).solve(horizontal, down)!!
        assertTrue("${result.error}", result.error > TurnFit.WORST)
        // Hafif bozuklukta gerçek hata, bildirilenin birkaç katı değildir.
        val mild = turn(20.0, DoubleArray(3), doubleArrayOf(1.5, 1.5, 0.0)).solve(horizontal, down)!!
        assertTrue(abs(Sky.turnTo(20.0, mild.north)) < 2 * mild.error)
    }

    @Test
    fun `tur bitmeden sonuc yok`() {
        val half = turn(0.0, DoubleArray(3), degrees = 200.0)
        assertNull(half.solve(horizontal, down))
        assertEquals(0.55, half.progress, 0.08)
    }
}

/** Telefondaki qibla.test.ts ile aynı örnekler (İstanbul: 25,37 yatay, 40,93 aşağı). */
class DisturbanceTest {
    private fun at(strength: Double, down: Double) = Disturbance(25.37, 40.93, strength, down)

    @Test
    fun `temiz alan ile egimi bozuk alan ayrilir`() {
        assertEquals(false, at(49.2, 41.9).metal)
        assertTrue(at(49.2, 41.9).error < 4)
        assertEquals(true, at(48.16, 32.9).metal)
        assertTrue(at(48.16, 32.9).error > 12)
        assertEquals(true, at(71.6, 60.0).metal)
    }
}
