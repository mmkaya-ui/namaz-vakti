package app.namazvezikir.android.widget

import android.content.Context
import android.content.SharedPreferences
import app.namazvezikir.android.Txt
import app.namazvezikir.android.ZikrSessionStore
import org.json.JSONArray
import org.json.JSONObject

/** Widget'ların okuduğu veriler. Uygulama açıldığında yazılır, uygulama kapalıyken kullanılır. */
object WidgetStore {
    private const val PREFS = "zikr_widget_data"
    private const val KEY_DATA = "data"
    private const val KEY_TASKS = "tasks"

    private fun prefs(context: Context): SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    // ---- Vakitler -----------------------------------------------------------

    class Data(
        val days: List<LongArray>,
        val location: String,
        val lang: String,
        private val names: JSONObject,
        private val until: JSONObject,
        val duha: String,
        val since: String,
        private val surahs: JSONArray,
        /** Uygulama 3.3.0'dan beri yazar; güncellemeden sonra uygulama hiç açılmadıysa null. */
        val calendar: HijriCal?
    ) {
        fun name(p: Prayer): String = if (p == Prayer.DUHA) duha.ifEmpty { Txt.get(lang, "duha") } else names.optString(p.key, p.key)
        /** Yan yana sütunlarda. Almanca "Sonnenaufgang" oraya sığmaz, takvimlerdeki kısa adı yazılır. */
        fun columnName(p: Prayer): String = if (p == Prayer.SUNRISE && lang == "de") "Sonne" else name(p)
        fun until(p: Prayer): String = if (p == Prayer.DUHA) Txt.get(lang, "untilDuha") else until.optString(p.key, name(p))
        fun surah(number: Int): String = surahs.optString(number - 1, "").ifEmpty { "$number" }

        /** Bugünün altı vakti. Gün, öğle vaktinin yerel tarihine göre bulunur. */
        fun today(now: Long): LongArray? {
            val key = ZikrSessionStore.todayKey(now)
            return days.firstOrNull { it.size > 2 && ZikrSessionStore.todayKey(it[2]) == key }
        }

        fun times(day: Long): LongArray? = days.firstOrNull { it.size > 2 && Days.of(it[2]) == day }
    }

    fun saveData(context: Context, json: JSONObject) {
        prefs(context).edit().putString(KEY_DATA, json.toString()).apply()
    }

    fun data(context: Context): Data? {
        val raw = prefs(context).getString(KEY_DATA, null) ?: return null
        return try {
            val o = JSONObject(raw)
            val arr = o.getJSONArray("days")
            val days = ArrayList<LongArray>(arr.length())
            for (i in 0 until arr.length()) {
                val row = arr.getJSONArray(i)
                days.add(LongArray(row.length()) { row.getLong(it) * 60_000L })
            }
            Data(
                days = days,
                location = o.optString("location", ""),
                lang = o.optString("lang", "tr"),
                names = o.optJSONObject("names") ?: JSONObject(),
                until = o.optJSONObject("until") ?: JSONObject(),
                duha = o.optString("duha", ""),
                since = o.optString("since", ""),
                surahs = o.optJSONArray("surahs") ?: JSONArray(),
                calendar = o.optJSONObject("calendar")?.let { calendar(it, o.optString("lang", "tr")) }
            )
        } catch (_: Exception) {
            null
        }
    }

    private fun calendar(o: JSONObject, lang: String): HijriCal? = try {
        fun texts(key: String): List<String> = o.getJSONArray(key).let { a -> List(a.length()) { a.getString(it) } }
        val months = o.getJSONArray("months")
        val events = o.getJSONArray("events")
        HijriCal(
            lang = lang,
            months = List(months.length()) { i -> months.getJSONArray(i).let { row -> LongArray(row.length()) { row.getLong(it) } } },
            names = texts("names"),
            events = List(events.length()) { i ->
                val e = events.getJSONObject(i)
                HolyDay(
                    e.getString("id"), e.getLong("d"), e.getInt("s"), e.getString("n"), e.getString("w"),
                    e.getString("l"), e.getString("l1"), e.getString("t0"), e.getString("t1")
                )
            },
            monthsLong = texts("monthsLong"),
            monthsShort = texts("monthsShort"),
            weekdaysLong = texts("weekdaysLong"),
            weekdaysShort = texts("weekdaysShort")
        )
    } catch (_: Exception) {
        null
    }

