package app.namazvezikir.android.watch

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import app.namazvezikir.android.R
import app.namazvezikir.android.ReminderPlan
import app.namazvezikir.android.widget.Prayer

/** Bir çalış: hangi vakit ve ne zaman giriyor. */
class Ring(val prayer: Prayer, val prayerMs: Long) {
    fun put(intent: Intent): Intent = intent.putExtra("prayer", prayer.key).putExtra("at", prayerMs)

    fun title(data: WatchData?, now: Long): String {
        val lang = data?.lang ?: "tr"
        val name = data?.name(prayer) ?: prayer.key
        val left = minutesLeft(now, prayerMs)
        return when {
            left > 0 -> Words.get(lang, "soon").replace("{to}", data?.until(prayer).orEmpty().removeSuffix(" kalan")).replace("{name}", name).replace("{n}", "$left")
            prayer == Prayer.SUNRISE -> Words.get(lang, "sunrise")
            else -> Words.get(lang, "entered").replace("{name}", name)
        }
    }

    fun detail(data: WatchData?, now: Long): String {
        val lang = data?.lang ?: "tr"
        val next = data?.now(now)
        return if (prayerMs > now || next == null) Words.get(lang, "timeIs").replace("{t}", clock(prayerMs))
        else Words.get(lang, "nextIs").replace("{name}", data.name(next.next)).replace("{t}", clock(next.nextMs))
    }

    companion object {
        fun of(intent: Intent?): Ring? {
            val prayer = Prayer.values().firstOrNull { it.key == intent?.getStringExtra("prayer") } ?: return null
            return Ring(prayer, intent!!.getLongExtra("at", 0L))
        }
    }
}

/** Vakit alarmı. Saat vakitleri kendi tablosundan okur; telefon yanında olmasa da çalar. */
object PrayerAlarm {
    private const val SNOOZE_MS = 5 * 60_000L

    private fun intent(context: Context, code: Int, ring: Ring?): PendingIntent = PendingIntent.getBroadcast(
        context, code, Intent(context, AlarmReceiver::class.java).also { ring?.put(it) }, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    fun schedule(context: Context) {
        PhoneLink.dropDoubleReminders(context)
        val manager = context.getSystemService(AlarmManager::class.java)
        val data = WatchStore.data(context).value
        val alarms = WatchStore.alarms.value
        val next = data?.let { ReminderPlan.next(it.days, alarms.rules, null, System.currentTimeMillis()) { r -> alarms.skips(r.prayer, r.prayerMs) } }
        if (next == null) manager.cancel(intent(context, 2, null))
        else Refresh.exact(manager, next.atMs, intent(context, 2, Ring(next.prayer, next.prayerMs)))
    }

    fun snooze(context: Context, ring: Ring) {
        Refresh.exact(context.getSystemService(AlarmManager::class.java), System.currentTimeMillis() + SNOOZE_MS, intent(context, 3, ring))
    }
}

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        WatchStore.data(context)
        Ring.of(intent)?.let { ring -> context.startForegroundService(ring.put(Intent(context, RingService::class.java))) }
        PrayerAlarm.schedule(context)
    }
}

/** Alarmın kaç kez çalacağı ve bunun ne kadar süreceği. Bir çalış: sesin kendisi (4,3 sn) ve kısa bir ara, ses yoksa bir titreşim dizisi. */
object RingLength {
    const val MAX = 20
    const val USUAL = 5

    fun beatMs(how: String): Long = if (how == "vibrate") 3_200L else 4_500L

    fun totalMs(how: String, repeats: Int): Long = beatMs(how) * repeats
}

