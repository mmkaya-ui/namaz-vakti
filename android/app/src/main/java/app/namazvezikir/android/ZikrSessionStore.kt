package app.namazvezikir.android

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Uygulama, yüzen sayaç, bildirim ve siyah ekranın paylaştığı tek zikir kaydı. */
object ZikrSessionStore {
    private const val PREFS = "zikr_session"
    private const val KEY_SESSION = "session"

    private var cached: ZikrSession? = null
    private var loaded = false

    fun todayKey(now: Long = System.currentTimeMillis()): String =
        SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(now))

    @Synchronized
    fun load(context: Context): ZikrSession? {
        if (!loaded) {
            val raw = prefs(context).getString(KEY_SESSION, null)
            cached = raw?.let { parse(it) }
            loaded = true
        }
        return cached
    }

    @Synchronized
    fun save(context: Context, session: ZikrSession) {
        cached = session
        loaded = true
        prefs(context).edit().putString(KEY_SESSION, serialize(session)).apply()
    }

    private fun prefs(context: Context): SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun parseQueue(arr: JSONArray?): List<ZikrStep> {
        if (arr == null) return emptyList()
        val out = ArrayList<ZikrStep>(arr.length())
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            out.add(
                ZikrStep(
                    kind = StepKind.parse(o.optString("kind", "standard")),
                    id = o.optString("id", i.toString()),
                    title = o.optString("title", "Zikir"),
                    arabic = o.optString("arabic", ""),
                    target = o.optInt("target", 0).coerceAtLeast(0),
                    minTarget = o.optInt("minTarget", 0).coerceAtLeast(0),
                    durationSec = o.optInt("duration", 0).coerceAtLeast(0),
                    skippable = o.optBoolean("skippable", false),
                    savedCount = o.optInt("savedCount", 0).coerceAtLeast(0),
                    savedRemainingSec = o.optInt("savedRemaining", -1)
                )
            )
        }
        return out
    }

    private fun serialize(s: ZikrSession): String {
        val queue = JSONArray()
        for (step in s.queue) {
            queue.put(
                JSONObject()
                    .put("kind", step.kind.key)
                    .put("id", step.id)
                    .put("title", step.title)
                    .put("arabic", step.arabic)
                    .put("target", step.target)
                    .put("minTarget", step.minTarget)
                    .put("duration", step.durationSec)
                    .put("skippable", step.skippable)
                    .put("savedCount", step.savedCount)
                    .put("savedRemaining", step.savedRemainingSec)
            )
        }
        val counts = JSONArray()
        for (c in s.counts) counts.put(c)
        return JSONObject()
            .put("mode", s.mode)
            .put("lang", s.lang)
            .put("queue", queue)
            .put("index", s.index)
            .put("count", s.count)
            .put("finished", s.finished)
            .put("date", s.date)
            .put("counts", counts)
            .put("timerEndAt", s.timerEndAt)
            .put("rev", s.rev)
            .put("dirty", s.dirty)
            .toString()
    }

    private fun parse(raw: String): ZikrSession? = try {
        val o = JSONObject(raw)
        val queue = parseQueue(o.optJSONArray("queue"))
        val countsArr = o.optJSONArray("counts")
        ZikrSession(
            mode = o.optString("mode", "morning"),
            lang = o.optString("lang", "tr"),
            queue = queue,
            index = o.optInt("index", 0).coerceIn(0, (queue.size - 1).coerceAtLeast(0)),
            count = o.optInt("count", 0).coerceAtLeast(0),
            finished = o.optBoolean("finished", false),
            date = o.optString("date", ""),
            counts = List(queue.size) { i -> countsArr?.optInt(i, 0) ?: 0 },
            timerEndAt = o.optLong("timerEndAt", 0L),
            rev = o.optLong("rev", 0L),
            dirty = o.optBoolean("dirty", false)
        )
    } catch (_: Exception) {
        null
    }
}

/** Yüzen sayaç ve ekran seçenekleri. Konum bilgisi 3.1.0 ile aynı dosyada kalır. */
data class ZikrSettings(
    val shape: String,
    val bgColor: String,
    val bgOpacity: Float,
    val textColor: String,
    val textOpacity: Float,
    val vibration: Boolean,
    val floatingVolumeKeys: Boolean,
    val lockVolumeKeys: Boolean,
    val screenMode: String,
    val lockOn: Boolean,
    val floatingOn: Boolean
) {
    companion object {
        const val PREFS = "zikr_floating_prefs"
        const val SHAPE_RING = "halka"
        const val SHAPE_PILL = "hap"
        const val SHAPE_PLAIN = "sade"
        const val SCREEN_LOCK = "lock"
        const val SCREEN_AOD = "aod"
        const val SCREEN_BLACK = "black"

        const val KEY_SHAPE = "shape"
        const val KEY_BG_COLOR = "color"
        const val KEY_BG_OPACITY = "opacity"
        const val KEY_TEXT_COLOR = "textColor"
        const val KEY_TEXT_OPACITY = "textOpacity"
        const val KEY_VIBRATION = "vibrationEnabled"
        const val KEY_FLOATING_VOLUME = "floatingVolumeKeys"
        const val KEY_LOCK_VOLUME = "lockVolumeKeys"
        const val KEY_BLACK_UNTIL = "blackUntil"
        const val KEY_SCREEN_MODE = "screenMode"
        const val KEY_LOCK_ON = "lockOn"
        const val KEY_FLOATING_ON = "floatingOn"
        const val KEY_POS_X = "posX"
        const val KEY_POS_Y = "posY"
        const val KEY_VOL_SCREEN_ON = "diagVolumeScreenOn"
        const val KEY_VOL_SCREEN_OFF = "diagVolumeScreenOff"
        
        /** Ses tuşunu doğrudan iletebildiği görülen sistem sürümü. */
        const val KEY_VOL_DIRECT = "volumeDirect"

        fun prefs(context: Context): SharedPreferences =
            context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

        fun load(context: Context): ZikrSettings {
            val p = prefs(context)
            return ZikrSettings(
                shape = p.getString(KEY_SHAPE, SHAPE_RING) ?: SHAPE_RING,
                bgColor = p.getString(KEY_BG_COLOR, "#059669") ?: "#059669",
                bgOpacity = p.getFloat(KEY_BG_OPACITY, 0.85f).coerceIn(0f, 1f),
                textColor = p.getString(KEY_TEXT_COLOR, "#FFFFFF") ?: "#FFFFFF",
                textOpacity = p.getFloat(KEY_TEXT_OPACITY, 1f).coerceIn(0.2f, 1f),
                vibration = p.getBoolean(KEY_VIBRATION, true),
                floatingVolumeKeys = p.getBoolean(KEY_FLOATING_VOLUME, true),
                lockVolumeKeys = p.getBoolean(KEY_LOCK_VOLUME, true),
                screenMode = p.getString(KEY_SCREEN_MODE, SCREEN_AOD) ?: SCREEN_AOD,
                lockOn = p.getBoolean(KEY_LOCK_ON, false),
                floatingOn = p.getBoolean(KEY_FLOATING_ON, false)
            )
        }
    }
}
