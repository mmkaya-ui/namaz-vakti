package app.namazvezikir.android.widget

import android.graphics.Paint.Align

/** Geri sayımın hedefi: Ramazan'da iftar veya imsak, diğer zamanlarda sıradaki vakit. */
class Target(
    val label: String,
    val name: String,
    val toMs: Long,
    val fraction: Float,
    val fromName: String,
    val fromMs: Long,
    val fasting: Boolean
) {
    /** "İkindiye", "Until Asr", "Bis Assr": sürenin hemen yanında. */
    val short: String get() = label.removeSuffix(" kalan")
}

/** Bir çizimin okuduğu her şey. Yazılar seçili dilde hazır gelir. */
class Scene(
    val now: Long,
    val today: Long,
    val location: String,
    val calendar: HijriCal,
    val state: PrayerNow,
    val target: Target,
    private val timesOf: (Long) -> LongArray?,
    val name: (Prayer) -> String,
    /** Dar sütunlar için kısa ad. */
    val short: (Prayer) -> String,
    val until: (Prayer) -> String,
    val word: (String) -> String,
    val monthShift: Int,
    val tiny: String,
    val clock: (Long) -> String
) {
    fun at(day: Long, prayer: Prayer): String = timesOf(day)?.let { prayer.at(it) }?.let(clock).orEmpty()
    fun has(day: Long): Boolean = timesOf(day) != null
    val ramadan: Boolean get() = calendar.isRamadan(today) || target.fasting
}

/** Görünümler. [key] ayarda saklanır, [label] tasarım ekranındaki adıdır; boyut, o görünümün önerilen önizlemesi. */
enum class Look(val key: String, val label: String, val widget: String, val width: Int, val height: Int) {
    COUNTDOWN("countdown", "lookCountdown", "ramadan", 320, 160),
    RING("ring", "lookRing", "ramadan", 160, 160),
    STRIP("strip", "lookStrip", "ramadan", 320, 76),
    DAYS("days", "lookDays", "ramadan", 320, 250),
    HIJRI("hijri", "lookHijri", "calendar", 160, 160),
    NEXT_DAY("nextDay", "lookNextDay", "calendar", 320, 76),
    MONTH("month", "lookMonth", "calendar", 320, 290),
    LEAF("leaf", "lookLeaf", "calendar", 160, 160),
    WEEK("week", "lookWeek", "calendar", 320, 76),
    LIST("list", "lookList", "calendar", 320, 170),
    TIMES("times", "lookTimes", "calendar", 320, 160),
    DUAL("dual", "lookDual", "calendar", 160, 160);

    companion object {
        fun of(widget: String): List<Look> = values().filter { it.widget == widget }

        /** Kullanıcı seçmediyse veya seçtiği görünüm bu kadar küçük kutuya okunur sığmıyorsa boyuta yakışanı verir. */
        fun pick(widget: String, key: String, width: Int, height: Int): Look {
            val wanted = values().firstOrNull { it.key == key && it.widget == widget }
            if (widget == "ramadan") return when (wanted) {
                DAYS -> if (width >= 170 && height >= 120) DAYS else pick(widget, "", width, height)
                COUNTDOWN -> if (height >= 92 && width >= 130) COUNTDOWN else pick(widget, "", width, height)
                RING -> if (height >= 92) RING else STRIP
                STRIP -> STRIP
                else -> when {
                    height < 92 -> STRIP
                    width < 230 && width < height * 1.6f -> RING
                    height >= 225 -> DAYS
                    else -> COUNTDOWN
                }
            }
            return when (wanted) {
                MONTH -> if (width >= 200 && height >= 190) MONTH else pick(widget, "", width, height)
                TIMES -> if ((height >= 92 && width >= 200) || (height >= 150 && width >= 130)) TIMES else HIJRI
                LIST -> if (height >= 92 && width >= 190) LIST else pick(widget, NEXT_DAY.key, width, height)
                NEXT_DAY -> if (width >= 150 || height >= 92) NEXT_DAY else HIJRI
                DUAL -> if (width >= 150 || height >= 92) DUAL else HIJRI
                WEEK -> if (width >= 200) WEEK else HIJRI
                LEAF -> if (height >= 92) LEAF else HIJRI
                null -> when {
                    height < 92 -> if (width >= 230) WEEK else HIJRI
                    width < 230 -> LEAF
                    height >= 225 -> MONTH
                    else -> TIMES
                }
                else -> wanted
            }
        }
    }
}

/** Her görünümün çizimi. Yazı boyutları kutunun oranından gelir, [Board.fit] taşmayı önler. */
class Looks(private val b: Board, private val s: Scene) {
    private val style = b.style
    private val fg = style.fg
    private val muted = style.muted
    private val accent = style.accentText
    private val left = b.pad
    private val top = b.pad
    private val right = b.w - b.pad
    private val bottom = b.h - b.pad
    private val inW = right - left
    private val inH = bottom - top
    private val cal = s.calendar

    fun draw(look: Look) = when (look) {
        Look.COUNTDOWN -> countdown()
        Look.RING -> ring()
        Look.STRIP -> strip()
        Look.DAYS -> days()
        Look.HIJRI -> hijri()
        Look.NEXT_DAY -> nextDay()
        Look.MONTH -> month()
        Look.LEAF -> leaf()
        Look.WEEK -> week()
        Look.LIST -> list()
        Look.TIMES -> times()
        Look.DUAL -> dual()
    }

    // ---- Ramazan --------------------------------------------------------------

