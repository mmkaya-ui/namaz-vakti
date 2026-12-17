package app.namazvezikir.android

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.content.res.Configuration
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/** Zikir sürerken çalışan tek servis: bildirim, yüzen sayaç, ses tuşu ve süre. */
class ZikrSessionService : Service(), ZikrSessionController.Listener, FloatingOverlay.Callbacks {

    private val handler = Handler(Looper.getMainLooper())
    private lateinit var overlay: FloatingOverlay
    private lateinit var volumeKeys: VolumeKeyCapture

    private var lastNotifyAt = 0L
    private var notificationHidden = false
    private val notifyRunnable = Runnable { postNotification() }
    private var posted: Notification? = null
    private var lastPlace: Triple<String, Int, Int>? = null
    private val checkNotification = Runnable { repostIfDropped() }

    private var resetPending = false
    private val cancelReset = Runnable {
        resetPending = false
        postNotification()
    }

    private val screenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            when (intent.action) {
                Intent.ACTION_SCREEN_OFF -> onScreenOff()
                Intent.ACTION_SCREEN_ON -> refresh()
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        overlay = FloatingOverlay(this, this)
        volumeKeys = VolumeKeyCapture(this) { onVolumePress() }
        ZikrNotifications.createChannel(this, ZikrSessionController.current(this)?.lang ?: "tr")
        registerReceiver(
            screenReceiver,
            IntentFilter().apply {
                addAction(Intent.ACTION_SCREEN_OFF)
                addAction(Intent.ACTION_SCREEN_ON)
            }
        )
        ZikrSessionController.addListener(this)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_DISMISSED) return onNotificationDismissed()
        notificationHidden = false
        val session = ZikrSessionController.current(this)
        // Zaten önplandaysak yeniden istemeyiz: her istek bir bildirim güncellemesi sayılır, Android fazlasını atar.
        if (session == null || !(isRunning || promote(session))) {
            stopSelf()
            return START_NOT_STICKY
        }
        val started = !isRunning
        isRunning = true
        if (started) {
            lastPlace = placeOf(session)
            // Bildirim düğmesi veya sistem de servisi başlatabilir; onlar uygulamadan giriş sayılmaz.
            if (intent?.action == ACTION_SYNC) BlackScreen.enter(this, session)
        }
        when (intent?.action) {
            ACTION_INCREMENT -> ZikrSessionController.increment(this, ZikrEngine.Source.TOUCH)
            ACTION_NEXT -> ZikrSessionController.next(this)
            ACTION_RESET -> onResetAction()
            ACTION_TIMER_DONE -> ZikrSessionController.timerDone(this)
            ACTION_STOP_ALL -> setSurfaces(lock = false, floating = false)
        }
        // Sayı değiştiren düğmelerde ekran ve bildirim, oturum değişince zaten yenilenir.
        val counted = intent?.action == ACTION_INCREMENT || intent?.action == ACTION_NEXT
        if (counted && !started) return START_STICKY
        val settings = ZikrSettings.load(this)
        if (!settings.lockOn && !settings.floatingOn) {
            stopSelf()
            return START_NOT_STICKY
        }
        refresh()
        ZikrNativePlugin.emitSession()
        return START_STICKY
    }

    /** Kullanıcı bildirimi kaydırıp attı: yüzen sayaç açıksa o çalışmayı sürdürür, bildirim geri gelmez. */
    private fun onNotificationDismissed(): Int {
        setSurfaces(lock = false, floating = null)
        val floating = isRunning && ZikrSettings.load(this).floatingOn
        if (floating) notificationHidden = true else stopSelf()
        ZikrNativePlugin.emitSession()
        return if (floating) START_STICKY else START_NOT_STICKY
    }

    override fun onDestroy() {
        isRunning = false
        ZikrSessionController.removeListener(this)
        handler.removeCallbacksAndMessages(null)
        try {
            unregisterReceiver(screenReceiver)
        } catch (_: Exception) {
        }
        volumeKeys.stop()
        overlay.hide()
        cancelTimerAlarm()
        ZikrNativePlugin.emitSession()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        // Ekran döndüğünde sayaç ekranın dışında kalmasın.
        refresh()
    }

    // ---- Oturum değişince ---------------------------------------------------

    override fun onSessionChanged(session: ZikrSession, event: ZikrEngine.Event) {
        if (event != ZikrEngine.Event.NONE && resetPending) {
            resetPending = false
            handler.removeCallbacks(cancelReset)
        }
        noteCount(session)
        val settings = ZikrSettings.load(this)
        overlay.render(session, settings)
        syncVolumeKeys(session, settings)
        scheduleTimerAlarm(session)
        requestNotificationUpdate(event == ZikrEngine.Event.STEP_DONE || event == ZikrEngine.Event.ALL_DONE)
        ZikrNativePlugin.emitSession()
    }

    /** Ayarlar değiştiğinde veya servis yeniden başladığında bütün yüzeyleri eşitler. */
    private fun refresh() {
        val session = ZikrSessionController.current(this) ?: return
        val settings = ZikrSettings.load(this)
        if (settings.floatingOn && ZikrNativePlugin.canDrawOverlays(this)) {
            overlay.show(session, settings)
        } else {
            overlay.hide()
        }
        syncVolumeKeys(session, settings)
        scheduleTimerAlarm(session)
        postNotification()
    }

    private fun syncVolumeKeys(session: ZikrSession, settings: ZikrSettings) {
        val wanted = !session.finished &&
            ((settings.lockOn && settings.lockVolumeKeys) || (settings.floatingOn && settings.floatingVolumeKeys))
        if (wanted) volumeKeys.start() else volumeKeys.stop()
    }

    private fun onVolumePress() {
        val awake = (getSystemService(Context.POWER_SERVICE) as? PowerManager)?.isInteractive ?: true
        val prefs = ZikrSettings.prefs(this)
        val key = if (awake) ZikrSettings.KEY_VOL_SCREEN_ON else ZikrSettings.KEY_VOL_SCREEN_OFF
        prefs.edit().putInt(key, prefs.getInt(key, 0) + 1).apply()
        ZikrSessionController.increment(this, ZikrEngine.Source.VOLUME)
    }

    private fun noteCount(session: ZikrSession) {
        val place = placeOf(session)
        if (place == lastPlace) return
        lastPlace = place
        if (MainActivity.isVisible) BlackScreen.enter(this, session) else BlackScreen.counted(this, session)
    }

    private fun placeOf(session: ZikrSession) = Triple(session.mode, session.index, session.count)

    private fun onScreenOff() {
        volumeKeys.reassert()
        val session = ZikrSessionController.current(this) ?: return
        val settings = ZikrSettings.load(this)
        if (settings.screenMode != ZikrSettings.SCREEN_BLACK || session.finished) return
        if (!BlackScreen.mayOpen(this) || ZikrScreenActivity.isOpenOrJustLeft() || !ZikrNativePlugin.canDrawOverlays(this)) return
        try {
            startActivity(ZikrScreenActivity.intent(this, true))
        } catch (_: Exception) {
            // Telefon arka plandan ekran açmaya izin vermiyorsa bildirim çalışmayı sürdürür.
        }
    }

    // ---- Yüzen sayaç --------------------------------------------------------

    override fun onOverlayTap() = ZikrSessionController.increment(this, ZikrEngine.Source.TOUCH)

    override fun onOverlayNext() = ZikrSessionController.next(this)

    override fun onOverlayReset() = ZikrSessionController.reset(this)

    override fun onOverlayToggleVolume() {
        val prefs = ZikrSettings.prefs(this)
        prefs.edit()
            .putBoolean(ZikrSettings.KEY_FLOATING_VOLUME, !prefs.getBoolean(ZikrSettings.KEY_FLOATING_VOLUME, true))
            .apply()
        refresh()
        ZikrNativePlugin.emitSession()
    }

    override fun onOverlayClose() {
        setSurfaces(lock = null, floating = false)
        if (ZikrSettings.load(this).lockOn) refresh() else stopSelf()
        ZikrNativePlugin.emitSession()
    }

    private fun setSurfaces(lock: Boolean?, floating: Boolean?) {
        val edit = ZikrSettings.prefs(this).edit()
        lock?.let { edit.putBoolean(ZikrSettings.KEY_LOCK_ON, it) }
        floating?.let { edit.putBoolean(ZikrSettings.KEY_FLOATING_ON, it) }
        edit.apply()
    }

    private fun onResetAction() {
        handler.removeCallbacks(cancelReset)
        if (resetPending) {
            resetPending = false
            ZikrSessionController.reset(this)
        } else {
            resetPending = true
            handler.postDelayed(cancelReset, 4000L)
        }
    }

    // ---- Bildirim -----------------------------------------------------------

    private fun promote(session: ZikrSession): Boolean {
        val notification = ZikrNotifications.build(this, session, ZikrSettings.load(this), resetPending)
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
        } else {
            0
        }
        return try {
            ServiceCompat.startForeground(this, ZikrNotifications.NOTIFICATION_ID, notification, type)
            true
        } catch (_: Exception) {
            // Android 12+ arka plandan yeniden başlatmaya izin vermeyebilir; çökmeden kapanırız.
            false
        }
    }

    /** Android saniyede beşten sık gelen güncellemeleri atar. Aralık bırakır, son sayıyı hep yazarız. */
    private fun requestNotificationUpdate(now: Boolean) {
        handler.removeCallbacks(notifyRunnable)
        val wait = NOTIFY_INTERVAL_MS - (SystemClock.elapsedRealtime() - lastNotifyAt)
        if (now || wait <= 0L) postNotification() else handler.postDelayed(notifyRunnable, wait)
    }

    private fun postNotification() {
        handler.removeCallbacks(notifyRunnable)
        if (notificationHidden) return
        val session = ZikrSessionController.current(this) ?: return
        lastNotifyAt = SystemClock.elapsedRealtime()
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        try {
            val notification = ZikrNotifications.build(this, session, ZikrSettings.load(this), resetPending)
            posted = notification
            nm.notify(ZikrNotifications.NOTIFICATION_ID, notification)
        } catch (_: Exception) {
        }
        handler.removeCallbacks(checkNotification)
        handler.postDelayed(checkNotification, CHECK_AFTER_MS)
    }

    /** Son güncelleme yine de atıldıysa bildirimde eski zikir kalmasın: ekrandakine bakılır, farklıysa yeniden yazılır. */
    private fun repostIfDropped() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return
        val wanted = posted ?: return
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val shown = try {
            nm.activeNotifications.firstOrNull { it.id == ZikrNotifications.NOTIFICATION_ID }?.notification ?: return
        } catch (_: Exception) {
            return
        }
        fun line(n: Notification, key: String) = n.extras.getCharSequence(key)?.toString()
        val same = listOf(Notification.EXTRA_TITLE, Notification.EXTRA_TEXT).all { line(wanted, it) == line(shown, it) }
        if (!same) postNotification()
    }

    // ---- Süreli zikirler ----------------------------------------------------

    private fun timerIntent(): PendingIntent = PendingIntent.getService(
        this,
        16,
        Intent(this, ZikrSessionService::class.java).setAction(ACTION_TIMER_DONE),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    private fun scheduleTimerAlarm(session: ZikrSession) {
        if (!session.timerRunning(System.currentTimeMillis())) {
            cancelTimerAlarm()
            return
        }
        Alarms.setExactWakeup(this, session.timerEndAt, timerIntent())
    }

    private fun cancelTimerAlarm() {
        (getSystemService(Context.ALARM_SERVICE) as? AlarmManager)?.cancel(timerIntent())
    }

    companion object {
        private const val PKG = "app.namazvezikir.android"
        const val ACTION_SYNC = "$PKG.ZIKR_SYNC"
        const val ACTION_INCREMENT = "$PKG.ZIKR_INCREMENT"
        const val ACTION_NEXT = "$PKG.ZIKR_NEXT"
        const val ACTION_RESET = "$PKG.ZIKR_RESET"
        const val ACTION_STOP_ALL = "$PKG.ZIKR_STOP"
        const val ACTION_DISMISSED = "$PKG.ZIKR_DISMISSED"
        const val ACTION_TIMER_DONE = "$PKG.ZIKR_TIMER_DONE"
        private const val NOTIFY_INTERVAL_MS = 350L
        private const val CHECK_AFTER_MS = 1200L

        @Volatile
        var isRunning: Boolean = false
            private set

        fun sync(context: Context) {
            ContextCompat.startForegroundService(
                context,
                Intent(context, ZikrSessionService::class.java).setAction(ACTION_SYNC)
            )
        }
    }
}
