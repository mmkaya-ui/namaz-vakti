package app.namazvezikir.android

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.Space
import android.widget.TextView
import androidx.core.content.res.ResourcesCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.random.Random

/** Her adımda en çok bir piksel oynayarak -range..range arasını gidip gelen kayma. */
object PixelDrift {
    fun offset(step: Int, range: Int): Int {
        if (range <= 0) return 0
        val at = step.mod(4 * range)
        return when {
            at <= range -> at
            at <= 3 * range -> 2 * range - at
            else -> at - 4 * range
        }
    }
}

/** Kilidin üstünde açılan siyah zikir ekranı. AOD desteklemeyen telefonlar için seçenek. */
class ZikrScreenActivity : Activity(), ZikrSessionController.Listener, SensorEventListener {

    private val handler = Handler(Looper.getMainLooper())
    private lateinit var content: LinearLayout
    private lateinit var header: TextView
    private lateinit var name: TextView
    private lateinit var arabic: TextView
    private lateinit var ring: ZikrRingView
    private lateinit var hint: TextView
    private lateinit var nextButton: TextView

    private var lastActivityAt = 0L
    private var stopped = false

    /** Uzun süre sayılmadı: ekranı açık tutmayı bıraktık, telefon kendi süresinde kapatacak. */
    private var resting = false
    private var covered = false

    private val tick = object : Runnable {
        override fun run() {
            val session = ZikrSessionController.current(this@ZikrScreenActivity)
            if (session != null) render(session)
            val fast = session?.timerRunning(System.currentTimeMillis()) == true
            if (fast) active()
            else if (!resting && SystemClock.elapsedRealtime() - lastActivityAt > BlackScreen.IDLE_MS) rest()
            handler.postDelayed(this, if (fast) 1000L else 10_000L)
        }
    }

    /** Kullanıcı kilidi açıp başka yere geçti: ekran arkada beklemez. */
    private val leave = Runnable { finish() }

    /** OLED ekranda iz kalmasın diye yazılar gözle fark edilmeyecek kadar yavaş gezinir. */
    private var driftStep = Random.nextInt(DRIFT_STARTS)
    private val drift = object : Runnable {
        override fun run() {
            content.translationX = PixelDrift.offset(driftStep, ipx(6f)).toFloat()
            content.translationY = PixelDrift.offset(driftStep, ipx(10f)).toFloat()
            driftStep++
            handler.postDelayed(this, DRIFT_MS)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        current = this
        val fromScreenOff = intent.getBooleanExtra(EXTRA_WAKE, false)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            if (fromScreenOff) setTurnScreenOn(true)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED)
            @Suppress("DEPRECATION")
            if (fromScreenOff) window.addFlags(WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        // Sabit parlaklık verilmez: telefonun otomatik parlaklığı karanlıkta kısar, gün ışığında artırır.
        window.statusBarColor = Color.BLACK
        window.navigationBarColor = Color.BLACK
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
            View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE
        buildLayout()
        // Uygulamadaki düğmeyle veya bildirime dokunarak açıldı.
        if (!fromScreenOff && savedInstanceState == null) ZikrSessionController.current(this)?.let { BlackScreen.enter(this, it) }
    }

    override fun onStart() {
        super.onStart()
        handler.removeCallbacks(leave)
        if (stopped && !BlackScreen.mayOpen(this)) {
            // Son sayımın üstünden yarım saat geçmiş: karşıya zikir değil, kilit ekranı çıkar.
            finish()
            return
        }
        isVisible = true
        active()
        ZikrSessionController.addListener(this)
        val sensors = getSystemService(Context.SENSOR_SERVICE) as? SensorManager
        sensors?.getDefaultSensor(Sensor.TYPE_PROXIMITY)?.let {
            sensors.registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL)
        }
        val session = ZikrSessionController.current(this)
        if (session == null || session.finished) {
            finish()
            return
        }
        handler.post(tick)
        handler.post(drift)
    }