    private fun countdown() {
        val t = s.target
        val wide = b.widthDp >= 190
        val small = inH * 0.12f
        val labelW = if (wide) inW * 0.58f else inW
        b.text(t.label, left, top + inH * 0.09f, b.fit(t.label, small, labelW, inH * 0.2f), muted)
        if (wide) {
            val date = cal.hijriText(s.today, false)
            b.text(date, right, top + inH * 0.09f, b.fit(date, small, inW * 0.38f, inH * 0.2f), muted, align = Align.RIGHT)
            b.zone(left + inW * 0.6f, 0f, b.w, top + inH * 0.24f, Tap.MONTH, date)
        }
        val sample = b.timerSample(t.toMs - s.now)
        b.timer(t.toMs, s.now, left, top + inH * 0.43f, b.fit(sample, inH * 0.34f, inW, inH * 0.44f, true), fg)
        val barH = (inH * 0.06f).coerceIn(b.dp(3f), b.dp(14f))
        b.bar(left, top + inH * 0.7f, right, barH, t.fraction)
        val from = "${t.fromName} ${s.clock(t.fromMs)}"
        val to = "${t.name} ${s.clock(t.toMs)}"
        val foot = b.fitAll(listOf(from, to), small, inW * 0.49f, inH * 0.2f)
        pair(t.fromName, s.clock(t.fromMs), left, bottom - inH * 0.06f, foot)
        pairRight(t.name, s.clock(t.toMs), right, bottom - inH * 0.06f, foot)
    }

    /** "İmsak 06:28": ad soluk, saat kalın. */
    private fun pair(name: String, value: String, x: Float, cy: Float, size: Float) {
        val used = b.text("$name ", x, cy, size * 0.96f, muted)
        b.text(value, x + used, cy, size * 0.96f, fg, true)
    }

    private fun pairRight(name: String, value: String, x: Float, cy: Float, size: Float) {
        val used = b.width("$name ", size * 0.96f) + b.width(value, size * 0.96f, true)
        pair(name, value, x - used, cy, size)
    }

    private fun ring() {
        val t = s.target
        val n = minOf(b.w, b.h)
        val stroke = n * 0.062f
        val radius = n / 2 - b.pad * 0.8f - stroke / 2
        val cx = b.w / 2
        val cy = b.h / 2
        b.ring(cx, cy, radius, stroke, t.fraction)
        val room = (radius - stroke / 2) * 2
        val sample = b.timerSample(t.toMs - s.now)
        b.timer(t.toMs, s.now, cx, cy, b.fit(sample, n * 0.165f, room * 0.88f, n * 0.24f, true), fg, Align.CENTER)
        b.text(t.name, cx, cy - n * 0.165f, b.fit(t.name, n * 0.088f, room * 0.68f, n * 0.14f), muted, align = Align.CENTER)
        val at = s.clock(t.toMs)
        b.text(at, cx, cy + n * 0.165f, b.fit(at, n * 0.088f, room * 0.62f, n * 0.14f), muted, align = Align.CENTER)
    }

    private fun strip() {
        val t = s.target
        val cy = b.h / 2
        val at = s.clock(t.toMs)
        val sample = b.timerSample(t.toMs - s.now)
        val e = minOf(b.h, b.w * 0.3f)
        if (b.widthDp < 150) {
            val labelSize = b.fit(t.name, b.h * 0.2f, inW, b.h * 0.34f)
            val timerSize = b.fit(sample, b.h * 0.3f, inW, b.h * 0.46f, true)
            val (up, down) = b.two(cy, labelSize, timerSize)
            b.text(t.name, b.w / 2, up, labelSize, muted, align = Align.CENTER)
            b.timer(t.toMs, s.now, b.w / 2, down, timerSize, fg, Align.CENTER)
            return
        }
        val inset = (e * 0.2f - left).coerceAtLeast(b.pad * 0.4f)
        var x = left + inset
        if (b.widthDp >= 210) {
            val icon = e * 0.37f
            b.icon(if (t.fasting && !s.calendar.isRamadan(s.today) || t.name == s.name(Prayer.FAJR)) Icon.MOON_STAR else Icon.SUNSET, x, cy - icon / 2, icon, accent)
            x += icon + e * 0.17f
        }
        val half = (right - x) * 0.47f
        val labelSize = b.fitAll(listOf(t.name, s.word("left")), e * 0.185f, half, b.h * 0.32f)
        val valueSize = b.fitAll(listOf(at, sample), e * 0.285f, half, b.h * 0.44f, true)
        val (up, down) = b.two(cy, labelSize, valueSize)
        b.text(t.name, x, up, labelSize, muted)
        b.text(at, x, down, valueSize, fg, true)
        val end = right - inset
        b.text(s.word("left"), end, up, labelSize, muted, align = Align.RIGHT)
        b.timer(t.toMs, s.now, end, down, valueSize, fg, Align.RIGHT)
    }

