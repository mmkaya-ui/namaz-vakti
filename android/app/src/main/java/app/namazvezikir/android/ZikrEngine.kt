package app.namazvezikir.android

/**
 * Zikir oturumunun kuralları. Android sınıfı kullanmaz; bu yüzden düz JVM testiyle denenebilir.
 * Uygulama ekranındaki (TasbeehView.tsx) kurallarla aynı davranır.
 */
enum class StepKind(val key: String) {
    STANDARD("standard"),
    TIMER("timer"),
    INFINITE("infinite"),
    MIN_TIMER("min_timer"),
    READING_SPECIAL("reading_special"),
    READING_PAGE("reading_page");

    val isReading: Boolean get() = this == READING_SPECIAL || this == READING_PAGE
    val hasTimer: Boolean get() = this == TIMER || this == MIN_TIMER

    companion object {
        fun parse(raw: String?): StepKind = values().firstOrNull { it.key == raw } ?: STANDARD
    }
}

data class ZikrStep(
    val kind: StepKind,
    val id: String,
    val title: String,
    val arabic: String = "",
    val target: Int = 0,
    val minTarget: Int = 0,
    val durationSec: Int = 0,
    val skippable: Boolean = false,
    /** Kişisel zikirlerde daha önce bu gün çekilmiş sayı. */
    val savedCount: Int = 0,
    /** Süreli adımda kalan süre; -1 ise süre baştan başlar. */
    val savedRemainingSec: Int = -1
) {
    /** İlerleme halkasının ve çubuğunun dolacağı sayı; 0 ise sayı hedefi yoktur. */
    val goal: Int
        get() = when (kind) {
            StepKind.STANDARD, StepKind.READING_SPECIAL, StepKind.READING_PAGE -> target
            StepKind.INFINITE, StepKind.MIN_TIMER -> minTarget
            StepKind.TIMER -> 0
        }.coerceAtLeast(0)

    val completesOnCount: Boolean
        get() = target > 0 && (kind == StepKind.STANDARD || kind.isReading)
}

data class ZikrSession(
    val mode: String,
    val lang: String,
    val queue: List<ZikrStep>,
    val index: Int = 0,
    val count: Int = 0,
    val finished: Boolean = false,
    /** Oturumun ait olduğu yerel gün, yyyy-MM-dd. */
    val date: String,
    /** Her adımda ulaşılan son sayı. */
    val counts: List<Int> = emptyList(),
    /** Etkin adımın süresinin biteceği an (epoch ms); 0 ise süre yok. */
    val timerEndAt: Long = 0L,
    /** Yalnızca Android tarafındaki değişikliklerde artar. */
    val rev: Long = 0L,
    /** Android tarafında, uygulama ekranının henüz kaydetmediği değişiklik var. */
    val dirty: Boolean = false
) {
    val current: ZikrStep? get() = queue.getOrNull(index)
    val next: ZikrStep? get() = queue.getOrNull(index + 1)
    val isFree: Boolean get() = mode == MODE_FREE

    /** "21 / 33" yazısındaki hedef. Süresiz zikirde en az sayı dolunca yalnızca sayı görünür ("12 / 3" yerine "12"). */
    val shownGoal: Int
        get() {
            val step = current ?: return 0
            return if (step.kind == StepKind.INFINITE && count >= step.goal) 0 else step.goal
        }

    fun remainingMs(now: Long): Long = if (timerEndAt <= 0L) 0L else (timerEndAt - now).coerceAtLeast(0L)

    fun timerRunning(now: Long): Boolean =
        !finished && current?.kind?.hasTimer == true && timerEndAt > now

    fun timerExpired(now: Long): Boolean =
        !finished && current?.kind?.hasTimer == true && timerEndAt in 1..now

    /** Etkin adımın 0..1 arası ilerlemesi. */
    fun stepFraction(now: Long): Float {
        val step = current ?: return 0f
        if (finished) return 1f
        if (step.kind == StepKind.TIMER && step.durationSec > 0) {
            val total = step.durationSec * 1000L
            return (1f - remainingMs(now).toFloat() / total).coerceIn(0f, 1f)
        }
        val goal = step.goal
        return if (goal <= 0) 0f else (count.toFloat() / goal).coerceIn(0f, 1f)
    }

    companion object {
        const val MODE_FREE = "free"
    }
}

object ZikrEngine {
    enum class Source { TOUCH, VOLUME }

