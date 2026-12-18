package app.namazvezikir.android.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.text.SpannableString
import android.text.Spanned
import android.text.style.TypefaceSpan
import android.util.SizeF
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import app.namazvezikir.android.MainActivity
import app.namazvezikir.android.R
import app.namazvezikir.android.Txt
import app.namazvezikir.android.ZikrNativePlugin
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.sqrt

/**
 * Bir widget'ın tek bir boyuttaki çizimi için gerekenler. Ölçüler dp.
 * [size] kullanıcının seçtiği yazı boyutu oranıdır; sığmazsa [BaseWidget.fitted] küçültüp yeniden dener.
 */
class WidgetFrame(val context: Context, val id: Int, val width: Int, val height: Int, size: Float? = null) {
    val config = WidgetConfig.of(context, id)
    val style = config.style
    /** Kullanıcının seçtiği yazı boyutu oranı; sığmadıysa küçültülmüş hâli. */
    val ratio = size ?: (style.size / 100f)
    val draw = WidgetDraw(context, style.font, ratio.coerceAtLeast(1f))
    val lang = WidgetStore.lang(context)

    /** Widget temel boyutuna göre kaç kat büyük. Yazı üst sınırları bununla çarpılır, küçük boyutta 1'de kalır. */
    fun grow(baseWidth: Int, baseHeight: Int, max: Float = 4f): Float =
        minOf(width.toFloat() / baseWidth, height.toFloat() / baseHeight).coerceIn(1f, max)

    /** [grow] gibi, ama yalnızca boyu uzayan widget'ta da alanla birlikte büyür. */
    fun growArea(baseWidth: Int, baseHeight: Int, max: Float = 4f): Float {
        val w = width.toFloat() / baseWidth
        return minOf(sqrt(w * height / baseHeight), w * 1.6f).coerceIn(1f, max)
    }

    fun views(layout: Int): RemoteViews = RemoteViews(context.packageName, layout).apply {
        setInt(R.id.widget_bg, "setColorFilter", style.bg or (255 shl 24))
        setInt(R.id.widget_bg, "setImageAlpha", style.bgAlpha)
    }

    /** Yazı boyutu %100'ün altındaysa en büyük sığan boyut o oranda küçültülür. */
    fun shown(px: Float): Float = if (ratio >= 1f) px else maxOf(px * ratio, minOf(px, draw.px(8f)))

    fun text(v: RemoteViews, id: Int, value: String, color: Int, sizePx: Float) {
        v.setTextViewText(id, if (style.font == WidgetFont.SANS) value else SpannableString(value).apply {
            setSpan(TypefaceSpan(style.font.family), 0, length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        })
        v.setTextColor(id, color)
        v.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_PX, shown(sizePx))
    }

    /** Geri sayımı sistem yürütür; uygulama her saniye çalışmaz. */
    fun countdown(v: RemoteViews, to: Long, color: Int, sizePx: Float) {
        v.removeAllViews(R.id.countdown_box)
        v.addView(R.id.countdown_box, timer(to, color, shown(sizePx)))
    }

    /** Canlı saat; telefon kendisi ilerletir. */
    fun clock(color: Int, sizePx: Float) = RemoteViews(context.packageName, style.font.clock).apply {
        setTextColor(R.id.widget_clock, color)
        setTextViewTextSize(R.id.widget_clock, TypedValue.COMPLEX_UNIT_PX, sizePx)
    }

    fun timer(to: Long, color: Int, sizePx: Float): RemoteViews {
        val id = R.id.widget_countdown
        val timer = RemoteViews(context.packageName, style.font.countdown)
        timer.setTextColor(id, color)
        timer.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_PX, sizePx)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            timer.setChronometerCountDown(id, true)
            timer.setChronometer(id, SystemClock.elapsedRealtime() + (to - System.currentTimeMillis()), null, true)
        } else {
            timer.setChronometer(id, SystemClock.elapsedRealtime(), BaseWidget.time(to), false)
        }
        return timer
    }

    /** Simgeyi vurgu rengine boyar. */
    fun tint(v: RemoteViews, id: Int) {
        v.setInt(id, "setColorFilter", style.accent or (255 shl 24))
        v.setInt(id, "setImageAlpha", style.accentAlpha)
    }

    /** İçinde olunan vaktin vurgulu kutusu. */
    fun highlight(v: RemoteViews, id: Int, on: Boolean) {
        val preset = WidgetTheme.values().firstOrNull { it.style.accent == style.accent }
        when {
            !on -> v.setInt(id, "setBackgroundResource", 0)
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> {
                v.setInt(id, "setBackgroundResource", R.drawable.widget_pill_light)
                v.setColorStateList(id, "setBackgroundTintList", ColorStateList.valueOf(style.accentText))
            }
            // Android 11 ve altında yalnızca hazır renklerin yuvarlak köşeli kutusu var.
            preset != null && style.accentOpacity == 100 -> v.setInt(id, "setBackgroundResource", preset.pill)
            else -> v.setInt(id, "setBackgroundColor", style.accentText)
        }
    }
}

abstract class BaseWidget : AppWidgetProvider() {
    protected abstract fun render(frame: WidgetFrame): RemoteViews