    /** Bugünden başlayan günlerin imsak ve iftarı; Ramazan dışında imsak ve akşam. */
    private fun days() {
        val headH = (inH * 0.12f).coerceIn(b.dp(16f), b.dp(44f))
        val rows = ((inH - headH) / b.dp(30f)).toInt().coerceIn(2, 7).let { n -> (0 until n).count { s.has(s.today + it) } }.coerceAtLeast(1)
        val rowH = (inH - headH) / rows
        val c1 = left + inW * 0.74f
        val inset = b.dp(8f)
        val evening = if (s.ramadan) s.word("iftar") else s.name(Prayer.MAGHRIB)
        val heads = listOf(s.name(Prayer.FAJR), evening)
        val headSize = b.fitAll(heads, headH * 0.55f, inW * 0.23f, headH)
        b.text(s.location, left + inset, top + headH * 0.42f, b.fit(s.location, headH * 0.58f, inW * 0.45f, headH, true), fg, true)
        b.text(heads[0], c1, top + headH * 0.42f, headSize, muted, align = Align.RIGHT)
        b.text(heads[1], right - inset, top + headH * 0.42f, headSize, muted, align = Align.RIGHT)
        val want = minOf(rowH * 0.44f, inW * 0.056f)
        val timeSize = b.fit("00:00", want, inW * 0.22f, rowH, true)
        val names = (0 until rows).map { if (it == 0) s.word("today") else cal.weekdayShort(Days.weekday(s.today + it)) }
        val dates = (0 until rows).map { cal.hijriText(s.today + it, false) }
        val nameSize = b.fitAll(names, want, inW * 0.2f, rowH, true)
        val nameW = names.maxOf { b.width(it, nameSize, true) }
        val dateSize = b.fitAll(dates, want * 0.82f, c1 - b.width("00:00", timeSize, true) - left - inset - nameW - b.dp(15f), rowH)
        for (i in 0 until rows) {
            val day = s.today + i
            val cy = top + headH + rowH * (i + 0.5f)
            if (i == 0) b.box(left - b.dp(2f), cy - rowH * 0.47f, right + b.dp(2f), cy + rowH * 0.47f, minOf(b.dp(12f), rowH * 0.4f), b.tint)
            b.text(names[i], left + inset, cy, nameSize, fg, i == 0)
            b.text(dates[i], left + inset + nameW + b.dp(7f), cy, dateSize, muted)
            b.text(s.at(day, Prayer.FAJR), c1, cy, timeSize, fg, i == 0, Align.RIGHT)
            b.text(s.at(day, Prayer.MAGHRIB), right - inset, cy, timeSize, if (i == 0) accent else fg, i == 0, Align.RIGHT)
        }
    }

    // ---- Takvim ---------------------------------------------------------------

    private fun hijri() {
        val h = cal.of(s.today) ?: return
        val day = "${h.day}"
        val month = "${h.monthName} ${h.year}"
        if (b.w > b.h * 1.55f) {
            // Yatay kutuda sayı solda, adlar sağda.
            val dayW = inW * 0.3f
            val size = b.fit("30", b.h * 0.62f, dayW, inH * 1.1f, true)
            val used = b.width(day, size, true)
            val x = left + b.pad * 0.3f
            b.text(day, x, b.h / 2, size, accent, true)
            val tx = x + used + b.pad
            val room = right - tx
            val date = b.choose(cal.dates(s.today), room)
            val monthSize = b.fit(month, inH * 0.28f, room, inH * 0.5f, true)
            val dateSize = b.fit(date, inH * 0.22f, room, inH * 0.44f)
            val (up, down) = b.two(b.h / 2, monthSize, dateSize)
            b.text(month, tx, up, monthSize, fg, true)
            b.text(date, tx, down, dateSize, muted)
            b.zone(0f, 0f, b.w, b.h * 0.56f, Tap.MONTH, "$day $month")
            b.zone(tx - b.pad / 2, b.h * 0.56f, b.w, b.h, Tap.PHONE_CALENDAR, date)
            return
        }
        val cx = b.w / 2
        val date = b.choose(cal.dates(s.today), inW)
        b.text(day, cx, top + inH * 0.31f, b.fit("30", inH * 0.46f, inW * 0.8f, inH * 0.62f, true), accent, true, Align.CENTER)
        b.text(month, cx, top + inH * 0.7f, b.fit(month, inH * 0.135f, inW, inH * 0.2f, true), fg, true, Align.CENTER)
        b.text(date, cx, top + inH * 0.9f, b.fit(date, inH * 0.105f, inW, inH * 0.18f), muted, align = Align.CENTER)
        b.zone(0f, 0f, b.w, top + inH * 0.8f, Tap.MONTH, "$day $month")
        b.zone(0f, top + inH * 0.8f, b.w, b.h, Tap.PHONE_CALENDAR, date)
    }

    private fun nextDay() {
        val e = cal.next(s.today) ?: return hijri()
        val left99 = e.day - s.today
        val count = if (left99 > 0) "$left99" else ""
        val unit = s.word(if (left99 == 1L) "day1" else "days")
        if (b.w < b.h * 1.7f) {
            val date = b.choose(cal.holyDates(e), inW)
            val cx = b.w / 2
            val icon = inH * 0.24f
            b.icon(Icon.MOON_STAR, cx - icon / 2, top, icon, accent)
            b.text(e.name, cx, top + inH * 0.42f, b.fit(e.name, inH * 0.14f, inW, inH * 0.2f, true), fg, true, Align.CENTER)
            b.text(date, cx, top + inH * 0.59f, b.fit(date, inH * 0.095f, inW, inH * 0.15f), muted, align = Align.CENTER)
            val text = if (count.isEmpty()) s.word("today") else "$count $unit"
            b.text(text, cx, top + inH * 0.85f, b.fit(text, inH * 0.18f, inW, inH * 0.28f, true), accent, true, Align.CENTER)
            return
        }
        val k = minOf(b.h, b.w * 0.26f)
        val cy = b.h / 2
        val icon = k * 0.37f
        val inset = (k * 0.2f - left).coerceAtLeast(b.pad * 0.3f)
        var x = left + inset
        if (b.widthDp >= 190) {
            b.icon(Icon.MOON_STAR, x, cy - icon / 2, icon, accent)
            x += icon + k * 0.17f
        }
        val end = right - inset
        val countW = inW * 0.17f
        if (count.isEmpty()) {
            b.text(s.word("today"), end, cy, b.fit(s.word("today"), k * 0.22f, countW * 1.3f, b.h * 0.4f, true), accent, true, Align.RIGHT)
        } else {
            val mid = end - countW / 2
            val countSize = b.fit(count, k * 0.34f, countW, b.h * 0.5f, true)
            val unitSize = b.fit(unit, k * 0.17f, countW, b.h * 0.3f)
            val (up, down) = b.two(cy, countSize, unitSize)
            b.text(count, mid, up, countSize, accent, true, Align.CENTER)
            b.text(unit, mid, down, unitSize, muted, align = Align.CENTER)
        }
        val room = end - countW - k * 0.12f - x
        val date = b.choose(cal.holyDates(e), room)
        val nameSize = b.fit(e.name, k * 0.245f, room, b.h * 0.42f, true)
        val dateSize = b.fit(date, k * 0.185f, room, b.h * 0.34f)
        val (up, down) = b.two(cy, nameSize, dateSize)
        b.text(e.name, x, up, nameSize, fg, true)
        b.text(date, x, down, dateSize, muted)
    }

