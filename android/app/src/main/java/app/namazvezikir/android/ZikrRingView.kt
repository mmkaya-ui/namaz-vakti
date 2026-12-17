package app.namazvezikir.android

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.view.View

/** Ortasında sayı, çevresinde ilerleme olan halka. Yüzen sayaç ve siyah ekran kullanır. */
class ZikrRingView(context: Context) : View(context) {
    private val track = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val arc = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }
    private val main = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
    private val sub = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
    private val bounds = RectF()

    private var fraction = 0f
    private var mainText = "0"
    private var subText = ""

    fun setStyle(ringColor: Int, trackColor: Int, strokePx: Float, textColor: Int, subColor: Int, mainPx: Float, subPx: Float, bold: Boolean) {
        arc.color = ringColor
        arc.strokeWidth = strokePx
        track.color = trackColor
        track.strokeWidth = strokePx
        main.color = textColor
        main.textSize = mainPx
        main.typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.create("sans-serif-light", Typeface.NORMAL)
        sub.color = subColor
        sub.textSize = subPx
        sub.typeface = Typeface.DEFAULT
        invalidate()
    }

    fun setValue(newFraction: Float, text: String, below: String) {
        fraction = newFraction.coerceIn(0f, 1f)
        mainText = text
        subText = below
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val half = arc.strokeWidth / 2f
        val size = minOf(width, height).toFloat()
        val left = (width - size) / 2f + half
        val top = (height - size) / 2f + half
        bounds.set(left, top, left + size - 2 * half, top + size - 2 * half)
        if (Color.alpha(track.color) > 0) canvas.drawOval(bounds, track)
        if (fraction > 0f) canvas.drawArc(bounds, -90f, 360f * fraction, false, arc)

        // Uzun metinler (dört haneli sayı, "Emin misin?") halkanın içine sığana kadar küçülür.
        val inner = size - 4 * arc.strokeWidth
        val wanted = main.textSize
        val measured = main.measureText(mainText)
        if (measured > inner && measured > 0f) main.textSize = wanted * inner / measured
        val mainH = main.descent() - main.ascent()
        val subH = if (subText.isEmpty()) 0f else sub.descent() - sub.ascent()
        val startY = height / 2f - (mainH + subH) / 2f
        canvas.drawText(mainText, width / 2f, startY - main.ascent(), main)
        if (subText.isNotEmpty()) canvas.drawText(subText, width / 2f, startY + mainH - sub.ascent(), sub)
        main.textSize = wanted
    }
}

/** Yüzen sayacın "Hap" biçimindeki ince ilerleme çubuğu. */
class ZikrBarView(context: Context) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val rect = RectF()
    private var fraction = 0f
    private var trackColor = 0
    private var barColor = 0

    fun setValue(newFraction: Float, bar: Int, track: Int) {
        fraction = newFraction.coerceIn(0f, 1f)
        barColor = bar
        trackColor = track
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val r = height / 2f
        rect.set(0f, 0f, width.toFloat(), height.toFloat())
        paint.color = trackColor
        canvas.drawRoundRect(rect, r, r, paint)
        if (fraction > 0f) {
            rect.right = (width * fraction).coerceAtLeast(height.toFloat())
            paint.color = barColor
            canvas.drawRoundRect(rect, r, r, paint)
        }
    }
}
