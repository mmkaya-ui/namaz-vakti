package app.namazvezikir.android

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.media.VolumeProvider
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.core.content.ContextCompat

/**
 * Uygulama ekranda değilken ses tuşlarını alır. Android bu tuşları doğrudan vermez; iki yol birlikte denenir:
 *
 * 1. Kendimizi uzaktan ses kontrolü gibi tanıtırız, telefon tuşu bize iletir. Bazı telefonlar iletmez.
 * 2. Duyulmayan bir ses çalarız; tuş medya sesini değiştirince basışı bu değişimden anlar, sesi geri alırız.
 *
 * Birinci yolun bu telefonda çalıştığı bir kez görülürse ikincisi açılmaz, pil harcanmaz.
 * [direct] yalnızca testte kapatılır: ikinci yol tek başına denenir.
 */
class VolumeKeyCapture(
    private val context: Context,
    private val direct: Boolean = true,
    private val onPress: () -> Unit
) {
    private val handler = Handler(Looper.getMainLooper())
    private var session: MediaSession? = null
    private val filter = VolumePressFilter()
    private val stream = StreamWatch()

    fun start() {
        if (session != null) {
            stream.keepAwake()
            return
        }
        if (!direct) {
            stream.start()
            return
        }
        try {
            val s = MediaSession(context, "NamazZikrVolumeKeys")
            // Dinleyici boş olsa da gereklidir: Android, dinleyicisi olmayan oturuma ses tuşunu iletmez.
            s.setCallback(object : MediaSession.Callback() {}, handler)
            s.setPlaybackToRemote(object : VolumeProvider(VOLUME_CONTROL_RELATIVE, 100, 50) {
                override fun onAdjustVolume(direction: Int) {
                    handler.post {
                        if (direction != 0) rememberDirect()
                        if (filter.accept(direction, SystemClock.elapsedRealtime())) onPress()
                        currentVolume = 50
                    }
                }
            })
            s.setPlaybackState(playing())
            s.isActive = true
            session = s
            if (!directWorks()) stream.start()
        } catch (_: Exception) {
            stop()
        }
    }

    /** Ekran kapanınca bazı telefonlar etkin oturumu değiştirir; önceliği geri alırız. */
    fun reassert() {
        session?.let {
            try {
                it.isActive = true
                it.setPlaybackState(playing())
            } catch (_: Exception) {
            }
        }
        stream.keepAwake()
    }

    fun stop() {
        stream.stop()
        session?.let {
            try {
                it.isActive = false
                it.release()
            } catch (_: Exception) {
            }
        }
        session = null
    }

    private fun playing(): PlaybackState = PlaybackState.Builder()
        .setActions(PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PLAY_PAUSE)
        .setState(PlaybackState.STATE_PLAYING, 0L, 1f)
        .build()

    /** Sistem güncellemesi bu davranışı değiştirebilir, o yüzden sürümle birlikte saklanır. */
    private fun directWorks(): Boolean =
        ZikrSettings.prefs(context).getString(ZikrSettings.KEY_VOL_DIRECT, null) == Build.FINGERPRINT

    private fun rememberDirect() {
        if (!directWorks()) ZikrSettings.prefs(context).edit().putString(ZikrSettings.KEY_VOL_DIRECT, Build.FINGERPRINT).apply()
        stream.stop()
    }

    /** İkinci yol: medya sesindeki değişimi izler. */
    private inner class StreamWatch : BroadcastReceiver() {
        private val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        private var guard: VolumeGuard? = null
        private var original = 0
        private var silence: AudioTrack? = null
        private val rest = Runnable { stopSilence() }

        fun start() {
            val am = audio ?: return
            if (guard != null) return
            try {
                val min = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) am.getStreamMinVolume(MUSIC) else 0
                original = am.getStreamVolume(MUSIC)
                val g = VolumeGuard(min, am.getStreamMaxVolume(MUSIC), original)
                ContextCompat.registerReceiver(context, this, IntentFilter(VOLUME_CHANGED), ContextCompat.RECEIVER_NOT_EXPORTED)
                guard = g
                if (g.base != original) am.setStreamVolume(MUSIC, g.base, 0)
                keepAwake()
            } catch (_: Exception) {
                stop()
            }
        }

        /** Ses yalnızca çalan bir şey varken ekran kapalıyken de değişir. Uzun süre basılmazsa pil için susarız. */
        fun keepAwake() {
            if (guard == null) return
            if (silence == null) silence = playSilence()
            handler.removeCallbacks(rest)
            handler.postDelayed(rest, REST_AFTER_MS)
        }

        fun stop() {
            handler.removeCallbacks(rest)
            stopSilence()
            val g = guard ?: return
            guard = null
            try {
                context.unregisterReceiver(this)
            } catch (_: Exception) {
            }
            try {
                if (g.base != original && !g.movedByUser) audio?.setStreamVolume(MUSIC, original, 0)
            } catch (_: Exception) {
            }
        }

        override fun onReceive(c: Context, intent: Intent) {
            val g = guard ?: return
            if (intent.getIntExtra(EXTRA_TYPE, -1) != MUSIC) return
            val value = intent.getIntExtra(EXTRA_VALUE, g.base)
            val step = g.onChange(value, SystemClock.elapsedRealtime())
            if (step.restore) {
                try {
                    audio?.setStreamVolume(MUSIC, g.base, 0)
                } catch (_: Exception) {
                }
            }
            if (step.press) {
                keepAwake()
                onPress()
            }
        }

        private fun playSilence(): AudioTrack? = try {
            val frames = RATE
            val track = AudioTrack(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build(),
                AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(RATE)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build(),
                frames * 2,
                AudioTrack.MODE_STATIC,
                AudioManager.AUDIO_SESSION_ID_GENERATE
            )
            track.write(ByteArray(frames * 2), 0, frames * 2)
            track.setLoopPoints(0, frames, -1)
            track.play()
            track
        } catch (_: Exception) {
            null
        }

        private fun stopSilence() {
            silence?.let {
                try {
                    it.stop()
                } catch (_: Exception) {
                }
                it.release()
            }
            silence = null
        }
    }

    private companion object {
        const val MUSIC = AudioManager.STREAM_MUSIC
        const val RATE = 8000
        const val REST_AFTER_MS = 20 * 60_000L
        const val VOLUME_CHANGED = "android.media.VOLUME_CHANGED_ACTION"
        const val EXTRA_TYPE = "android.media.EXTRA_VOLUME_STREAM_TYPE"
        const val EXTRA_VALUE = "android.media.EXTRA_VOLUME_STREAM_VALUE"
    }
}

