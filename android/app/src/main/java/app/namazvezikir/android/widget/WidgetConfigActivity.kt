package app.namazvezikir.android.widget

import android.app.Activity
import android.app.AlertDialog
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputFilter
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.Button
import android.widget.CompoundButton
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.ScrollView
import android.widget.SeekBar
import android.widget.Switch
import android.widget.TextView
import app.namazvezikir.android.Txt

/**
 * Widget tasarım ekranı. Üstte telefonun duvar kâğıdı önünde canlı önizleme, altta ayarlar.
 * Var olan bir widget için ana ekrandan veya uygulamadan, yeni widget için uygulamadan açılır.
 * Değişiklikler kaydedilene kadar [WidgetConfig.DRAFT] üzerinde tutulur.
 */
class WidgetConfigActivity : Activity() {
    private var id = AppWidgetManager.INVALID_APPWIDGET_ID
    private lateinit var kind: WidgetUpdater.Kind
    private lateinit var draft: WidgetConfig
    private lateinit var style: WidgetStyle
    private lateinit var lang: String
    private lateinit var stage: FrameLayout
    private var size = 320 to 180

    /** Bir ayar değişince görünümünü tazeleyecek parçalar. */
    private val watchers = ArrayList<() -> Unit>()
    private val handler = Handler(Looper.getMainLooper())
    private val drawPreview = Runnable { showPreview() }