    fun lang(context: Context): String = data(context)?.lang ?: "tr"

    // ---- Günlük ödevler -----------------------------------------------------

    class Task(val text: String, val arabic: String)

    class Tasks(
        val date: String,
        val items: List<Task>,
        val checked: Set<Int>,
        val rev: Long,
        val dirty: Boolean
    ) {
        val doneCount: Int get() = items.indices.count { it in checked }
    }

    /** Uygulamadan gelen liste ve işaretler. */
    @Synchronized
    fun saveTasks(context: Context, date: String, items: JSONArray?, checked: JSONArray?) {
        val old = readTasks(context)
        val o = JSONObject()
            .put("date", date)
            .put("items", items ?: old.optJSONArray("items") ?: JSONArray())
            .put("checked", checked ?: JSONArray())
            .put("rev", old.optLong("rev", 0L))
            .put("dirty", false)
        prefs(context).edit().putString(KEY_TASKS, o.toString()).apply()
    }

    /** Yalnızca görev metinlerini yazar (dil değişince); işaretlere dokunmaz. */
    @Synchronized
    fun saveTaskItems(context: Context, items: JSONArray?) {
        if (items == null) return
        prefs(context).edit().putString(KEY_TASKS, readTasks(context).put("items", items).toString()).apply()
    }

    /** Gün değiştiyse işaretler boş döner. */
    @Synchronized
    fun tasks(context: Context): Tasks {
        val o = readTasks(context)
        val today = ZikrSessionStore.todayKey()
        val fresh = o.optString("date", "") == today
        val itemsArr = o.optJSONArray("items") ?: JSONArray()
        val items = (0 until itemsArr.length()).map {
            val t = itemsArr.optJSONObject(it) ?: JSONObject()
            Task(t.optString("text", ""), t.optString("arabic", ""))
        }
        val checkedArr = o.optJSONArray("checked") ?: JSONArray()
        val checked = if (fresh) (0 until checkedArr.length()).map { checkedArr.optInt(it, -1) }.toSet() else emptySet()
        return Tasks(today, items, checked, o.optLong("rev", 0L), fresh && o.optBoolean("dirty", false))
    }

    /** Widget'tan işaretleme. Uygulama açılınca alana kadar "kirli" işaretlenir. */
    @Synchronized
    fun toggleTask(context: Context, index: Int) {
        val now = tasks(context)
        if (index !in now.items.indices) return
        val checked = now.checked.toMutableSet()
        if (!checked.remove(index)) checked.add(index)
        val o = readTasks(context)
            .put("date", now.date)
            .put("checked", JSONArray(checked.sorted()))
            .put("rev", now.rev + 1)
            .put("dirty", true)
        prefs(context).edit().putString(KEY_TASKS, o.toString()).apply()
    }

    @Synchronized
    fun acknowledgeTasks(context: Context, rev: Long) {
        val o = readTasks(context)
        if (o.optLong("rev", 0L) != rev || !o.optBoolean("dirty", false)) return
        prefs(context).edit().putString(KEY_TASKS, o.put("dirty", false).toString()).apply()
    }

    private fun readTasks(context: Context): JSONObject = try {
        JSONObject(prefs(context).getString(KEY_TASKS, "{}") ?: "{}")
    } catch (_: Exception) {
        JSONObject()
    }
}

/** Her widget'ın kendi ayarı: görünüm, gösterilecek metinler, değişme aralığı, seçili ayet. */
class WidgetConfig private constructor(private val prefs: SharedPreferences, private val id: Int) {
    private var savedStyle: String by text("style", "")
    var style: WidgetStyle
        get() = WidgetStyle.parse(savedStyle) ?: WidgetTheme.LIGHT.style
        set(value) {
            savedStyle = value.toJson()
        }