    private fun month() {
        val first = Days.firstOfMonth(s.today, s.monthShift)
        val next = Days.firstOfMonth(first, 1)
        val length = (next - first).toInt()
        val blanks = Days.weekday(first)
        val rows = (blanks + length + 6) / 7
        val title = "${cal.monthName(first)} ${Days.year(first)}"
        val range = cal.hijriRange(first, next - 1)
        // Dar widget'ta hicri aylar başlığın altına iner.
        val stacked = b.choose(listOf(range, ""), inW * 0.42f).isEmpty()
        val headH = inH * if (stacked) 0.17f else 0.12f
        val weekH = inH * 0.085f
        val cellH = (inH - headH - weekH) / rows
        val cellW = inW / 7
        val cy = top + headH * 0.42f

        val arrow = minOf(headH * if (stacked) 0.5f else 0.72f, b.dp(28f))
        b.icon(Icon.LEFT, left, cy - arrow / 2, arrow, muted)
        b.icon(Icon.RIGHT, right - arrow, cy - arrow / 2, arrow, muted)
        val room = inW - 2 * arrow - b.dp(12f)
        val gap = b.dp(8f)
        val titleSize = b.fit(title, headH * if (stacked) 0.42f else 0.58f, if (stacked) room else room * 0.46f, headH * if (stacked) 0.55f else 1f, true)
        val rangeSize = b.fit(range, headH * if (stacked) 0.3f else 0.44f, if (stacked) room else room * 0.52f, headH * if (stacked) 0.45f else 1f)
        val tw = b.width(title, titleSize, true)
        // Başlığın ve hicri ayların ayrı dokunma alanları: yan yana veya alt alta.
        val split: Float
        if (stacked) {
            val (up, down) = b.two(cy, titleSize, rangeSize)
            b.text(title, b.w / 2, up, titleSize, fg, true, Align.CENTER)
            b.text(range, b.w / 2, down, rangeSize, muted, align = Align.CENTER)
            split = (up + down) / 2
        } else {
            val start = b.w / 2 - (tw + gap + b.width(range, rangeSize)) / 2
            b.text(title, start, cy, titleSize, fg, true)
            b.text(range, start + tw + gap, cy, rangeSize, muted)
            split = start + tw + gap / 2
        }

        val weekdays = (0..6).map { cal.weekdayShort(it) }
        val weekSize = b.fitAll(weekdays, weekH * 0.68f, cellW * 0.94f, weekH)
        for (i in 0..6) b.text(weekdays[i], left + cellW * (i + 0.5f), top + headH + weekH * 0.45f, weekSize, muted, align = Align.CENTER)

        // Hücre çok alçaksa yalnızca miladi gün okunur boyutta kalır.
        val both = cellH >= b.dp(23f)
        val daySize = b.fit("30", if (both) minOf(cellH * 0.42f, cellW * 0.42f) else cellH * 0.6f, cellW * 0.8f, if (both) cellH * 0.52f else cellH)
        val hijriSize = b.fit("30", minOf(cellH * 0.28f, cellW * 0.3f), cellW * 0.8f, cellH * 0.38f)
        for (i in 0 until length) {
            val day = first + i
            val cx = left + cellW * ((blanks + i) % 7 + 0.5f)
            val y = top + headH + weekH + cellH * ((blanks + i) / 7)
            val hijri = cal.of(day)
            val isToday = day == s.today
            val marked = cal.on(day).isNotEmpty()
            val newMonth = hijri?.day == 1
            val halfW = minOf(cellW * 0.47f, cellH * 0.75f)
            val radius = minOf(cellH, cellW) * 0.24f
            if (isToday || marked) b.box(cx - halfW, y + cellH * 0.03f, cx + halfW, y + cellH * 0.97f, radius, if (isToday) accent else b.tint)
            val ink = if (isToday) style.onAccent else fg
            b.text("${i + 1}", cx, if (both) y + cellH * 0.34f else y + cellH / 2, daySize, ink, isToday || marked, Align.CENTER)
            if (both && hijri != null) {
                val name = hijri.monthName
                val text = if (newMonth) b.choose(listOf(name, name.take(6) + ".", name.take(3) + "."), cellW, true) else "${hijri.day}"
                val size = if (newMonth) b.fit(text, hijriSize * 0.95f, cellW * 0.98f, cellH * 0.38f) else hijriSize
                val color = if (isToday) style.onAccent else if (newMonth || marked) accent else muted
                b.text(text, cx, y + cellH * 0.75f, size, color, newMonth, Align.CENTER)
            }
        }
        val bar = top + headH
        b.zone(0f, bar, b.w, b.h, Tap.MONTH, "${cal.hijriText(s.today)}, ${cal.fullDate(s.today)}")
        val from = left + arrow * 1.4f
        val to = right - arrow * 1.4f
        b.zone(from, 0f, if (stacked) to else split, if (stacked) split else bar, Tap.PHONE_CALENDAR, title)
        b.zone(if (stacked) from else split, if (stacked) split else 0f, to, bar, Tap.MONTH, range)
        b.zone(0f, 0f, left + arrow * 1.4f, bar, Tap.PREVIOUS, s.word("prevMonth"))
        b.zone(right - arrow * 1.4f, 0f, b.w, bar, Tap.NEXT, s.word("nextMonth"))
    }

