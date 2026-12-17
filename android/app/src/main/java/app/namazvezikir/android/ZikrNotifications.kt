package app.namazvezikir.android

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.Icon
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import java.util.Locale

/**
 * Zikir bildirimi. Android 16 ve üstünde sistemin "canlı bildirim" biçimini kullanır;
 * daha eski sürümlerde buna benzeyen özel bir düzen çizer.
 */
object ZikrNotifications {
    const val CHANNEL_ID = "zikr_session_v2"
    const val NOTIFICATION_ID = 4103
    private const val MAX_SEGMENTS = 10
    private val ACCENT = Color.parseColor("#059669")

    /** Android 16 sabitleri. Derleme Android 14 ile yapıldığı için adlarıyla yazılır. */
    private const val API_LIVE_UPDATES = 36
    private const val EXTRA_REQUEST_PROMOTED = "android.requestPromotedOngoing"
    const val FLAG_PROMOTED = 0x00040000

    fun createChannel(context: Context, lang: String) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(NotificationManager::class.java) ?: return
        // Önemi "varsayılan": sessiz bildirimleri kilit ekranında gizleyen telefonlarda da görünür.
        val channel = NotificationChannel(
            CHANNEL_ID,
            Txt.get(lang, "channelName"),
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
            description = Txt.get(lang, "channelDesc")
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setSound(null, null)
            enableVibration(false)
            setShowBadge(false)
        }
        nm.createNotificationChannel(channel)
        nm.deleteNotificationChannel("floating_zikr_channel")
        nm.deleteNotificationChannel("lockscreen_zikr_channel")
    }

    fun build(context: Context, session: ZikrSession, settings: ZikrSettings, resetPending: Boolean): Notification {
        val content = Content.from(session, resetPending)
        if (Build.VERSION.SDK_INT >= API_LIVE_UPDATES) {
            try {
                return buildLive(context, session, settings, content)
            } catch (_: Throwable) {
                // Beklenmeyen bir sürüm farkında eski görünüme döneriz.
            }
        }
        return buildClassic(context, session, settings, content)
    }

    fun clock(ms: Long): String {
        val total = (ms + 999L) / 1000L
        return String.format(Locale.US, "%d:%02d", total / 60, total % 60)
    }

    /** Bildirimde görünen yazılar. */
    private class Content(
        val title: String,
        val amount: String,
        val detail: String,
        val chip: String,
        val lang: String,
        val countdownTo: Long,
        val resetPending: Boolean
    ) {
        companion object {
            fun from(s: ZikrSession, resetPending: Boolean): Content {
                val now = System.currentTimeMillis()
                val step = s.current
                val lang = s.lang
                if (s.finished || step == null) {
                    return Content(Txt.get(lang, "completed"), "", Txt.get(lang, "allDone"), "✓", lang, 0L, false)
                }
                val running = s.timerRunning(now)
                val goal = s.shownGoal
                val amount = when {
                    step.kind == StepKind.TIMER -> s.count.toString()
                    step.kind.isReading && goal <= 1 -> ""
                    goal > 0 -> "${s.count} / $goal"
                    else -> s.count.toString()
                }
                val parts = ArrayList<String>()
                if (s.queue.size > 1) parts.add("${Txt.get(lang, "step")} ${s.index + 1}/${s.queue.size}")
                when {
                    s.timerExpired(now) && s.count >= step.minTarget -> parts.add(Txt.get(lang, "timerDone"))
                    step.kind.isReading -> parts.add(Txt.get(lang, "readInApp"))
                    s.next != null -> parts.add("${Txt.get(lang, "upNext")}: ${s.next!!.title}")
                    s.queue.size > 1 -> parts.add(Txt.get(lang, "lastStep"))
                }
                return Content(
                    title = step.title,
                    amount = amount,
                    detail = parts.joinToString(" · "),
                    chip = if (goal > 0) "${s.count}/$goal" else s.count.toString(),
                    lang = lang,
                    countdownTo = if (running) s.timerEndAt else 0L,
                    resetPending = resetPending
                )
            }
        }
    }

    // ---- Android 16 ve üstü -------------------------------------------------

    private fun buildLive(context: Context, s: ZikrSession, settings: ZikrSettings, c: Content): Notification {
        val heading = if (c.amount.isEmpty()) c.title else "${c.title}  ·  ${c.amount}"
        val b = Notification.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_zikr)
            .setColor(ACCENT)
            .setContentTitle(heading)
            .setContentText(c.detail)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory(Notification.CATEGORY_PROGRESS)
            .setOngoing(!s.finished)
            .setOnlyAlertOnce(true)
            .setContentIntent(contentIntent(context, settings, s))
            .setDeleteIntent(service(context, ZikrSessionService.ACTION_DISMISSED, 14))
            .setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)

        for ((label, action, code) in actions(s, c)) {
            b.addAction(Notification.Action.Builder(null as Icon?, label, service(context, action, code)).build())
        }

        if (c.countdownTo > 0L) {
            b.setWhen(c.countdownTo).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true)
        } else {
            b.setShowWhen(false)
            Notification.Builder::class.java
                .getMethod("setShortCriticalText", String::class.java)
                .invoke(b, c.chip)
        }

        b.setStyle(progressStyle(s))

        if (!s.finished && settings.screenMode == ZikrSettings.SCREEN_AOD) {
            b.addExtras(Bundle().apply { putBoolean(EXTRA_REQUEST_PROMOTED, true) })
        }
        return b.build()
    }

    /** Notification.ProgressStyle: her zikir bir parça, dolan kısım ilerleme. */
    private fun progressStyle(s: ZikrSession): Notification.Style {
        val styleClass = Class.forName("android.app.Notification\$ProgressStyle")
        val segmentClass = Class.forName("android.app.Notification\$ProgressStyle\$Segment")
        val style = styleClass.getConstructor().newInstance()
        val newSegment = segmentClass.getConstructor(Int::class.javaPrimitiveType)
        val setColor = segmentClass.getMethod("setColor", Int::class.javaPrimitiveType)
        val addSegment = styleClass.getMethod("addProgressSegment", segmentClass)
        for (i in 0 until segmentCount(s)) {
            val segment = newSegment.newInstance(SEGMENT_LENGTH)
            setColor.invoke(segment, ACCENT)
            addSegment.invoke(style, segment)
        }
        styleClass.getMethod("setStyledByProgress", Boolean::class.javaPrimitiveType).invoke(style, true)
        styleClass.getMethod("setProgress", Int::class.javaPrimitiveType).invoke(style, overallProgress(s))
        return style as Notification.Style
    }

    private fun segmentCount(s: ZikrSession): Int = if (s.queue.size in 1..MAX_SEGMENTS) s.queue.size else 1

    private fun overallProgress(s: ZikrSession): Int {
        val segments = segmentCount(s)
        if (s.finished) return segments * SEGMENT_LENGTH
        val inStep = (s.stepFraction(System.currentTimeMillis()) * SEGMENT_LENGTH).toInt()
        return if (segments == s.queue.size) {
            s.index * SEGMENT_LENGTH + inStep
        } else {
            (s.index * SEGMENT_LENGTH + inStep) / s.queue.size.coerceAtLeast(1)
        }
    }

    // ---- Android 15 ve altı -------------------------------------------------

    private fun buildClassic(context: Context, s: ZikrSession, settings: ZikrSettings, c: Content): Notification {
        val b = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_zikr)
            .setColor(ACCENT)
            .setContentTitle(c.title)
            .setContentText(listOf(c.amount, c.detail).filter { it.isNotEmpty() }.joinToString(" • "))
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setOngoing(!s.finished)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setShowWhen(false)
            .setContentIntent(contentIntent(context, settings, s))
            .setDeleteIntent(service(context, ZikrSessionService.ACTION_DISMISSED, 14))
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setStyle(NotificationCompat.DecoratedCustomViewStyle())
            .setCustomContentView(remoteViews(context, s, c, R.layout.notif_zikr_small))
            .setCustomBigContentView(remoteViews(context, s, c, R.layout.notif_zikr))
        for ((label, action, code) in actions(s, c)) {
            b.addAction(0, label, service(context, action, code))
        }
        return b.build()
    }

    private fun remoteViews(context: Context, s: ZikrSession, c: Content, layout: Int): RemoteViews {
        val v = RemoteViews(context.packageName, layout)
        v.setTextViewText(R.id.notif_title, c.title)
        v.setTextViewText(R.id.notif_detail, c.detail)
        if (c.countdownTo > 0L && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            v.setViewVisibility(R.id.notif_amount, View.GONE)
            v.setViewVisibility(R.id.notif_timer, View.VISIBLE)
            val base = SystemClock.elapsedRealtime() + (c.countdownTo - System.currentTimeMillis())
            v.setChronometerCountDown(R.id.notif_timer, true)
            v.setChronometer(R.id.notif_timer, base, null, true)
        } else {
            v.setViewVisibility(R.id.notif_timer, View.GONE)
            v.setViewVisibility(R.id.notif_amount, if (c.amount.isEmpty()) View.GONE else View.VISIBLE)
            v.setTextViewText(R.id.notif_amount, c.amount)
        }
        v.removeAllViews(R.id.notif_segments)
        val segments = segmentCount(s)
        val overall = overallProgress(s)
        for (i in 0 until segments) {
            val seg = RemoteViews(context.packageName, R.layout.notif_segment)
            seg.setProgressBar(
                R.id.notif_segment_bar,
                SEGMENT_LENGTH,
                (overall - i * SEGMENT_LENGTH).coerceIn(0, SEGMENT_LENGTH),
                false
            )
            v.addView(R.id.notif_segments, seg)
        }
        return v
    }

    // ---- Ortak --------------------------------------------------------------

    private fun actions(s: ZikrSession, c: Content): List<Triple<String, String, Int>> {
        if (s.finished || s.current == null) {
            return listOf(Triple(Txt.get(c.lang, "close"), ZikrSessionService.ACTION_STOP_ALL, 15))
        }
        val out = ArrayList<Triple<String, String, Int>>()
        out.add(Triple("+1", ZikrSessionService.ACTION_INCREMENT, 11))
        out.add(
            if (s.isFree) {
                Triple(Txt.get(c.lang, "close"), ZikrSessionService.ACTION_STOP_ALL, 15)
            } else {
                Triple(Txt.get(c.lang, "next"), ZikrSessionService.ACTION_NEXT, 12)
            }
        )
        out.add(
            Triple(
                Txt.get(c.lang, if (c.resetPending) "sure" else "reset"),
                ZikrSessionService.ACTION_RESET,
                13
            )
        )
        return out
    }

    private fun contentIntent(context: Context, settings: ZikrSettings, s: ZikrSession): PendingIntent {
        val black = settings.screenMode == ZikrSettings.SCREEN_BLACK && !s.finished
        val intent = if (black) {
            ZikrScreenActivity.intent(context, false)
        } else {
            Intent(context, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                .putExtra(MainActivity.EXTRA_TAB, "tasbeeh")
        }
        return PendingIntent.getActivity(
            context,
            if (black) 21 else 20,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun service(context: Context, action: String, code: Int): PendingIntent = PendingIntent.getService(
        context,
        code,
        Intent(context, ZikrSessionService::class.java).setAction(action),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    // ---- Tanılama -----------------------------------------------------------

    val supportsLiveUpdates: Boolean get() = Build.VERSION.SDK_INT >= API_LIVE_UPDATES

    /** Kullanıcı bu uygulamanın canlı bildirimlerine izin veriyor mu? */
    fun canPostLiveUpdates(context: Context): Boolean {
        if (!supportsLiveUpdates) return false
        return try {
            val nm = context.getSystemService(NotificationManager::class.java)
            NotificationManager::class.java.getMethod("canPostPromotedNotifications").invoke(nm) as? Boolean ?: false
        } catch (_: Throwable) {
            false
        }
    }

    /** Telefon, görünen bildirimi gerçekten öne çıkardı mı? */
    fun isPromoted(context: Context): Boolean {
        if (!supportsLiveUpdates) return false
        return try {
            val nm = context.getSystemService(NotificationManager::class.java)
            nm.activeNotifications.any { it.id == NOTIFICATION_ID && (it.notification.flags and FLAG_PROMOTED) != 0 }
        } catch (_: Throwable) {
            false
        }
    }

    private const val SEGMENT_LENGTH = 100
}
