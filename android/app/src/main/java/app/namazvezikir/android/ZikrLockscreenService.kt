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
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.media.VolumeProviderCompat
import org.json.JSONArray

class ZikrLockscreenService : Service() {

    private data class ZikrStep(val title: String, val target: Int)

    private lateinit var prefs: SharedPreferences
    private val handler = Handler(Looper.getMainLooper())
    private var mediaSession: MediaSessionCompat? = null

    private var mode = "morning"
    private var lang = "tr"
    private var queue: List<ZikrStep> = emptyList()
    private var index = 0
    private var count = 0
    private var finished = false
    private var vibrationEnabled = true
    private var volumeKeysEnabled = true

    private var resetConfirmPending = false
    private val resetCancelRunnable = Runnable {
        resetConfirmPending = false
        updateNotification()
    }

    override fun onCreate() {
        super.onCreate()
        prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_INCREMENT -> {
                loadStateFromPrefs()
                handleIncrement()
                return START_STICKY
            }
            ACTION_NEXT -> {
                loadStateFromPrefs()
                handleNextStep()
                return START_STICKY
            }
            ACTION_RESET -> {
                loadStateFromPrefs()
                handleResetAction()
                return START_STICKY
            }
            else -> {
                loadStateFromPrefs()
                resetConfirmPending = false
                handler.removeCallbacks(resetCancelRunnable)
                promoteToForeground()
                syncMediaSession()
                isRunning = true
                activeMode = mode
                emitState()
                return START_STICKY
            }
        }
    }

    override fun onDestroy() {
        isRunning = false
        handler.removeCallbacks(resetCancelRunnable)
        releaseMediaSession()
        ZikrNativePlugin.emitLockscreenState(false, mode, index, count, finished)
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun loadStateFromPrefs() {
        mode = prefs.getString(KEY_MODE, "morning") ?: "morning"
        lang = prefs.getString(KEY_LANG, "tr") ?: "tr"
        index = prefs.getInt(KEY_INDEX, 0).coerceAtLeast(0)
        count = prefs.getInt(KEY_COUNT, 0).coerceAtLeast(0)
        finished = prefs.getBoolean(KEY_FINISHED, false)
        vibrationEnabled = prefs.getBoolean(KEY_VIBRATION, true)
        volumeKeysEnabled = prefs.getBoolean(KEY_VOLUME_KEYS, true)

        val jsonStr = prefs.getString(KEY_QUEUE_JSON, "[]") ?: "[]"
        val list = mutableListOf<ZikrStep>()
        try {
            val arr = JSONArray(jsonStr)
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                list.add(
                    ZikrStep(
                        title = obj.optString("title", "Zikir"),
                        target = obj.optInt("target", 0)
                    )
                )
            }
        } catch (_: Throwable) {
        }
        queue = list
        if (queue.isNotEmpty() && index >= queue.size) {
            index = queue.size - 1
        }
    }

    private fun saveProgressToPrefs() {
        prefs.edit()
            .putInt(KEY_INDEX, index)
            .putInt(KEY_COUNT, count)
            .putBoolean(KEY_FINISHED, finished)
            .apply()
    }

    private fun emitState() {
        ZikrNativePlugin.emitLockscreenState(true, mode, index, count, finished)
    }

    private fun handleIncrement() {
        if (finished || queue.isEmpty()) return
        if (resetConfirmPending) {
            resetConfirmPending = false
            handler.removeCallbacks(resetCancelRunnable)
        }

        val current = queue[index]
        count += 1

        val completedStep = current.target > 0 && count >= current.target
        if (completedStep) {
            if (vibrationEnabled) {
                ZikrVibrator.pattern(this, longArrayOf(0, 80, 70, 140))
            }
            if (index < queue.size - 1) {
                index += 1
                count = 0
            } else {
                finished = true
                releaseMediaSession()
            }
        } else {
            if (vibrationEnabled) {
                ZikrVibrator.oneShot(this, 35L)
            }
        }

        saveProgressToPrefs()
        updateNotification()
        emitState()
    }

    private fun handleNextStep() {
        if (finished || queue.isEmpty()) return
        if (resetConfirmPending) {
            resetConfirmPending = false
            handler.removeCallbacks(resetCancelRunnable)
        }

        if (index < queue.size - 1) {
            index += 1
            count = 0
        } else {
            finished = true
            releaseMediaSession()
        }
        if (vibrationEnabled) {
            ZikrVibrator.oneShot(this, 45L)
        }

        saveProgressToPrefs()
        updateNotification()
        emitState()
    }

    private fun handleResetAction() {
        if (finished || queue.isEmpty()) return
        if (!resetConfirmPending) {
            resetConfirmPending = true
            handler.removeCallbacks(resetCancelRunnable)
            handler.postDelayed(resetCancelRunnable, 4000L)
            updateNotification()
            return
        }

        resetConfirmPending = false
        handler.removeCallbacks(resetCancelRunnable)
        count = 0
        if (vibrationEnabled) {
            ZikrVibrator.pattern(this, longArrayOf(0, 40, 50, 90))
        }
        saveProgressToPrefs()
        updateNotification()
        emitState()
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
                "Kilit Ekranı Zikir",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Kilit ekranında aktif tesbihat takibi"
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                setShowBadge(false)
            }
            getSystemService(NotificationManager::class.java)?.createNotificationChannel(channel)
        }
    }

    private fun serviceActionPendingIntent(action: String, requestCode: Int): PendingIntent {
        val i = Intent(this, ZikrLockscreenService::class.java).apply { this.action = action }
        return PendingIntent.getService(
            this,
            requestCode,
            i,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun buildNotification(): Notification {
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openPending = PendingIntent.getActivity(
            this,
            10,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stepLabel = when (lang) {
            "de" -> "Schritt"
            "en" -> "Step"
            else -> "Adım"
        }
        val doneLabel = when (lang) {
            "de" -> "Abgeschlossen"
            "en" -> "Completed"
            else -> "Tamamlandı"
        }
        val nextLabel = when (lang) {
            "de" -> "Weiter"
            "en" -> "Next"
            else -> "Sonraki"
        }
        val resetLabel = if (resetConfirmPending) {
            when (lang) {
                "de" -> "Sicher?"
                "en" -> "Sure?"
                else -> "Emin?"
            }
        } else {
            when (lang) {
                "de" -> "Reset"
                "en" -> "Reset"
                else -> "Sıfırla"
            }
        }
        val closeLabel = when (lang) {
            "de" -> "Schließen"
            "en" -> "Close"
            else -> "Kapat"
        }

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(applicationInfo.icon)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(!finished)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setContentIntent(openPending)
            .setDeleteIntent(serviceActionPendingIntent(ACTION_STOP, 14))

        if (finished || queue.isEmpty()) {
            builder
                .setContentTitle("Namaz ve Zikir")
                .setContentText(doneLabel)
                .setProgress(0, 0, false)
                .addAction(0, closeLabel, serviceActionPendingIntent(ACTION_STOP, 15))
            return builder.build()
        }

        val current = queue[index]
        val stepInfo = "$stepLabel ${index + 1}/${queue.size}"
        val progressText = if (current.target > 0) {
            "$count / ${current.target} • $stepInfo"
        } else {
            "$count • $stepInfo"
        }

        builder
            .setContentTitle(current.title)
            .setContentText(progressText)
            .addAction(0, "+1", serviceActionPendingIntent(ACTION_INCREMENT, 11))
            .addAction(0, nextLabel, serviceActionPendingIntent(ACTION_NEXT, 12))
            .addAction(0, resetLabel, serviceActionPendingIntent(ACTION_RESET, 13))

        if (current.target > 0) {
            builder.setProgress(current.target, count.coerceAtMost(current.target), false)
        } else {
            builder.setProgress(0, 0, false)
        }

        return builder.build()
    }

    private fun updateNotification() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        nm.notify(NOTIFICATION_ID, buildNotification())
    }

    private fun syncMediaSession() {
        if (!volumeKeysEnabled || finished || queue.isEmpty()) {
            releaseMediaSession()
            return
        }
        if (mediaSession != null) return

        try {
            val session = MediaSessionCompat(this, "NamazZikrPocketSession")
            val volumeProvider = object : VolumeProviderCompat(VOLUME_CONTROL_RELATIVE, 100, 50) {
                override fun onAdjustVolume(direction: Int) {
                    if (direction != 0) {
                        handler.post { handleIncrement() }
                    }
                }
            }
            session.setPlaybackToRemote(volumeProvider)
            session.setPlaybackState(
                PlaybackStateCompat.Builder()
                    .setActions(PlaybackStateCompat.ACTION_PLAY or PlaybackStateCompat.ACTION_PLAY_PAUSE)
                    .setState(PlaybackStateCompat.STATE_PLAYING, 0L, 1.0f)
                    .build()
            )
            session.isActive = true
            mediaSession = session

            // Brief silent audio pulse helps Android 14+ route screen-off volume keys to our session
            playSilentHintPulse()
        } catch (_: Throwable) {
            releaseMediaSession()
        }
    }

    private fun playSilentHintPulse() {
        try {
            val sampleRate = 8000
            val minBuf = AudioTrack.getMinBufferSize(
                sampleRate,
                AudioFormat.CHANNEL_OUT_MONO,
                AudioFormat.ENCODING_PCM_16BIT
            )
            if (minBuf <= 0) return
            val track = AudioTrack.Builder()
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                )
                .setAudioFormat(
                    AudioFormat.Builder()
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setSampleRate(sampleRate)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build()
                )
                .setBufferSizeInBytes(minBuf)
                .setTransferMode(AudioTrack.MODE_STATIC)
                .build()
            val silence = ByteArray(minBuf)
            track.write(silence, 0, silence.size)
            track.play()
            handler.postDelayed({
                try {
                    track.stop()
                    track.release()
                } catch (_: Throwable) {
                }
            }, 120L)
        } catch (_: Throwable) {
        }
    }

    private fun releaseMediaSession() {
        mediaSession?.let { s ->
            try {
                s.isActive = false
                s.release()
            } catch (_: Throwable) {
            }
        }
        mediaSession = null
    }

    companion object {
        const val PREFS_NAME = "zikr_lockscreen_prefs"
        const val KEY_MODE = "mode"
        const val KEY_LANG = "lang"
        const val KEY_QUEUE_JSON = "queueJson"
        const val KEY_INDEX = "index"
        const val KEY_COUNT = "count"
        const val KEY_FINISHED = "finished"
        const val KEY_VIBRATION = "vibrationEnabled"
        const val KEY_VOLUME_KEYS = "volumeKeysEnabled"

        const val CHANNEL_ID = "lockscreen_zikr_channel"
        const val NOTIFICATION_ID = 4103

        const val ACTION_START_OR_SYNC = "app.namazvezikir.android.LOCKSCREEN_START"
        const val ACTION_INCREMENT = "app.namazvezikir.android.LOCKSCREEN_INCREMENT"
        const val ACTION_NEXT = "app.namazvezikir.android.LOCKSCREEN_NEXT"
        const val ACTION_RESET = "app.namazvezikir.android.LOCKSCREEN_RESET"
        const val ACTION_STOP = "app.namazvezikir.android.LOCKSCREEN_STOP"

        @Volatile
        var isRunning: Boolean = false

        @Volatile
        var activeMode: String = "morning"
    }
}