    private fun leaf() {
        val bandH = b.h * 0.2f
        val footH = b.h * 0.21f
        val title = "${cal.monthName(s.today)} ${Days.year(s.today)}"
        val day = "${Days.dayOfMonth(s.today)}"
        val weekday = cal.weekday(s.today)
        val hijri = cal.hijriText(s.today)
        val cx = b.w / 2
        b.panel(0f, 0f, b.w, bandH, accent)
        b.text(title, cx, bandH * 0.53f, b.fit(title, b.h * 0.088f, inW, bandH * 0.8f, true), style.onAccent, true, Align.CENTER)
        val bodyH = b.h - bandH - footH
        b.text(day, cx, bandH + bodyH * 0.4f, b.fit("30", bodyH * 0.62f, inW * 0.8f, bodyH * 0.8f, true), fg, true, Align.CENTER)
        b.text(weekday, cx, bandH + bodyH * 0.84f, b.fit(weekday, b.h * 0.088f, inW, bodyH * 0.26f), muted, align = Align.CENTER)
        b.rule(0f, b.h - footH, b.w, b.h - footH + b.dp(1f))
        b.text(hijri, cx, b.h - footH * 0.52f, b.fit(hijri, b.h * 0.095f, inW, footH * 0.8f, true), accent, true, Align.CENTER)
        b.zone(0f, 0f, b.w, b.h - footH, Tap.PHONE_CALENDAR, cal.fullDate(s.today))
        b.zone(0f, b.h - footH, b.w, b.h, Tap.MONTH, hijri)
    }

    private fun week() {
        val monday = s.today - Days.weekday(s.today)
        val cellW = inW / 7
        val blockH = minOf(b.h - b.pad, cellW * 1.75f)
        val y0 = (b.h - blockH) / 2
        val names = (0..6).map { cal.weekdayShort(it) }
        val nameSize = b.fitAll(names, blockH * 0.19f, cellW * 0.94f, blockH * 0.28f)
        val daySize = b.fit("30", blockH * 0.33f, cellW * 0.8f, blockH * 0.42f, true)
        val hijriSize = b.fit("30", blockH * 0.21f, cellW * 0.8f, blockH * 0.3f, true)
        for (i in 0..6) {
            val day = monday + i
            val cx = left + cellW * (i + 0.5f)
            val isToday = day == s.today
            if (isToday) b.box(cx - cellW * 0.48f, y0, cx + cellW * 0.48f, y0 + blockH, minOf(cellW, blockH) * 0.28f, b.tint)
            b.text(names[i], cx, y0 + blockH * 0.17f, nameSize, muted, align = Align.CENTER)
            b.text("${Days.dayOfMonth(day)}", cx, y0 + blockH * 0.48f, daySize, fg, isToday, Align.CENTER)
            b.text("${cal.of(day)?.day ?: ""}", cx, y0 + blockH * 0.81f, hijriSize, accent, true, Align.CENTER)
        }
        b.zone(0f, 0f, b.w, y0 + blockH * 0.64f, Tap.PHONE_CALENDAR, cal.fullDate(s.today))
        b.zone(0f, y0 + blockH * 0.64f, b.w, b.h, Tap.MONTH, cal.hijriText(s.today))
    }

    private fun list() {
        val want = (inH / b.dp(44f)).toInt().coerceIn(1, 6)
        val items = cal.upcoming(s.today, want)
        if (items.isEmpty()) return hijri()
        val rowH = inH / items.size
        val k = minOf(rowH, inW * 0.2f)
        val counts = items.map { if (it.day > s.today) "${it.day - s.today}" else "" }
        val units = items.map { if (it.day > s.today) s.word(if (it.day - s.today == 1L) "day1" else "days") else s.word("today") }
        val countSize = b.fitAll(counts.filter { it.isNotEmpty() }, k * 0.4f, inW * 0.16f, rowH * 0.7f, true)
        val unitSize = b.fitAll(units, k * 0.26f, inW * 0.16f, rowH * 0.5f)
        val countW = counts.maxOf { b.width(it, countSize, true) } + units.maxOf { b.width(" $it", unitSize) }
        val room = inW - countW - b.dp(10f)
        val names = items.map { it.name }
        // Hepsi aynı uzunlukta yazılsın: birine uzun hâli sığmıyorsa hepsi kısalır.
        val dates = (0..2).map { i -> items.map { cal.holyDates(it)[i] } }
            .let { all -> all.firstOrNull { list -> list.all { b.choose(listOf(it, ""), room).isNotEmpty() } } ?: all.last() }
        val nameSize = b.fitAll(names, k * 0.33f, room, rowH * 0.5f, true)
        val dateSize = b.fitAll(dates, k * 0.265f, room, rowH * 0.42f)
        items.forEachIndexed { i, _ ->
            val y = top + rowH * i
            val cy = y + rowH / 2
            if (i > 0) b.rule(left, y, right, y + b.dp(1f))
            val (up, down) = b.two(cy, nameSize, dateSize)
            b.text(names[i], left, up, nameSize, fg, true)
            b.text(dates[i], left, down, dateSize, muted)
            val used = b.text(units[i], right, cy, unitSize, if (counts[i].isEmpty()) accent else muted, counts[i].isEmpty(), Align.RIGHT)
            b.text(counts[i], right - used - b.width(" ", unitSize), cy, countSize, accent, true, Align.RIGHT)
        }
    }