    /** Boyutlar belli olduktan sonra, çizimden önce çalışır (ayet seçimi gibi). */
    protected open fun prepare(context: Context, id: Int, sizes: List<Pair<Int, Int>>) = Unit

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        for (id in ids) {
            WidgetConfig.adoptDraft(context, javaClass, id)
            WidgetConfig.adoptDesign(context, javaClass, id)
            draw(context, manager, id)
        }
        WidgetScheduler.schedule(context)
    }

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
        WidgetConfig.adoptDraft(context, javaClass, id)
        draw(context, manager, id)
    }

    override fun onDeleted(context: Context, ids: IntArray) {
        for (id in ids) WidgetConfig.remove(context, id)
        WidgetScheduler.schedule(context)
    }

    fun draw(context: Context, manager: AppWidgetManager, id: Int) {
        val options = manager.getAppWidgetOptions(id)
        val sizes = exactSizes(options)
        if (sizes.isNotEmpty() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            prepare(context, id, sizes)
            fun views(list: List<Pair<Int, Int>>) = RemoteViews(
                list.associate { (w, h) -> SizeF(w.toFloat(), h.toFloat()) to fitted(context, id, w, h) }
            )
            try {
                manager.updateAppWidget(id, views(sizes.take(4)))
            } catch (_: IllegalArgumentException) {
                // Resimler Android'in widget sınırını aşarsa yalnızca ilk boyut gönderilir.
                manager.updateAppWidget(id, views(sizes.take(1)))
            }
            return
        }
        val (tall, wide) = bounds(options)
        prepare(context, id, listOf(tall, wide))
        val portrait = fitted(context, id, tall.first, tall.second)
        val landscape = fitted(context, id, wide.first, wide.second)
        manager.updateAppWidget(id, RemoteViews(landscape, portrait))
    }

    /** Tasarım ekranındaki önizleme: ana ekrana gidecek çizimin aynısı. */
    fun preview(context: Context, id: Int, width: Int, height: Int): RemoteViews {
        prepare(context, id, listOf(width to height))
        return fitted(context, id, width, height)
    }

    /** Telefonun "ana ekrana ekle" penceresi önizlemeyi kendi seçtiği boyutta gösterir; sığan çizimi seçer. */
    fun pinPreview(context: Context, id: Int): RemoteViews {
        val sizes = listOf(120 to 100, 250 to 60, 250 to 100, 150 to 160, 320 to 170)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return preview(context, id, 250, 110)
        prepare(context, id, sizes)
        return RemoteViews(sizes.associate { (w, h) -> SizeF(w.toFloat(), h.toFloat()) to fitted(context, id, w, h) })
    }

    /**
     * Çizimi ekrana göndermeden önce bellekte açıp ölçer. Kullanıcının seçtiği yazı tipi ve boyutu,
     * telefonun kendi yazı tipi ne olursa olsun, taşma olursa yazı kademe kademe küçülür.
     */
    private fun fitted(context: Context, id: Int, width: Int, height: Int): RemoteViews {
        var size = WidgetConfig.of(context, id).style.size / 100f
        while (true) {
            val views = render(WidgetFrame(context, id, width, height, size))
            if (size <= SMALLEST || WidgetFit.fits(context, views, width, height)) return views
            size = (size - 0.07f).coerceAtLeast(SMALLEST)
        }
    }

    /** Dikey ve yatay ekrandaki boyut. */
    private fun bounds(options: Bundle): Pair<Pair<Int, Int>, Pair<Int, Int>> {
        fun size(key: String, fallback: Int) = options.getInt(key, 0).takeIf { it > 0 } ?: fallback
        val minW = size(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 170)
        val minH = size(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110)
        return (minW to size(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, minH)) to
            (size(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, minW) to minH)
    }

    /** Widget'ın dikey ekrandaki boyutu. */
    fun currentSize(options: Bundle): Pair<Int, Int> = exactSizes(options).minByOrNull { it.first } ?: bounds(options).first

    private fun exactSizes(options: Bundle): List<Pair<Int, Int>> {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return emptyList()
        @Suppress("DEPRECATION")
        val list = options.getParcelableArrayList<SizeF>(AppWidgetManager.OPTION_APPWIDGET_SIZES) ?: return emptyList()
        return list.map { it.width.toInt() to it.height.toInt() }.filter { it.first > 0 && it.second > 0 }.distinct()
    }

    companion object {
        private const val SMALLEST = 0.6f

        fun ids(context: Context, type: Class<*>): IntArray =
            AppWidgetManager.getInstance(context).getAppWidgetIds(ComponentName(context, type))

        fun openApp(context: Context, code: Int, tab: String, mode: String? = null, page: Int = 0): PendingIntent =
            PendingIntent.getActivity(
                context,
                // Android ek bilgilere bakmadan karşılaştırır; numara aynı olursa sonraki hedef öncekinin yerine geçer.
                "$code|$tab|$mode".hashCode(),
                Intent(context, MainActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                    .putExtra(MainActivity.EXTRA_TAB, tab)
                    .putExtra(MainActivity.EXTRA_MODE, mode)
                    .putExtra(MainActivity.EXTRA_PAGE, page),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

        fun time(ms: Long): String = SimpleDateFormat("HH:mm", Locale.US).format(Date(ms))

        /** Geri sayım metninin kaplayacağı en geniş hâl. */
        fun countdownSample(remainingMs: Long): String = if (remainingMs >= 36_000_000L) "00:00:00" else "0:00:00"
    }
}

// ---- 3C: Namaz Vakitleri ----------------------------------------------------

class PrayerTimesWidget : BaseWidget() {
    override fun render(frame: WidgetFrame): RemoteViews {
        val context = frame.context
        val now = System.currentTimeMillis()
        val data = WidgetStore.data(context)
        val today = data?.today(now)
        val state = data?.let { PrayerTimeline.at(it.days, now, skipped(frame.config)) }
        if (data == null || today == null || state == null) return emptyPrayer(frame)
        val sunrise = frame.config.showSunrise ?: sunriseByDefault(frame.width, frame.height)
        val shown = Prayer.values().filter { !it.extra || (it == Prayer.SUNRISE && sunrise) || (it == Prayer.DUHA && frame.config.showDuha) }
        val v = when {
            asList(frame.width, frame.height) -> list(frame, data, today, state, shown)
            frame.height < 130 -> row(frame, data, today, state, if (frame.width < 250) nowAndNext(state, shown) else shown)
            else -> card(frame, data, today, state, shown, now)
        }
        v.setOnClickPendingIntent(R.id.widget_root, openApp(context, 31, "times"))
        return v
    }

    /** Beş vaktin sığmadığı boyutta yalnızca içinde olunan ve sıradaki vakit. */
    private fun nowAndNext(state: PrayerNow, shown: List<Prayer>): List<Prayer> {
        val next = shown.firstOrNull { it >= state.next } ?: shown.first()
        val now = active(state, shown) ?: return listOf(next, shown[(shown.indexOf(next) + 1) % shown.size])
        return listOf(now, next)
    }

    /** Vurgulanacak vakit. Kuşluk gösterilmiyorsa gün doğumu öğleye kadar vurgulu kalır. */
    private fun active(state: PrayerNow, shown: List<Prayer>): Prayer? =
        (if (state.current == Prayer.DUHA && Prayer.DUHA !in shown) Prayer.SUNRISE else state.current).takeIf { it in shown }

    private fun row(f: WidgetFrame, data: WidgetStore.Data, today: LongArray, state: PrayerNow, shown: List<Prayer>): RemoteViews {
        val v = f.views(R.layout.widget_prayer_row)
        val pad = if (f.height < 70) 5 else 10
        val px = f.draw.px(pad.toFloat()).toInt()
        v.setViewPadding(R.id.widget_root, f.draw.px(10f).toInt(), px, f.draw.px(10f).toInt(), px)
        columns(v, f, data, today, state, shown, f.width - 20, f.height - 2 * pad)
        return v
    }

    private fun card(f: WidgetFrame, data: WidgetStore.Data, today: LongArray, state: PrayerNow, shown: List<Prayer>, now: Long): RemoteViews {
        val v = f.views(R.layout.widget_prayer_card)
        val t = f.style
        val inner = f.draw.px(f.width - 32f)
        val grow = f.grow(349, 186, 2.6f)
        f.text(v, R.id.widget_title, data.location, t.fg, f.draw.fitLine(data.location, inner * 0.38f, f.draw.sp(15f * grow), f.draw.px(11f), true))
        val date = SimpleDateFormat("d MMMM EEEE", Locale(data.lang)).format(Date(now))
        f.text(v, R.id.widget_date, date, t.muted, f.draw.fitLine(date, inner * 0.6f, f.draw.sp(14f * grow), f.draw.px(10f), false))
        columns(v, f, data, today, state, shown, f.width - 32, f.height - 42 - (50 * grow).toInt())
        val timerPx = f.draw.sp(24f * grow).coerceAtMost(f.draw.px(28f * grow)) * f.draw.up
        f.countdown(v, state.nextMs, t.accentText, timerPx)
        val label = data.until(state.next)
        f.text(v, R.id.widget_until, label, t.muted, f.draw.fitLine(label, inner * 0.55f, f.draw.sp(15f * grow), f.draw.px(10f), false))
        return v
    }

    private fun columns(
        v: RemoteViews,
        f: WidgetFrame,
        data: WidgetStore.Data,
        today: LongArray,
        state: PrayerNow,
        wanted: List<Prayer>,
        widthDp: Int,
        heightDp: Int
    ) {
        val t = f.style
        // Yedi vakit dar widget'a okunur boyutta sığmaz; o zaman içinde olunandan başlayan kadarı gösterilir.
        val shown = PrayerTimeline.window(wanted, state.current, maxOf(widthDp / COLUMN_DP, minOf(wanted.size, 5)))
        val active = active(state, shown)
        val colPx = f.draw.px(widthDp.toFloat() / shown.size - 8f)
        val timePx = f.draw.fitLine("00:00", colPx, f.draw.px(heightDp * 0.4f), f.draw.px(9f), true)
        val base = timePx / f.draw.up
        val nameMax = minOf(maxOf(f.draw.sp(15f), base * 0.65f), base * 0.85f, f.draw.px(heightDp * 0.3f))
        val namePx = f.draw.fitLines(shown.map { data.columnName(it) }, colPx, nameMax, f.draw.px(9f), false)
        val gap = f.draw.px(if (heightDp < 50) 1f else (heightDp * 0.04f).coerceIn(4f, 10f)).toInt()
        for (i in COLS.indices) {
            val prayer = shown.getOrNull(i)
            v.setViewVisibility(COLS[i], if (prayer == null) View.GONE else View.VISIBLE)
            if (prayer == null) continue
            val color = if (active == prayer) t.onAccent else if (prayer.extra) t.muted else t.fg
            f.highlight(v, COLS[i], active == prayer)
            f.text(v, COL_NAMES[i], data.columnName(prayer), color, namePx)
            f.text(v, COL_TIMES[i], prayer.at(today)?.let { time(it) }.orEmpty(), color, timePx)
            v.setViewPadding(COL_TIMES[i], 0, gap, 0, 0)
        }
    }

    private fun list(f: WidgetFrame, data: WidgetStore.Data, today: LongArray, state: PrayerNow, wanted: List<Prayer>): RemoteViews {
        val v = f.views(R.layout.widget_prayer_list)
        val t = f.style
        val withTitle = f.height >= 220
        v.setViewVisibility(R.id.widget_title, if (withTitle) View.VISIBLE else View.GONE)
        val widthPx = f.draw.px(f.width - 36f)
        val titleDp = (f.height * 0.05f).coerceIn(15f, 32f)
        val titlePx = f.draw.fitLine(data.location, widthPx, minOf(f.draw.sp(titleDp), f.draw.px(titleDp * 1.2f)), f.draw.px(11f), true)
        f.text(v, R.id.widget_title, data.location, t.fg, titlePx)
        val room = f.height - 16f - if (withTitle) titleDp * 1.4f + 10f else 0f
        val shown = PrayerTimeline.window(wanted, state.current, maxOf((room / ROW_DP).toInt(), 5))
        val active = active(state, shown)
        val rowDp = room / shown.size
        val names = shown.map { "${data.name(it)}   00:00" }
        val maxPx = minOf(f.draw.px(rowDp * 0.55f), maxOf(f.draw.sp(20f), f.draw.px(rowDp * 0.42f)))
        val px = f.draw.fitLines(names, widthPx, maxPx, f.draw.px(9f), true)
        for (i in ROWS.indices) {
            val prayer = shown.getOrNull(i)
            v.setViewVisibility(ROWS[i], if (prayer == null) View.GONE else View.VISIBLE)
            if (prayer == null) continue
            val color = if (active == prayer) t.onAccent else if (prayer.extra) t.muted else t.fg
            f.highlight(v, ROWS[i], active == prayer)
            f.text(v, ROW_NAMES[i], data.name(prayer), color, px)
            f.text(v, ROW_TIMES[i], prayer.at(today)?.let { time(it) }.orEmpty(), color, px)
        }
        return v
    }

    companion object {
        /** Vaktin saatiyle birlikte okunduğu en dar sütun ve en kısa satır. */
        private const val COLUMN_DP = 40
        private const val ROW_DP = 20f
        private val COLS = intArrayOf(R.id.col_0, R.id.col_1, R.id.col_2, R.id.col_3, R.id.col_4, R.id.col_5, R.id.col_6)
        private val COL_NAMES = intArrayOf(
            R.id.col_name_0, R.id.col_name_1, R.id.col_name_2, R.id.col_name_3, R.id.col_name_4, R.id.col_name_5, R.id.col_name_6
        )
        private val COL_TIMES = intArrayOf(
            R.id.col_time_0, R.id.col_time_1, R.id.col_time_2, R.id.col_time_3, R.id.col_time_4, R.id.col_time_5, R.id.col_time_6
        )
        private val ROWS = intArrayOf(R.id.row_0, R.id.row_1, R.id.row_2, R.id.row_3, R.id.row_4, R.id.row_5, R.id.row_6)
        private val ROW_NAMES = intArrayOf(
            R.id.row_name_0, R.id.row_name_1, R.id.row_name_2, R.id.row_name_3, R.id.row_name_4, R.id.row_name_5, R.id.row_name_6
        )
        private val ROW_TIMES = intArrayOf(
            R.id.row_time_0, R.id.row_time_1, R.id.row_time_2, R.id.row_time_3, R.id.row_time_4, R.id.row_time_5, R.id.row_time_6
        )

        private fun asList(width: Int, height: Int): Boolean = when {
            width < 250 -> height >= 130
            height < 200 -> false
            else -> width < 330 || (height >= 260 && width < height * 1.4f)
        }

        /** Kullanıcı seçim yapmadıysa gün doğumu yalnızca büyük listede görünür. */
        fun sunriseByDefault(width: Int, height: Int): Boolean = asList(width, height) && height >= 220

        /** Geri sayımın durmayacağı vakitler: kullanıcının istemedikleri. */
        fun skipped(config: WidgetConfig): Set<Prayer> = setOfNotNull(
            Prayer.SUNRISE.takeIf { config.showSunrise == false },
            Prayer.DUHA.takeIf { !config.showDuha }
        )

        fun emptyPrayer(f: WidgetFrame): RemoteViews = f.views(R.layout.widget_message).apply {
            f.text(this, R.id.widget_message, Txt.get(f.lang, "openApp"), f.style.fg, f.draw.sp(14f))
            setOnClickPendingIntent(R.id.widget_root, openApp(f.context, 31, "times"))
        }
    }
}

// ---- 3B: Şimdiki ve Sonraki Vakit -------------------------------------------

class NextPrayerWidget : BaseWidget() {
    override fun render(frame: WidgetFrame): RemoteViews {
        val now = System.currentTimeMillis()
        val data = WidgetStore.data(frame.context)
        val state = data?.let { PrayerTimeline.at(it.days, now, PrayerTimesWidget.skipped(frame.config)) }
        if (data == null || state == null) return PrayerTimesWidget.emptyPrayer(frame)
        val v = when {
            frame.width >= 250 && frame.height >= 100 && frame.height < frame.width * 0.82f -> wide(frame, data, state, now)
            frame.height >= 130 -> square(frame, data, state, now)
            frame.width >= 200 && frame.height < 75 -> line(frame, data, state, now)
            else -> small(frame, data, state, now)
        }
        v.setOnClickPendingIntent(R.id.widget_root, openApp(frame.context, 31, "times"))
        return v
    }

    private fun wide(f: WidgetFrame, data: WidgetStore.Data, state: PrayerNow, now: Long): RemoteViews {
        val v = f.views(R.layout.widget_next_wide)
        val t = f.style
        val inner = f.draw.px(f.width - 36f)
        // Yüksek widget'ta yazılar da büyür.
        val grow = (f.height / 130f).coerceIn(1f, 4f)
        val small = f.draw.sp(14f * f.grow(260, 130)).coerceAtMost(f.draw.px(f.height * 0.12f))
        val name = data.name(state.current)
        f.text(v, R.id.next_now_label, Txt.get(f.lang, "now"), t.muted, small * f.draw.up)
        f.text(v, R.id.next_now_name, name, t.fg, f.draw.fitLine(name, inner * 0.42f, minOf(f.draw.sp(26f * grow), f.draw.px(f.height * 0.22f)), f.draw.px(13f), true))
        val since = "${data.since} ${time(state.sinceMs)}".trim()
        f.text(v, R.id.next_since, since, t.muted, f.draw.fitLine(since, inner * 0.42f, small, f.draw.px(10f), false))
        val next = "${data.name(state.next)} ${time(state.nextMs)}"
        f.text(v, R.id.next_name, next, t.muted, f.draw.fitLine(next, inner * 0.52f, small, f.draw.px(10f), false))
        f.countdown(
            v, state.nextMs, t.fg,
            f.draw.fitLine(countdownSample(state.nextMs - now), inner * 0.52f, minOf(f.draw.sp(34f * grow), f.draw.px(f.height * 0.28f)), f.draw.px(16f), true)
        )
        v.setImageViewBitmap(R.id.next_bar, f.draw.bar(inner.toInt(), f.draw.px(8f).toInt(), state.fraction(now), t.accentText, t.track))
        return v
    }

    /** Tek satırlık geniş boyut: solda etiket, sağda geri sayım. */
    private fun line(f: WidgetFrame, data: WidgetStore.Data, state: PrayerNow, now: Long): RemoteViews {
        val v = f.views(R.layout.widget_next_line)
        val t = f.style
        val inner = f.draw.px(f.width - 32f)
        val label = data.until(state.next)
        val grow = (f.height / 48f).coerceAtLeast(1f)
        f.text(v, R.id.widget_until, label, t.muted, f.draw.fitLine(label, inner * 0.52f, minOf(f.draw.sp(16f * grow), f.draw.px(f.height * 0.36f)), f.draw.px(10f), false))
        f.countdown(
            v, state.nextMs, t.fg,
            f.draw.fitLine(countdownSample(state.nextMs - now), inner * 0.44f, minOf(f.draw.sp(28f * grow), f.draw.px(f.height * 0.55f)), f.draw.px(13f), true)
        )
        return v
    }

    private fun square(f: WidgetFrame, data: WidgetStore.Data, state: PrayerNow, now: Long): RemoteViews {
        val v = f.views(R.layout.widget_next_square)
        val t = f.style
        val inner = f.draw.px(f.width - 32f)
        val grow = f.grow(160, 160)
        val small = f.draw.sp(14f * grow).coerceAtMost(f.draw.px(f.height * 0.1f))
        val name = data.name(state.current)
        f.text(v, R.id.next_now_label, Txt.get(f.lang, "now"), t.muted, small * f.draw.up)
        f.text(v, R.id.next_now_name, name, t.fg, f.draw.fitLine(name, inner, minOf(f.draw.sp(22f * grow), f.draw.px(f.height * 0.15f)), f.draw.px(12f), true))
        v.setImageViewBitmap(R.id.next_bar, f.draw.bar(inner.toInt(), f.draw.px(6f).toInt(), state.fraction(now), t.accentText, t.track))
        val next = "${data.name(state.next)} ${time(state.nextMs)}"
        f.text(v, R.id.next_name, next, t.muted, f.draw.fitLine(next, inner, small, f.draw.px(9f), false))
        f.countdown(
            v, state.nextMs, t.fg,
            f.draw.fitLine(countdownSample(state.nextMs - now), inner * 0.96f, minOf(f.draw.sp(36f * grow), f.draw.px(f.height * 0.22f)), f.draw.px(14f), true)
        )
        return v
    }

    private fun small(f: WidgetFrame, data: WidgetStore.Data, state: PrayerNow, now: Long): RemoteViews {
        val v = f.views(R.layout.widget_next_small)
        val t = f.style
        val inner = f.draw.px(f.width - 28f)
        val label = data.until(state.next)
        val grow = f.grow(130, 90)
        f.text(v, R.id.widget_until, label, t.muted, f.draw.fitLine(label, inner, minOf(f.draw.sp(14f * grow), f.draw.px(f.height * 0.2f)), f.draw.px(9f), false))
        f.countdown(
            v, state.nextMs, t.fg,
            f.draw.fitLine(countdownSample(state.nextMs - now), inner * 0.96f, minOf(f.draw.sp(32f * grow), f.draw.px(f.height * 0.4f)), f.draw.px(13f), true)
        )
        return v
    }
}

// ---- 4B: Günlük Ödevler -----------------------------------------------------

class TasksWidget : BaseWidget() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == ACTION_TOGGLE) {
            WidgetStore.toggleTask(context, intent.getIntExtra(EXTRA_INDEX, -1))
            WidgetUpdater.update(context, TasksWidget::class.java)
            ZikrNativePlugin.emitTasks()
            return
        }
        super.onReceive(context, intent)
    }

    override fun render(frame: WidgetFrame): RemoteViews {
        val tasks = WidgetStore.tasks(frame.context)
        if (tasks.items.isEmpty()) return PrayerTimesWidget.emptyPrayer(frame)
        return if (rowHeight(frame, tasks) < 28f) small(frame, tasks) else list(frame, tasks)
    }

    private fun rowHeight(f: WidgetFrame, tasks: WidgetStore.Tasks): Float = (f.height - 30f - 20f * grow(f, tasks)) / tasks.items.size

    private fun grow(f: WidgetFrame, tasks: WidgetStore.Tasks): Float = f.growArea(300, 50 + 52 * tasks.items.size, 3f)

    private fun small(f: WidgetFrame, tasks: WidgetStore.Tasks): RemoteViews {
        val v = f.views(R.layout.widget_tasks_small)
        val t = f.style
        val label = Txt.get(f.lang, if (f.width >= 220) "tasks" else "tasksShort")
        val count = "${tasks.doneCount}/${tasks.items.size}"
        val inner = f.draw.px(f.width - 32f)
        val grow = f.grow(203, 80)
        f.text(v, R.id.tasks_count, count, t.fg, f.draw.fitLine(count, inner * 0.36f, minOf(f.draw.sp(26f * grow), f.draw.px(f.height * 0.34f)), f.draw.px(12f), true))
        f.text(v, R.id.widget_title, label, t.muted, f.draw.fitLine(label, inner * 0.6f, minOf(f.draw.sp(15f * grow), f.draw.px(f.height * 0.3f)), f.draw.px(9f), false))
        v.setImageViewBitmap(
            R.id.next_bar,
            f.draw.bar(f.draw.px(f.width - 32f).toInt(), f.draw.px(8f).toInt(), tasks.doneCount.toFloat() / tasks.items.size, t.accentText, t.track)
        )
        v.setOnClickPendingIntent(R.id.widget_root, openApp(f.context, 32, "tasbeeh", "ek"))
        return v
    }

    private fun list(f: WidgetFrame, tasks: WidgetStore.Tasks): RemoteViews {
        val v = f.views(R.layout.widget_tasks)
        val t = f.style
        val wide = f.width >= 250
        val grow = grow(f, tasks)
        val inner = f.draw.px(f.width - 40f)
        val title = Txt.get(f.lang, if (wide) "tasks" else "tasksShort")
        f.text(v, R.id.widget_title, title, t.fg, f.draw.fitLine(title, inner * 0.55f, f.draw.sp((if (wide) 17f else 14f) * grow), f.draw.px(11f), true))
        val count = "${tasks.doneCount}/${tasks.items.size}" + if (wide) " ${Txt.get(f.lang, "tasksDone")}" else ""
        f.text(v, R.id.tasks_count, count, t.muted, f.draw.fitLine(count, inner * 0.42f, f.draw.sp(14f * grow), f.draw.px(11f), false))
        v.removeAllViews(R.id.tasks_container)
        val rowDp = rowHeight(f, tasks)
        val basePx = f.draw.sp(if (wide) 17f else 15f)
        val maxPx = minOf(basePx * grow, f.draw.px(if (rowDp < 40f) rowDp * 0.5f else maxOf(rowDp * 0.34f, 14f)))
        // Onay kutusu yazıyla aynı oranda büyür; bunu yalnızca Android 12 ve üstü yapabiliyor.
        fun checkDp(textPx: Float) =
            CHECK_DP * if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) (textPx / basePx).coerceAtLeast(1f) else 1f
        val textPx = tasks.items.map { task ->
            fun room(size: Float): Float {
                val arabic = if (wide && task.arabic.isNotEmpty()) f.draw.width(task.arabic, size * 1.25f, false) * 1.05f + f.draw.px(8f) else 0f
                return inner - f.draw.px(checkDp(size) + 8f) - arabic
            }
            fun fit(limit: Float, lines: Int) = f.draw.fitBlock(task.text, f.draw.px(rowDp) * 0.95f, limit, f.draw.px(11f), lines, ::room)
            // Yazı büyürken üç satıra bölünmesin; üçüncü satır yalnızca dar veya çok uzun widget'ta kullanılır.
            maxOf(fit(maxPx, 2), fit(if (rowDp >= 130f) maxPx else minOf(maxPx, basePx), TASK_LINES))
        }.minOrNull() ?: maxPx
        tasks.items.forEachIndexed { i, task ->
            val row = RemoteViews(f.context.packageName, R.layout.widget_task_item)
            val done = i in tasks.checked
            row.setImageViewResource(R.id.task_check, if (done) R.drawable.ic_widget_check_on else R.drawable.ic_widget_check_off)
            f.tint(row, R.id.task_check)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                row.setViewLayoutWidth(R.id.task_check, checkDp(textPx), TypedValue.COMPLEX_UNIT_DIP)
                row.setViewLayoutHeight(R.id.task_check, checkDp(textPx), TypedValue.COMPLEX_UNIT_DIP)
            }
            f.text(row, R.id.task_text, task.text, t.fg, textPx)
            row.setViewVisibility(R.id.task_arabic, if (wide && task.arabic.isNotEmpty()) View.VISIBLE else View.GONE)
            f.text(row, R.id.task_arabic, task.arabic, t.accentText, textPx * 1.25f)
            row.setOnClickPendingIntent(R.id.task_row, toggleIntent(f.context, i))
            v.addView(R.id.tasks_container, row)
        }
        v.setOnClickPendingIntent(R.id.tasks_header, openApp(f.context, 32, "tasbeeh", "ek"))
        return v
    }

    private fun toggleIntent(context: Context, index: Int): PendingIntent = PendingIntent.getBroadcast(
        context,
        400 + index,
        Intent(context, TasksWidget::class.java).setAction(ACTION_TOGGLE).putExtra(EXTRA_INDEX, index),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    companion object {
        private const val ACTION_TOGGLE = "app.namazvezikir.android.WIDGET_TOGGLE_TASK"
        private const val EXTRA_INDEX = "index"

        /** widget_task_item içindeki simge boyu ve maxLines ile aynı. */
        private const val CHECK_DP = 26f
        private const val TASK_LINES = 3
    }
}