/**
 * Medya sesindeki değişimin tuş basışı mı, kullanıcının kaydırıcıyla yaptığı ayar mı olduğunu ayırır.
 * Android'e bağlı değildir, JVM'de denenebilir.
 */
class VolumeGuard(private val min: Int, private val max: Int, start: Int) {
    class Step(val press: Boolean, val restore: Boolean)

    private val filter = VolumePressFilter()

    /** Sesin tutulduğu yer. Uçlarda tuş sesi değiştiremeyeceği için uçlardan bir adım içeridedir. */
    var base = inside(start)
        private set

    var movedByUser = false
        private set

    fun onChange(value: Int, at: Long): Step {
        val distance = kotlin.math.abs(value - base)
        if (distance == 0) return Step(press = false, restore = false)
        // Tuş bir adım değiştirir; hızlı basışta geri almadan önce birkaç adım birikebilir.
        if (distance > 3) {
            base = inside(value)
            movedByUser = true
            return Step(press = false, restore = base != value)
        }
        return Step(press = filter.accept(if (value > base) 1 else -1, at), restore = true)
    }

    private fun inside(value: Int): Int = if (max - min < 2) value else value.coerceIn(min + 1, max - 1)
}

/** Basılı tutulan tuşu tek basış sayar. Android'e bağlı değildir, JVM'de denenebilir. */
class VolumePressFilter {
    private var lastEventAt = -10_000L
    private var held = false
    private var seesRelease = false

    fun accept(direction: Int, at: Long): Boolean {
        if (direction == 0) {
            seesRelease = true
            held = false
            return false
        }
        val gap = at - lastEventAt
        lastEventAt = at
        // Bırakma bildirimi gelen telefonlarda: bırakılmadan gelen her olay basılı tutmadır.
        // Bildirim kaybolursa iki saniye sonra yeniden saymaya başlarız.
        if (seesRelease) {
            val repeat = held && gap < 2000L
            held = true
            return !repeat
        }
        // Bırakma bildirimi gelmeyen telefonlarda: tekrarlar çok sık gelir (yaklaşık 50 ms).
        return gap >= REPEAT_GAP_MS
    }

    companion object {
        const val REPEAT_GAP_MS = 120L
    }
}
