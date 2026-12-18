package app.namazvezikir.android.widget

import android.graphics.Color
import android.graphics.Typeface
import app.namazvezikir.android.R
import org.json.JSONObject

/**
 * Widget'ta kullanılabilen yazı tipleri. Widget'ı ana ekran uygulaması çizdiği için yalnızca
 * telefonun kendi yazı tipleri seçilebilir. Geri sayımın ve saatin yazı tipi sonradan değiştirilemediğinden
 * her biri için ayrı bir yerleşim dosyası vardır.
 */
enum class WidgetFont(val key: String, val label: String, val family: String, val countdown: Int, val clock: Int) {
    SANS("sans", "fontSans", "sans-serif", R.layout.widget_countdown_sans, R.layout.widget_clock_sans),
    CONDENSED("condensed", "fontCondensed", "sans-serif-condensed", R.layout.widget_countdown_condensed, R.layout.widget_clock_condensed),
    LIGHT("light", "fontLight", "sans-serif-light", R.layout.widget_countdown_light, R.layout.widget_clock_light),
    SERIF("serif", "fontSerif", "serif", R.layout.widget_countdown_serif, R.layout.widget_clock_serif),
    MONO("mono", "fontMono", "monospace", R.layout.widget_countdown_mono, R.layout.widget_clock_mono),
    CURSIVE("cursive", "fontCursive", "cursive", R.layout.widget_countdown_cursive, R.layout.widget_clock_cursive);

    fun face(bold: Boolean): Typeface = Typeface.create(family, if (bold) Typeface.BOLD else Typeface.NORMAL)

    companion object {
        fun of(key: String): WidgetFont = values().firstOrNull { it.key == key } ?: SANS
    }
}

/** Widget'ın görünümü. Her değer diğerlerinden bağımsız ayarlanır. Saydamlık ve boyut yüzde olarak tutulur. */
data class WidgetStyle(
    val bg: Int,
    val bgOpacity: Int,
    val text: Int,
    val textOpacity: Int,
    val accent: Int,
    val font: WidgetFont = WidgetFont.SANS,
    val size: Int = 100,
    val accentOpacity: Int = 100
) {
    val bgAlpha: Int get() = bgOpacity * 255 / 100
    val textAlpha: Int get() = textOpacity * 255 / 100
    val fg: Int get() = alpha(text, textOpacity)

    /** İkincil yazılar: zemine doğru biraz yaklaşır. Zemin saydamsa arkada ne olduğu bilinmediği için yaklaşmaz. */
    val muted: Int get() = alpha(mix(text, bg, 0.28f * bgOpacity / 100f), textOpacity)
    val accentAlpha: Int get() = accentOpacity * 255 / 100
    val accentText: Int get() = alpha(accent, accentOpacity)
    val track: Int get() = alpha(text, textOpacity * 18 / 100)

    /** Vurgulu kutunun üstündeki yazı, vurgu rengi ve saydamlık ne seçilirse seçilsin okunmalı. */
    val onAccent: Int
        get() = alpha(
            if (contrast(bg, accent) >= 4.5f) bg
            else if (contrast(Color.WHITE, accent) >= contrast(Color.BLACK, accent)) Color.WHITE else Color.BLACK,
            100
        )

    fun toJson(): String = JSONObject()
        .put("bg", hex(bg)).put("bgO", bgOpacity)
        .put("tx", hex(text)).put("txO", textOpacity)
        .put("ac", hex(accent)).put("acO", accentOpacity).put("font", font.key).put("size", size)
        .toString()

    companion object {
        val SIZES = 60..160
        val TEXT_OPACITIES = 20..100

        fun parse(raw: String): WidgetStyle? = try {
            val o = JSONObject(raw)
            WidgetStyle(
                Color.parseColor(o.getString("bg")), o.getInt("bgO").coerceIn(0, 100),
                Color.parseColor(o.getString("tx")), o.getInt("txO").coerceIn(TEXT_OPACITIES),
                Color.parseColor(o.getString("ac")), WidgetFont.of(o.optString("font")), o.optInt("size", 100).coerceIn(SIZES),
                // 3.2 sürümlerinde vurgunun ayrı opaklığı yoktu, yazınınkini kullanırdı.
                o.optInt("acO", o.getInt("txO")).coerceIn(TEXT_OPACITIES)
            )
        } catch (_: Exception) {
            null
        }

        fun hex(color: Int): String = String.format("#%06X", color and 0xFFFFFF)

        fun alpha(color: Int, percent: Int): Int = (color and 0xFFFFFF) or ((percent * 255 / 100) shl 24)

        fun mix(from: Int, to: Int, amount: Float): Int {
            fun part(shift: Int): Int {
                val a = from shr shift and 255
                val b = to shr shift and 255
                return (a + (b - a) * amount).toInt() shl shift
            }
            return (255 shl 24) or part(16) or part(8) or part(0)
        }

        /** WCAG karşıtlık oranı, 1 ile 21 arası. */
        fun contrast(a: Int, b: Int): Float {
            fun light(c: Int): Double {
                fun part(shift: Int): Double {
                    val v = (c shr shift and 255) / 255.0
                    return if (v <= 0.03928) v / 12.92 else Math.pow((v + 0.055) / 1.055, 2.4)
                }
                return 0.2126 * part(16) + 0.7152 * part(8) + 0.0722 * part(0)
            }
            val x = light(a)
            val y = light(b)
            return ((maxOf(x, y) + 0.05) / (minOf(x, y) + 0.05)).toFloat()
        }
    }
}

/** Hazır görünümler. Seçilince renk ve saydamlıkları doldurur; sonra hepsi tek tek değiştirilebilir. */
enum class WidgetTheme(val label: String, val pill: Int, bg: String, bgOpacity: Int, text: String, accent: String) {
    LIGHT("cfgLight", R.drawable.widget_pill_light, "#F8FAFC", 100, "#0F172A", "#047857"),
    BLACK("cfgBlack", R.drawable.widget_pill_black, "#000000", 100, "#F1F5F9", "#34D399"),
    EMERALD("cfgEmerald", R.drawable.widget_pill_emerald, "#065F46", 100, "#FFFFFF", "#FFFFFF"),
    GOLD("cfgGold", R.drawable.widget_pill_gold, "#065F46", 100, "#FFFFFF", "#FCD34D"),
    NIGHT("cfgNight", R.drawable.widget_pill_night, "#14213D", 100, "#FFFFFF", "#FCBF49"),
    CREAM("cfgCream", R.drawable.widget_pill_cream, "#FBF3E4", 100, "#3B2F2F", "#9A3412"),
    CLEAR("cfgClear", R.drawable.widget_pill_clear, "#000000", 0, "#FFFFFF", "#6EE7B7");

    val style = WidgetStyle(Color.parseColor(bg), bgOpacity, Color.parseColor(text), 100, Color.parseColor(accent))
}