    var showArabic: Boolean by flag("ar")
    var showTranslit: Boolean by flag("tl")
    var showMeal: Boolean by flag("me")
    var interval: String by text("int", INTERVAL_DAILY)

    /** Kullanıcı seçene kadar null: gün doğumunun yeri widget'a ve boyutuna göre değişir. */
    var showSunrise: Boolean?
        get() = if (prefs.contains(key("sun"))) prefs.getBoolean(key("sun"), true) else null
        set(value) = prefs.edit().apply { if (value == null) remove(key("sun")) else putBoolean(key("sun"), value) }.apply()
    var showDuha: Boolean by flag("duha", false)

    /** Takvim ve Ramazan widget'larında seçilen görünüm ([Look.key]); boşsa boyuta göre kendiliğinden. */
    var look: String by text("look", "")

    /** Saat widget'ı tek hücreyken ne yazacağı: clock, dates, all, left. */
    var tiny: String by text("tiny", "clock")

    private var turned: String by text("month", "")

    /** Ay görünümünde oklarla gidilen ay; ertesi gün bugünün ayına döner. */
    fun monthShift(today: Long): Int = turned.split(':').takeIf { it.size == 2 && it[0] == "$today" }?.get(1)?.toIntOrNull() ?: 0

    fun turnMonth(today: Long, by: Int) {
        turned = "$today:${(monthShift(today) + by).coerceIn(-2, 12)}"
    }

    var verse: Verse?
        get() = prefs.getString(key("verse"), null)?.let { Verse.parse(it) }
        set(value) = prefs.edit().putString(key("verse"), value?.serialize()).apply()

    var slot: String by text("slot", "")

    private fun key(name: String) = "w${id}_$name"

    private fun text(name: String, default: String) = object : kotlin.properties.ReadWriteProperty<Any?, String> {
        override fun getValue(thisRef: Any?, property: kotlin.reflect.KProperty<*>) =
            prefs.getString(key(name), default) ?: default

        override fun setValue(thisRef: Any?, property: kotlin.reflect.KProperty<*>, value: String) =
            prefs.edit().putString(key(name), value).apply()
    }

    private fun flag(name: String, default: Boolean = true) = object : kotlin.properties.ReadWriteProperty<Any?, Boolean> {
        override fun getValue(thisRef: Any?, property: kotlin.reflect.KProperty<*>) = prefs.getBoolean(key(name), default)

        override fun setValue(thisRef: Any?, property: kotlin.reflect.KProperty<*>, value: Boolean) =
            prefs.edit().putBoolean(key(name), value).apply()
    }