    override fun onStop() {
        isVisible = false
        lastVisibleAt = SystemClock.elapsedRealtime()
        stopped = true
        handler.removeCallbacksAndMessages(null)
        // Telefon uyuduysa dönüşte kaldığı yerden sürer. Uyanıksa kullanıcı gitmiş olabilir, ama kapalı ekranda açılırken de
        // Android bizi uyanık hâlde bir an durdurup geri getirir: hemen kapanmak yerine dönüp dönmediğimize bakarız.
        val awake = (getSystemService(Context.POWER_SERVICE) as? PowerManager)?.isInteractive ?: true
        if (awake && !isFinishing) handler.postDelayed(leave, LEAVE_MS)
        ZikrSessionController.removeListener(this)
        (getSystemService(Context.SENSOR_SERVICE) as? SensorManager)?.unregisterListener(this)
        covered = false
        super.onStop()
    }

    override fun finish() {
        if (current === this) current = null
        super.finish()
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        if (current === this) current = null
        super.onDestroy()
    }

    private fun active() {
        lastActivityAt = SystemClock.elapsedRealtime()
        if (!resting) return
        resting = false
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    private fun rest() {
        resting = true
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    /** "Kapat": kullanıcı uygulamadan yeniden girene kadar görünmez. */
    private fun close() {
        BlackScreen.close(this)
        finish()
    }

    override fun onSessionChanged(session: ZikrSession, event: ZikrEngine.Event) {
        active()
        render(session)
        if (event == ZikrEngine.Event.ALL_DONE) handler.postDelayed({ finish() }, 4000L)
        handler.removeCallbacks(tick)
        handler.postDelayed(tick, 1000L)
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val volume = event.keyCode == KeyEvent.KEYCODE_VOLUME_UP || event.keyCode == KeyEvent.KEYCODE_VOLUME_DOWN
        if (!volume) return super.dispatchKeyEvent(event)
        if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) {
            ZikrSessionController.increment(this, ZikrEngine.Source.VOLUME)
        }
        return true
    }

    /** Cepteyken yakınlık sensörü kapalıdır; o sırada dokunmalar sayılmaz. */
    override fun dispatchTouchEvent(ev: MotionEvent): Boolean = if (covered) true else super.dispatchTouchEvent(ev)

    override fun onSensorChanged(event: SensorEvent) {
        val distance = event.values.firstOrNull() ?: return
        covered = distance < minOf(event.sensor.maximumRange, 5f)
        content.alpha = if (covered) 0f else 1f
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    private fun render(session: ZikrSession) {
        val lang = session.lang
        val now = System.currentTimeMillis()
        val step = session.current
        val time = SimpleDateFormat("HH:mm", Locale.US).format(Date(now))
        header.text = if (session.queue.size > 1 && !session.finished) {
            "$time · ${Txt.get(lang, "step")} ${session.index + 1}/${session.queue.size}"
        } else {
            time
        }
        name.text = if (session.finished) Txt.get(lang, "completed") else step?.title.orEmpty()
        arabic.text = if (session.finished) "" else step?.arabic.orEmpty()
        val goal = session.shownGoal
        val below = when {
            session.finished -> ""
            session.timerRunning(now) -> ZikrNotifications.clock(session.remainingMs(now))
            goal > 0 -> "/ $goal"
            else -> ""
        }
        ring.setValue(session.stepFraction(now), if (session.finished) "✓" else session.count.toString(), below)
        ring.contentDescription = "${Txt.get(lang, "plusOne")}, ${session.count}"
        hint.text = when {
            session.timerExpired(now) && session.count >= (step?.minTarget ?: 0) -> Txt.get(lang, "timerDone")
            step?.kind?.isReading == true -> Txt.get(lang, "readInApp")
            else -> Txt.get(lang, "tapHint")
        }
        nextButton.visibility = if (session.isFree || session.finished) View.GONE else View.VISIBLE
        nextButton.alpha = if (ZikrEngine.canLeave(session, now)) 1f else 0.45f
    }

    @SuppressLint("SetTextI18n")
    private fun buildLayout() {
        val lang = ZikrSessionController.current(this)?.lang ?: "tr"
        val root = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
        content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(ipx(24f), ipx(44f), ipx(24f), ipx(32f))
        }
        header = text(18f, DIM)
        name = text(28f, BRIGHT).apply { typeface = Typeface.DEFAULT_BOLD }
        arabic = text(26f, MINT).apply {
            typeface = try {
                ResourcesCompat.getFont(this@ZikrScreenActivity, R.font.amiri_quran)
            } catch (_: Exception) {
                Typeface.SERIF
            }
            textDirection = View.TEXT_DIRECTION_RTL
            maxLines = 2
        }
        ring = ZikrRingView(this).apply {
            setStyle(ACCENT, TRACK, px(12f), BRIGHT, DIM, px(112f), px(20f), false)
            isClickable = true
            setOnClickListener {
                ZikrSessionController.increment(this@ZikrScreenActivity, ZikrEngine.Source.TOUCH)
            }
        }
        hint = text(15f, DIM)
        nextButton = button(Txt.get(lang, "nextZikr"), MINT) { ZikrSessionController.next(this) }
        val closeButton = button(Txt.get(lang, "close"), Color.parseColor("#CBD5E1")) { close() }

        val ringSize = minOf(ipx(300f), resources.displayMetrics.widthPixels - ipx(64f))
        content.addView(header)
        content.addView(name, top(32f))
        content.addView(arabic, top(10f))
        content.addView(Space(this), LinearLayout.LayoutParams(1, 0, 1f))
        content.addView(ring, LinearLayout.LayoutParams(ringSize, ringSize))
        content.addView(Space(this), LinearLayout.LayoutParams(1, 0, 1.4f))
        content.addView(hint)
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        row.addView(nextButton, LinearLayout.LayoutParams(0, ipx(52f), 1f).apply { marginEnd = ipx(10f) })
        row.addView(closeButton, LinearLayout.LayoutParams(0, ipx(52f), 1f))
        content.addView(
            row,
            LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
                .apply { topMargin = ipx(20f) }
        )
        root.addView(content, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        setContentView(root)
    }

    private fun text(sizeDp: Float, color: Int) = TextView(this).apply {
        setTextSize(TypedValue.COMPLEX_UNIT_PX, px(sizeDp))
        setTextColor(color)
        gravity = Gravity.CENTER
    }

    private fun button(label: String, color: Int, onClick: () -> Unit) = text(16f, color).apply {
        text = label
        isClickable = true
        background = GradientDrawable().apply {
            cornerRadius = px(26f)
            setColor(Color.parseColor("#14201F"))
        }
        setOnClickListener { onClick() }
    }

    private fun top(value: Float) = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
    ).apply { topMargin = ipx(value) }

    private fun px(dp: Float): Float = dp * resources.displayMetrics.density
    private fun ipx(dp: Float): Int = px(dp).toInt()

    companion object {
        private const val EXTRA_WAKE = "wake"
        private const val DRIFT_MS = 3000L
        private const val LEAVE_MS = 1000L

        /** Ekran her açılışta yolun başka bir yerinden başlar; kısa kullanımlarda da hep aynı pikseller yanmaz. */
        private const val DRIFT_STARTS = 10_000
        private val ACCENT = Color.parseColor("#34D399")
        private val TRACK = Color.parseColor("#1F2A2E")
        private val BRIGHT = Color.parseColor("#F1F5F9")
        private val DIM = Color.parseColor("#A8B3B8")
        private val MINT = Color.parseColor("#A7F3D0")

        @Volatile
        var isVisible = false
            private set

        @Volatile
        private var lastVisibleAt = 0L

        /** Kapanmamış siyah ekran; telefon uyurken de durur, uyanınca kendisi görünür. */
        @Volatile
        private var current: ZikrScreenActivity? = null

        /**
         * Telefon bu ekrandayken uyuduysa ekran yeniden açılmasın. "Ekran kapandı" haberi saniyelerce
         * gecikebildiği için yalnızca süreye bakılmaz.
         */
        fun isOpenOrJustLeft(): Boolean =
            current != null || isVisible || (lastVisibleAt > 0L && SystemClock.elapsedRealtime() - lastVisibleAt < 3000L)

        fun intent(context: Context, wake: Boolean): Intent = Intent(context, ZikrScreenActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(EXTRA_WAKE, wake)
    }
}
