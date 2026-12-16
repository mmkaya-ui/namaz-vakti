package app.namazvezikir.android

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.graphics.ColorUtils
import java.util.Locale
import kotlin.math.hypot

class FloatingZikrService : Service() {

    private lateinit var windowManager: WindowManager
    private lateinit var prefs: SharedPreferences
    private var overlayView: LinearLayout? = null
    private var layoutParams: WindowManager.LayoutParams? = null
    private var countTextView: TextView? = null
    private var tapHintView: TextView? = null
    private var resetButtonView: TextView? = null
    private var closeButtonView: TextView? = null

    private val handler = Handler(Looper.getMainLooper())
    private var resetConfirmPending = false
    private val resetCancelRunnable = Runnable { setResetConfirmState(false) }

    private var count = 0
    private var opacity = 0.85f
    private var colorHex = "#059669"
    private var vibrationEnabled = true

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        prefs = getSharedPreferences(ZikrNativePlugin.PREFS_NAME, Context.MODE_PRIVATE)
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }

        if (!ZikrNativePlugin.canDrawOverlays(this)) {
            stopSelf()
            return START_NOT_STICKY
        }

        loadConfigFromPrefs()
        promoteToForeground()
        ensureOverlayCreated()
        applyVisualConfig()
        updateCountDisplay()

        isRunning = true
        ZikrNativePlugin.emitFloatingState(true, count)
        return START_STICKY
    }

    override fun onDestroy() {
        isRunning = false
        handler.removeCallbacks(resetCancelRunnable)
        overlayView?.let { view ->
            try {
                windowManager.removeView(view)
            } catch (_: Throwable) {
            }
        }
        overlayView = null
        ZikrNativePlugin.emitFloatingState(false, count)
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun loadConfigFromPrefs() {
        count = prefs.getInt(ZikrNativePlugin.KEY_COUNT, 0).coerceAtLeast(0)
        opacity = prefs.getFloat(ZikrNativePlugin.KEY_OPACITY, 0.85f).coerceIn(0.15f, 1.0f)
        colorHex = prefs.getString(ZikrNativePlugin.KEY_COLOR, "#059669") ?: "#059669"
        vibrationEnabled = prefs.getBoolean(ZikrNativePlugin.KEY_VIBRATION, true)
    }

    private fun promoteToForeground() {
        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            ServiceCompat.startForeground(
                this,
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            )
        } else {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, 0)
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Yüzen Zikir Widget",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Aktif yüzen zikir sayacı"
                setShowBadge(false)
            }
            val nm = getSystemService(NotificationManager::class.java)
            nm?.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): Notification {
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openPending = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = Intent(this, FloatingZikrService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPending = PendingIntent.getService(
            this,
            1,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val closeText = when (Locale.getDefault().language) {
            "tr" -> "Kapat"
            "de" -> "Schließen"
            else -> "Close"
        }

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(applicationInfo.icon)
            .setContentTitle("Namaz ve Zikir")
            .setContentText("Zikir: $count")
            .setOngoing(true)
            .setSilent(true)
            .setContentIntent(openPending)
            .addAction(0, closeText, stopPending)
            .build()
    }

    private fun updateNotification() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        nm.notify(NOTIFICATION_ID, buildNotification())
    }

    private fun ensureOverlayCreated() {
        if (overlayView != null) return

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(10), dp(10), dp(10), dp(8))
            minimumWidth = dp(94)
        }

        val tapArea = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(6), dp(2), dp(6), dp(4))
            isClickable = true
        }

        val cntTv = TextView(this).apply {
            textSize = 26f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            gravity = Gravity.CENTER
            includeFontPadding = false
        }

        val hintTv = TextView(this).apply {
            text = "+1"
            textSize = 10f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            alpha = 0.78f
        }

        tapArea.addView(cntTv)
        tapArea.addView(hintTv)

        val actionRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            setPadding(0, dp(6), 0, 0)
        }

        val resetBtn = TextView(this).apply {
            text = "↺"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(dp(10), dp(4), dp(10), dp(4))
            isClickable = true
        }

        val spacer = View(this).apply {
            layoutParams = LinearLayout.LayoutParams(dp(6), 1)
        }

        val closeBtn = TextView(this).apply {
            text = "×"
            textSize = 14f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(dp(10), dp(3), dp(10), dp(3))
            isClickable = true
        }

        actionRow.addView(resetBtn)
        actionRow.addView(spacer)
        actionRow.addView(closeBtn)

        root.addView(tapArea)
        root.addView(actionRow)

        val windowType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        val savedX = prefs.getInt(ZikrNativePlugin.KEY_POS_X, dp(16))
        val savedY = prefs.getInt(ZikrNativePlugin.KEY_POS_Y, dp(180))

        val lp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            windowType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = savedX
            y = savedY
        }

        val touchSlop = ViewConfiguration.get(this).scaledTouchSlop.toFloat()
        var initX = 0
        var initY = 0
        var initTouchX = 0f
        var initTouchY = 0f
        var dragging = false

        tapArea.setOnTouchListener { _, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    initX = lp.x
                    initY = lp.y
                    initTouchX = event.rawX
                    initTouchY = event.rawY
                    dragging = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - initTouchX).toInt()
                    val dy = (event.rawY - initTouchY).toInt()
                    if (!dragging && hypot(dx.toDouble(), dy.toDouble()) > touchSlop) {
                        dragging = true
                    }
                    if (dragging) {
                        lp.x = initX + dx
                        lp.y = initY + dy
                        try {
                            windowManager.updateViewLayout(root, lp)
                        } catch (_: Throwable) {
                        }
                    }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    if (dragging) {
                        prefs.edit()
                            .putInt(ZikrNativePlugin.KEY_POS_X, lp.x)
                            .putInt(ZikrNativePlugin.KEY_POS_Y, lp.y)
                            .apply()
                    } else {
                        handleTapIncrement(root)
                    }
                    true
                }
                else -> false
            }
        }

        resetBtn.setOnClickListener {
            if (!resetConfirmPending) {
                setResetConfirmState(true)
                handler.removeCallbacks(resetCancelRunnable)
                handler.postDelayed(resetCancelRunnable, 3000L)
            } else {
                handler.removeCallbacks(resetCancelRunnable)
                setResetConfirmState(false)
                handleResetConfirmed()
            }
        }

        closeBtn.setOnClickListener {
            stopSelf()
        }

        overlayView = root
        layoutParams = lp
        countTextView = cntTv
        tapHintView = hintTv
        resetButtonView = resetBtn
        closeButtonView = closeBtn

        windowManager.addView(root, lp)
    }

    private fun handleTapIncrement(root: View) {
        if (resetConfirmPending) {
            handler.removeCallbacks(resetCancelRunnable)
            setResetConfirmState(false)
        }
        count += 1
        prefs.edit().putInt(ZikrNativePlugin.KEY_COUNT, count).apply()
        updateCountDisplay()
        updateNotification()
        vibrateShort()
        root.animate().scaleX(0.93f).scaleY(0.93f).setDuration(60).withEndAction {
            root.animate().scaleX(1.0f).scaleY(1.0f).setDuration(80).start()
        }.start()
        ZikrNativePlugin.emitFloatingState(true, count)
    }

    private fun handleResetConfirmed() {
        count = 0
        prefs.edit().putInt(ZikrNativePlugin.KEY_COUNT, 0).apply()
        updateCountDisplay()
        updateNotification()
        vibrateReset()
        ZikrNativePlugin.emitFloatingState(true, 0)
    }

    private fun setResetConfirmState(pending: Boolean) {
        resetConfirmPending = pending
        val btn = resetButtonView ?: return
        if (pending) {
            val confirmText = when (Locale.getDefault().language) {
                "tr" -> "Emin?"
                "de" -> "Sicher?"
                else -> "Sure?"
            }
            btn.text = confirmText
            btn.setTextColor(Color.WHITE)
            btn.background = GradientDrawable().apply {
                cornerRadius = dp(12).toFloat()
                setColor(Color.parseColor("#DC2626"))
            }
        } else {
            btn.text = "↺"
            applyButtonColors()
        }
    }

    private fun updateCountDisplay() {
        countTextView?.text = count.toString()
    }

    private fun parseSafeColor(hex: String): Int {
        return try {
            Color.parseColor(hex)
        } catch (_: Throwable) {
            Color.parseColor("#059669")
        }
    }

    private fun isLightBackground(colorInt: Int): Boolean {
        return ColorUtils.calculateLuminance(colorInt) > 0.52
    }

    private fun applyVisualConfig() {
        val root = overlayView ?: return
        val baseColor = parseSafeColor(colorHex)
        val lightBg = isLightBackground(baseColor)
        val fgColor = if (lightBg) Color.parseColor("#0F172A") else Color.WHITE
        val borderColor = if (lightBg) Color.argb(65, 15, 23, 42) else Color.argb(75, 255, 255, 255)

        root.alpha = opacity
        root.background = GradientDrawable().apply {
            cornerRadius = dp(22).toFloat()
            setColor(baseColor)
            setStroke(dp(1), borderColor)
        }

        countTextView?.setTextColor(fgColor)
        tapHintView?.setTextColor(fgColor)
        applyButtonColors()
    }

    private fun applyButtonColors() {
        val baseColor = parseSafeColor(colorHex)
        val lightBg = isLightBackground(baseColor)
        val fgColor = if (lightBg) Color.parseColor("#0F172A") else Color.WHITE
        val pillBgColor = if (lightBg) Color.argb(30, 15, 23, 42) else Color.argb(46, 255, 255, 255)

        if (!resetConfirmPending) {
            resetButtonView?.apply {
                setTextColor(fgColor)
                background = GradientDrawable().apply {
                    cornerRadius = dp(12).toFloat()
                    setColor(pillBgColor)
                }
            }
        }

        closeButtonView?.apply {
            setTextColor(fgColor)
            background = GradientDrawable().apply {
                cornerRadius = dp(12).toFloat()
                setColor(pillBgColor)
            }
        }
    }

    private fun vibrateShort() {
        if (!vibrationEnabled) return
        vibrateInternal(35L)
    }

    private fun vibrateReset() {
        if (!vibrationEnabled) return
        vibrateInternal(90L)
    }

    private fun vibrateInternal(durationMs: Long) {
        try {
            val vibrator: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            }
            if (vibrator?.hasVibrator() != true) return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createOneShot(durationMs, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(durationMs)
            }
        } catch (_: Throwable) {
        }
    }

    private fun dp(value: Int): Int {
        return (value * resources.displayMetrics.density).toInt()
    }

    companion object {
        const val CHANNEL_ID = "floating_zikr_channel"
        const val NOTIFICATION_ID = 4102
        const val ACTION_START_OR_UPDATE = "app.namazvezikir.android.ACTION_START_OR_UPDATE"
        const val ACTION_UPDATE_CONFIG = "app.namazvezikir.android.ACTION_UPDATE_CONFIG"
        const val ACTION_STOP = "app.namazvezikir.android.ACTION_STOP"

        @Volatile
        var isRunning: Boolean = false
    }
}
