package app.namazvezikir.android.watch

import android.graphics.drawable.Icon
import androidx.wear.watchface.complications.data.ComplicationData
import androidx.wear.watchface.complications.data.ComplicationText
import androidx.wear.watchface.complications.data.ComplicationType
import androidx.wear.watchface.complications.data.CountDownTimeReference
import androidx.wear.watchface.complications.data.LongTextComplicationData
import androidx.wear.watchface.complications.data.MonochromaticImage
import androidx.wear.watchface.complications.data.MonochromaticImageComplicationData
import androidx.wear.watchface.complications.data.NoDataComplicationData
import androidx.wear.watchface.complications.data.PhotoImageComplicationData
import androidx.wear.watchface.complications.data.PlainComplicationText
import androidx.wear.watchface.complications.data.RangedValueComplicationData
import androidx.wear.watchface.complications.data.ShortTextComplicationData
import androidx.wear.watchface.complications.data.SmallImage
import androidx.wear.watchface.complications.data.SmallImageComplicationData
import androidx.wear.watchface.complications.data.SmallImageType
import androidx.wear.watchface.complications.data.TimeDifferenceComplicationText
import androidx.wear.watchface.complications.data.TimeDifferenceStyle
import androidx.wear.watchface.complications.datasource.ComplicationDataSourceService
import androidx.wear.watchface.complications.datasource.ComplicationRequest
import app.namazvezikir.android.R
import app.namazvezikir.android.widget.Days
import app.namazvezikir.android.widget.Prayer
import app.namazvezikir.android.widget.PrayerNow
import java.time.Instant
import java.util.concurrent.TimeUnit
import kotlin.math.roundToInt

/** Kadrana eklenen elementler. Kalan süreyi sistem kendisi azaltır; veri vakit değişince yenilenir. */
object Elements {
    val ALL: List<Class<out ComplicationDataSourceService>> = listOf(
        TimeElement::class.java, LeftElement::class.java, RingElement::class.java, RowElement::class.java,
        HijriElement::class.java, QiblaElement::class.java, ShortcutElement::class.java, FaceElement::class.java
    )
}

/** Bir elementin o anki verisi. Element listesindeki örnek de aynı koddan çıkar. */
class Moment(val data: WatchData, val now: Long, val at: PrayerNow) {
    val name: String get() = data.shortName(at.next)
    val time: String get() = clock(at.nextMs)
    val spoken: String get() = "${data.name(at.next)} $time"
}

fun plain(text: String) = PlainComplicationText.Builder(text).build()

fun countdown(to: Long, style: TimeDifferenceStyle, around: String? = null): ComplicationText =
    TimeDifferenceComplicationText.Builder(style, CountDownTimeReference(Instant.ofEpochMilli(to)))
        .setMinimumTimeUnit(TimeUnit.MINUTES)
        .apply { if (around != null) setText(around) }
        .build()

abstract class Element : ComplicationDataSourceService() {
    /** Dokununca açılan ekran. */
    protected open val screen = "home"

    abstract fun build(type: ComplicationType, m: Moment): ComplicationData?

    protected fun tap() = MainActivity.pending(this, screen, 20 + screen.hashCode() % 50)
    protected fun icon(id: Int) = MonochromaticImage.Builder(Icon.createWithResource(this, id)).build()

    private fun moment(): Moment? {
        val data = WatchStore.data(this).value ?: return null
        val now = System.currentTimeMillis()
        return data.now(now)?.let { Moment(data, now, it) }
    }

    override fun onComplicationRequest(request: ComplicationRequest, listener: ComplicationRequestListener) {
        listener.onComplicationData(moment()?.let { build(request.complicationType, it) } ?: NoDataComplicationData())
    }

    override fun getPreviewData(type: ComplicationType): ComplicationData? = Sample.moment(this)?.let { build(type, it) }
}

class TimeElement : Element() {
    override fun build(type: ComplicationType, m: Moment) = when (type) {
        ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(plain(m.time), plain(m.spoken)).setTitle(plain(m.name)).setTapAction(tap()).build()
        else -> null
    }
}

class LeftElement : Element() {
    override fun build(type: ComplicationType, m: Moment) = when (type) {
        ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(countdown(m.at.nextMs, TimeDifferenceStyle.SHORT_DUAL_UNIT), plain(m.spoken))
            .setTitle(plain(m.name)).setTapAction(tap()).build()
        else -> null
    }
}

class RingElement : Element() {
    override fun build(type: ComplicationType, m: Moment) = when (type) {
        ComplicationType.RANGED_VALUE -> RangedValueComplicationData.Builder(m.at.fraction(m.now), 0f, 1f, plain(m.spoken))
            .setText(countdown(m.at.nextMs, TimeDifferenceStyle.STOPWATCH)).setTitle(plain(m.name)).setTapAction(tap()).build()
        else -> null
    }
}

class RowElement : Element() {
    override fun build(type: ComplicationType, m: Moment) = when (type) {
        ComplicationType.LONG_TEXT -> LongTextComplicationData.Builder(plain("${m.data.name(m.at.next)} ${m.time}"), plain(m.spoken))
            .setTitle(countdown(m.at.nextMs, TimeDifferenceStyle.SHORT_DUAL_UNIT, Words.get(m.data.lang, "left").replace("{t}", "^1")))
            .setTapAction(tap()).build()
        else -> null
    }
}

class HijriElement : Element() {
    override val screen = "calendar"