    private val isNew get() = id == AppWidgetManager.INVALID_APPWIDGET_ID

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        id = intent?.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id) ?: id
        // Kullanıcı geri dönerse widget eklenmemiş sayılır.
        setResult(RESULT_CANCELED, result())
        val manager = AppWidgetManager.getInstance(this)
        val provider = if (isNew) null else manager.getAppWidgetInfo(id)?.provider?.className
        val found = WidgetUpdater.ALL.firstOrNull { if (isNew) it.key == intent?.getStringExtra(EXTRA_KIND) else it.type.name == provider }
        if (found == null) {
            finish()
            return
        }
        kind = found
        lang = WidgetStore.lang(this)
        // Yeni widget son tasarımdan devam eder; ayet gibi içerikler yeniden seçilir.
        if (savedInstanceState == null && !isNew) WidgetConfig.copy(this, id, WidgetConfig.DRAFT)
        draft = WidgetConfig.of(this, WidgetConfig.DRAFT)
        if (savedInstanceState == null && isNew) draft.slot = ""
        style = draft.style
        size = if (isNew) firstSize() else kind.create().currentSize(manager.getAppWidgetOptions(id))
        setContentView(build())
        change(style)
    }

    override fun onDestroy() {
        handler.removeCallbacks(drawPreview)
        super.onDestroy()
    }

    private fun firstSize(): Pair<Int, Int> {
        val look = Look.of(kind.key).firstOrNull { it.key == draft.look }
        return when {
            look != null -> look.width to look.height
            kind.key == CalendarWidget.KEY -> 320 to 290
            kind.key == ClockWidget.KEY || kind.key == RamadanWidget.KEY -> 320 to 160
            else -> SIZES[if (kind.key == "next") 1 else 2].second
        }
    }

    private fun result() = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)

    private fun change(next: WidgetStyle) {
        style = next
        draft.style = next
        refresh()
    }

    private fun refresh() {
        watchers.forEach { it() }
        handler.removeCallbacks(drawPreview)
        handler.postDelayed(drawPreview, 40)
    }

    // ---- Önizleme -----------------------------------------------------------

    private fun showPreview() {
        if (stage.width == 0) {
            handler.postDelayed(drawPreview, 40)
            return
        }
        val (w, h) = size
        val view = try {
            kind.create().preview(this, WidgetConfig.DRAFT, w, h).apply(applicationContext, stage)
        } catch (_: Exception) {
            return
        }
        val width = dp(w)
        val height = dp(h)
        val fit = minOf(1f, (stage.width - dp(24)) / width.toFloat(), (stage.height - dp(12)) / height.toFloat())
        view.scaleX = fit
        view.scaleY = fit
        stage.removeAllViews()
        stage.addView(view, FrameLayout.LayoutParams(width, height, Gravity.CENTER))
    }

    /** Önizlemeye dokununca widget'ın düğmeleri çalışmasın. */
    private class Stage(context: Context) : FrameLayout(context) {
        override fun onInterceptTouchEvent(event: MotionEvent): Boolean = true
    }

    /** Seçilen görünüm, kendine yakışan boyutta önizlenir. */
    private fun lookChips(looks: List<Look>): View {
        val names = listOf(Txt.get(lang, "lookAuto")) + looks.map { Txt.get(lang, it.label) }
        return chips(names, { i -> draft.look == if (i == 0) "" else looks[i - 1].key }) { i ->
            draft.look = if (i == 0) "" else looks[i - 1].key
            if (i > 0 && isNew) size = looks[i - 1].width to looks[i - 1].height
            refresh()
        }
    }

    private fun sizeChips(): View {
        val sizes = if (kind.key == ClockWidget.KEY || Look.of(kind.key).isNotEmpty()) CELL_SIZES.filter { kind.key == ClockWidget.KEY || it.second.first >= 110 } else SIZES
        val options = (if (isNew) emptyList() else listOf("cfgNow" to size)) + sizes
        return chips(options.map { (label, _) -> Txt.get(lang, label) }, { options[it].second == size }) {
            size = options[it].second
            refresh()
        }
    }

    // ---- Ekran --------------------------------------------------------------

    private fun build(): View {
        stage = Stage(this).apply {
            contentDescription = Txt.get(lang, "cfgPreview")
            clipChildren = false
        }
        val settings = column(16, 4, 16, 20)
        val looks = Look.of(kind.key)
        if (looks.isNotEmpty()) settings.addView(card("cfgLook", lookChips(looks), hint("cfgLookHint")))
        settings.addView(card("cfgPresets", presets()))
        settings.addView(
            card(
                "cfgBg",
                colors("cfgBg", BACKGROUNDS, { style.bg }) { change(style.copy(bg = it)) },
                slider("cfgBg", "cfgOpacity", 0..100, { style.bgOpacity }) { change(style.copy(bgOpacity = it)) }
            )
        )
        settings.addView(
            card(
                "cfgText",
                label("cfgFont"),
                chips(WidgetFont.values().map { Txt.get(lang, it.label) }, { WidgetFont.values()[it] == style.font }, { WidgetFont.values()[it].face(false) }) {
                    change(style.copy(font = WidgetFont.values()[it]))
                },
                slider("cfgText", "cfgSize", WidgetStyle.SIZES, { style.size }) { change(style.copy(size = it)) },
                hint("cfgSizeHint"),
                label("cfgColor"),
                colors("cfgText", TEXTS, { style.text }) { change(style.copy(text = it)) },
                slider("cfgText", "cfgOpacity", WidgetStyle.TEXT_OPACITIES, { style.textOpacity }) { change(style.copy(textOpacity = it)) },
                contrastWarning()
            )
        )
        settings.addView(
            card(
                "cfgAccent",
                hint("cfgAccentHint"),
                colors("cfgAccent", ACCENTS, { style.accent }) { change(style.copy(accent = it)) },
                slider("cfgAccent", "cfgOpacity", WidgetStyle.TEXT_OPACITIES, { style.accentOpacity }) { change(style.copy(accentOpacity = it)) }
            )
        )
        if (kind.type == PrayerTimesWidget::class.java || kind.type == NextPrayerWidget::class.java) {
            settings.addView(
                card(
                    "cfgTimes",
                    toggle("cfgSunrise", { draft.showSunrise ?: sunriseByDefault() }) { draft.showSunrise = it },
                    toggle("cfgDuha", { draft.showDuha }) { draft.showDuha = it },
                    hint("cfgTimesHint")
                )
            )
        }
        if (kind.type == AyahWidget::class.java) {
            settings.addView(
                card(
                    "cfgShow",
                    toggle("cfgArabic", { draft.showArabic }) { draft.showArabic = it },
                    toggle("cfgTranslit", { draft.showTranslit }) { draft.showTranslit = it },
                    toggle("cfgMeal", { draft.showMeal }) { draft.showMeal = it }
                )
            )
            settings.addView(card("cfgInterval", intervals()))
        }

        if (kind.key == ClockWidget.KEY) {
            val options = listOf("clock" to "tinyClock", "dates" to "tinyDates", "all" to "tinyAll", "left" to "tinyLeft")
            settings.addView(
                card(
                    "cfgTiny",
                    chips(options.map { Txt.get(lang, it.second) }, { options[it].first == draft.tiny }) {
                        draft.tiny = options[it].first
                        size = 72 to 72
                        refresh()
                    },
                    hint("cfgTinyHint")
                )
            )
        }

        val panel = column(0, 10, 0, 0).apply {
            background = GradientDrawable().apply {
                setColor(PANEL)
                val r = dp(24).toFloat()
                cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f)
            }
            addView(heading(Txt.get(lang, if (isNew) "cfgNew" else "cfgTitle"), 20f).apply { setPadding(dp(20), dp(6), dp(20), dp(2)) })
            addView(ScrollView(this@WidgetConfigActivity).apply { addView(settings) }, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
            addView(
                saveButton(),
                LinearLayout.LayoutParams(MATCH_PARENT, dp(54)).apply { setMargins(dp(16), dp(8), dp(16), dp(14)) }
            )
        }
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            fitsSystemWindows = true
            addView(stage, LinearLayout.LayoutParams(MATCH_PARENT, 0, 2f).apply { topMargin = dp(8) })
            addView(sizeChips(), LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply {
                gravity = Gravity.CENTER_HORIZONTAL
                setMargins(dp(8), dp(4), dp(8), dp(10))
            })
            addView(panel, LinearLayout.LayoutParams(MATCH_PARENT, 0, 3f))
        }
    }

    private fun sunriseByDefault() =
        kind.type == NextPrayerWidget::class.java || PrayerTimesWidget.sunriseByDefault(size.first, size.second)

    private fun saveButton() = Button(this).apply {
        text = Txt.get(lang, if (isNew) "cfgAdd" else "cfgSave")
        isAllCaps = false
        textSize = 17f
        setTextColor(Color.WHITE)
        typeface = Typeface.DEFAULT_BOLD
        background = rounded(GREEN, 27)
        setOnClickListener { if (isNew) addToHome() else save() }
    }

    private fun save() {
        WidgetConfig.copy(this, WidgetConfig.DRAFT, id)
        setResult(RESULT_OK, result())
        WidgetUpdater.updateAll(applicationContext)
        finish()
    }

    private fun addToHome() {
        WidgetConfig.offerDraft(this, kind.type)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = AppWidgetManager.getInstance(this)
            val extras = Bundle().apply {
                putParcelable(AppWidgetManager.EXTRA_APPWIDGET_PREVIEW, kind.create().pinPreview(this@WidgetConfigActivity, WidgetConfig.DRAFT))
            }
            val shown = try {
                manager.isRequestPinAppWidgetSupported &&
                    manager.requestPinAppWidget(ComponentName(this, kind.type), extras, null as PendingIntent?)
            } catch (_: Exception) {
                false
            }
            if (shown) {
                finish()
                return
            }
        }
        AlertDialog.Builder(this)
            .setMessage(Txt.get(lang, "cfgManual"))
            .setPositiveButton(Txt.get(lang, "cfgOk")) { _, _ -> finish() }
            .show()
    }

    // ---- Parçalar -----------------------------------------------------------

    private fun presets(): View = scrollRow(
        WidgetTheme.values().map { theme ->
            val look = theme.style
            val tile = LinearLayout(this).apply {
                gravity = Gravity.CENTER
                addView(heading("Aa", 18f).apply { setTextColor(look.text) })
                addView(
                    View(this@WidgetConfigActivity).apply { background = rounded(look.accent, 5) },
                    LinearLayout.LayoutParams(dp(10), dp(10)).apply { leftMargin = dp(7) }
                )
            }
            LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER_HORIZONTAL
                isClickable = true
                contentDescription = Txt.get(lang, theme.label)
                addView(tile, LinearLayout.LayoutParams(dp(84), dp(52)))
                addView(TextView(this@WidgetConfigActivity).apply {
                    text = Txt.get(lang, theme.label)
                    textSize = 13f
                    setTextColor(INK)
                    gravity = Gravity.CENTER
                    setPadding(0, dp(5), 0, 0)
                })
                // Yazı tipi ve boyutu kullanıcının seçtiği gibi kalır.
                setOnClickListener { change(look.copy(font = style.font, size = style.size)) }
                watchers.add {
                    val on = style.copy(font = look.font, size = look.size) == look
                    // Saydam görünümün örneği, arkası belli olsun diye gri zeminde durur.
                    tile.background = rounded(if (look.bgOpacity == 0) SAMPLE_GREY else look.bg, 14, if (on) GREEN else LINE, if (on) 3 else 1)
                    isSelected = on
                }
            }
        }
    )

    private fun colors(name: String, options: List<String>, current: () -> Int, pick: (Int) -> Unit): View {
        fun dot(description: String, color: () -> Int, selected: () -> Boolean, click: () -> Unit) = TextView(this).apply {
            gravity = Gravity.CENTER
            textSize = 18f
            contentDescription = description
            setOnClickListener { click() }
            watchers.add {
                val on = selected()
                background = rounded(color(), 20, if (on) GREEN else LINE, if (on) 4 else 1)
                isSelected = on
            }
        }
        fun rgb(color: Int) = color and 0xFFFFFF
        val listed = options.map { Color.parseColor(it) }
        val views = listed.map { color ->
            dot("${Txt.get(lang, name)} ${WidgetStyle.hex(color)}", { color }, { rgb(current()) == rgb(color) }) { pick(color) }
        }
        val isOther = { listed.none { rgb(it) == rgb(current()) } }
        val other = dot("${Txt.get(lang, name)}: ${Txt.get(lang, "cfgCustom")}", { if (isOther()) current() else Color.WHITE }, isOther) {
            colorDialog(current(), pick)
        }.apply {
            text = "+"
            watchers.add { setTextColor(if (isOther() && WidgetStyle.contrast(Color.WHITE, current()) > 3f) Color.WHITE else INK) }
        }
        return scrollRow(views + other, 40, 40)
    }

    private fun colorDialog(start: Int, pick: (Int) -> Unit) {
        val hsv = FloatArray(3).also { Color.colorToHSV(start, it) }
        val sample = View(this)
        val code = EditText(this).apply {
            filters = arrayOf(InputFilter.LengthFilter(7))
            setSingleLine()
            contentDescription = Txt.get(lang, "cfgCustom")
        }
        val bars = listOf("cfgHue" to 360, "cfgSat" to 100, "cfgVal" to 100).map { (name, max) ->
            name to SeekBar(this).apply {
                this.max = max
                contentDescription = Txt.get(lang, name)
            }
        }
        fun show(fromCode: Boolean) {
            val color = Color.HSVToColor(hsv)
            sample.background = rounded(color, 14, LINE, 1)
            bars[0].second.progress = hsv[0].toInt()
            bars[1].second.progress = (hsv[1] * 100).toInt()
            bars[2].second.progress = (hsv[2] * 100).toInt()
            if (!fromCode) code.setText(WidgetStyle.hex(color))
        }
        bars.forEachIndexed { i, (_, bar) ->
            bar.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                override fun onProgressChanged(view: SeekBar, value: Int, byUser: Boolean) {
                    if (!byUser) return
                    hsv[i] = if (i == 0) value.toFloat().coerceAtMost(359f) else value / 100f
                    show(false)
                }

                override fun onStartTrackingTouch(view: SeekBar) = Unit
                override fun onStopTrackingTouch(view: SeekBar) = Unit
            })
        }
        fun typed(): Int? = try {
            code.text.toString().trim().let { if (it.startsWith("#")) it else "#$it" }.takeIf { it.length == 7 }?.let { Color.parseColor(it) }
        } catch (_: IllegalArgumentException) {
            null
        }
        val box = column(24, 16, 24, 0).apply {
            addView(sample, LinearLayout.LayoutParams(MATCH_PARENT, dp(56)))
            for ((name, bar) in bars) {
                addView(label(name))
                addView(bar, LinearLayout.LayoutParams(MATCH_PARENT, dp(36)))
            }
            addView(code)
        }
        show(false)
        AlertDialog.Builder(this)
            .setTitle(Txt.get(lang, "cfgCustom"))
            .setView(ScrollView(this).apply { addView(box) })
            .setPositiveButton(Txt.get(lang, "cfgOk")) { _, _ -> pick(typed() ?: Color.HSVToColor(hsv)) }
            .setNegativeButton(Txt.get(lang, "cfgCancel"), null)
            .show()
    }

    private fun slider(group: String, name: String, range: IntRange, current: () -> Int, set: (Int) -> Unit): View {
        val value = TextView(this).apply {
            textSize = 14f
            setTextColor(INK)
            gravity = Gravity.END
        }
        val bar = SeekBar(this).apply {
            max = (range.last - range.first) / STEP
            contentDescription = "${Txt.get(lang, group)}: ${Txt.get(lang, name)}"
            setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                override fun onProgressChanged(view: SeekBar, progress: Int, byUser: Boolean) {
                    if (byUser) set(range.first + progress * STEP)
                }

                override fun onStartTrackingTouch(view: SeekBar) = Unit
                override fun onStopTrackingTouch(view: SeekBar) = Unit
            })
        }
        watchers.add {
            value.text = if (lang == "tr") "%${current()}" else "${current()}%"
            bar.progress = (current() - range.first) / STEP
        }
        return column(0, 4, 0, 0).apply {
            addView(LinearLayout(this@WidgetConfigActivity).apply {
                addView(label(name), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                addView(value)
            })
            addView(bar, LinearLayout.LayoutParams(MATCH_PARENT, dp(40)))
        }
    }

    private fun chips(names: List<String>, selected: (Int) -> Boolean, face: (Int) -> Typeface = { Typeface.DEFAULT }, pick: (Int) -> Unit): View =
        scrollRow(
            names.mapIndexed { i, name ->
                TextView(this).apply {
                    text = name
                    textSize = 15f
                    typeface = face(i)
                    gravity = Gravity.CENTER
                    minHeight = dp(40)
                    setPadding(dp(16), 0, dp(16), 0)
                    setOnClickListener { pick(i) }
                    watchers.add {
                        val on = selected(i)
                        background = rounded(if (on) GREEN else Color.WHITE, 20, if (on) GREEN else LINE, 1)
                        setTextColor(if (on) Color.WHITE else INK)
                        isSelected = on
                    }
                }
            },
            WRAP_CONTENT, 40
        )

    private fun scrollRow(views: List<View>, widthDp: Int = WRAP_CONTENT, heightDp: Int = WRAP_CONTENT): View =
        HorizontalScrollView(this).apply {
            isHorizontalScrollBarEnabled = false
            addView(LinearLayout(this@WidgetConfigActivity).apply {
                setPadding(0, dp(4), 0, dp(4))
                for (v in views) addView(
                    v,
                    LinearLayout.LayoutParams(if (widthDp > 0) dp(widthDp) else widthDp, if (heightDp > 0) dp(heightDp) else heightDp)
                        .apply { rightMargin = dp(10) }
                )
            })
        }

    private fun contrastWarning(): View = hint("cfgLowContrast").apply {
        setTextColor(Color.parseColor("#B45309"))
        watchers.add {
            val hard = style.bgOpacity >= 60 && WidgetStyle.contrast(style.text, style.bg) < 3f
            visibility = if (hard) View.VISIBLE else View.GONE
        }
    }

    private fun toggle(key: String, current: () -> Boolean, set: (Boolean) -> Unit): View = Switch(this).apply {
        text = Txt.get(lang, key)
        textSize = 16f
        setTextColor(INK)
        minHeight = dp(48)
        gravity = Gravity.CENTER_VERTICAL
        val changed = CompoundButton.OnCheckedChangeListener { _, on ->
            set(on)
            // En az bir metin açık kalmalı.
            if (!draft.showArabic && !draft.showTranslit && !draft.showMeal) set(true)
            refresh()
        }
        // Düğme her zaman önizlemedekini söyler; kendiliğinden değişmesi seçim sayılmaz.
        watchers.add {
            setOnCheckedChangeListener(null)
            isChecked = current()
            setOnCheckedChangeListener(changed)
        }
    }

    private fun intervals(): View = RadioGroup(this).apply {
        listOf(
            WidgetConfig.INTERVAL_DAILY to "cfgDaily",
            WidgetConfig.INTERVAL_PRAYER to "cfgPrayer",
            WidgetConfig.INTERVAL_HOURLY to "cfgHourly"
        ).forEachIndexed { i, (key, name) ->
            addView(RadioButton(this@WidgetConfigActivity).apply {
                this.id = i + 1
                text = Txt.get(lang, name)
                textSize = 16f
                setTextColor(INK)
                minHeight = dp(48)
                isChecked = key == draft.interval
                setOnClickListener {
                    draft.interval = key
                    refresh()
                }
            })
        }
    }

    private fun card(title: String, vararg content: View): View = column(18, 14, 18, 12).apply {
        background = rounded(Color.WHITE, 20)
        addView(heading(Txt.get(lang, title), 16f).apply { setPadding(0, 0, 0, dp(4)) })
        for (v in content) addView(v, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
        layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(12) }
    }

    private fun column(left: Int, top: Int, right: Int, bottom: Int) = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(left), dp(top), dp(right), dp(bottom))
    }

    private fun label(key: String) = TextView(this).apply {
        text = Txt.get(lang, key)
        textSize = 14f
        setTextColor(INK)
        setPadding(0, dp(6), 0, 0)
    }

    private fun hint(key: String) = TextView(this).apply {
        text = Txt.get(lang, key)
        textSize = 13f
        setTextColor(Color.parseColor("#475569"))
        setPadding(0, 0, 0, dp(4))
    }

    private fun heading(value: String, size: Float) = TextView(this).apply {
        text = value
        textSize = size
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(INK)
    }

    private fun rounded(color: Int, radius: Int, line: Int = 0, lineDp: Int = 0) = GradientDrawable().apply {
        setColor(color or (255 shl 24))
        cornerRadius = dp(radius).toFloat()
        if (lineDp > 0) setStroke(dp(lineDp), line)
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    companion object {
        const val EXTRA_KIND = "kind"
        private const val STEP = 5
        private val INK = Color.parseColor("#0F172A")
        private val GREEN = Color.parseColor("#047857")
        private val PANEL = Color.parseColor("#E7ECEA")
        private val LINE = Color.parseColor("#94A3B8")
        private val SAMPLE_GREY = Color.parseColor("#64748B")
        private val SIZES = listOf("cfgSmall" to (160 to 110), "cfgStrip" to (320 to 80), "cfgMedium" to (320 to 180), "cfgLarge" to (320 to 380))
        /** Ana ekran hücreleriyle: takvim, Ramazan ve saat widget'larında. */
        private val CELL_SIZES = listOf(
            "1×1" to (72 to 72), "2×1" to (155 to 72), "4×1" to (320 to 76), "2×2" to (160 to 160), "4×2" to (320 to 160), "4×3" to (320 to 250), "4×4" to (320 to 340)
        )
        private val BACKGROUNDS = listOf("#F8FAFC", "#000000", "#065F46", "#14213D", "#FBF3E4", "#1E293B", "#0D9488", "#4F46E5", "#7C2D12", "#BE123C")
        private val TEXTS = listOf("#0F172A", "#FFFFFF", "#F1F5F9", "#3B2F2F", "#FDE68A", "#A7F3D0", "#BFDBFE", "#FECDD3")
        private val ACCENTS = listOf("#047857", "#34D399", "#FFFFFF", "#FCBF49", "#9A3412", "#6EE7B7", "#60A5FA", "#F472B6", "#E11D48")
    }
}
