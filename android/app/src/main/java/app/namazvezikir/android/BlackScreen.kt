package app.namazvezikir.android

import android.content.Context

/**
 * Siyah ekranın kendiliğinden görünme izni. Son sayımdan sonra [OPEN_MS] sürer; süreli adımda bu süre,
 * adımın süresi bitince başlar. "Kapat"a basılınca veya süre dolunca izin biter ve sayılsa da geri gelmez:
 * kullanıcının uygulamadan (ya da bildirime dokunarak) yeniden girmesi gerekir.
 */
object BlackScreen {
    const val OPEN_MS = 30 * 60_000L

    /** Bu kadar süre sayılmazsa telefon uykuya bırakılır; güç tuşuna basılınca ekran yine görünür. */
    const val IDLE_MS = 2 * 60_000L

    fun until(now: Long, timerEndAt: Long): Long = maxOf(now, timerEndAt) + OPEN_MS

    /** Saat geri alınırsa izin sonsuza kadar sürmesin diye üst sınır da vardır. */
    fun open(now: Long, until: Long): Boolean = now < until && until - now <= 4 * 60 * 60_000L

    fun mayOpen(context: Context): Boolean =
        open(System.currentTimeMillis(), ZikrSettings.prefs(context).getLong(ZikrSettings.KEY_BLACK_UNTIL, 0L))

    /** Kullanıcı zikre uygulamadan girdi. */
    fun enter(context: Context, session: ZikrSession) {
        val now = System.currentTimeMillis()
        save(context, until(now, if (session.timerRunning(now)) session.timerEndAt else 0L))
    }

    /** Uygulama dışında sayıldı: süren izni uzatır, bitmiş olanı geri getirmez. */
    fun counted(context: Context, session: ZikrSession) {
        if (mayOpen(context)) enter(context, session)
    }

    fun close(context: Context) = save(context, 0L)

    private fun save(context: Context, until: Long) =
        ZikrSettings.prefs(context).edit().putLong(ZikrSettings.KEY_BLACK_UNTIL, until).apply()
}
