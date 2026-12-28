package app.namazvezikir.android.watch.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import app.namazvezikir.android.watch.WatchData
import app.namazvezikir.android.watch.Words
import app.namazvezikir.android.watch.clock
import app.namazvezikir.android.widget.Days
import app.namazvezikir.android.widget.HijriCal
import kotlin.math.abs

/** Gösterilen ay: ilk günü, uzunluğu, üstteki ve alttaki başlık. */
private class Month(val first: Long, val length: Int, val title: String, val other: String)

/** [shift] ay ötesi. Büyük rakam hicriyse ay hicri aydır, değilse miladi. Tablo bitince null. */
private fun month(data: WatchData, cal: HijriCal, today: Long, shift: Int): Month? {
    if (!data.hijriBig) {
        val first = Days.firstOfMonth(today, shift)
        val length = (Days.firstOfMonth(first, 1) - first).toInt()
        val range = cal.hijriRange(first, first + length - 1)
        if (range.isEmpty()) return null
        return Month(first, length, "${cal.monthName(first)} ${Days.year(first)}", range)
    }
    var first = today - (cal.of(today)?.day ?: return null) + 1
    repeat(abs(shift)) { first = if (shift > 0) first + (cal.of(first)?.length ?: return null) else first - (cal.of(first - 1)?.length ?: return null) }
    val h = cal.of(first) ?: return null
    val last = first + h.length - 1
    val a = cal.monthName(first)
    val b = cal.monthName(last)
    return Month(first, h.length, "${h.monthName} ${h.year}", if (a == b) "$a ${Days.year(first)}" else "$a – $b")
}

@Composable
fun CalendarScreen(openDay: (Long) -> Unit) {
    val data = LocalWatch.current
    val cal = data.calendar ?: return Screen { Label(word("noDataHow"), 192, 192, 25, Soft, FontWeight.Normal, 340) }
    val today = Days.of(rememberNow())
    var shift by rememberSaveable { mutableIntStateOf(0) }
    val shown = month(data, cal, today, shift) ?: return Screen { Label(word("stale"), 192, 192, 25, Soft, FontWeight.Normal, 340) }
    fun turn(by: Int) {
        if (month(data, cal, today, shift + by) != null) shift += by
    }

    val before = word("prev")
    val after = word("next")
    Screen(Modifier.wheel(90f) { turn(it) }.verticalSwipe(up = { turn(1) }, down = { turn(-1) })) {
        // Bugünün ayında ay adı yerine günün tarihi yazar: büyük rakamlarınki üstte, küçüklerinki altta. Uzun hicri ay adı yılsız sığar.
        val hijri = cal.hijriText(today).let { if (it.length > 18) cal.hijriText(today, false) else it }
        val miladi = "${cal.date(today)} ${Days.year(today)}"
        val now = shift == 0
        Label(if (!now) shown.title else if (data.hijriBig) hijri else miladi, 192, 46, 29, if (now) Accent else White, FontWeight.Bold, 210)
        // Başka aydayken ay adı ve en alttaki yazı bugüne döndürür.
        val back = word("today")
        if (!now) {
            At(100, 8, 184, 50, Modifier.clickable { shift = 0 }.semantics { contentDescription = back })
            At(122, 314, 140, 70, Modifier.clickable { shift = 0 }.clearAndSetSemantics {})
            Label(back, 192, 369, 21, Accent, FontWeight.SemiBold, 120)
        }
        // Başlığın iki yanı ay değiştirir; ekran okuyucu ve titreyen parmak için dokunma yeri büyüktür.
        At(24, 58, 76, 44, Modifier.clickable { turn(-1) }.semantics { contentDescription = before })
        At(284, 58, 76, 44, Modifier.clickable { turn(1) }.semantics { contentDescription = after })
        for (i in 0..6) Label(Words.get(data.lang, "week").substring(2 * i, 2 * i + 2), 60 + i * 44, 74, 18, Soft, FontWeight.Medium, 42)
        val offset = Days.weekday(shown.first)
        val rows = (offset + shown.length + 6) / 7
        val step = if (rows > 5) 38 else 45
        val top = if (rows > 5) 80 else 82
        for (i in 0 until shown.length) {
            val day = shown.first + i
            val cell = offset + i
            val x = 60 + cell % 7 * 44
            val y = top + cell / 7 * step
            val holy = cal.on(day).isNotEmpty()
            val fill = if (day == today) Accent else if (holy) HolyBack else Color.Transparent
            val ink = if (day == today) Dark else if (holy) HolyInk else White
            val h = cal.of(day)
            val greg = Days.dayOfMonth(day)
            val small = if (data.hijriBig) (if (greg == 1 && i > 0) cal.dateShort(day) else "$greg")
            else (if (h?.day == 1 && i > 0) "1 ${h.monthName.take(3)}" else "${h?.day ?: ""}")
            At(x - 21, y - 2, 42, step - 1, Modifier.clip(RoundedCornerShape(unit(13))).background(fill).clickable { openDay(day) }.clearAndSetSemantics {
                contentDescription = "${cal.hijriText(day)}, ${cal.fullDate(day)}"
                onClick { openDay(day); true }
            })
            Box(Modifier.clearAndSetSemantics {}) {
                Label(if (data.hijriBig) "${h?.day ?: greg}" else "$greg", x, y + if (rows > 5) 18 else 20, if (rows > 5) 23 else 26, ink, FontWeight.SemiBold, 42)
                Label(small, x, y + if (rows > 5) 33 else 37, if (rows > 5) 15 else 17, if (day == today) Dark else if (holy) HolyInk else Soft, FontWeight.Medium, 42)
            }
        }
        // Almanca iki hicri ay adı tek satıra sığmaz.
        val names = if (!now && shown.other.length > 24) shown.other.split(" – ", limit = 2) else listOf(shown.other)
        if (now) Label(if (data.hijriBig) miladi else hijri, 192, if (rows > 5) 330 else 334, 23, Accent, FontWeight.SemiBold, 200)
        else if (names.size == 1) Label(shown.other, 192, if (rows > 5) 330 else 334, 22, Soft, FontWeight.Medium, 200)
        else {
            Label("${names[0]} –", 192, 323, 20, Soft, FontWeight.Medium, 230)
            Label(names[1], 192, 345, 20, Soft, FontWeight.Medium, 180)
        }
    }
}

