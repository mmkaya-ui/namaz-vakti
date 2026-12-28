package app.namazvezikir.android.watch

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import app.namazvezikir.android.widget.Prayer
import app.namazvezikir.android.widget.PrayerNow
import kotlin.math.PI
import kotlin.math.cos

/** Vakitlerin renkleri: gökyüzünün o saatteki rengi. */
fun prayerColor(p: Prayer): Int = Color.parseColor(
    when (p) {
        Prayer.FAJR -> "#8B8FE8"
        Prayer.SUNRISE -> "#F28C5B"
        Prayer.DUHA -> "#F9C74F"
        Prayer.DHUHR -> "#FFE9A3"
        Prayer.ASR -> "#F6A945"
        Prayer.MAGHRIB -> "#E8697D"
        Prayer.ISHA -> "#5B76D6"
    }
)

/** Yerel saatle, 1 Ocak 1970'ten beri geçen dakika. [zoneAt]: hangi anın saat farkı kullanılacak. */
fun localMinute(ms: Long, zoneAt: Long = ms): Long = (ms + java.util.TimeZone.getDefault().getOffset(zoneAt)) / 60_000L

/** Kadranın vakte bağlı çizimleri. Ölçüler 384 birimlik ekrana göredir; zemin saydamdır. */
class FaceArt(private val data: WatchData, day: Long, private val now: Long, private val at: PrayerNow) {
    private val midnight = day * 1440
    private val today = data.times(day)
    private val shown = data.shown.mapNotNull { p -> today?.let { p.at(it) }?.let { p to it } }

    /** Duvar saatine göre: yaz saatine geçilen günde halka ve noktalar bir saat kaymaz. */
    private fun minute(ms: Long) = (localMinute(ms) - midnight).toFloat()

    private fun draw(paint: (Canvas) -> Unit): Bitmap = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888).also {
        val canvas = Canvas(it)
        canvas.scale(SIZE / UNITS, SIZE / UNITS)
        paint(canvas)
    }

    private fun line(color: Int, width: Float, round: Boolean = false) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        this.color = color
        strokeWidth = width
        strokeCap = if (round) Paint.Cap.ROUND else Paint.Cap.BUTT
        strokeJoin = Paint.Join.ROUND
    }

    /** 24 saatlik halka: gece yarısı altta, öğle üstte. İçinde olunan vakit kalındır. */
    fun ring(ambient: Boolean): Bitmap = draw { canvas ->
        val box = RectF(18f, 18f, 366f, 366f)
        shown.forEachIndexed { i, (p, start) ->
            val from = minute(start)
            val to = if (i == shown.lastIndex) minute(shown[0].second) + 1440 else minute(shown[i + 1].second)
            val on = p == at.current
            val color = if (ambient) Color.parseColor(if (on) "#AEB8B3" else "#4A534E") else prayerColor(p)
            canvas.drawArc(box, 90 + from / 4 + 0.9f, (to - from) / 4 - 1.8f, false, line(color, if (ambient) 4f else if (on) 24f else 12f))
        }
    }

    private fun cell(i: Int): Pair<Float, Float> {
        val rows = (shown.size + 2) / 3
        val top = if (rows == 3) 150f else 176f
        val inRow = if (i / 3 == rows - 1) shown.size - 3 * (rows - 1) else 3
        return Pair(192f + (i % 3 - (inRow - 1) / 2f) * 118f, top + (i / 3) * 78f)
    }

    private fun text(canvas: Canvas, value: String, x: Float, y: Float, size: Float, color: Int, bold: Boolean, room: Float) {
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            this.color = color
            textSize = size
            textAlign = Paint.Align.CENTER
            typeface = Typeface.create("sans-serif", if (bold) Typeface.BOLD else Typeface.NORMAL)
        }
        val width = paint.measureText(value)
        if (width > room) paint.textSize = size * room / width
        canvas.drawText(value, x, y, paint)
    }

    private val nextIndex: Int get() = shown.indexOfFirst { it.first == at.next }

    /** Bütün vakitler; sıradakinin yazısı koyudur, altına [highlight] gelir. */
    fun table(): Bitmap = draw { canvas ->
        shown.forEachIndexed { i, (p, _) ->
            val (x, y) = cell(i)
            val on = i == nextIndex
            // Yatsıdan sonra sıradaki imsak yarınındır.
            val time = if (on) at.nextMs else p.at(today!!)!!
            text(canvas, data.shortName(p), x, y, 24f, if (on) DARK else Color.parseColor("#B4C0BA"), on, 98f)
            text(canvas, clock(time), x, y + 33, 33f, if (on) DARK else Color.WHITE, true, 98f)
        }
    }

    /** Sıradaki vaktin zemini. Tek renktir; kadran kendi vurgu rengine boyar. */
    fun highlight(): Bitmap = draw { canvas ->
        if (nextIndex < 0) return@draw
        val (x, y) = cell(nextIndex)
        canvas.drawRoundRect(RectF(x - 55, y - 29, x + 55, y + 45), 20f, 20f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE })
    }

    /** Güneşin gün boyu yolu ve ufuk. Tek renk, koyuluk saydamlıkla. */
    fun horizon(): Bitmap = draw { canvas ->
        val row = today ?: return@draw
        val noon = minute(Prayer.DHUHR.at(row)!!)
        val sunrise = minute(Prayer.SUNRISE.at(row)!!)
        fun wave(m: Float) = cos((m - noon) / 1440 * 2 * PI).toFloat()
        val rise = wave(sunrise)
        fun x(m: Float) = 26 + m / 1440 * 332
        fun y(m: Float) = 196 - 54 * (wave(m) - rise)
        fun curve(from: Float, to: Float) = Path().apply {
            moveTo(x(from), y(from))
            var m = from
            while (m < to) {
                m = minOf(m + 12, to)
                lineTo(x(m), y(m))
            }
        }
        val current = minute(now).coerceIn(13f, 1427f)
        val soft = Color.argb(95, 255, 255, 255)
        canvas.drawPath(curve(current, 1428f), line(soft, 5f, true))
        canvas.drawPath(curve(12f, current), line(Color.WHITE, 6f, true))
        canvas.drawLine(8f, 196f, 376f, 196f, line(Color.argb(110, 255, 255, 255), 2f))
        val dot = Paint(Paint.ANTI_ALIAS_FLAG)
        for ((_, ms) in shown) {
            dot.color = if (ms <= now) Color.WHITE else Color.argb(170, 255, 255, 255)
            canvas.drawCircle(x(minute(ms)), y(minute(ms)), 6f, dot)
        }
        // Güneşin çevresi boş kalır ki çizgiden ayrılsın.
        dot.xfermode = android.graphics.PorterDuffXfermode(android.graphics.PorterDuff.Mode.CLEAR)
        canvas.drawCircle(x(current), y(current), 18f, dot)
        dot.xfermode = null
        dot.color = Color.WHITE
        canvas.drawCircle(x(current), y(current), 13f, dot)
    }

    companion object {
        private const val SIZE = 480
        private const val UNITS = 384f
        private val DARK = Color.parseColor("#04140D")
    }
}
