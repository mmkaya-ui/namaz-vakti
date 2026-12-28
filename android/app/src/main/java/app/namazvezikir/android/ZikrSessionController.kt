package app.namazvezikir.android

import android.content.Context
import android.os.Handler
import android.os.Looper
import java.util.concurrent.CopyOnWriteArraySet

/**
 * Sayıyı değiştiren tek yer. Dokunma, ses tuşu ve bildirim düğmeleri buraya gelir;
 * değişiklik bütün dinleyicilere (servis, siyah ekran, uygulama ekranı) aynı anda gider.
 */
object ZikrSessionController {
    fun interface Listener {
        fun onSessionChanged(session: ZikrSession, event: ZikrEngine.Event)
    }

    private val listeners = CopyOnWriteArraySet<Listener>()
    private val main = Handler(Looper.getMainLooper())

    fun addListener(listener: Listener) {
        listeners.add(listener)
    }

    fun removeListener(listener: Listener) {
        listeners.remove(listener)
    }

    fun current(context: Context): ZikrSession? = ZikrSessionStore.load(context)

    fun increment(context: Context, source: ZikrEngine.Source) =
        change(context) { s, now -> ZikrEngine.increment(s, source, now) }

    fun next(context: Context) = change(context) { s, now -> ZikrEngine.next(s, now) }

    fun reset(context: Context) = change(context) { s, now -> ZikrEngine.reset(s, now) }

    fun timerDone(context: Context) {
        val session = current(context) ?: return
        if (!session.timerExpired(System.currentTimeMillis())) return
        feedback(context, ZikrEngine.Event.TIMER_DONE)
        publish(session, ZikrEngine.Event.TIMER_DONE)
    }

    /** Uygulama ekranından gelen kayıt; Android tarafındaki sıra numarasını değiştirmez. */
    @Synchronized
    fun replaceFromApp(context: Context, session: ZikrSession) {
        val rev = ZikrSessionStore.load(context)?.rev ?: 0L
        val saved = session.copy(rev = rev, dirty = false)
        ZikrSessionStore.save(context, saved)
        publish(saved, ZikrEngine.Event.NONE)
    }

    /**
     * Uygulama ekranındaki değişiklik. Android tarafı [baseRev] numarasından yeniyse yazılmaz, false döner.
     * Denetim ve yazma aynı kilittedir: arada basılan düğme ezilmez.
     */
    @Synchronized
    fun syncFromApp(context: Context, baseRev: Long, build: (ZikrSession?) -> ZikrSession?): Boolean {
        val native = ZikrSessionStore.load(context)
        val next = build(native) ?: return false
        if (native != null && native.mode == next.mode && native.date == next.date && baseRev < native.rev) return false
        replaceFromApp(context, next)
        return true
    }

    @Synchronized
    fun acknowledge(context: Context, rev: Long) {
        val session = ZikrSessionStore.load(context) ?: return
        if (session.rev == rev && session.dirty) {
            ZikrSessionStore.save(context, session.copy(dirty = false))
        }
    }

    @Synchronized
    private fun change(context: Context, op: (ZikrSession, Long) -> ZikrEngine.Outcome) {
        val before = ZikrSessionStore.load(context) ?: return
        val now = System.currentTimeMillis()
        val out = op(before, now)
        if (out.event == ZikrEngine.Event.NONE) return
        val changed = out.session != before
        val session = if (changed) {
            out.session.copy(date = ZikrSessionStore.todayKey(now), rev = before.rev + 1, dirty = true)
        } else {
            before
        }
        if (changed) ZikrSessionStore.save(context, session)
        feedback(context, out.event)
        publish(session, out.event)
    }

    private fun publish(session: ZikrSession, event: ZikrEngine.Event) {
        val deliver = Runnable { for (l in listeners) l.onSessionChanged(session, event) }
        if (Looper.myLooper() == Looper.getMainLooper()) deliver.run() else main.post(deliver)
    }

    private fun feedback(context: Context, event: ZikrEngine.Event) {
        if (!ZikrSettings.load(context).vibration) return
        when (event) {
            ZikrEngine.Event.COUNTED -> ZikrVibrator.oneShot(context, 35L)
            ZikrEngine.Event.SKIPPED -> ZikrVibrator.oneShot(context, 60L)
            ZikrEngine.Event.STEP_DONE -> ZikrVibrator.pattern(context, longArrayOf(0, 80, 70, 140))
            ZikrEngine.Event.ALL_DONE -> ZikrVibrator.pattern(context, longArrayOf(0, 120, 80, 120, 80, 260))
            ZikrEngine.Event.TIMER_DONE ->
                if (!MainActivity.isVisible) ZikrVibrator.pattern(context, longArrayOf(0, 200, 100, 200))
            ZikrEngine.Event.RESET -> ZikrVibrator.pattern(context, longArrayOf(0, 40, 50, 90))
            ZikrEngine.Event.IGNORED_READING, ZikrEngine.Event.LOCKED ->
                ZikrVibrator.pattern(context, longArrayOf(0, 20, 60, 20))
            ZikrEngine.Event.NONE -> Unit
        }
    }
}