    private fun times() {
        val h = cal.of(s.today) ?: return
        val stacked = b.w < b.h * 1.35f
        val panelW = if (stacked) b.w else b.w * 0.34f
        val panelH = if (stacked) b.h * 0.38f else b.h
        b.panel(0f, 0f, panelW, panelH, WidgetStyle.alpha(style.accent, style.accentOpacity * 10 / 100))
        val day = "${h.day}"
        val month = "${h.monthName} ${h.year}"
        val room = panelW - b.pad
        val date = b.choose(cal.dates(s.today).drop(1), room)
        val cx = panelW / 2
        b.text(day, cx, panelH * 0.3f, b.fit("30", panelH * 0.34f, room * 0.8f, panelH * 0.44f, true), accent, true, Align.CENTER)
        b.text(month, cx, panelH * 0.6f, b.fit(month, panelH * 0.12f, room, panelH * 0.2f, true), fg, true, Align.CENTER)
        b.text(date, cx, panelH * 0.8f, b.fit(date, panelH * 0.1f, room, panelH * 0.17f), muted, align = Align.CENTER)
        val gap = b.pad * 0.5f
        if (stacked) grid(gap, panelH + gap, b.w - gap, b.h - gap, 3)
        else grid(panelW + gap, gap, b.w - gap, b.h - gap, if (b.widthDp < 200) 2 else 3)
        b.zone(0f, 0f, panelW, panelH * 0.7f, Tap.MONTH, "$day $month")
        b.zone(0f, panelH * 0.7f, panelW, panelH, Tap.PHONE_CALENDAR, date)
    }

    /** Altı vakit; sıradaki vurgulu. */
    private fun grid(l: Float, t: Float, r: Float, btm: Float, columns: Int) {
        val list = Prayer.values().filter { it != Prayer.DUHA }
        val rows = list.size / columns
        val cw = (r - l) / columns
        val ch = (btm - t) / rows
        val next = if (s.state.next == Prayer.DUHA) Prayer.DHUHR else s.state.next
        // Altı vakit yan yanayken sütun dardır; yazı sütunu doldursun.
        val k = minOf(ch, cw * if (columns > 3) 1f else 0.82f)
        val nameSize = b.fitAll(list.map { s.short(it) }, k * 0.2f, cw * 0.96f, ch * 0.38f)
        val timeSize = b.fit("00:00", k * 0.29f, cw * 0.9f, ch * 0.5f, true)
        list.forEachIndexed { i, prayer ->
            val cx = l + cw * (i % columns + 0.5f)
            val cy = t + ch * (i / columns + 0.5f)
            val on = prayer == next
            if (on) b.box(cx - cw * 0.47f, cy - k * 0.42f, cx + cw * 0.47f, cy + k * 0.42f, k * 0.17f, b.tint)
            val (up, down) = b.two(cy, nameSize, timeSize)
            b.text(s.short(prayer), cx, up, nameSize, muted, align = Align.CENTER)
            b.text(s.at(s.today, prayer), cx, down, timeSize, if (on) accent else fg, true, Align.CENTER)
        }
    }

    private fun dual() {
        val h = cal.of(s.today) ?: return
        val wide = b.w > b.h * 1.5f
        fun half(x: Float, y: Float, hw: Float, hh: Float, number: String, name: String, year: String, color: Int) {
            val k = minOf(hh, hw * 0.5f)
            val numberSize = b.fit("30", k * 0.62f, hw * 0.42f, hh * 0.95f, true)
            val textRoom = hw - b.width("30", numberSize, true) - k * 0.14f
            val textSize = b.fitAll(listOf(name, year), k * 0.24f, textRoom, hh * 0.42f)
            val used = b.width("30", numberSize, true)
            val total = used + k * 0.14f + maxOf(b.width(name, textSize), b.width(year, textSize))
            val start = x + (hw - total) / 2
            val cy = y + hh / 2
            b.text(number, start + used, cy, numberSize, color, true, Align.RIGHT)
            b.text(name, start + used + k * 0.14f, cy - textSize * 0.62f, textSize, fg)
            b.text(year, start + used + k * 0.14f, cy + textSize * 0.62f, textSize, muted)
        }
        val hijri = cal.hijriText(s.today)
        val date = cal.fullDate(s.today)
        val day = "${Days.dayOfMonth(s.today)}"
        val year = "${Days.year(s.today)}"
        if (wide) {
            half(left, 0f, inW / 2 - b.pad / 2, b.h, "${h.day}", h.monthName, "${h.year}", accent)
            b.rule(b.w / 2, top, b.w / 2 + b.dp(1f), bottom)
            half(b.w / 2 + b.pad / 2, 0f, inW / 2 - b.pad / 2, b.h, day, cal.monthName(s.today), year, fg)
            b.zone(0f, 0f, b.w / 2, b.h, Tap.MONTH, hijri)
            b.zone(b.w / 2, 0f, b.w, b.h, Tap.PHONE_CALENDAR, date)
        } else {
            half(left, 0f, inW, b.h / 2, "${h.day}", h.monthName, "${h.year}", accent)
            b.rule(left, b.h / 2, right, b.h / 2 + b.dp(1f))
            half(left, b.h / 2, inW, b.h / 2, day, cal.monthName(s.today), year, fg)
            b.zone(0f, 0f, b.w, b.h / 2, Tap.MONTH, hijri)
            b.zone(0f, b.h / 2, b.w, b.h, Tap.PHONE_CALENDAR, date)
        }
    }

