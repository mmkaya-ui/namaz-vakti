package app.namazvezikir.android

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import app.namazvezikir.android.widget.BaseWidget
import app.namazvezikir.android.widget.Prayer
import app.namazvezikir.android.widget.WidgetStore
import org.json.JSONObject

/**
 * Namaz vakti hatırlatmaları. Vakitler, uygulamanın widget'lar için yazdığı 400 günlük tablodan okunur;
 * uygulama kapalıyken de çalışır. Her an yalnızca sıradaki hatırlatmanın alarmı kuruludur.
 */
object PrayerReminders {
    private const val PREFS = "prayer_reminders"
    private const val KEY_CONFIG = "config"
    private const val KEY_LAST = "last"
    private const val CHANNEL_PREFIX = "prayer_reminder_"
    private const val NOTIFICATION_ID = 4200
    private const val TEST_ID = 4299
    private const val MAX_MINUTES = 180

    /** Telefon kapalıyken kaçan hatırlatma bu süreden eskiyse artık gösterilmez. */
    private const val LATE_MS = 10 * 60_000L

    /** Vakit girdikten bu kadar sonra bildirim kendiliğinden kalkar. */
    private const val KEEP_MS = 30 * 60_000L

    /** res/raw içindeki sesler. "system" telefonun kendi bildirim sesi, "none" sessizdir. */
    private val SOUNDS = mapOf("ney" to "reminder_ney", "kanun" to "reminder_kanun", "water" to "reminder_water", "chime" to "reminder_chime")
    private val VIBRATION = longArrayOf(0, 350, 200, 350, 200, 600)

    private class Config(val minutes: Map<Prayer, Int>, val vibrate: Boolean, val sound: String) {
        val channel: String get() = CHANNEL_PREFIX + sound + if (vibrate) "_v" else ""
    }

    private fun prefs(context: Context) = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun config(context: Context): Config {
        val o = try {
            JSONObject(prefs(context).getString(KEY_CONFIG, "{}") ?: "{}")
        } catch (_: Exception) {
            JSONObject()
        }
        val minutes = o.optJSONObject("minutes") ?: JSONObject()
        return Config(
            minutes = Prayer.values().filter { minutes.has(it.key) }.associateWith { minutes.optInt(it.key, 0).coerceIn(0, MAX_MINUTES) },
            vibrate = o.optBoolean("vibrate", true),
            sound = o.optString("sound", "ney").takeIf { it in SOUNDS || it == "system" || it == "none" } ?: "ney"
        )
    }

    fun save(context: Context, json: JSONObject) {
        prefs(context).edit().putString(KEY_CONFIG, json.toString()).putLong(KEY_LAST, System.currentTimeMillis()).apply()
        schedule(context)
    }