@Composable
fun DayScreen(first: Long) {
    val cal = LocalWatch.current.calendar ?: return Screen {}
    var day by rememberSaveable { mutableLongStateOf(first) }
    fun turn(by: Int) {
        if (cal.of(day + by) != null) day += by
    }
    // Tekerlek ve dikey kaydırma günler arasında gezdirir.
    Screen(Modifier.wheel(60f) { turn(it) }.verticalSwipe(up = { turn(1) }, down = { turn(-1) })) { Day(day, cal) }
}

@Composable
private fun Day(day: Long, cal: HijriCal) {
    val data = LocalWatch.current
    val today = Days.of(rememberNow())
    Label(cal.hijriText(day), 192, 66, 33, if (day == today) Accent else White, FontWeight.Bold, 250)
    Label("${cal.fullDate(day)} ${Days.year(day)}", 192, 100, 24, Soft, FontWeight.Normal, 300)
    At(70, 113, 244, 1, Modifier.background(Color(0xFF2C3833)))
    data.times(day)?.let { row ->
        val shown = data.shown.mapNotNull { p -> p.at(row)?.let { p to it } }
        val rows = (shown.size + 2) / 3
        shown.forEachIndexed { i, (p, ms) ->
            val inRow = if (i / 3 == rows - 1) shown.size - 3 * (rows - 1) else 3
            val x = 192 + ((i % 3 - (inRow - 1) / 2f) * 100).toInt()
            val y = (if (rows > 2) 142 else 150) + i / 3 * (if (rows > 2) 54 else 68)
            Label(data.shortName(p), x, y, if (rows > 2) 20 else 23, Soft, FontWeight.Normal, 96)
            Label(clock(ms), x, y + if (rows > 2) 27 else 31, if (rows > 2) 27 else 31, White, FontWeight.Bold, 96)
        }
    }
    // Telefon dünden sonrasını yollar.
    if (data.times(day) == null) Label(word(if (day < today) "past" else "stale"), 192, 200, 24, Soft, FontWeight.Normal, 330)
    val holy = cal.on(day).firstOrNull()?.name ?: cal.next(day)?.takeIf { it.day - day <= 60 }?.leftText(day)
    if (holy != null) At(66, 288, 252, 50, Modifier.clip(RoundedCornerShape(50)).background(HolyBack)) { Label0(holy, 23, HolyInk, 226, FontWeight.SemiBold) }
}
