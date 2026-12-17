package app.namazvezikir.android

import app.namazvezikir.android.ZikrEngine.Event
import app.namazvezikir.android.ZikrEngine.Source
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ZikrEngineTest {
    private val now = 1_700_000_000_000L

    private fun step(
        kind: StepKind,
        target: Int = 0,
        min: Int = 0,
        duration: Int = 0,
        skippable: Boolean = false,
        saved: Int = 0,
        remaining: Int = -1
    ) = ZikrStep(kind, kind.key, kind.key, "", target, min, duration, skippable, saved, remaining)

    private fun session(vararg steps: ZikrStep) =
        ZikrEngine.enter(ZikrSession("morning", "tr", steps.toList(), date = "2026-01-01"), 0, now)

    private fun tap(s: ZikrSession, times: Int, at: Long = now): ZikrEngine.Outcome {
        var out = ZikrEngine.Outcome(s, Event.NONE)
        repeat(times) { out = ZikrEngine.increment(out.session, Source.TOUCH, at) }
        return out
    }

    @Test
    fun `hedef dolunca sonraki zikre gecer, son adimda biter`() {
        val s = session(step(StepKind.STANDARD, target = 3), step(StepKind.STANDARD, target = 2))
        val afterTwo = tap(s, 2)
        assertEquals(Event.COUNTED, afterTwo.event)
        assertEquals(2, afterTwo.session.count)
        val third = tap(s, 3)
        assertEquals(Event.STEP_DONE, third.event)
        assertEquals(1, third.session.index)
        assertEquals(0, third.session.count)
        assertEquals(listOf(3, 0), third.session.counts)
        val last = tap(third.session, 2)
        assertEquals(Event.ALL_DONE, last.event)
        assertTrue(last.session.finished)
        assertEquals(Event.NONE, tap(last.session, 1).event)
    }

    @Test
    fun `suresiz zikir hedefi asar, en az sayi dolmadan gecilmez`() {
        val s = session(step(StepKind.INFINITE, min = 3), step(StepKind.STANDARD, target = 5))
        assertEquals(Event.LOCKED, ZikrEngine.next(tap(s, 2).session, now).event)
        val five = tap(s, 5).session
        assertEquals(0, five.index)
        assertEquals(5, five.count)
        assertEquals(Event.SKIPPED, ZikrEngine.next(five, now).event)
    }

    @Test
    fun `atlanamayan zikir hedef dolmadan gecilmez, atlanabilen gecilir`() {
        val locked = session(step(StepKind.STANDARD, target = 5), step(StepKind.STANDARD, target = 5))
        assertEquals(Event.LOCKED, ZikrEngine.next(locked, now).event)
        val free = session(step(StepKind.STANDARD, target = 5, skippable = true), step(StepKind.STANDARD, target = 5))
        assertEquals(1, ZikrEngine.next(free, now).session.index)
    }

    @Test
    fun `sure dolduktan sonraki dokunus ilerletir`() {
        val s = session(step(StepKind.TIMER, duration = 300), step(StepKind.STANDARD, target = 5))
        assertTrue(s.timerRunning(now))
        assertEquals(300_000L, s.remainingMs(now))
        val during = tap(s, 4, now + 10_000)
        assertEquals(4, during.session.count)
        assertEquals(0, during.session.index)
        val after = tap(during.session, 1, now + 300_000)
        assertEquals(Event.STEP_DONE, after.event)
        assertEquals(1, after.session.index)
        assertEquals(0, after.session.queue[0].savedRemainingSec)
        val early = ZikrEngine.next(during.session, now + 100_000).session
        assertEquals(200, early.queue[0].savedRemainingSec)
    }

    @Test
    fun `en az sayili sureli zikirde hem sure hem sayi dolmali`() {
        val s = session(step(StepKind.MIN_TIMER, min = 2, duration = 60), step(StepKind.STANDARD, target = 5))
        val end = now + 60_000
        assertEquals(Event.LOCKED, ZikrEngine.next(tap(s, 5).session, now + 1000).event)
        assertEquals(Event.LOCKED, ZikrEngine.next(tap(s, 1).session, end).event)
        assertEquals(1, ZikrEngine.next(tap(s, 2).session, end).session.index)
    }

    @Test
    fun `kalan sure saklanan yerden surer`() {
        val s = session(step(StepKind.TIMER, duration = 300, remaining = 42))
        assertEquals(42_000L, s.remainingMs(now))
        val reset = ZikrEngine.reset(s, now).session
        assertEquals(300_000L, reset.remainingMs(now))
    }

    @Test
    fun `ses tusu okuma adimini ilerletmez`() {
        val s = session(step(StepKind.READING_PAGE, target = 1), step(StepKind.STANDARD, target = 5))
        val out = ZikrEngine.increment(s, Source.VOLUME, now)
        assertEquals(Event.IGNORED_READING, out.event)
        assertEquals(s, out.session)
        assertEquals(1, ZikrEngine.increment(s, Source.TOUCH, now).session.index)
    }

    @Test
    fun `kisisel zikirde onceki sayi surer, tamamlanmis olan bastan baslar`() {
        val s = session(
            step(StepKind.STANDARD, target = 1),
            step(StepKind.STANDARD, target = 33, saved = 12),
            step(StepKind.STANDARD, target = 10, saved = 10)
        )
        val second = tap(s, 1).session
        assertEquals(12, second.count)
        val third = tap(second, 21).session
        assertEquals(2, third.index)
        assertEquals(0, third.count)
    }

    @Test
    fun `serbest sayac adim degistirmez`() {
        val s = ZikrSession("free", "tr", listOf(step(StepKind.INFINITE)), date = "2026-01-01")
        assertEquals(500, tap(s, 500).session.count)
        assertEquals(Event.NONE, ZikrEngine.next(s, now).event)
        assertEquals(0, ZikrEngine.reset(tap(s, 5).session, now).session.count)
    }

    @Test
    fun `ilerleme orani`() {
        assertEquals(0.5f, tap(session(step(StepKind.STANDARD, target = 10)), 5).session.stepFraction(now), 0.001f)
        assertEquals(0.25f, session(step(StepKind.TIMER, duration = 100)).stepFraction(now + 25_000), 0.001f)
        assertEquals(0f, tap(session(step(StepKind.INFINITE)), 9).session.stepFraction(now), 0.001f)
        assertFalse(session(step(StepKind.STANDARD, target = 10)).timerRunning(now))
    }
}