    // ---- Saat ve takvim ---------------------------------------------------------

    /** Widget büyüdükçe bilgi de artar: saat, tarihler, kalan süre, günün vakitleri. */
    fun clock() = when {
        b.widthDp < 110 -> clockTiny()
        b.heightDp < 92 -> if (b.widthDp < 230) clockPair() else clockStrip()
        b.widthDp < 230 && b.widthDp < b.heightDp * 1.7f -> clockSquare()
        b.heightDp < 92 + 55 && b.widthDp < 230 -> clockPair()
        b.heightDp >= 205 -> clockFull(true)
        else -> clockFull(false)
    }

    private val hijriShort get() = cal.hijriText(s.today, false)
    private val hijriFull get() = cal.hijriText(s.today)
    private val remaining get() = b.timerSample(s.target.toMs - s.now)

    private class Line(val text: String, val share: Float, val want: Float, val color: Int, val bold: Boolean, val tap: Tap, val live: Long? = null)

    /** En küçük boyut: kullanıcının seçtiği iki ya da üç satır. */
    private fun clockTiny() {
        val clock = Line(Board.CLOCK, 0.46f, 0.3f, fg, true, Tap.CLOCK, 0L)
        val hijri = Line(hijriShort, 0.28f, 0.18f, accent, true, Tap.MONTH)
        val date = Line(cal.dateShort(s.today), 0.26f, 0.17f, muted, false, Tap.PHONE_CALENDAR)
        val lines = when (s.tiny) {
            "dates" -> listOf(Line(hijri.text, 0.5f, 0.21f, accent, true, Tap.MONTH), Line(date.text, 0.5f, 0.19f, muted, false, Tap.PHONE_CALENDAR))
            "all" -> listOf(Line(clock.text, 0.42f, 0.27f, fg, true, Tap.CLOCK, 0L), Line(hijri.text, 0.3f, 0.17f, accent, true, Tap.MONTH), Line(date.text, 0.28f, 0.16f, muted, false, Tap.PHONE_CALENDAR))
            "left" -> listOf(clock, Line(s.target.short, 0.25f, 0.165f, muted, false, Tap.TIMES), Line(remaining, 0.29f, 0.175f, accent, true, Tap.TIMES, s.target.toMs))
            else -> listOf(Line(clock.text, 0.58f, 0.32f, fg, true, Tap.CLOCK, 0L), Line(hijri.text, 0.42f, 0.19f, accent, true, Tap.MONTH))
        }
        val k = minOf(b.h, b.w * 1.25f)
        val blockH = k * 0.86f
        var y = (b.h - blockH) / 2
        lines.forEachIndexed { i, line ->
            val lineH = blockH * line.share
            val cy = y + lineH / 2
            val size = b.fit(line.text, k * line.want, b.w - b.dp(8f), lineH, line.bold)
            when {
                line.live == null -> b.text(line.text, b.w / 2, cy, size, line.color, line.bold, Align.CENTER)
                line.live == 0L -> b.clock(b.w / 2, cy, size, line.color, Align.CENTER)
                else -> b.timer(line.live, s.now, b.w / 2, cy, size, line.color, Align.CENTER)
            }
            b.zone(0f, if (i == 0) 0f else y, b.w, if (i == lines.lastIndex) b.h else y + lineH, line.tap, if (line.live == 0L) s.word("clock") else line.text)
            y += lineH
        }
    }

    /** İki hücre: solda saat, sağda iki tarih. */
    private fun clockPair() {
        val cy = b.h / 2
        val k = minOf(b.h, b.w * 0.5f)
        val size = b.fit(Board.CLOCK, k * 0.38f, inW * if (b.widthDp < 150) 0.46f else 0.53f, inH, true)
        b.clock(left + b.dp(2f), cy, size, fg)
        val x = left + b.dp(2f) + b.width(Board.CLOCK, size, true) + k * 0.12f
        val room = right - x
        val date = b.choose(cal.dates(s.today).drop(1), room)
        val hijriSize = b.fit(hijriShort, k * 0.19f, room, inH * 0.48f, true)
        val dateSize = b.fit(date, k * 0.17f, room, inH * 0.46f)
        val (up, down) = b.two(cy, hijriSize, dateSize)
        b.text(hijriShort, right, up, hijriSize, accent, true, Align.RIGHT)
        b.text(date, right, down, dateSize, muted, align = Align.RIGHT)
        b.zone(0f, 0f, x - k * 0.06f, b.h, Tap.CLOCK, s.word("clock"))
        b.zone(x - k * 0.06f, 0f, b.w, cy, Tap.MONTH, hijriFull)
        b.zone(x - k * 0.06f, cy, b.w, b.h, Tap.PHONE_CALENDAR, cal.fullDate(s.today))
    }

