package app.namazvezikir.android.widget

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.net.ConnectivityManager
import android.util.JsonReader
import android.util.JsonToken
import java.io.BufferedWriter
import java.io.File
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom

/**
 * Ayet widget'ının metinleri. Uygulamanın indirdiği Kur'an web tarafında durduğu için
 * widget kendi kopyasını aynı kaynaktan bir kez indirir.
 */
object QuranStore {
    private const val API = "https://api.alquran.cloud/v1/quran/"
    private const val ARABIC = "quran-uthmani"
    private const val JOB_ID = 7301
    private const val MIN_LINES = 6000
    private const val TRIES = 120
    private const val SHORTEST = 400
    private val random = SecureRandom()

    private class Line(val surah: Int, val ayah: Int, val page: Int, val text: String)

    // Aynı dilde art arda çizimlerde dosyayı yeniden okumamak için.
    private var cacheKey = ""
    private var cache: Triple<List<Line>, List<Line>, List<Line>>? = null

    private fun mealEdition(lang: String) = when (lang) {
        "de" -> "de.aburida"
        "en" -> "en.sahih"
        else -> "tr.diyanet"
    }

    private fun translitEdition(lang: String) = if (lang == "tr") "tr.transliteration" else "en.transliteration"

    private fun editions(lang: String) = listOf(ARABIC, translitEdition(lang), mealEdition(lang))

    private fun file(context: Context, edition: String) = File(File(context.filesDir, "quran"), "$edition.tsv")

    fun isReady(context: Context, lang: String): Boolean = editions(lang).all { file(context, it).exists() }

    @Suppress("DEPRECATION")
    fun hasNetwork(context: Context): Boolean {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return false
        return cm.activeNetworkInfo?.isConnected == true
    }

    /** Eksik metin varsa, internet bulununca indirilmek üzere sıraya koyar. */
    fun ensure(context: Context) {
        if (isReady(context, WidgetStore.lang(context))) return
        val scheduler = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler ?: return
        if (scheduler.allPendingJobs.any { it.id == JOB_ID }) return
        try {
            scheduler.schedule(
                JobInfo.Builder(JOB_ID, ComponentName(context, QuranDownloadJob::class.java))
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .build()
            )
        } catch (_: RuntimeException) {
            // İş kurulamazsa widget yine çizilir; sonraki çizimde yeniden denenir.
        }
    }

    /** Rastgele bir ayet; accept onu kabul edene kadar en çok 120 kez dener. */
    fun pick(context: Context, lang: String, alsoShortest: Boolean, accept: (Verse) -> Boolean): Verse? {
        val (ar, tl, me) = load(context, lang) ?: return null
        fun verse(i: Int) = Verse(ar[i].surah, ar[i].ayah, ar[i].page, stripBasmala(ar[i]), WidgetDraw.breakable(tl[i].text), me[i].text)
        repeat(TRIES) {
            verse(random.nextInt(ar.size)).let { if (accept(it)) return it }
        }
        if (!alsoShortest) return null
        // Küçük widget'a ancak kısa ayetler sığar ve rastgele denemeler bunlara denk gelmeyebilir.
        return me.indices.sortedBy { me[it].text.length }.take(SHORTEST).shuffled(random)
            .asSequence().map { verse(it) }.firstOrNull(accept)
    }

    @Synchronized
    private fun load(context: Context, lang: String): Triple<List<Line>, List<Line>, List<Line>>? {
        if (cacheKey == lang) cache?.let { return it }
        if (!isReady(context, lang)) return null
        val parts = editions(lang).map { read(file(context, it)) }
        if (parts.any { it.size != parts[0].size || it.isEmpty() }) return null
        return Triple(parts[0], parts[1], parts[2]).also {
            cache = it
            cacheKey = lang
        }
    }

    private fun read(file: File): List<Line> = try {
        file.readLines().mapNotNull { raw ->
            val p = raw.split('\t', limit = 4)
            if (p.size < 4) null else Line(p[0].toInt(), p[1].toInt(), p[2].toInt(), p[3])
        }
    } catch (_: Exception) {
        emptyList()
    }

