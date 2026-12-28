package app.namazvezikir.android.watch

import android.content.Context
import android.content.SharedPreferences
import app.namazvezikir.android.ReminderRules
import app.namazvezikir.android.widget.Days
import app.namazvezikir.android.widget.HijriCal
import app.namazvezikir.android.widget.Prayer
import app.namazvezikir.android.widget.PrayerNow
import app.namazvezikir.android.widget.PrayerTimeline
import app.namazvezikir.android.widget.TimesJson
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.abs

/** Telefonun gönderdikleri: 400 günlük vakitler, hicri takvim, konum ve telefondaki "Saat" ayarları. */
class WatchData(o: JSONObject) {
    val days: List<LongArray> = TimesJson.days(o.getJSONArray("days"))
    val location: String = o.optString("location", "")
    val lang: String = o.optString("lang", "tr")
    val calendar: HijriCal? = o.optJSONObject("calendar")?.let { TimesJson.calendar(it, lang) }
    val lat: Double = o.optDouble("lat", Double.NaN)
    val lng: Double = o.optDouble("lng", Double.NaN)
    private val names = o.optJSONObject("names") ?: JSONObject()
    private val until = o.optJSONObject("until") ?: JSONObject()
    private val duha = o.optString("duha", "")
    private val settings = o.optJSONObject("watch") ?: JSONObject()

    val hijriBig: Boolean = settings.optString("bigDay", "hijri") != "gregorian"
    val showDuha: Boolean = settings.optBoolean("duha", false)
    val tileAll: Boolean = settings.optString("tile", "next") == "all"
    val qiblaStart: String = settings.optString("qibla", "auto")
    val ring: String = settings.optString("alarm", "both")
    val reminders: JSONObject = o.optJSONObject("reminders") ?: JSONObject()

    val hasPlace: Boolean get() = !lat.isNaN() && !lng.isNaN()
    val qibla: Double get() = Sky.qibla(lat, lng)
    val shown: List<Prayer> get() = Prayer.values().filter { it != Prayer.DUHA || showDuha }

    fun name(p: Prayer): String = if (p == Prayer.DUHA) duha.ifEmpty { "Kuşluk" } else names.optString(p.key, p.key)

    /** Dar yerlerde. Almanca "Sonnenaufgang" sığmaz. */
    fun shortName(p: Prayer): String = if (p == Prayer.SUNRISE && lang == "de") "Sonne" else name(p)
    fun until(p: Prayer): String = if (p == Prayer.DUHA) Words.get(lang, "untilDuha") else until.optString(p.key, name(p))

    /** Kuşluk gösterilmiyorsa içinde olunan vakit de kuşluk değil, güneştir. */
    fun now(ms: Long): PrayerNow? {
        val at = PrayerTimeline.at(days, ms, if (showDuha) emptySet() else setOf(Prayer.DUHA)) ?: return null
        if (showDuha || at.current != Prayer.DUHA) return at
        val sunrise = days.firstOrNull { Prayer.DUHA.at(it) == at.sinceMs }?.let { Prayer.SUNRISE.at(it) } ?: return at
        return PrayerNow(Prayer.SUNRISE, sunrise, at.next, at.nextMs)
    }

    /** Vaktin [minutes] dakika öncesi [now] anından sonra olan ilk girişi: bugünkü geçtiyse yarınki. */
    fun nextTime(p: Prayer, minutes: Int, now: Long): Long? = days.firstNotNullOfOrNull { row -> p.at(row)?.takeIf { it - minutes * 60_000L > now } }

    fun times(day: Long): LongArray? = days.firstOrNull { it.size > 2 && Days.of(it[2]) == day }

    /** [from] anından sonraki [count] vakit. */
    fun coming(from: Long, count: Int): List<Pair<Prayer, Long>> {
        val today = Days.of(from)
        return (today - 1..today + 2).mapNotNull { times(it) }
            .flatMap { row -> shown.mapNotNull { p -> p.at(row)?.let { p to it } } }
            .filter { it.second > from }.sortedBy { it.second }.take(count)
    }
}

/** Saatteki alarmlar: açık olan vakitler ve kaç dakika önce çalacakları (0: vakit girince). [skipped]: bir kez atlanacak vaktin anı. [repeats]: alarm kaç kez çalar. */
class AlarmSettings(
    val minutes: Map<Prayer, Int>, val known: Map<Prayer, Int>, val ring: String,
    val skipped: Map<Prayer, Long> = emptyMap(), val repeats: Int = RingLength.USUAL
) {
    val rules: ReminderRules get() = ReminderRules(minutes)

    /** Kapalı bir vakit açılınca en son seçilen süreyle gelir. */
    fun lastMinutes(p: Prayer): Int = minutes[p] ?: known[p] ?: 15

    /** Konum değişince vakit birkaç dakika kayar; aynı günün vakti yine atlanır. */
    fun skips(p: Prayer, prayerMs: Long): Boolean = skipped[p]?.let { abs(it - prayerMs) < 6 * 3_600_000L } == true
}

object WatchStore {
    private const val PREFS = "saat"
    private const val KEY_DATA = "data"
    private const val KEY_ALARMS = "alarms"
    private const val KEY_RING = "ring"
    private const val KEY_PHONE_RING = "phone_ring"
    private const val KEY_SKIP = "skip"
    private const val KEY_REPEATS = "repeats"
    private const val KEY_DHIKR = "dhikr"
    private const val KEY_DHIKR_TARGET = "dhikr_target"
    const val MAX_MINUTES = 180

    private val flow = MutableStateFlow<WatchData?>(null)
    private val alarmFlow = MutableStateFlow(AlarmSettings(emptyMap(), emptyMap(), "both"))
    private var loaded = false