    fun schedule(context: Context) {
        val app = context.applicationContext
        val next = WidgetStore.data(app)?.let { ReminderPlan.next(it.days, config(app).minutes, System.currentTimeMillis()) }
        val alarm = PendingIntent.getBroadcast(
            app,
            610,
            Intent(app, PrayerReminderReceiver::class.java).setAction(PrayerReminderReceiver.ACTION_REMIND),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        if (next == null) {
            (app.getSystemService(Context.ALARM_SERVICE) as? AlarmManager)?.cancel(alarm)
        } else {
            Alarms.setExactWakeup(app, next.atMs, alarm)
        }
    }

    /** Alarm çalınca, telefon açılınca veya saat değişince: zamanı gelenleri gösterir, sıradakini kurar. */
    fun refresh(context: Context) {
        val now = System.currentTimeMillis()
        val last = prefs(context).getLong(KEY_LAST, now)
        prefs(context).edit().putLong(KEY_LAST, now).apply()
        val data = WidgetStore.data(context)
        if (data != null) {
            val from = if (last > now) now else maxOf(last, now - LATE_MS)
            for (r in ReminderPlan.due(data.days, config(context).minutes, from, now)) show(context, data, r, now)
        }
        schedule(context)
    }

    private fun show(context: Context, data: WidgetStore.Data, reminder: Reminder, now: Long) {
        // Geç çalan hatırlatma, kalan süreyi doğru söylesin.
        val left = ((reminder.prayerMs - now + 59_999L) / 60_000L).toInt()
        val name = data.name(reminder.prayer)
        val title = if (left > 0) {
            Txt.get(data.lang, "remindSoon").replace("{to}", data.until(reminder.prayer).removeSuffix(" kalan")).replace("{name}", name).replace("{n}", "$left")
        } else {
            when (reminder.prayer) {
                Prayer.SUNRISE -> Txt.get(data.lang, "remindSunrise")
                else -> Txt.get(data.lang, "remindNow").replace("{name}", name)
            }
        }
        val text = listOf("$name ${BaseWidget.time(reminder.prayerMs)}", data.location).filter { it.isNotBlank() }.joinToString(" · ")
        post(context, NOTIFICATION_ID + reminder.prayer.ordinal, title, text, data.lang, reminder.prayerMs - now + KEEP_MS)
    }

    /** Ayar ekranındaki "Dene": seçilen ses ve titreşimle örnek bildirim. */
    fun test(context: Context) {
        val lang = WidgetStore.lang(context)
        post(context, TEST_ID, Txt.get(lang, "remindTest"), Txt.get(lang, "remindTestText"), lang, 60_000L)
    }

    private fun sound(context: Context, config: Config): Uri? = when (val file = SOUNDS[config.sound]) {
        null -> if (config.sound == "system") Settings.System.DEFAULT_NOTIFICATION_URI else null
        // Adıyla yazılır: sayısal kaynak numarası her sürümde değişir, kanal ise sesi hep saklar.
        else -> Uri.parse("android.resource://${context.packageName}/raw/$file")
    }

    /** Android'de ses ve titreşim kanala bağlıdır ve sonradan değişmez; her seçimin kendi kanalı olur. */
    private fun channel(context: Context, config: Config, lang: String) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(NotificationManager::class.java) ?: return
        nm.createNotificationChannel(
            NotificationChannel(config.channel, Txt.get(lang, "remindChannel"), NotificationManager.IMPORTANCE_HIGH).apply {
                description = Txt.get(lang, "remindChannelDesc")
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                setSound(
                    sound(context, config),
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                )
                enableVibration(config.vibrate)
                if (config.vibrate) vibrationPattern = VIBRATION
            }
        )
        for (old in nm.notificationChannels) {
            if (old.id.startsWith(CHANNEL_PREFIX) && old.id != config.channel) nm.deleteNotificationChannel(old.id)
        }
    }

    private fun post(context: Context, id: Int, title: String, text: String, lang: String, keepMs: Long) {
        val config = config(context)
        channel(context, config, lang)
        val notification = NotificationCompat.Builder(context, config.channel)
            .setSmallIcon(R.drawable.ic_stat_zikr)
            .setColor(Color.parseColor("#059669"))
            .setContentTitle(title)
            .setContentText(text)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setSound(sound(context, config))
            .setVibrate(if (config.vibrate) VIBRATION else null)
            .setAutoCancel(true)
            .setTimeoutAfter(keepMs)
            .setContentIntent(BaseWidget.openApp(context, 32, "times"))
            .build()
        try {
            NotificationManagerCompat.from(context).notify(id, notification)
        } catch (_: SecurityException) {
            // Bildirim izni yok; ayar ekranı bunu kullanıcıya söyler.
        }
    }
}

/** Hatırlatma alarmı; telefon açılışı, güncelleme, saat ve saat dilimi değişimi. */
class PrayerReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = PrayerReminders.refresh(context)

    companion object {
        const val ACTION_REMIND = "app.namazvezikir.android.PRAYER_REMINDER"
    }
}
