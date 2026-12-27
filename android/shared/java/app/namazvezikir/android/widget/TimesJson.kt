package app.namazvezikir.android.widget

import org.json.JSONArray
import org.json.JSONObject

/** Web ekranının yazdığı vakit tablosunu ve hicri takvimi okur. Telefon ve saat ortak kullanır. */
object TimesJson {
    /** Epoch dakikalarından epoch milisaniyelerine. */
    fun days(rows: JSONArray): List<LongArray> = List(rows.length()) { i ->
        rows.getJSONArray(i).let { row -> LongArray(row.length()) { row.getLong(it) * 60_000L } }
    }

    fun calendar(o: JSONObject, lang: String): HijriCal? = try {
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
}