// ---- 4A: Kur'an'dan Bir Ayet ------------------------------------------------------

class AyahWidget : BaseWidget() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == ACTION_REFRESH) {
            val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0)
            val app = context.applicationContext
            WidgetConfig.of(app, id).slot = ""
            // Metinler ilk okunuşta büyük olduğu için arka planda.
            val pending = goAsync()
            Thread {
                try {
                    QuranStore.ensure(app)
                    draw(app, AppWidgetManager.getInstance(app), id)
                } finally {
                    pending.finish()
                }
            }.start()
            return
        }
        super.onReceive(context, intent)
    }

    override fun prepare(context: Context, id: Int, sizes: List<Pair<Int, Int>>) {
        val config = WidgetConfig.of(context, id)
        val time = currentSlot(context, config.interval) + "|" + WidgetStore.lang(context) + "|"
        val slot = time + config.style.size
        val frames = sizes.map { (w, h) -> WidgetFrame(context, id, w, h) }
        val draw = frames.firstOrNull()?.draw ?: return
        fun boxes(minSp: Float) = frames.map { box(it, minSp) }
        val normal = boxes(WidgetDraw.MIN_SP)
        // Yazı boyutu artırıldıysa, o boyutta sığacak kadar kısa bir ayet aranır.
        val wanted = if (draw.up > 1f) boxes(WidgetDraw.MIN_SP * draw.up) else normal
        val existing = config.verse
        if (existing != null && config.slot.startsWith(time)) {
            if (fitsAll(draw, config, existing, if (config.slot == slot) normal else wanted)) {
                config.slot = slot
                return
            }
        }
        // Önce seçilen metinlerin hepsinin sığdığı bir ayet aranır; bulunmazsa en azından meali sığan.
        val lang = WidgetStore.lang(context)
        for (boxes in listOf(wanted, normal).distinct()) {
            config.verse = QuranStore.pick(context, lang, false) { v ->
                boxes.all { draw.fitsWhole(v, config.showArabic, config.showTranslit, config.showMeal, it) }
            } ?: QuranStore.pick(context, lang, true) { fitsAll(draw, config, it, boxes) } ?: continue
            config.slot = slot
            return
        }
    }

    private fun fitsAll(draw: WidgetDraw, c: WidgetConfig, v: Verse, boxes: List<WidgetDraw.Box>): Boolean =
        boxes.all { draw.fitAyah(v, c.showArabic, c.showTranslit, c.showMeal, it) != null }

    override fun render(frame: WidgetFrame): RemoteViews {
        val verse = frame.config.verse
        if (verse == null) {
            QuranStore.ensure(frame.context)
            return frame.views(R.layout.widget_message).apply {
                val key = when {
                    QuranStore.isReady(frame.context, frame.lang) -> "ayahSmall"
                    QuranStore.hasNetwork(frame.context) -> "ayahLoading"
                    else -> "ayahNoNet"
                }
                val px = minOf(frame.draw.sp(14f), frame.draw.px(frame.height * 0.22f))
                frame.text(this, R.id.widget_message, Txt.get(frame.lang, key), frame.style.fg, px)
                setOnClickPendingIntent(R.id.widget_root, refreshIntent(frame.context, frame.id))
            }
        }
        val v = frame.views(R.layout.widget_ayah)
        val t = frame.style
        val c = frame.config
        val box = box(frame, WidgetDraw.MIN_SP)
        val fit = frame.draw.fitAyah(verse, c.showArabic, c.showTranslit, c.showMeal, box)
            ?: WidgetDraw.AyahFit(frame.draw.sp(WidgetDraw.MIN_SP), false, false, true)
        val data = WidgetStore.data(frame.context)
        val headGrow = grow(frame).coerceAtMost(1.6f)
        val head = frame.draw.sp(14f * headGrow).coerceAtMost(frame.draw.px(16f * headGrow))
        val surah = data?.surah(verse.surah) ?: verse.surah.toString()
        val number = if (frame.width < 220) "${verse.ayah}" else "${verse.ayah}. ${Txt.get(frame.lang, "ayah")}"
        // Çok dar widget'ta yenileme düğmesi, sure adı kısalmasın diye yerini yazıya bırakır.
        val line = surah + number
        val smallest = frame.draw.px(9f)
        val withButton = frame.draw.px(frame.width - 74f)
        val button = frame.draw.width(line, smallest, true) * 1.02f <= withButton
        val headPx = frame.draw.fitLine(line, if (button) withButton else frame.draw.px(frame.width - 44f), head, smallest, true)
        v.setViewVisibility(R.id.ayah_refresh, if (button) View.VISIBLE else View.GONE)
        frame.text(v, R.id.ayah_surah, surah, t.accentText, headPx)
        frame.text(v, R.id.ayah_number, number, t.accentText, headPx)
        frame.tint(v, R.id.ayah_refresh)
        v.setContentDescription(R.id.ayah_refresh, Txt.get(frame.lang, "refresh"))
        v.setViewVisibility(R.id.ayah_arabic, if (fit.arabic) View.VISIBLE else View.GONE)
        if (fit.arabic) {
            v.setImageViewBitmap(R.id.ayah_arabic, frame.draw.arabicBitmap(verse.arabic, frame.shown(fit.textPx), t.fg, box.width))
            v.setContentDescription(R.id.ayah_arabic, verse.arabic)
        }
        v.setViewVisibility(R.id.ayah_translit, if (fit.translit) View.VISIBLE else View.GONE)
        frame.text(v, R.id.ayah_translit, verse.translit, t.muted, fit.textPx * WidgetDraw.TRANSLIT_SCALE)
        v.setViewVisibility(R.id.ayah_meal, if (fit.meal) View.VISIBLE else View.GONE)
        frame.text(v, R.id.ayah_meal, verse.meal, t.fg, fit.textPx)
        v.setOnClickPendingIntent(R.id.ayah_refresh, refreshIntent(frame.context, frame.id))
        v.setOnClickPendingIntent(R.id.widget_root, openApp(frame.context, 1000 + frame.id, "quran", null, verse.page))
        return v
    }

    /** Başlık ve kenar boşlukları çıkınca metne kalan alan ve bu alana yakışan en büyük yazı. */
    private fun box(f: WidgetFrame, minSp: Float) = WidgetDraw.Box(
        f.draw.px(f.width - 36f).toInt(), f.draw.px(f.height - 58f).toInt(), minSp, WidgetDraw.MAX_SP * grow(f) * f.draw.up
    )

    private fun grow(f: WidgetFrame): Float = f.growArea(349, 220, 2.6f)

    private fun refreshIntent(context: Context, id: Int): PendingIntent = PendingIntent.getBroadcast(
        context,
        id,
        Intent(context, AyahWidget::class.java).setAction(ACTION_REFRESH).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    private fun currentSlot(context: Context, interval: String): String {
        val now = System.currentTimeMillis()
        return when (interval) {
            WidgetConfig.INTERVAL_HOURLY -> SimpleDateFormat("yyyy-MM-dd HH", Locale.US).format(Date(now))
            WidgetConfig.INTERVAL_PRAYER ->
                WidgetStore.data(context)?.let { lastPrayer(it.days, now) }?.toString()
                    ?: SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(now))
            else -> SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(now))
        }
    }

    /** Ayet altı vakitte değişir; kuşluk girince ayrıca değişmez. */
    private fun lastPrayer(days: List<LongArray>, now: Long): Long? = days.flatMap { it.asList() }.filter { it <= now }.maxOrNull()

    companion object {
        private const val ACTION_REFRESH = "app.namazvezikir.android.WIDGET_REFRESH_AYAH"
    }
}
