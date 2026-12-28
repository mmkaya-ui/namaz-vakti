package app.namazvezikir.android.watch

/** Zikir sayacı: [total] sıfırlanana kadarki toplam, [target] bir turun uzunluğu (0: hedefsiz). */
class Dhikr(val total: Int, val target: Int) {
    /** Turdaki sayı: 33'te 33 yazar, sonraki dokunuşta 1'den başlar. */
    val shown: Int get() = if (target == 0 || total == 0) total else (total - 1) % target + 1
    val progress: Float get() = if (target == 0) 0f else shown.toFloat() / target

    /** Son sayılan bir turu tamamladı mı. */
    val completes: Boolean get() = target > 0 && total > 0 && total % target == 0

    fun nextTarget(): Int = TARGETS[(TARGETS.indexOf(target) + 1) % TARGETS.size]

    companion object {
        val TARGETS = listOf(33, 99, 100, 0)
    }
}
