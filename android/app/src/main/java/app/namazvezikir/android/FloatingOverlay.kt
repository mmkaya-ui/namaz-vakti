package app.namazvezikir.android

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.hypot

/** Diğer uygulamaların üstünde duran sayaç. Üç biçimi vardır: Halka, Hap, Sade. */
class FloatingOverlay(private val context: Context, private val callbacks: Callbacks) {

    interface Callbacks {
        fun onOverlayTap()
        fun onOverlayNext()
        fun onOverlayReset()
        fun onOverlayToggleVolume()
        fun onOverlayClose()
    }

    private val windowManager = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val handler = Handler(Looper.getMainLooper())

    private var root: DragFrame? = null
    private var params: WindowManager.LayoutParams? = null
    private var builtShape: String? = null
    private var lastSession: ZikrSession? = null

    private var ring: ZikrRingView? = null
    private var bar: ZikrBarView? = null
    private var countText: TextView? = null
    private var nameText: TextView? = null
    private var stepText: TextView? = null
    private var actionRow: LinearLayout? = null
    private var volumeButton: ImageView? = null
    private var resetButton: ImageView? = null
    private val icons = ArrayList<ImageView>()

    private var resetPending = false
    private val cancelReset = Runnable {
        resetPending = false
        lastSession?.let { render(it, ZikrSettings.load(context)) }
    }
    private val hideActions = Runnable {
        if (builtShape != ZikrSettings.SHAPE_RING) actionRow?.visibility = View.GONE
        resetButton?.visibility = View.GONE
        relayout()
    }
    private val tick = object : Runnable {
        override fun run() {
            val s = lastSession ?: return
            render(s, ZikrSettings.load(context))
        }
    }

    val isShowing: Boolean get() = root != null

    fun show(session: ZikrSession, settings: ZikrSettings) {
        if (root != null && builtShape != settings.shape) hide()
        if (root == null) build(settings)
        render(session, settings)
    }

    fun hide() {
        handler.removeCallbacksAndMessages(null)
        resetPending = false
        root?.let {
            try {
                windowManager.removeView(it)
            } catch (_: Exception) {
            }
        }
        root = null
        params = null
        builtShape = null
        ring = null
        bar = null
        countText = null
        nameText = null
        stepText = null
        actionRow = null
        volumeButton = null
        resetButton = null
        icons.clear()
    }

    fun render(session: ZikrSession, settings: ZikrSettings) {
        val view = root ?: return
        lastSession = session
        val now = System.currentTimeMillis()
        val lang = session.lang
        val fg = withOpacity(parse(settings.textColor, Color.WHITE), settings.textOpacity)
        val fgTrack = withOpacity(parse(settings.textColor, Color.WHITE), settings.textOpacity * 0.28f)
        val soft = withOpacity(parse(settings.textColor, Color.WHITE), 0.18f)
        val bg = withOpacity(parse(settings.bgColor, DEFAULT_BG), settings.bgOpacity)

        view.background = GradientDrawable().apply {
            setColor(bg)
            cornerRadius = when (builtShape) {
                ZikrSettings.SHAPE_PILL -> dp(38f)
                ZikrSettings.SHAPE_PLAIN -> dp(50f)
                else -> dp(28f)
            }
        }

        val step = session.current
        val goal = session.shownGoal
        val done = session.finished
        val fraction = session.stepFraction(now)
        val countLabel = when {
            resetPending -> Txt.get(lang, "sure")
            done -> "✓"
            else -> session.count.toString()
        }
        val goalLabel = when {
            resetPending || done -> ""
            session.timerRunning(now) -> ZikrNotifications.clock(session.remainingMs(now))
            goal > 0 -> "/ $goal"
            else -> ""
        }
        val title = if (done) Txt.get(lang, "completed") else step?.title.orEmpty()
        val stepLabel = if (session.queue.size > 1) {
            "${Txt.get(lang, "step")} ${session.index + 1}/${session.queue.size}"
        } else {
            ""
        }

        ring?.apply {
            val plain = builtShape == ZikrSettings.SHAPE_PLAIN
            setStyle(fg, fgTrack, dp(if (plain) 7f else 8f), fg, fg, dp(if (plain) 36f else 40f), dp(14f), true)
            setValue(fraction, countLabel, if (plain) "" else goalLabel)
            contentDescription = "${Txt.get(lang, "plusOne")}, $title, ${session.count} $goalLabel"
        }
        countText?.apply {
            text = countLabel
            setTextColor(fg)
            setTextSize(TypedValue.COMPLEX_UNIT_PX, dp(if (countLabel.length > 4) 14f else if (countLabel.length > 3) 26f else 36f))
        }
        bar?.setValue(fraction, fg, fgTrack)
        nameText?.apply {
            text = title
            setTextColor(fg)
        }
        stepText?.apply {
            val parts = if (builtShape == ZikrSettings.SHAPE_PILL) {
                listOf(if (goal > 0 && !done) "${session.count} / $goal" else goalLabel, stepLabel)
            } else {
                listOf(stepLabel)
            }.filter { it.isNotBlank() }
            text = parts.joinToString(" · ")
            visibility = if (parts.isEmpty()) View.GONE else View.VISIBLE
            setTextColor(fg)
        }
        for (icon in icons) icon.setColorFilter(fg)
        volumeButton?.background = circle(if (settings.floatingVolumeKeys) soft else Color.TRANSPARENT)
        relayout()

        handler.removeCallbacks(tick)
        if (session.timerRunning(now)) handler.postDelayed(tick, 1000L)
    }

