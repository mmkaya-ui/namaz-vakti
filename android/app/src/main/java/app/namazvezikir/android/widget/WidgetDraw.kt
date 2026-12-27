package app.namazvezikir.android.widget

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.os.Build
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import androidx.core.content.res.ResourcesCompat
import app.namazvezikir.android.R

/** Yazı ölçme ve resim çizme yardımcıları. [up], kullanıcının %100'ün üstünde seçtiği yazı boyutu oranıdır. */
class WidgetDraw(private val context: Context, private val font: WidgetFont = WidgetFont.SANS, val up: Float = 1f) {
    private val dm = context.resources.displayMetrics

    fun px(dp: Float): Float = dp * dm.density
    fun sp(value: Float): Float = value * dm.density * context.resources.configuration.fontScale

    private val arabicFace: Typeface by lazy {
        try {
            ResourcesCompat.getFont(context, R.font.amiri_quran) ?: Typeface.SERIF
        } catch (_: Exception) {
            Typeface.SERIF
        }
    }

    fun width(text: String, sizePx: Float, bold: Boolean): Float = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = font.face(bold)
        textSize = sizePx
    }.measureText(text)

    /** Metnin verilen genişliğe tek satırda sığdığı, [maxPx] çarpı [up] sınırını aşmayan en büyük boyut (px). */
    fun fitLine(text: String, maxWidthPx: Float, maxPx: Float, minPx: Float, bold: Boolean): Float {
        val max = maxPx * up
        val w = width(text, max, bold) * 1.02f
        return if (w <= maxWidthPx || w <= 0f) max else (max * maxWidthPx / w).coerceAtLeast(minPx)
    }

    /** Alt alta veya yan yana duran metinlerin hepsinin tek satırda sığdığı ortak boyut (px). */
    fun fitLines(texts: List<String>, maxWidthPx: Float, maxPx: Float, minPx: Float, bold: Boolean): Float =
        texts.minOfOrNull { fitLine(it, maxWidthPx, maxPx, minPx, bold) } ?: (maxPx * up)

    /**
     * Çok satırlı metnin, hiçbir kelimesi bölünmeden sığdığı en büyük boyut (px).
     * Yanındaki simge ve yazılar da büyüdüğü için kalan genişlik boyuta göre hesaplanır.
     */
    fun fitBlock(text: String, heightPx: Float, maxPx: Float, minPx: Float, maxLines: Int, widthFor: (Float) -> Float): Float {
        val words = text.split(' ')
        var size = maxPx * up
        while (size > minPx) {
            val room = widthFor(size) * 0.98f
            if (words.all { width(it, size, false) <= room }) {
                val layout = layout(text, TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = font.face(false); textSize = size }, room.toInt(), 1f)
                if (layout.height <= heightPx && layout.lineCount <= maxLines) return size
            }
            size -= dm.density * 0.5f
        }
        return minPx
    }

    fun bar(widthPx: Int, heightPx: Int, fraction: Float, color: Int, track: Int): Bitmap {
        val w = widthPx.coerceIn(1, 2000)
        val h = heightPx.coerceAtLeast(1)
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        val r = h / 2f
        paint.color = track
        canvas.drawRoundRect(RectF(0f, 0f, w.toFloat(), h.toFloat()), r, r, paint)
        if (fraction > 0f) {
            paint.color = color
            canvas.drawRoundRect(RectF(0f, 0f, (w * fraction).coerceAtLeast(h.toFloat()), h.toFloat()), r, r, paint)
        }
        return bmp
    }

    // ---- Ayet ---------------------------------------------------------------

    class AyahFit(val textPx: Float, val arabic: Boolean, val translit: Boolean, val meal: Boolean)

    /** Ayet metnine ayrılan alan (px) ve oradaki en küçük ve en büyük yazı (sp). */
    class Box(val width: Int, val height: Int, val minSp: Float, val maxSp: Float)

    /**
     * Seçilen metinlerin hepsinin sığdığı en büyük yazı boyutunu bulur. Yer yetmezse önce okunuşu,
     * sonra Arapçayı bırakır. En küçük boyutta bile sığmıyorsa null döner; o ayet seçilmez.
     */
    fun fitAyah(v: Verse, arabic: Boolean, translit: Boolean, meal: Boolean, box: Box): AyahFit? {
        val last = when {
            meal -> Triple(false, false, true)
            arabic -> Triple(true, false, false)
            else -> Triple(false, true, false)
        }
        val tries = listOf(Triple(arabic, translit, meal), Triple(arabic, false, meal), last)
            .filter { it.first || it.second || it.third }
            .distinct()
        for ((ar, tl, me) in tries) {
            if (ayahHeight(v, ar, tl, me, sp(box.minSp), box.width) > box.height) continue
            var size = box.maxSp
            while (size >= box.minSp) {
                if (ayahHeight(v, ar, tl, me, sp(size), box.width) <= box.height) return AyahFit(sp(size), ar, tl, me)
                size -= 0.5f
            }
            return AyahFit(sp(box.minSp), ar, tl, me)
        }
        return null
    }

    /** Seçilen metinlerin hepsi, en küçük boyutta da olsa sığıyor mu? */
    fun fitsWhole(v: Verse, arabic: Boolean, translit: Boolean, meal: Boolean, box: Box): Boolean =
        ayahHeight(v, arabic, translit, meal, sp(box.minSp), box.width) <= box.height

    /** Metinlerin toplam yüksekliği. Bir kelime satıra sığmıyorsa bölüneceği için "sığmaz" sayılır. */
    private fun ayahHeight(v: Verse, ar: Boolean, tl: Boolean, me: Boolean, textPx: Float, width: Int): Int {
        val words = (if (tl) v.translit.split(' ', SOFT_BREAK) else emptyList()) + (if (me) v.meal.split(' ') else emptyList())
        val longest = words.maxByOrNull { it.length }
        if (longest != null && width(longest, textPx, false) > width * 0.97f) return Int.MAX_VALUE
        var total = 0
        var parts = 0
        if (ar) {
            total += arabicLayout(v.arabic, textPx * ARABIC_SCALE, 0, width).height
            parts++
        }
        if (tl) {
            total += latinLayout(v.translit, textPx * TRANSLIT_SCALE, Typeface.create(font.family, Typeface.ITALIC), width).height
            parts++
        }
        if (me) {
            total += latinLayout(v.meal, textPx, font.face(false), width).height
            parts++
        }
        return total + (parts - 1).coerceAtLeast(0) * px(GAP_DP).toInt()
    }

    fun arabicBitmap(text: String, textPx: Float, color: Int, width: Int): Bitmap {
        val layout = arabicLayout(text, textPx * ARABIC_SCALE, color, width)
        val bmp = Bitmap.createBitmap(width.coerceAtLeast(1), layout.height.coerceAtLeast(1), Bitmap.Config.ARGB_8888)
        layout.draw(Canvas(bmp))
        return bmp
    }

    private fun arabicLayout(text: String, sizePx: Float, color: Int, width: Int): StaticLayout {
        val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = arabicFace
            textSize = sizePx
            this.color = color
        }
        return layout(text, paint, width, 1f)
    }

    private fun latinLayout(text: String, sizePx: Float, face: Typeface, width: Int): StaticLayout {
        val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = face
            textSize = sizePx
        }
        // TextView ile aynı satır sonlarını bulmak için küçük bir pay bırakılır.
        return layout(text, paint, (width * 0.97f).toInt(), LATIN_LINE)
    }

    private fun layout(text: String, paint: TextPaint, width: Int, spacing: Float): StaticLayout {
        val w = width.coerceAtLeast(1)
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            StaticLayout.Builder.obtain(text, 0, text.length, paint, w)
                .setAlignment(Layout.Alignment.ALIGN_CENTER)
                .setLineSpacing(0f, spacing)
                .setIncludePad(true)
                .build()
        } else {
            @Suppress("DEPRECATION")
            StaticLayout(text, paint, w, Layout.Alignment.ALIGN_CENTER, spacing, 0f, true)
        }
    }

    companion object {
        const val MAX_SP = 22f
        const val MIN_SP = 13f
        const val ARABIC_SCALE = 1.4f
        const val TRANSLIT_SCALE = 0.9f
        const val LATIN_LINE = 1.1f
        const val GAP_DP = 6f

        /** Görünmeyen bölme yeri: Android bir kelimeyi tireden sonra kendiliğinden alt satıra geçirmez. */
        const val SOFT_BREAK = '\u200B'

        fun breakable(translit: String) = translit.replace("-", "-$SOFT_BREAK")
    }
}
