package app.namazvezikir.android.widget

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF

/** 24 birimlik kare içinde çizgi simgeler. */
enum class Icon(draw: Path.() -> Unit) {
    SUNSET({
        line(12f, 10f, 12f, 2f)
        line(4.93f, 10.93f, 6.34f, 12.34f)
        line(2f, 18f, 4f, 18f)
        line(20f, 18f, 22f, 18f)
        line(19.07f, 10.93f, 17.66f, 12.34f)
        line(22f, 22f, 2f, 22f)
        line(16f, 6f, 12f, 10f, 8f, 6f)
        arcTo(RectF(8f, 14f, 16f, 22f), 180f, 180f, true)
    }),
    MOON_STAR({
        line(18f, 5f, 22f, 5f)
        line(20f, 3f, 20f, 7f)
        arcTo(RectF(3f, 3f, 21f, 21f), 3.1f, 263.8f, true)
        cubicTo(11.92f, 2.99f, 12.13f, 3.47f, 11.91f, 3.82f)
        arcTo(RectF(11f, 1f, 23f, 13f), 212f, -154f, false)
        cubicTo(20.53f, 11.87f, 21.01f, 12.08f, 20.99f, 12.49f)
    }),
    LEFT({ line(15f, 18f, 9f, 12f, 15f, 6f) }),
    RIGHT({ line(9f, 18f, 15f, 12f, 9f, 6f) });

    val path: Path = Path().apply(draw)
}

private fun Path.line(vararg points: Float) {
    moveTo(points[0], points[1])
    for (i in 2 until points.size step 2) lineTo(points[i], points[i + 1])
}

/** Dokunulan yerin açtığı ekran. */
enum class Tap { CLOCK, PHONE_CALENDAR, MONTH, TIMETABLE, HOLY_DAYS, TIMES, PREVIOUS, NEXT }

class Zone(val box: RectF, val tap: Tap, val label: String)

/** Telefonun kendisinin yürüttüğü yazı: [targetMs] null ise saat, değilse o ana kadar geri sayım. [middle] satırın ortasıdır. */
class Live(val targetMs: Long?, val x: Float, val middle: Float, val align: Paint.Align, val sizePx: Float, val color: Int, val sample: String)

/**
 * Takvim, Ramazan ve saat widget'larının çizildiği tahta. Sabit her şey tek resme çizilir; böylece her
 * boyutta, her Android sürümünde yazılar kutusuna tam sığdırılır. Yalnızca saat ile geri sayım canlı
 * yazı olarak resmin üstüne konur. Ölçüler px; [scale] kullanıcının seçtiği yazı boyutu oranıdır.
 */
class Board(val widthDp: Int, val heightDp: Int, val density: Float, val style: WidgetStyle, private val scale: Float) {
    val w = widthDp * density
    val h = heightDp * density
    val pad = minOf(w, h).times(0.095f).coerceIn(dp(6f), dp(22f))
    val bitmap: Bitmap = Bitmap.createBitmap(w.toInt().coerceAtLeast(1), h.toInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888)
    val zones = ArrayList<Zone>()
    val live = ArrayList<Live>()
    private val words = ArrayList<String>()

    /** Ekran okuyucunun söyleyeceği metin. */
    val spoken: String get() = words.filter { it.isNotBlank() }.joinToString(", ")

    private val canvas = Canvas(bitmap)
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val faces = mapOf(false to style.font.face(false), true to style.font.face(true))

    /** Vurgulu kutunun açık zemini. */
    val tint: Int get() = WidgetStyle.alpha(style.accent, style.accentOpacity * 16 / 100)

    fun dp(value: Float): Float = value * density

    private fun pen(size: Float, bold: Boolean, color: Int = 0): Paint = paint.apply {
        style = Paint.Style.FILL
        typeface = faces.getValue(bold)
        textSize = size
        this.color = color
        textAlign = Paint.Align.LEFT
    }

    fun width(text: String, size: Float, bold: Boolean = false): Float = pen(size, bold).measureText(text)

    /**
     * [want] boyutunu kullanıcının oranıyla büyütür, yine de verilen kutuyu aşmayan en büyük boyutu verir.
     * Küçük widget'ta oran okunmayacak kadar küçülürse, kutunun izin verdiği yere kadar [READABLE_DP] kullanılır.
     */
    fun fit(text: String, want: Float, maxWidth: Float, maxHeight: Float, bold: Boolean = false): Float {
        val at100 = width(text, 100f, bold)
        val byWidth = if (at100 <= 0f) Float.MAX_VALUE else maxWidth / at100 * 98f
        val wanted = maxOf(want * scale, dp(READABLE_DP) * minOf(scale, 1f))
        return minOf(wanted, byWidth, maxHeight / LINE).coerceAtLeast(1f)
    }

    /** Uzundan kısaya yazılışlardan, kutuya okunur boyutta sığan ilki. */
    fun choose(texts: List<String>, maxWidth: Float, bold: Boolean = false): String =
        texts.firstOrNull { width(it, dp(READABLE_DP) * scale.coerceIn(0.8f, 1f), bold) <= maxWidth * 0.98f } ?: texts.last()