    override fun build(type: ComplicationType, m: Moment): ComplicationData? {
        val calendar = m.data.calendar ?: return null
        val today = Days.of(m.now)
        val day = calendar.of(today) ?: return null
        val spoken = plain(calendar.hijriText(today))
        return when (type) {
            ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(plain("${day.day}"), spoken).setTitle(plain(day.monthName)).setTapAction(tap()).build()
            ComplicationType.LONG_TEXT -> LongTextComplicationData.Builder(spoken, spoken).setTapAction(tap()).build()
            else -> null
        }
    }
}

class QiblaElement : Element() {
    override val screen = "qibla"

    override fun build(type: ComplicationType, m: Moment): ComplicationData? {
        if (!m.data.hasPlace) return null
        val text = "${m.data.qibla.roundToInt()}°"
        val spoken = plain(Words.get(m.data.lang, "qiblaIs").replace("{n}", "${m.data.qibla.roundToInt()}"))
        return when (type) {
            ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(plain(text), spoken)
                .setMonochromaticImage(icon(R.drawable.ic_kaaba)).setTitle(plain(Words.get(m.data.lang, "qibla"))).setTapAction(tap()).build()
            ComplicationType.MONOCHROMATIC_IMAGE -> MonochromaticImageComplicationData.Builder(icon(R.drawable.ic_kaaba), spoken).setTapAction(tap()).build()
            else -> null
        }
    }
}

class ShortcutElement : Element() {
    override val screen = "times"

    override fun build(type: ComplicationType, m: Moment) = when (type) {
        ComplicationType.MONOCHROMATIC_IMAGE -> MonochromaticImageComplicationData.Builder(
            icon(R.drawable.ic_stat_zikr), plain(Words.get(m.data.lang, "all"))
        ).setTapAction(tap()).build()
        else -> null
    }
}

/**
 * Namaz ve Zikir kadranının verisi. Kadranlar kod çalıştıramaz; vakitlere bağlı çizimleri (gün halkası, tablo,
 * ufuk eğrisi) burası resim olarak verir, saati ve kalan süreyi kadran kendisi yazar. Resimler ekranın tamamını
 * kapladığı için hepsi dokununca uygulamayı açar.
 */
class FaceElement : Element() {
    override fun build(type: ComplicationType, m: Moment): ComplicationData? {
        val today = Days.of(m.now)
        // Kadran saatin gösterdiği dakikayla hesaplar; hepsi şu anki saat farkıyla yazılır.
        fun minute(ms: Long) = (localMinute(ms, m.now) - today * 1440).toFloat()
        val art = FaceArt(m.data, today, m.now, m.at)
        val spoken = plain(m.spoken)
        return when (type) {
            // Sayılar bugünün dakikalarıdır: kadran kalan süreyi ve halkayı bunlardan hesaplar.
            ComplicationType.RANGED_VALUE -> RangedValueComplicationData.Builder(minute(m.at.nextMs), minute(m.at.sinceMs), minute(m.at.nextMs), spoken)
                // Kadran biçimi yalnızca iki yazı taşır; ilk beş harf saat, gerisi "İkindiye kalan".
                .setText(plain(m.time + m.data.until(m.at.next))).setTitle(plain(m.name))
                .setMonochromaticImage(MonochromaticImage.Builder(Icon.createWithBitmap(art.highlight())).build())
                .setTapAction(tap()).build()
            ComplicationType.SMALL_IMAGE -> SmallImageComplicationData.Builder(
                SmallImage.Builder(Icon.createWithBitmap(art.ring(false)), SmallImageType.PHOTO).setAmbientImage(Icon.createWithBitmap(art.ring(true))).build(), spoken
            ).setTapAction(tap()).build()
            ComplicationType.PHOTO_IMAGE -> PhotoImageComplicationData.Builder(Icon.createWithBitmap(art.table()), spoken).setTapAction(tap()).build()
            ComplicationType.MONOCHROMATIC_IMAGE -> MonochromaticImageComplicationData.Builder(
                MonochromaticImage.Builder(Icon.createWithBitmap(art.horizon())).build(), spoken
            ).setTapAction(tap()).build()
            else -> null
        }
    }
}

/** Element listesindeki örnek: gerçek veri varsa o, yoksa onaylanan taslaktaki gün. */
object Sample {
    fun moment(context: android.content.Context): Moment? {
        val now = System.currentTimeMillis()
        val data = WatchStore.data(context).value ?: demo(now, WatchStore.lang(context))
        return data.now(now)?.let { Moment(data, now, it) }
    }

    fun demo(now: Long, lang: String): WatchData {
        val names = when (lang) {
            "tr" -> listOf("İmsak", "Güneş", "Öğle", "İkindi", "Akşam", "Yatsı")
            "de" -> listOf("Fadschr", "Sonne", "Dhuhur", "Assr", "Maghrib", "Ischa")
            else -> listOf("Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha")
        }
        val keys = listOf("fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha")
        val today = Days.of(now)
        val days = (today - 1..today + 1).joinToString(",") { day ->
            listOf(409, 501, 790, 929, 1069, 1156, 546).joinToString(",", "[", "]") { "${Days.at(day, 0) / 60_000L + it}" }
        }
        val texts = keys.zip(names).joinToString(",") { (k, n) -> "\"$k\":\"$n\"" }
        return WatchData(org.json.JSONObject("""{"days":[$days],"lang":"$lang","names":{$texts},"until":{$texts},"lat":41.0082,"lng":28.9784}"""))
    }
}