    private fun clockStrip() {
        val cy = b.h / 2
        val k = minOf(b.h, b.w * 0.24f)
        val size = b.fit(Board.CLOCK, k * 0.45f, inW * 0.3f, inH, true)
        val x0 = left + b.pad * 0.3f
        b.clock(x0, cy, size, fg)
        val line = x0 + b.width(Board.CLOCK, size, true) + k * 0.16f
        b.rule(line, cy - k * 0.26f, line + b.dp(1f), cy + k * 0.26f)
        val x = line + k * 0.17f
        val end = right - b.pad * 0.3f
        val timeW = inW * 0.215f
        val room = end - timeW - k * 0.12f - x
        val date = b.choose(cal.dates(s.today), room)
        val hijriText = b.choose(listOf(hijriFull, hijriShort), room, true)
        val strong = b.fit(hijriText, k * 0.205f, room, b.h * 0.42f, true)
        val soft = b.fit(date, k * 0.175f, room, b.h * 0.38f)
        val (up, down) = b.two(cy, strong, soft)
        b.text(hijriText, x, up, strong, accent, true)
        b.text(date, x, down, soft, muted)
        b.text(s.target.short, end, up, b.fit(s.target.short, k * 0.175f, timeW, b.h * 0.38f), muted, align = Align.RIGHT)
        b.timer(s.target.toMs, s.now, end, down, b.fit(remaining, k * 0.215f, timeW, b.h * 0.42f, true), fg, Align.RIGHT)
        b.zone(0f, 0f, line, b.h, Tap.CLOCK, s.word("clock"))
        b.zone(line, 0f, end - timeW - k * 0.06f, cy, Tap.MONTH, hijriFull)
        b.zone(line, cy, end - timeW - k * 0.06f, b.h, Tap.PHONE_CALENDAR, date)
        b.zone(end - timeW - k * 0.06f, 0f, b.w, b.h, Tap.TIMES, s.target.label)
    }

    private fun clockSquare() {
        val cx = b.w / 2
        val k = minOf(inH, inW * 1.15f)
        val y0 = top + (inH - k) / 2
        val date = b.choose(cal.dates(s.today), inW)
        b.clock(cx, y0 + k * 0.18f, b.fit(Board.CLOCK, k * 0.335f, inW, k * 0.42f, true), fg, Align.CENTER)
        b.text(hijriFull, cx, y0 + k * 0.49f, b.fit(hijriFull, k * 0.118f, inW, k * 0.18f, true), accent, true, Align.CENTER)
        b.text(date, cx, y0 + k * 0.64f, b.fit(date, k * 0.1f, inW, k * 0.15f), muted, align = Align.CENTER)
        val t = y0 + k * 0.78f
        b.box(left, t, right, y0 + k, k * 0.085f, b.tint)
        val label = "${s.target.short} "
        val size = b.fit(label + remaining, k * 0.108f, inW * 0.9f, k * 0.2f, true)
        val total = b.width(label, size) + b.width(remaining, size, true)
        val used = b.text(label, cx - total / 2, t + k * 0.11f, size, fg)
        b.timer(s.target.toMs, s.now, cx - total / 2 + used, t + k * 0.11f, size, fg)
        b.zone(0f, 0f, b.w, y0 + k * 0.38f, Tap.CLOCK, s.word("clock"))
        b.zone(0f, y0 + k * 0.38f, b.w, y0 + k * 0.565f, Tap.MONTH, hijriFull)
        b.zone(0f, y0 + k * 0.565f, b.w, y0 + k * 0.745f, Tap.PHONE_CALENDAR, date)
        b.zone(0f, y0 + k * 0.745f, b.w, b.h, Tap.TIMES, s.target.label)
    }

    /** Geniş boyut; [withTimes] ise altta günün altı vakti de vardır. */
    private fun clockFull(withTimes: Boolean) {
        val t = s.target
        val area = if (withTimes) inH * 0.68f else inH
        val k = minOf(area, inW * 0.5f)
        val half = inW * 0.5f
        val date = b.choose(cal.dates(s.today), inW * 0.8f)
        val size = b.fit(Board.CLOCK, k * 0.42f, half, area * 0.5f, true)
        b.clock(left, top + area * 0.18f, size, fg)
        val x = left + b.width(Board.CLOCK, size, true) + b.dp(10f)
        val room = right - x
        // Dar kutuda uzun cümle okunmayacak kadar küçülecekse hiç yazılmaz.
        val next = b.choose(listOf(cal.next(s.today)?.leftText(s.today).orEmpty(), ""), room)
        b.text(hijriFull, right, top + area * 0.1f, b.fit(hijriFull, k * 0.145f, room, area * 0.2f, true), accent, true, Align.RIGHT)
        b.text(next, right, top + area * 0.27f, b.fit(next, k * 0.105f, room, area * 0.16f), muted, align = Align.RIGHT)
        b.text(date, left, top + area * 0.48f, b.fit(date, k * 0.12f, inW * 0.8f, area * 0.18f), muted)
        val label = "${t.name} ${s.clock(t.toMs)}"
        val rowY = top + area * 0.77f
        pair(t.name, s.clock(t.toMs), left, rowY, b.fit(label, k * 0.125f, inW * 0.6f, area * 0.18f, true))
        b.timer(t.toMs, s.now, right, rowY, b.fit(remaining, k * 0.145f, inW * 0.38f, area * 0.2f, true), fg, Align.RIGHT)
        val barH = (k * 0.05f).coerceIn(b.dp(3f), b.dp(10f))
        b.bar(left, top + area - barH, right, barH, t.fraction)
        b.zone(0f, 0f, x - b.dp(5f), top + area * 0.38f, Tap.CLOCK, s.word("clock"))
        b.zone(x - b.dp(5f), 0f, b.w, top + area * 0.38f, Tap.MONTH, "$hijriFull, $next")
        b.zone(0f, top + area * 0.38f, b.w, top + area * 0.62f, Tap.PHONE_CALENDAR, date)
        b.zone(0f, top + area * 0.62f, b.w, b.h, Tap.TIMES, t.label)
        if (withTimes) grid(left - b.pad * 0.3f, top + inH * 0.72f, right + b.pad * 0.3f, bottom + b.pad * 0.3f, 6)
    }
}