    companion object {
        const val INTERVAL_DAILY = "daily"
        const val INTERVAL_PRAYER = "prayer"
        const val INTERVAL_HOURLY = "hourly"
        private const val PREFS = "zikr_widget_config"

        fun of(context: Context, id: Int) =
            WidgetConfig(prefs(context), id)

        /** Tasarım ekranında üzerinde çalışılan, henüz kaydedilmemiş ayar. Gerçek widget numaraları 0'dan büyüktür. */
        const val DRAFT = 0
        private const val DRAFT_FOR = "draft_for"
        private const val DRAFT_TIME = "draft_time"
        private const val DRAFT_OTHERS = "draft_others"
        private const val DRAFT_MINUTES = 10

        private fun prefs(context: Context) = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

        fun remove(context: Context, id: Int) = copy(context, null, id)

        // ---- Yedekleme: her widget türü için tek tasarım --------------------------

        /** Yedekten gelen tasarımların saklandığı numara; gerçek widget numaralarıyla çakışmaz. */
        private fun designId(kind: WidgetUpdater.Kind) = -1 - WidgetUpdater.ALL.indexOf(kind)
        private val NOT_DESIGN = listOf("verse", "slot", "month")

        private fun entries(context: Context, id: Int): Map<String, Any> {
            val prefix = "w${id}_"
            return prefs(context).all.filter { (k, v) -> k.startsWith(prefix) && v != null && k.removePrefix(prefix) !in NOT_DESIGN }
                .map { (k, v) -> k.removePrefix(prefix) to v!! }.toMap()
        }

        /** Ana ekrandaki (yoksa daha önce yedekten gelen) tasarımlar. */
        fun exportDesigns(context: Context): JSONObject = JSONObject().apply {
            for (kind in WidgetUpdater.ALL) {
                val ids = BaseWidget.ids(context, kind.type).toList() + designId(kind)
                val design = ids.map { entries(context, it) }.firstOrNull { it.isNotEmpty() } ?: continue
                put(kind.key, JSONObject(design))
            }
        }

        fun importDesigns(context: Context, designs: JSONObject) {
            val edit = prefs(context).edit()
            for (kind in WidgetUpdater.ALL) {
                val design = designs.optJSONObject(kind.key) ?: continue
                for (key in design.keys()) when (val value = design.get(key)) {
                    is String -> edit.putString("w${designId(kind)}_$key", value.take(400))
                    is Boolean -> edit.putBoolean("w${designId(kind)}_$key", value)
                }
            }
            edit.commit()
        }

        /** Hiç ayarlanmamış widget, yedekten gelen tasarım varsa onunla açılır. */
        fun adoptDesign(context: Context, type: Class<*>, id: Int) {
            val kind = WidgetUpdater.ALL.firstOrNull { it.type == type } ?: return
            if (entries(context, id).isEmpty() && entries(context, designId(kind)).isNotEmpty()) copy(context, designId(kind), id)
        }

        /** [from] widget'ının bütün ayarlarını [to] widget'ına yazar; [from] yoksa [to] boşaltılır. */
        fun copy(context: Context, from: Int?, to: Int) {
            val p = prefs(context)
            val edit = p.edit()
            val all = p.all
            for (k in all.keys) if (k.startsWith("w${to}_")) edit.remove(k)
            if (from != null) for ((k, v) in all) {
                if (!k.startsWith("w${from}_")) continue
                val target = "w${to}_" + k.removePrefix("w${from}_")
                when (v) {
                    is String -> edit.putString(target, v)
                    is Boolean -> edit.putBoolean(target, v)
                }
            }
            edit.commit()
        }

        /** Ana ekrana şimdi eklenecek [type] widget'ı tasarım ekranındaki ayarlarla açılsın. */
        fun offerDraft(context: Context, type: Class<*>) {
            prefs(context).edit()
                .putString(DRAFT_FOR, type.name)
                .putLong(DRAFT_TIME, System.currentTimeMillis())
                .putString(DRAFT_OTHERS, BaseWidget.ids(context, type).joinToString(","))
                .commit()
        }

        /** Bekleyen tasarımdan vazgeçilir; sonra eklenen widget varsayılan görünümle gelir. */
        fun dropDraft(context: Context) {
            prefs(context).edit().remove(DRAFT_FOR).remove(DRAFT_TIME).commit()
        }

        /** Yeni eklenen widget, bekleyen bir tasarım varsa onu alır. Önceden ekranda olan widget'lara dokunmaz. */
        fun adoptDraft(context: Context, type: Class<*>, id: Int) {
            val p = prefs(context)
            val age = System.currentTimeMillis() - p.getLong(DRAFT_TIME, 0L)
            if (p.getString(DRAFT_FOR, null) != type.name || age !in 0..DRAFT_MINUTES * 60_000L) return
            if (p.getString(DRAFT_OTHERS, "").orEmpty().split(',').contains(id.toString())) return
            p.edit().remove(DRAFT_FOR).remove(DRAFT_TIME).commit()
            copy(context, DRAFT, id)
        }
    }
}

class Verse(val surah: Int, val ayah: Int, val page: Int, val arabic: String, val translit: String, val meal: String) {
    fun serialize(): String = JSONObject()
        .put("s", surah).put("a", ayah).put("p", page)
        .put("ar", arabic).put("tl", translit).put("me", meal)
        .toString()

    companion object {
        fun parse(raw: String): Verse? = try {
            val o = JSONObject(raw)
            Verse(o.getInt("s"), o.getInt("a"), o.optInt("p", 0), o.optString("ar"), o.optString("tl"), o.optString("me"))
        } catch (_: Exception) {
            null
        }
    }
}
