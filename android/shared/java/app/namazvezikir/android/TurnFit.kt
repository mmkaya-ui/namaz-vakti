package app.namazvezikir.android

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.sqrt

/**
 * Yerinde bir tur dönerken pusula ayarı. Aygıtla birlikte dönen mıknatıslık (kendi parçaları, kılıf, kordon) dönüşle
 * değişmez, Dünya'nın alanı değişir; ikisi böyle ayrılır. Dönüş jiroskoptan bilinir. Çevredeki metal ayrılamaz:
 * o, ölçülen alan beklenenden farklıysa hata payına yazılır.
 *
 * Her ölçümde aygıt eksenlerindeki alan = Rᵀ·dünya + aygıt. İki vektör en küçük karelerle bulunur; yavaş dönülen
 * yönler ağır basmasın diye ölçümler önce 15 derecelik dilimlerde ortalanır.
 */
class TurnFit {
    /** [north]: manyetik kuzeyin jiroskop eksenlerindeki yönü (derece). [error]: tahmini hata (derece). */
    class Result(val north: Double, val error: Double)

    private class Slice {
        var count = 0
        val r = DoubleArray(9)
        val world = DoubleArray(3)
        val body = DoubleArray(3)
        var square = 0.0
    }

    private val slices = Array(SLICES) { Slice() }
    private val waiting = ArrayDeque<Pair<Long, DoubleArray>>()
    private var before: Pair<Long, DoubleArray>? = null

    /** Dönülen kısım, 0..1. */
    val progress: Double get() = slices.count { it.count >= ENOUGH }.toDouble() / SLICES

    /** Manyetik alan (aygıt eksenleri, mikrotesla); duruşla aynı saatten [at] nanosaniye. */
    fun field(at: Long, x: Double, y: Double, z: Double) {
        if (waiting.size > 50) waiting.removeFirst()
        waiting.addLast(at to doubleArrayOf(x, y, z))
    }

    /** Jiroskoptan gelen duruş (w, x, y, z). Bekleyen alan ölçümleri, ölçüldükleri andaki duruşla eşlenir. */
    fun pose(at: Long, q: DoubleArray) {
        val old = before
        before = at to q
        if (old == null || at <= old.first) return
        while (waiting.isNotEmpty() && waiting.first().first <= at) {
            val (time, b) = waiting.removeFirst()
            if (time < old.first) continue
            add(blend(old.second, q, (time - old.first).toDouble() / (at - old.first)), b)
        }
    }

    private fun blend(a: DoubleArray, b: DoubleArray, part: Double): DoubleArray {
        val sign = if (a.indices.sumOf { a[it] * b[it] } < 0) -1 else 1
        val mix = DoubleArray(4) { a[it] * (1 - part) + sign * b[it] * part }
        val length = sqrt(mix.sumOf { it * it })
        return DoubleArray(4) { mix[it] / length }
    }

    private fun add(q: DoubleArray, b: DoubleArray) {
        val r = matrix(q)
        val turned = atan2(2 * q[0] * q[3], q[0] * q[0] - q[3] * q[3]) + PI
        val slice = slices[(turned / (2 * PI) * SLICES).toInt().coerceIn(0, SLICES - 1)]
        slice.count++
        for (i in 0..8) slice.r[i] += r[i]
        for (i in 0..2) {
            slice.world[i] += r[3 * i] * b[0] + r[3 * i + 1] * b[1] + r[3 * i + 2] * b[2]
            slice.body[i] += b[i]
        }
        slice.square += b.sumOf { it * it }
    }

    private fun matrix(q: DoubleArray): DoubleArray {
        val (w, x, y, z) = q
        return doubleArrayOf(
            1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
            2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
            2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)
        )
    }

    /** Bulunulan yerde beklenen yatay ve aşağı alan (mikrotesla) verilir. Tur bitmediyse null. */
    fun solve(horizontal: Double, down: Double): Result? {
        if (progress < 1) return null
        val n = SLICES.toDouble()
        val s = DoubleArray(9)
        val u = DoubleArray(3)
        val v = DoubleArray(3)
        var square = 0.0
        for (slice in slices) {
            for (i in 0..8) s[i] += slice.r[i] / slice.count
            for (i in 0..2) {
                u[i] += slice.world[i] / slice.count
                v[i] += slice.body[i] / slice.count
            }
            square += slice.square / slice.count
        }
        // Aygıt hep yatay dönerse düşey parça ikiye ayrılamaz; küçük ağırlık onu dünyaya bırakır.
        val m = DoubleArray(9) { k ->
            val i = k / 3
            val j = k % 3
            (if (i == j) n * 1.002 else 0.0) - (0..2).sumOf { s[3 * it + i] * s[3 * it + j] } / n
        }
        val device = solve3(m, DoubleArray(3) { i -> v[i] - (0..2).sumOf { s[3 * it + i] * u[it] } / n })
        val world = DoubleArray(3) { i -> (u[i] - (0..2).sumOf { s[3 * i + it] * device[it] }) / n }
        val noise = sqrt(max(0.0, square - world.indices.sumOf { world[it] * u[it] + device[it] * v[it] }) / n / 3)

        // Metal yakındaysa el dönerken alan yerden yere değişir; dalgalanma da çevrenin bozukluğunu gösterir.
        val level = abs(hypot(world[0], world[1]) - horizontal)
        val upright = max(0.0, abs(-world[2] - down) - UPRIGHT_SLACK)
        val error = hypot(BASE_ERROR, hypot(degrees(hypot(level, upright) / horizontal), degrees(noise / horizontal)))
        return Result(Math.toDegrees(atan2(world[0], world[1])), error)
    }

    private fun degrees(ratio: Double) = Math.toDegrees(atan(ratio))

    private fun solve3(m: DoubleArray, y: DoubleArray): DoubleArray {
        fun det(a: DoubleArray) = a[0] * (a[4] * a[8] - a[5] * a[7]) - a[1] * (a[3] * a[8] - a[5] * a[6]) + a[2] * (a[3] * a[7] - a[4] * a[6])
        val whole = det(m)
        return DoubleArray(3) { c -> det(DoubleArray(9) { if (it % 3 == c) y[it / 3] else m[it] }) / whole }
    }

    companion object {
        const val SLICES = 24
        private const val ENOUGH = 3

        /** Jiroskopun bir turdaki payı ve sensörün kendi kusurları. */
        private const val BASE_ERROR = 2.0

        /** Düşey parçada aygıtın kendi payı ayrılamadığı için bu kadar fark (mikrotesla) çevreye yorulmaz. */
        private const val UPRIGHT_SLACK = 5.0

        /** Hata bundan büyükse çevredeki metal ağır basıyordur, sonuç kullanılmaz. */
        const val WORST = 12.0
    }
}