    /** [cy] çevresinde ortalanmış iki satırın ortaları. */
    fun two(cy: Float, upper: Float, lower: Float): Pair<Float, Float> {
        val gap = minOf(upper, lower) * 0.62f
        val start = cy - (upper * CAP + gap + lower * CAP) / 2
        return start + upper * CAP / 2 to start + upper * CAP + gap + lower * CAP / 2
    }

    /** Yan yana veya alt alta duran yazıların hepsine uyan ortak boyut. */
    fun fitAll(texts: List<String>, want: Float, maxWidth: Float, maxHeight: Float, bold: Boolean = false): Float =
        texts.minOfOrNull { fit(it, want, maxWidth, maxHeight, bold) } ?: 1f

    /** Yazıyı, büyük harflerin ortası [cy] hizasına gelecek şekilde çizer. Yazının genişliğini döner. */
    fun text(text: String, x: Float, cy: Float, size: Float, color: Int, bold: Boolean = false, align: Paint.Align = Paint.Align.LEFT): Float {
        val p = pen(size, bold, color)
        val width = p.measureText(text)
        val left = when (align) {
            Paint.Align.RIGHT -> x - width
            Paint.Align.CENTER -> x - width / 2
            else -> x
        }
        canvas.drawText(text, left, cy + size * CAP / 2, p)
        words.add(text)
        return width
    }

    private fun liveText(targetMs: Long?, sample: String, x: Float, cy: Float, size: Float, color: Int, align: Paint.Align) {
        val line = pen(size, true).fontMetrics
        live.add(Live(targetMs, x, cy + size * CAP / 2 + (line.ascent + line.descent) / 2, align, size, color, sample))
    }

    fun clock(x: Float, cy: Float, size: Float, color: Int, align: Paint.Align = Paint.Align.LEFT) =
        liveText(null, CLOCK, x, cy, size, color, align)

    fun timer(targetMs: Long, now: Long, x: Float, cy: Float, size: Float, color: Int, align: Paint.Align = Paint.Align.LEFT) =
        liveText(targetMs, timerSample(targetMs - now), x, cy, size, color, align)

    fun timerSample(remainingMs: Long): String = if (remainingMs >= 36_000_000L) "00:00:00" else "0:00:00"

    fun box(left: Float, top: Float, right: Float, bottom: Float, radius: Float, color: Int) {
        paint.style = Paint.Style.FILL
        paint.color = color
        canvas.drawRoundRect(RectF(left, top, right, bottom), radius, radius, paint)
    }

    /** Widget'ın kenarına yapışık renkli alan: kenardaki köşeleri widget'ınki gibi yuvarlaktır. */
    fun panel(left: Float, top: Float, right: Float, bottom: Float, color: Int) {
        fun corner(x: Float, y: Float) = if ((x <= 0f || x >= w) && (y <= 0f || y >= h)) dp(CORNER_DP) else 0f
        val radii = floatArrayOf(
            corner(left, top), corner(left, top), corner(right, top), corner(right, top),
            corner(right, bottom), corner(right, bottom), corner(left, bottom), corner(left, bottom)
        )
        paint.style = Paint.Style.FILL
        paint.color = color
        canvas.drawPath(Path().apply { addRoundRect(RectF(left, top, right, bottom), radii, Path.Direction.CW) }, paint)
    }

    fun rule(left: Float, top: Float, right: Float, bottom: Float) = box(left, top, right, bottom, 0f, style.track)

    fun bar(left: Float, top: Float, right: Float, height: Float, fraction: Float) {
        box(left, top, right, top + height, height / 2, style.track)
        if (fraction > 0f) box(left, top, left + ((right - left) * fraction).coerceAtLeast(height), top + height, height / 2, style.accentText)
    }

    fun ring(cx: Float, cy: Float, radius: Float, stroke: Float, fraction: Float) {
        paint.style = Paint.Style.STROKE
        paint.strokeWidth = stroke
        paint.strokeCap = Paint.Cap.ROUND
        val oval = RectF(cx - radius, cy - radius, cx + radius, cy + radius)
        paint.color = style.track
        canvas.drawArc(oval, 0f, 360f, false, paint)
        paint.color = style.accentText
        if (fraction > 0.004f) canvas.drawArc(oval, -90f, 360f * fraction, false, paint)
    }

    /** 24 birimlik kare içinde çizgi simge. */
    fun icon(icon: Icon, left: Float, top: Float, size: Float, color: Int, stroke: Float = 2f) {
        val k = size / 24f
        canvas.save()
        canvas.translate(left, top)
        canvas.scale(k, k)
        paint.style = Paint.Style.STROKE
        paint.strokeWidth = stroke
        paint.strokeCap = Paint.Cap.ROUND
        paint.strokeJoin = Paint.Join.ROUND
        paint.color = color
        canvas.drawPath(icon.path, paint)
        canvas.restore()
    }

    fun zone(left: Float, top: Float, right: Float, bottom: Float, tap: Tap, label: String) {
        zones.add(Zone(RectF(left.coerceAtLeast(0f), top.coerceAtLeast(0f), right.coerceAtMost(w), bottom.coerceAtMost(h)), tap, label))
    }

    companion object {
        const val CLOCK = "00:00"
        const val CORNER_DP = 24f
        private const val READABLE_DP = 10.5f

        /** Satır yüksekliğinin ve büyük harf boyunun yazı boyutuna oranı (Android'in yazı tiplerinde). */
        private const val LINE = 1.2f
        private const val CAP = 0.71f
    }
}