    enum class Event {
        NONE,
        COUNTED,
        STEP_DONE,
        ALL_DONE,
        SKIPPED,
        RESET,
        /** Süre doldu; kullanıcı bir sonraki dokunuşta ilerler. */
        TIMER_DONE,
        /** Ses tuşu okuma adımını ilerletmez. */
        IGNORED_READING,
        /** En az sayı veya süre dolmadan geçilemez. */
        LOCKED
    }

    data class Outcome(val session: ZikrSession, val event: Event)

    fun increment(s: ZikrSession, source: Source, now: Long): Outcome {
        val step = s.current ?: return Outcome(s, Event.NONE)
        if (s.finished) return Outcome(s, Event.NONE)
        if (source == Source.VOLUME && step.kind.isReading) return Outcome(s, Event.IGNORED_READING)
        if (step.kind.hasTimer && s.timerExpired(now) && s.count >= step.minTarget) {
            return advance(s, now)
        }
        val counted = withCount(s, s.count + 1)
        return if (step.completesOnCount && counted.count >= step.target) {
            advance(counted, now)
        } else {
            Outcome(counted, Event.COUNTED)
        }
    }

    fun next(s: ZikrSession, now: Long): Outcome {
        if (s.current == null || s.finished || s.isFree) return Outcome(s, Event.NONE)
        if (!canLeave(s, now)) return Outcome(s, Event.LOCKED)
        val out = advance(s, now)
        return if (out.event == Event.STEP_DONE) out.copy(event = Event.SKIPPED) else out
    }

    fun reset(s: ZikrSession, now: Long): Outcome {
        val step = s.current ?: return Outcome(s, Event.NONE)
        if (s.finished) return Outcome(s, Event.NONE)
        val cleared = withCount(s, 0)
        val endAt = if (step.kind.hasTimer) now + step.durationSec * 1000L else 0L
        return Outcome(cleared.copy(timerEndAt = endAt), Event.RESET)
    }

    /** Uygulama ekranındaki "erken geç" ve "kilitli" kuralları. */
    fun canLeave(s: ZikrSession, now: Long): Boolean {
        val step = s.current ?: return false
        return when (step.kind) {
            StepKind.STANDARD -> step.skippable || s.count >= step.target
            StepKind.INFINITE -> s.count >= step.minTarget
            StepKind.TIMER -> true
            StepKind.MIN_TIMER -> s.count >= step.minTarget && s.timerExpired(now)
            StepKind.READING_SPECIAL, StepKind.READING_PAGE -> true
        }
    }

    /** Adıma girerken sayıyı ve süreyi hazırlar. */
    fun enter(s: ZikrSession, index: Int, now: Long): ZikrSession {
        val step = s.queue.getOrNull(index) ?: return s
        val saved = (s.counts.getOrNull(index) ?: 0).coerceAtLeast(step.savedCount)
        val count = if (step.completesOnCount && saved >= step.target) 0 else saved
        val remaining = if (step.savedRemainingSec >= 0) step.savedRemainingSec else step.durationSec
        val endAt = if (step.kind.hasTimer) now + remaining * 1000L else 0L
        return withCount(s.copy(index = index, timerEndAt = endAt), count)
    }

    private fun advance(s: ZikrSession, now: Long): Outcome {
        val left = leave(s, now)
        if (left.index >= left.queue.size - 1) {
            return Outcome(left.copy(finished = true, timerEndAt = 0L), Event.ALL_DONE)
        }
        return Outcome(enter(left, left.index + 1, now), Event.STEP_DONE)
    }

    /** Süreli adımdan çıkarken kalan süreyi adımın üzerine yazar; uygulama ekranı bunu saklar. */
    private fun leave(s: ZikrSession, now: Long): ZikrSession {
        val step = s.current ?: return s
        if (!step.kind.hasTimer) return s
        val remaining = ((s.remainingMs(now) + 999L) / 1000L).toInt()
        return s.copy(
            queue = s.queue.mapIndexed { i, it -> if (i == s.index) it.copy(savedRemainingSec = remaining) else it }
        )
    }

    private fun withCount(s: ZikrSession, count: Int): ZikrSession {
        val safe = count.coerceAtLeast(0)
        val counts = List(s.queue.size) { i -> if (i == s.index) safe else s.counts.getOrNull(i) ?: 0 }
        return s.copy(count = safe, counts = counts)
    }
}