/** Çalan alarm: titretir, ses çalar, bildirimi gösterir. Kapatılmazsa seçilen sayıda çalıp susar, bildirimi kalır. */
class RingService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private var player: MediaPlayer? = null
    private var ring: Ring? = null
    private var screen: PowerManager.WakeLock? = null

    /** Alarm ekranı açılamayıp yalnız bildirim göründüğünde de saatin tuşu ya da ekranı avuçla kapatmak alarmı susturur. */
    private val pressed = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (ringing == null) return
            if (intent.action != Intent.ACTION_SCREEN_OFF) {
                // Her tuşun nedeni ayrıdır (ana tuş, son uygulamalar, yardımcı). Kilit ve ekran koruyucu kullanıcının işi değildir.
                if (intent.getStringExtra("reason") !in setOf(null, "lock", "dream")) finish(keep = false)
            } else if (!getSystemService(PowerManager::class.java).isInteractive) finish(keep = true)
        }
    }

    override fun onCreate() {
        super.onCreate()
        @Suppress("DEPRECATION")
        val filter = IntentFilter(Intent.ACTION_SCREEN_OFF).apply { addAction(Intent.ACTION_CLOSE_SYSTEM_DIALOGS) }
        ContextCompat.registerReceiver(this, pressed, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            STOP -> finish(keep = false)
            SNOOZE -> {
                ring?.let { PrayerAlarm.snooze(this, it) }
                finish(keep = false)
            }
            else -> Ring.of(intent)?.let { start(it) } ?: finish(keep = false)
        }
        return START_NOT_STICKY
    }

    private fun start(next: Ring) {
        quiet()
        ring = next
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) ServiceInfo.FOREGROUND_SERVICE_TYPE_SYSTEM_EXEMPTED else 0
        ServiceCompat.startForeground(this, SERVICE_ID, quietNotification(next), type)
        // Wear OS servis bildirimini öne çıkarmaz; düğmeli uyarı ayrı bildirimdir.
        // Uygulama açıkken alarm ekranı gelir; bildirimin balonu onun alt düğmesini örterdi. Yine de açılamazsa bildirim çıkar.
        val show = Runnable { if (!AlarmActivity.visible) getSystemService(NotificationManager::class.java).notify(ID, notification(next, ringing = true)) }
        if (MainActivity.visible || AlarmActivity.visible) handler.postDelayed(show, 1_500) else show.run()
        val alarms = WatchStore.alarms.value
        // Tek çalışta bile ekran, okuyup erteleyecek kadar açık kalır.
        val open = RingLength.totalMs(alarms.ring, alarms.repeats).coerceAtLeast(OPEN_MS)
        // Ekran çalarken açık kalır; sönerse düğmeler de gider.
        @Suppress("DEPRECATION")
        screen = getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP, "namaz:alarm").apply { acquire(open + 5_000) }
        ringing = next
        AlarmActivity.show(this, next)
        if (alarms.ring != "vibrate") player = sound()
        beat(alarms.ring, alarms.repeats)
        handler.postDelayed({ finish(keep = true) }, open)
    }

    private fun beat(how: String, left: Int) {
        if (left == 0) return
        if (how != "sound") vibrate()
        player?.run {
            seekTo(0)
            start()
        }
        handler.postDelayed({ beat(how, left - 1) }, RingLength.beatMs(how))
    }

    private fun vibrate() {
        val vibrator = getSystemService(Vibrator::class.java) ?: return
        val effect = VibrationEffect.createWaveform(longArrayOf(0, 400, 250, 400, 250, 700), -1)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            vibrator.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
        } else {
            @Suppress("DEPRECATION")
            vibrator.vibrate(effect, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
        }
    }

    private fun sound(): MediaPlayer? = try {
        MediaPlayer().apply {
            setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
            resources.openRawResourceFd(R.raw.reminder_ney).use { setDataSource(it.fileDescriptor, it.startOffset, it.length) }
            prepare()
        }
    } catch (_: Exception) {
        null
    }

    private fun quiet() {
        handler.removeCallbacksAndMessages(null)
        getSystemService(Vibrator::class.java)?.cancel()
        player?.release()
        player = null
        screen?.takeIf { it.isHeld }?.release()
        screen = null
        ringing = null
    }

    private fun finish(keep: Boolean) {
        quiet()
        stopForeground(STOP_FOREGROUND_REMOVE)
        val nm = getSystemService(NotificationManager::class.java)
        val last = ring
        if (keep && last != null) nm.notify(ID, notification(last, ringing = false)) else nm.cancel(ID)
        AlarmActivity.close()
        stopSelf()
    }

    override fun onDestroy() {
        unregisterReceiver(pressed)
        quiet()
        super.onDestroy()
    }

    /** Çalarken servisin açık kalması için gereken, dikkat çekmeyen bildirim. */
    private fun quietNotification(ring: Ring): Notification {
        val data = WatchStore.data(this).value
        val name = Words.get(data?.lang ?: "tr", "alarm")
        getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel(QUIET, name, NotificationManager.IMPORTANCE_LOW))
        return NotificationCompat.Builder(this, QUIET).setSmallIcon(R.drawable.ic_bell).setContentTitle(ring.title(data, System.currentTimeMillis()))
            .setLocalOnly(true).setContentIntent(AlarmActivity.pending(this, ring)).build()
    }

    private fun notification(ring: Ring, ringing: Boolean): Notification {
        val data = WatchStore.data(this).value
        val lang = data?.lang ?: "tr"
        val now = System.currentTimeMillis()
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL, Words.get(lang, "alarmChannel"), NotificationManager.IMPORTANCE_HIGH).apply {
                // Sesi ve titreşimi servis kendisi yapar: kullanıcının seçimi kanal ayarında kilitli kalmasın.
                // Wear OS tamamen sessiz kanalın bildirimini ekrana çıkarmaz; bu yüzden bir milisaniyelik titreşimi var.
                setSound(null, null)
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 1)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
        )
        fun act(action: String, code: Int) = PendingIntent.getService(
            this, code, Intent(this, RingService::class.java).setAction(action), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val open = AlarmActivity.pending(this, ring)
        // Susunca kalan bildirim öne çıkmaz, ekranı açmaz.
        return NotificationCompat.Builder(this, if (ringing) CHANNEL else QUIET)
            .setSmallIcon(R.drawable.ic_stat_zikr)
            .setColor(0xFF34D399.toInt())
            .setContentTitle(ring.title(data, now))
            .setContentText(ring.detail(data, now))
            .setCategory(if (ringing) NotificationCompat.CATEGORY_ALARM else NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(!ringing)
            .setDeleteIntent(if (ringing) act(STOP, 5) else null)
            .setLocalOnly(true)
            .setTimeoutAfter(KEEP_MS)
            .setContentIntent(if (ringing) open else MainActivity.pending(this, "home", 9))
            .apply {
                if (!ringing) return@apply
                setFullScreenIntent(open, true)
                addAction(R.drawable.ic_close, Words.get(lang, "stop"), act(STOP, 5))
                addAction(R.drawable.ic_bell, Words.get(lang, "snooze"), act(SNOOZE, 6))
            }
            .build()
    }

    companion object {
        /** Şu an çalan alarm; uygulama açılırsa önce alarm ekranı gelir. */
        var ringing: Ring? = null
            private set

        const val STOP = "dur"
        const val SNOOZE = "ertele"
        private const val CHANNEL = "vakit_cal"
        private const val QUIET = "vakit_servis"
        private const val ID = 41
        private const val SERVICE_ID = 40
        private const val OPEN_MS = 15_000L
        private const val KEEP_MS = 30 * 60_000L

        /** Alarm ekranı bildirime dokunularak açıldıysa bildirimin işi biter. */
        fun seen(context: Context) {
            if (ringing != null) context.getSystemService(NotificationManager::class.java).cancel(ID)
        }

        fun send(context: Context, action: String) {
            context.startService(Intent(context, RingService::class.java).setAction(action))
        }
    }
}