    val alarms: StateFlow<AlarmSettings> get() = alarmFlow

    private fun prefs(context: Context): SharedPreferences = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    @Synchronized
    fun data(context: Context): StateFlow<WatchData?> {
        if (!loaded) {
            loaded = true
            flow.value = prefs(context).getString(KEY_DATA, null)?.let { parse(it) }
            readAlarms(context)
        }
        return flow
    }

    private fun parse(raw: String): WatchData? = try {
        WatchData(JSONObject(raw))
    } catch (_: Exception) {
        null
    }

    /** Telefondan gelen yazılır. Bozuksa eldeki korunur. */
    @Synchronized
    fun save(context: Context, raw: String): Boolean {
        data(context)
        val data = parse(raw) ?: return false
        val p = prefs(context)
        val edit = p.edit().putString(KEY_DATA, raw)
        // İlk seferde telefondaki hatırlatmalar alınır; sonra saatin kendi seçimi geçerlidir.
        if (!p.contains(KEY_ALARMS)) {
            edit.putString(KEY_ALARMS, JSONObject().apply {
                for (prayer in Prayer.values()) if (data.reminders.has(prayer.key)) put(prayer.key, data.reminders.optInt(prayer.key).coerceIn(0, MAX_MINUTES))
            }.toString())
        }
        // Uyarı türü iki yerden de seçilir; telefonda değişince oradaki geçer.
        if (p.getString(KEY_PHONE_RING, null) != data.ring) edit.putString(KEY_PHONE_RING, data.ring).putString(KEY_RING, data.ring)
        edit.commit()
        flow.value = data
        readAlarms(context)
        return true
    }

    private fun json(context: Context, key: String): JSONObject = try {
        JSONObject(prefs(context).getString(key, "{}") ?: "{}")
    } catch (_: Exception) {
        JSONObject()
    }

    private fun readAlarms(context: Context) {
        val o = json(context, KEY_ALARMS)
        val skip = json(context, KEY_SKIP)
        val on = HashMap<Prayer, Int>()
        val known = HashMap<Prayer, Int>()
        for (p in Prayer.values()) {
            if (o.has(p.key)) on[p] = o.optInt(p.key).coerceIn(0, MAX_MINUTES)
            if (o.has("${p.key}_off")) known[p] = o.optInt("${p.key}_off").coerceIn(0, MAX_MINUTES)
        }
        val skipped = Prayer.values().filter { skip.has(it.key) }.associateWith { skip.optLong(it.key) }
        val repeats = prefs(context).getInt(KEY_REPEATS, RingLength.USUAL).coerceIn(1, RingLength.MAX)
        alarmFlow.value = AlarmSettings(on, known, prefs(context).getString(KEY_RING, "both") ?: "both", skipped, repeats)
    }

    @Synchronized
    fun setAlarm(context: Context, prayer: Prayer, minutes: Int, on: Boolean) {
        val now = alarmFlow.value
        val o = JSONObject()
        for (p in Prayer.values()) {
            if (p == prayer) continue
            now.minutes[p]?.let { o.put(p.key, it) }
            now.known[p]?.let { o.put("${p.key}_off", it) }
        }
        o.put(if (on) prayer.key else "${prayer.key}_off", minutes.coerceIn(0, MAX_MINUTES))
        // Yeniden kurulan ya da kapatılan alarmın atlaması kalmaz.
        val skip = json(context, KEY_SKIP).apply { remove(prayer.key) }
        prefs(context).edit().putString(KEY_ALARMS, o.toString()).putString(KEY_SKIP, skip.toString()).commit()
        readAlarms(context)
    }

    /** Vaktin [prayerMs] anındaki girişi için alarm çalmaz, sonrakiler çalar. */
    @Synchronized
    fun setSkip(context: Context, prayer: Prayer, prayerMs: Long, on: Boolean) {
        val skip = json(context, KEY_SKIP)
        if (on) skip.put(prayer.key, prayerMs) else skip.remove(prayer.key)
        prefs(context).edit().putString(KEY_SKIP, skip.toString()).commit()
        readAlarms(context)
    }

    fun dhikr(context: Context): Dhikr = prefs(context).let { Dhikr(it.getInt(KEY_DHIKR, 0), it.getInt(KEY_DHIKR_TARGET, Dhikr.TARGETS[0])) }

    fun setDhikr(context: Context, dhikr: Dhikr) = prefs(context).edit().putInt(KEY_DHIKR, dhikr.total).putInt(KEY_DHIKR_TARGET, dhikr.target).apply()

    fun setRing(context: Context, ring: String) {
        prefs(context).edit().putString(KEY_RING, ring).commit()
        readAlarms(context)
    }

    @Synchronized
    fun setRepeats(context: Context, repeats: Int) {
        prefs(context).edit().putInt(KEY_REPEATS, repeats).apply()
        readAlarms(context)
    }

    /** Veri gelmeden önceki tek ekran saatin kendi dilinde konuşur. */
    fun lang(context: Context): String = data(context).value?.lang ?: Locale.getDefault().language.takeIf { it == "tr" || it == "de" } ?: "en"
}

/** Uygulamanın her yerindeki gibi 24 saat. */
fun clock(ms: Long): String = SimpleDateFormat("HH:mm", Locale.US).format(Date(ms))

/** Kalan dakika yukarı yuvarlanır: 15:29'a 14:06:30'da "1 sa 23 dk" kalır. */
fun minutesLeft(from: Long, to: Long): Int = ((to - from + 59_999) / 60_000).toInt().coerceAtLeast(0)