    /** Kaynak, surelerin ilk ayetine besmeleyi ekler. Fatiha dışında ayetin parçası değildir. */
    private fun stripBasmala(line: Line): String {
        if (line.ayah != 1 || line.surah == 1 || line.surah == 9) return line.text
        return ArabicText.withoutBasmala(line.text)
    }

    fun downloadMissing(context: Context): Boolean {
        for (edition in editions(WidgetStore.lang(context))) {
            val target = file(context, edition)
            if (target.exists()) continue
            if (!download(edition, target)) return false
        }
        return true
    }

    private fun download(edition: String, target: File): Boolean {
        target.parentFile?.mkdirs()
        val temp = File(target.path + ".tmp")
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(API + edition).openConnection() as HttpURLConnection).apply {
                connectTimeout = 15_000
                readTimeout = 60_000
            }
            if (conn.responseCode != HttpURLConnection.HTTP_OK) return false
            var lines = 0
            temp.bufferedWriter().use { out ->
                JsonReader(InputStreamReader(conn.inputStream, Charsets.UTF_8)).use { lines = copy(it, out) }
            }
            lines >= MIN_LINES && temp.renameTo(target)
        } catch (_: Exception) {
            false
        } finally {
            conn?.disconnect()
            if (temp.exists()) temp.delete()
        }
    }

    private fun copy(r: JsonReader, out: BufferedWriter): Int {
        var lines = 0
        r.obj { key ->
            if (key == "data" && r.peek() == JsonToken.BEGIN_OBJECT) {
                r.obj { inner ->
                    if (inner == "surahs") r.arr { lines += surah(r, out) } else r.skipValue()
                }
            } else {
                r.skipValue()
            }
        }
        return lines
    }

    private fun surah(r: JsonReader, out: BufferedWriter): Int {
        var number = 0
        var lines = 0
        r.obj { key ->
            when (key) {
                "number" -> number = r.nextInt()
                "ayahs" -> r.arr {
                    var text = ""
                    var ayah = 0
                    var page = 0
                    r.obj { field ->
                        when (field) {
                            "text" -> text = r.nextString()
                            "numberInSurah" -> ayah = r.nextInt()
                            "page" -> page = r.nextInt()
                            else -> r.skipValue()
                        }
                    }
                    val clean = text.replace("\uFEFF", "").replace(Regex("<[^>]*>"), "").replace(Regex("[\\t\\r\\n]+"), " ").trim()
                    out.write("$number\t$ayah\t$page\t$clean\n")
                    lines++
                }
                else -> r.skipValue()
            }
        }
        return lines
    }

    private inline fun JsonReader.obj(field: (String) -> Unit) {
        beginObject()
        while (hasNext()) field(nextName())
        endObject()
    }

    private inline fun JsonReader.arr(item: () -> Unit) {
        beginArray()
        while (hasNext()) item()
        endArray()
    }
}

/** Arapça metin yardımcıları. Android sınıfı kullanmaz. */
object ArabicText {
    private val marks = Regex("[\\u0610-\\u061A\\u0640\\u064B-\\u065F\\u0670\\u06D6-\\u06ED\\uFEFF]")
    private const val BASMALA = "بسم الله الرحمن الرحيم"

    private fun bare(s: String): String = s.replace(marks, "").replace('ٱ', 'ا')

    fun withoutBasmala(text: String): String {
        val words = text.trim().split(Regex("\\s+"))
        if (words.size <= 4) return text
        val head = bare(words.take(4).joinToString(" "))
        return if (head == BASMALA) words.drop(4).joinToString(" ") else text
    }
}

class QuranDownloadJob : JobService() {
    @Volatile
    private var stopped = false

    override fun onStartJob(params: JobParameters): Boolean {
        Thread {
            val ok = QuranStore.downloadMissing(applicationContext)
            if (ok) WidgetUpdater.update(applicationContext, AyahWidget::class.java)
            if (!stopped) jobFinished(params, !ok)
        }.start()
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean {
        stopped = true
        return true
    }
}