    private fun build(settings: ZikrSettings) {
        builtShape = settings.shape
        val frame = DragFrame(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            // Düğmeler açılınca sayaç genişler; sağ kenardaysa ekranın içine çekilir.
            addOnLayoutChangeListener { _, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom ->
                if (right - left != oldRight - oldLeft || bottom - top != oldBottom - oldTop) handler.post { relayout() }
            }
        }
        when (settings.shape) {
            ZikrSettings.SHAPE_PILL -> buildPill(frame)
            ZikrSettings.SHAPE_PLAIN -> buildPlain(frame)
            else -> buildRing(frame)
        }
        actionRow = buildActions(settings.shape == ZikrSettings.SHAPE_RING)
        // Sarmalayan genişlik verilmezse düğmeler halkanın genişliğine sıkışıp kenardan kırpılır.
        frame.addView(actionRow, wrap(top = 0f))

        val prefs = ZikrSettings.prefs(context)
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }
        val lp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = prefs.getInt(ZikrSettings.KEY_POS_X, dp(16f).toInt())
            y = prefs.getInt(ZikrSettings.KEY_POS_Y, dp(180f).toInt())
        }
        clamp(lp)
        root = frame
        params = lp
        try {
            windowManager.addView(frame, lp)
        } catch (_: Exception) {
            hide()
        }
    }

    private fun buildRing(frame: DragFrame) {
        frame.setPadding(px(12f), px(14f), px(12f), px(10f))
        ring = ZikrRingView(context).also {
            frame.addView(it, LinearLayout.LayoutParams(px(112f), px(112f)))
            tappable(it)
        }
        nameText = label(15f, true).also {
            it.maxWidth = px(146f)
            frame.addView(it, wrap(top = 8f))
        }
        stepText = label(12f, false).also { frame.addView(it, wrap()) }
    }

    private fun buildPill(frame: DragFrame) {
        val line = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(px(12f), px(8f), px(8f), px(8f))
        }
        countText = label(36f, true).also {
            it.gravity = Gravity.CENTER
            line.addView(it, LinearLayout.LayoutParams(px(66f), px(60f)))
        }
        val column = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
        nameText = label(14f, true).also { column.addView(it, full()) }
        bar = ZikrBarView(context).also {
            column.addView(
                it,
                LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, px(6f)).apply {
                    topMargin = px(5f)
                    bottomMargin = px(5f)
                }
            )
        }
        stepText = label(12f, false).also { column.addView(it, full()) }
        nameText?.gravity = Gravity.START
        stepText?.gravity = Gravity.START
        line.addView(column, LinearLayout.LayoutParams(px(140f), LinearLayout.LayoutParams.WRAP_CONTENT).apply { marginStart = px(10f) })
        line.addView(
            iconButton(R.drawable.ic_zikr_next, "nextZikr") { callbacks.onOverlayNext() },
            LinearLayout.LayoutParams(px(48f), px(48f)).apply { marginStart = px(8f) }
        )
        tappable(line)
        frame.addView(line, wrap(top = 0f))
    }

    private fun buildPlain(frame: DragFrame) {
        ring = ZikrRingView(context).also {
            frame.addView(it, LinearLayout.LayoutParams(px(100f), px(100f)))
            tappable(it)
        }
    }

    private fun buildActions(alwaysVisible: Boolean): LinearLayout {
        val row = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            visibility = if (alwaysVisible) View.VISIBLE else View.GONE
            if (!alwaysVisible) setPadding(px(6f), 0, px(6f), px(8f))
        }
        val volume = iconButton(R.drawable.ic_zikr_volume, "volumeKeys") { callbacks.onOverlayToggleVolume() }
        val reset = iconButton(R.drawable.ic_zikr_reset, "reset") { onResetTapped() }
        reset.visibility = View.GONE
        volumeButton = volume
        resetButton = reset
        row.addView(volume, square())
        row.addView(reset, square())
        row.addView(iconButton(R.drawable.ic_zikr_next, "nextZikr") { callbacks.onOverlayNext() }, square())
        row.addView(iconButton(R.drawable.ic_zikr_close, "close") { callbacks.onOverlayClose() }, square())
        return row
    }

    /** Uzun basınca sıfırlama dahil bütün düğmeler beş saniye görünür. */
    private fun revealActions() {
        actionRow?.visibility = View.VISIBLE
        resetButton?.visibility = View.VISIBLE
        handler.removeCallbacks(hideActions)
        handler.postDelayed(hideActions, 5000L)
        relayout()
    }

    private fun onResetTapped() {
        handler.removeCallbacks(cancelReset)
        if (resetPending) {
            resetPending = false
            callbacks.onOverlayReset()
            return
        }
        resetPending = true
        handler.postDelayed(cancelReset, 3000L)
        handler.removeCallbacks(hideActions)
        handler.postDelayed(hideActions, 5000L)
        lastSession?.let { render(it, ZikrSettings.load(context)) }
    }

    private fun tappable(view: View) {
        view.isClickable = true
        view.setOnClickListener {
            if (resetPending) {
                cancelReset.run()
            } else {
                callbacks.onOverlayTap()
            }
        }
        view.setOnLongClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
            revealActions()
            true
        }
    }

    private fun iconButton(drawable: Int, textKey: String, onClick: () -> Unit): ImageView =
        ImageView(context).apply {
            setImageResource(drawable)
            scaleType = ImageView.ScaleType.CENTER
            isClickable = true
            contentDescription = Txt.get(ZikrSessionController.current(context)?.lang ?: "tr", textKey)
            setOnClickListener { onClick() }
            icons.add(this)
        }

    private fun label(sizeDp: Float, bold: Boolean): TextView = TextView(context).apply {
        setTextSize(TypedValue.COMPLEX_UNIT_PX, dp(sizeDp))
        typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
        gravity = Gravity.CENTER
        includeFontPadding = false
        maxLines = 1
        ellipsize = TextUtils.TruncateAt.END
    }

    private fun wrap(top: Float = 2f) = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.WRAP_CONTENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
    ).apply { topMargin = px(top) }

    private fun full() = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
    )

    private fun square() = LinearLayout.LayoutParams(px(44f), px(44f)).apply {
        topMargin = px(6f)
    }

    private fun circle(color: Int) = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(color)
    }

    private fun relayout() {
        val view = root ?: return
        val lp = params ?: return
        clamp(lp)
        try {
            windowManager.updateViewLayout(view, lp)
        } catch (_: Exception) {
        }
    }

    private fun clamp(lp: WindowManager.LayoutParams) {
        val dm = context.resources.displayMetrics
        val w = root?.width?.takeIf { it > 0 } ?: px(100f)
        val h = root?.height?.takeIf { it > 0 } ?: px(100f)
        lp.x = lp.x.coerceIn(0, (dm.widthPixels - w).coerceAtLeast(0))
        lp.y = lp.y.coerceIn(0, (dm.heightPixels - h).coerceAtLeast(0))
    }

    private fun dp(value: Float): Float = value * context.resources.displayMetrics.density
    private fun px(value: Float): Int = dp(value).toInt()

    /** Sürüklemeyi düğmelerden önce yakalayan çerçeve. */
    @SuppressLint("ViewConstructor")
    private inner class DragFrame(context: Context) : LinearLayout(context) {
        private val slop = ViewConfiguration.get(context).scaledTouchSlop
        private var downX = 0f
        private var downY = 0f
        private var startX = 0
        private var startY = 0
        private var dragging = false

        override fun onInterceptTouchEvent(ev: MotionEvent): Boolean {
            track(ev)
            return dragging
        }

        @SuppressLint("ClickableViewAccessibility")
        override fun onTouchEvent(ev: MotionEvent): Boolean {
            track(ev)
            return true
        }

        private fun track(ev: MotionEvent) {
            val lp = params ?: return
            when (ev.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    downX = ev.rawX
                    downY = ev.rawY
                    startX = lp.x
                    startY = lp.y
                    dragging = false
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = ev.rawX - downX
                    val dy = ev.rawY - downY
                    if (!dragging && hypot(dx, dy) > slop) dragging = true
                    if (dragging) {
                        lp.x = startX + dx.toInt()
                        lp.y = startY + dy.toInt()
                        relayout()
                    }
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    if (dragging) {
                        ZikrSettings.prefs(context).edit()
                            .putInt(ZikrSettings.KEY_POS_X, lp.x)
                            .putInt(ZikrSettings.KEY_POS_Y, lp.y)
                            .apply()
                    }
                    dragging = false
                }
            }
        }
    }

    companion object {
        private val DEFAULT_BG = Color.parseColor("#059669")

        fun parse(hex: String, fallback: Int): Int = try {
            Color.parseColor(hex)
        } catch (_: Exception) {
            fallback
        }

        fun withOpacity(color: Int, opacity: Float): Int =
            Color.argb((opacity.coerceIn(0f, 1f) * 255f + 0.5f).toInt(), Color.red(color), Color.green(color), Color.blue(color))
    }
}
