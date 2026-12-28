package app.namazvezikir.android.widget

import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProviderInfo
import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.SizeF
import android.view.View
import android.view.ViewGroup
import android.widget.Chronometer
import android.widget.ImageView
import android.widget.RemoteViews
import android.widget.TextView
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.filters.SdkSuppress
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiScrollable
import androidx.test.uiautomator.UiSelector
import app.namazvezikir.android.Alarms
import app.namazvezikir.android.Evidence
import app.namazvezikir.android.Phone
import app.namazvezikir.android.Phone.app
import app.namazvezikir.android.Phone.note
import app.namazvezikir.android.Phone.waitUntil
import app.namazvezikir.android.R
import app.namazvezikir.android.ZikrNativePlugin
import app.namazvezikir.android.ZikrSessionStore
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.FixMethodOrder
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.MethodSorters
import java.io.File

/** Widget'ları telefonun kendi widget sistemiyle açar, her boyutta çizdirip taşma arar. */
@RunWith(AndroidJUnit4::class)
@FixMethodOrder(MethodSorters.NAME_ASCENDING)
@SdkSuppress(minSdkVersion = 31)
class WidgetPhoneTest {
    private val manager = AppWidgetManager.getInstance(app)

    @get:Rule
    val evidence = Evidence()
    private val sizes = listOf(
        130 to 48, 130 to 102, 160 to 170, 203 to 102, 276 to 48, 276 to 102, 276 to 220, 349 to 110, 349 to 186, 349 to 300
    )

    @Before
    fun prepare() {
        Phone.grantPermissions()
        Phone.wake()
    }

    /** "Widget yüklenemedi" kutusu çıkarsa ve yeni çizim gelince testin bunu bilmesi için. */
    private class CheckedView(context: Context) : AppWidgetHostView(context) {
        var failed = false

        @Volatile
        var updates = 0
        override fun updateAppWidget(views: RemoteViews?) {
            super.updateAppWidget(views)
            if (views != null) updates++
        }

        override fun getErrorView(): View {
            failed = true
            return super.getErrorView()
        }
    }

    private class CheckedHost(context: Context) : AppWidgetHost(context, 77) {
        override fun onCreateView(context: Context, id: Int, info: AppWidgetProviderInfo?): AppWidgetHostView = CheckedView(context)
    }

    @Test
    fun w1_veriler_uygulamadan_gelir() {
        Phone.resetApp()
        waitUntil("Vakit tablosu") { WidgetStore.data(app)?.today(System.currentTimeMillis()) != null }
        val data = WidgetStore.data(app)!!
        assertEquals("İstanbul", data.location)
        assertEquals(400, data.days.size)
        waitUntil("Ödev listesi") { WidgetStore.tasks(app).items.isNotEmpty() }
    }

    @Test
    fun w2_ayetler_iner() {
        // Widget'ın kullandığı yol: iş kurulur, telefon internet bulunca çalıştırır.
        File(app.filesDir, "quran").deleteRecursively()
        val start = SystemClock.elapsedRealtime()
        QuranStore.ensure(app)
        waitUntil("Ayet metinlerinin inmesi", 120_000) { QuranStore.isReady(app, WidgetStore.lang(app)) }
        note("ayet_indirme_sn", (SystemClock.elapsedRealtime() - start) / 1000)
        assertTrue(QuranStore.isReady(app, WidgetStore.lang(app)))
        val files = File(app.filesDir, "quran").listFiles()!!.filter { it.name.endsWith(".tsv") }
        for (file in files) {
            val lines = file.readLines()
            assertEquals(file.name, 6236, lines.size)
            assertTrue("${file.name}: boş ayet var", lines.none { it.substringAfterLast('\t').isBlank() })
        }
        val arabic = files.first { it.name.startsWith("quran-uthmani") }.readLines()
        val ikhlas = arabic.first { it.startsWith("112\t1\t") }.substringAfterLast('\t')
        note("ihlas_1_ham", ikhlas)
        note("ihlas_1_besmelesiz", ArabicText.withoutBasmala(ikhlas))
        assertTrue("Besmele ayrılmadı: $ikhlas", ArabicText.withoutBasmala(ikhlas).split(" ").size == 4)
        // Yazı tipinin bu harflerin hepsini içerdiği bilgisayarda karşılaştırılır.
        note("arapca_harfler", arabic.flatMap { it.substringAfterLast('\t').toList() }.toSortedSet().joinToString(",") { "%04X".format(it.code) })
        note("ornek_okunus", files.first { it.name.contains("transliteration") }.readLines().first { it.startsWith("94\t5\t") })
    }

    @Test
    fun w3_butun_boyutlarda_tasmaz() {
        needTimes()
        val problems = ArrayList<String>()
        val host = CheckedHost(app)
        Phone.onMain { host.startListening() }
        val types = listOf(
            PrayerTimesWidget::class.java, NextPrayerWidget::class.java, TasksWidget::class.java, AyahWidget::class.java
        )
        val themes = listOf(WidgetTheme.LIGHT, WidgetTheme.BLACK, WidgetTheme.EMERALD)
        var n = 0
        for (type in types) {
            for ((w, h) in sizes) {
                if (type == AyahWidget::class.java && h < 100) continue
                problems += draw(host, type, w, h, themes[n++ % themes.size].style)
            }
        }
        // Gün doğumu ve kuşluk da açıkken.
        for (type in listOf(PrayerTimesWidget::class.java, NextPrayerWidget::class.java)) {
            for ((w, h) in sizes) problems += draw(host, type, w, h, themes[n++ % themes.size].style, extraTimes = true)
        }
        Phone.onMain {
            host.stopListening()
            host.deleteHost()
        }
        note("widget_cizimi", n)
        assertTrue(problems.joinToString("\n"), problems.isEmpty())
    }

    private fun extraTimes() {
        val draft = WidgetConfig.of(app, WidgetConfig.DRAFT)
        val list = UiScrollable(UiSelector().className("android.widget.ScrollView"))
        for (name in listOf("Gün doğumu", "Kuşluk (Duha)")) {
            assertTrue("Tasarım ekranında \"$name\" yok", list.scrollIntoView(UiSelector().textStartsWith(name)))
            Phone.ui.findObject(By.textStartsWith(name)).click()
            SystemClock.sleep(400)
        }
        Phone.shot("tasarim_ek_vakitler")
        assertEquals("Gün doğumu seçimi", true, draft.showSunrise)
        assertTrue("Kuşluk seçimi", draft.showDuha)
        draft.showSunrise = null
        draft.showDuha = false
    }

    /** Testler tek tek de çalışsın: vakitler yoksa uygulama bir kez açılır. */
    private fun needTimes() {
        if (WidgetStore.data(app) != null) return
        Phone.resetApp()
        waitUntil("Vakitlerin widget'a yazılması", 20_000) { WidgetStore.data(app) != null }
    }

    private fun draw(host: CheckedHost, type: Class<out BaseWidget>, w: Int, h: Int, style: WidgetStyle, extraTimes: Boolean = false): List<String> {
        val name = "${type.simpleName}_${w}x$h" + if (extraTimes) "_ek_vakitler" else ""
        val id = host.allocateAppWidgetId()
        WidgetConfig.of(app, id).style = style
        if (extraTimes) WidgetConfig.of(app, id).run {
            showSunrise = true
            showDuha = true
        }
        if (!manager.bindAppWidgetIdIfAllowed(id, ComponentName(app, type), options(w, h))) return listOf("$name: telefon widget eklemeye izin vermedi")
        val info = manager.getAppWidgetInfo(id) ?: return listOf("$name: widget bilgisi yok")
        val found = ArrayList<String>()
        lateinit var view: CheckedView
        Phone.onMain {
            view = host.createView(app, id, info) as CheckedView
            view.setPadding(0, 0, 0, 0)
        }
        fun ready(): Boolean {
            var ok = false
            // Takvim, Ramazan ve saat widget'larının sabit yazıları resmin içindedir.
            Phone.onMain {
                ok = view.failed || view.findViewById<ImageView>(R.id.board_image)?.drawable != null ||
                    view.findViewById<View>(R.id.widget_root) != null && texts(view).any { it.text.isNotBlank() }
            }
            return ok
        }
        try {
            waitUntil("$name çizimi", 15_000) { ready() }
        } catch (e: AssertionError) {
            return listOf(e.message ?: name)
        }
        SystemClock.sleep(150)
        Phone.onMain {
            found += inspect(view, w, h, name, "widget_$name")
            if (type == NextPrayerWidget::class.java && all(view).none { it is Chronometer }) found.add("$name: geri sayım yok")
        }
        host.deleteAppWidgetId(id)
        return found
    }

    private fun options(w: Int, h: Int) = Bundle().apply {
        putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, w)
        putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, w)
        putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, h)
        putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, h)
        putParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES, arrayListOf(SizeF(w.toFloat(), h.toFloat())))
    }

    /** Widget'ı verilen boyutta yerleştirip resmini kaydeder; taşan, kısalan veya okunmayan yazıları döner. */
    private fun inspect(view: CheckedView, w: Int, h: Int, name: String, picture: String): List<String> {
        val found = ArrayList<String>()
        if (view.failed) found.add("$name: \"widget yüklenemedi\"")
        val density = app.resources.displayMetrics.density
        val width = (w * density).toInt()
        val height = (h * density).toInt()
        view.measure(
            View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY)
        )
        view.layout(0, 0, width, height)
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        view.draw(Canvas(bitmap))
        File(Phone.out, "$picture.png").outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 90, it) }
        for (t in texts(view)) {
            check(t, view, name)?.let { found.add(it) }
            if (t.textSize < 8.9f * density) found.add("$name \"${t.text.take(30)}\" okunmayacak kadar küçük: ${t.textSize / density} dp")
        }
        for (image in all(view).filterIsInstance<ImageView>()) {
            if (image.top < -1 || image.bottom > (image.parent as View).height + 1) found.add("$name resim kutusundan taştı")
        }
        return found
    }

    private class Step(val w: Int, val h: Int, val look: List<Int>, val content: String, val biggest: Float)

    /** Ana ekranda kenarından tutup çekmekle aynı yol: widget yerinde kalır, yalnızca boyutu değişir. */
    @Test
    fun w6_boyutlandirinca_yazi_olceklenir() {
        val problems = ArrayList<String>()
        val growing = listOf(130 to 102, 203 to 102, 203 to 220, 276 to 220, 349 to 220, 349 to 300, 349 to 450, 349 to 620)
        val host = CheckedHost(app)
        Phone.onMain { host.startListening() }
        for (type in listOf(PrayerTimesWidget::class.java, NextPrayerWidget::class.java, TasksWidget::class.java, AyahWidget::class.java)) {
            val name = type.simpleName
            val id = host.allocateAppWidgetId()
            assertTrue("$name eklenemedi", manager.bindAppWidgetIdIfAllowed(id, ComponentName(app, type), options(growing[0].first, growing[0].second)))
            val info = manager.getAppWidgetInfo(id)
            if (info.resizeMode != AppWidgetProviderInfo.RESIZE_BOTH) problems.add("$name iki yöne birden boyutlandırılamıyor")
            val density = app.resources.displayMetrics.density
            if (info.minResizeWidth > 130 * density || info.minResizeHeight > 102 * density) problems.add("$name yeterince küçültülemiyor")
            lateinit var view: CheckedView
            Phone.onMain {
                view = host.createView(app, id, info) as CheckedView
                view.setPadding(0, 0, 0, 0)
            }
            val steps = ArrayList<Step>()
            for ((i, size) in (growing + growing.first()).withIndex()) {
                val (w, h) = size
                val label = "$name ${w}x$h" + if (i == growing.size) " (geri küçültülünce)" else ""
                val before = view.updates
                manager.updateAppWidgetOptions(id, options(w, h))
                waitUntil("$label yeniden çizimi", 15_000) { view.updates > before }
                SystemClock.sleep(250)
                Phone.onMain {
                    problems += inspect(view, w, h, label, "boyut_${name}_${i}_${w}x$h")
                    val shown = texts(view)
                    // Geri sayım ve vakit değişse de aynı ayet mi, aynı ödev mi diye bakılır.
                    val content = if (type == AyahWidget::class.java) shown.take(2).joinToString { it.text } else ""
                    // Arapça metin resimdir: büyüyünce o da sığarsa meal biraz küçülebilir, görünüm artık başkadır.
                    val arabic = all(view).filter { it.id == R.id.ayah_arabic }.map { it.id }
                    steps.add(Step(w, h, shown.map { it.id } + arabic, content, (shown.maxOfOrNull { it.textSize } ?: 0f) / density))
                }
            }
            host.deleteAppWidgetId(id)
            note("boyut_$name", steps.joinToString("  ") { "${it.w}x${it.h}=%.1f".format(it.biggest) })
            val grown = steps.dropLast(1)
            for ((a, b) in grown.zipWithNext()) {
                if (a.look == b.look && a.content == b.content && b.biggest < a.biggest * 0.95f) {
                    problems.add("$name ${a.w}x${a.h} -> ${b.w}x${b.h} büyürken yazı küçüldü: ${a.biggest} -> ${b.biggest} dp")
                }
            }
            val middle = grown.first { it.w == 349 && it.h == 220 }
            val last = grown.last()
            if (last.biggest < middle.biggest * 1.15f) problems.add("$name büyütülünce yazı büyümüyor: ${middle.biggest} -> ${last.biggest} dp")
            if (type != AyahWidget::class.java && kotlin.math.abs(steps.last().biggest - steps.first().biggest) > 0.5f) {
                problems.add("$name eski boyutuna dönünce yazı eski hâline dönmedi: ${steps.first().biggest} -> ${steps.last().biggest} dp")
            }
        }
        Phone.onMain {
            host.stopListening()
            host.deleteHost()
        }
        assertTrue(problems.joinToString("\n"), problems.isEmpty())
    }

    /** Renk, saydamlık, yazı tipi ve yazı boyutu birbirinden bağımsız değişir; hiçbir karışım taşmaz. */
    @Test
    fun w7_gorunum_ayarlari_uygulanir() {
        val problems = ArrayList<String>()
        val host = CheckedHost(app)
        Phone.onMain { host.startListening() }
        val type = PrayerTimesWidget::class.java
        val id = host.allocateAppWidgetId()
        assertTrue(manager.bindAppWidgetIdIfAllowed(id, ComponentName(app, type), options(349, 186)))
        lateinit var view: CheckedView
        Phone.onMain {
            view = host.createView(app, id, manager.getAppWidgetInfo(id)) as CheckedView
            view.setPadding(0, 0, 0, 0)
        }

        class Seen(val bg: Int, val city: Int, val biggest: Float, val cityWidth: Float)

        fun look(style: WidgetStyle, name: String): Seen {
            val before = view.updates
            WidgetConfig.of(app, id).style = style
            WidgetUpdater.update(app, type)
            waitUntil("$name çizimi", 15_000) { view.updates > before }
            SystemClock.sleep(200)
            lateinit var seen: Seen
            Phone.onMain {
                // %60 yazı boyutu kullanıcının isteğidir, küçük olması kusur değil.
                problems += inspect(view, 349, 186, name, "gorunum_$name").filterNot { style.size < 100 && it.contains("küçük") }
                val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
                view.draw(Canvas(bitmap))
                val city = view.findViewById<TextView>(R.id.widget_title)
                seen = Seen(
                    bitmap.getPixel(view.width / 2, (6 * app.resources.displayMetrics.density).toInt()),
                    city.currentTextColor, texts(view).maxOf { it.textSize }, city.layout.getLineWidth(0) / city.textSize
                )
            }
            return seen
        }

        val base = WidgetTheme.LIGHT.style
        val start = look(base, "temel")
        val blue = android.graphics.Color.parseColor("#1D4ED8")
        val red = android.graphics.Color.parseColor("#B91C1C")
        fun near(a: Int, b: Int) = listOf(24, 16, 8, 0).all { kotlin.math.abs((a ushr it and 255) - (b ushr it and 255)) <= 3 }
        fun expect(ok: Boolean, what: String) {
            if (!ok) problems.add(what)
        }

        val bgColor = look(base.copy(bg = blue), "zemin_rengi")
        expect(near(bgColor.bg, blue), "zemin rengi uygulanmadı: ${Integer.toHexString(bgColor.bg)}")
        expect(bgColor.city == start.city, "zemin rengi yazıyı da değiştirdi")
        val bgHalf = look(base.copy(bg = blue, bgOpacity = 50), "zemin_yarim_saydam")
        expect((bgHalf.bg ushr 24) in 120..135, "zemin saydamlığı uygulanmadı: ${bgHalf.bg ushr 24}")
        expect(bgHalf.city ushr 24 == 255, "zemin saydamlığı yazıyı da soldurdu")
        expect(look(base.copy(bgOpacity = 0), "zemin_saydam").bg ushr 24 == 0, "zemin tam saydam olmadı")
        val color = look(base.copy(text = red), "yazi_rengi")
        expect(near(color.city, red), "yazı rengi uygulanmadı")
        expect(color.bg == start.bg, "yazı rengi zemini de değiştirdi")
        val pale = look(base.copy(textOpacity = 40), "yazi_saydamligi")
        expect((pale.city ushr 24) in 98..106, "yazı saydamlığı uygulanmadı: ${pale.city ushr 24}")
        expect(pale.bg == start.bg, "yazı saydamlığı zemini de değiştirdi")
        val small = look(base.copy(size = 60), "yazi_kucuk")
        val big = look(base.copy(size = 160), "yazi_buyuk")
        expect(small.biggest < start.biggest * 0.75f, "yazı küçülmedi: ${start.biggest} -> ${small.biggest}")
        expect(big.biggest > start.biggest * 1.05f, "yazı büyümedi: ${start.biggest} -> ${big.biggest}")
        note("yazi_boyutu_60_100_160", "%.0f %.0f %.0f px".format(small.biggest, start.biggest, big.biggest))
        val widths = WidgetFont.values().associate { it.key to look(base.copy(font = it), "yazi_tipi_${it.key}").cityWidth }
        note("yazi_tipi_genislikleri", widths.entries.joinToString(" ") { "${it.key}=%.2f".format(it.value) })
        expect(widths.values.map { "%.2f".format(it) }.toSet().size >= 4, "yazı tipleri birbirinden ayırt edilmiyor: $widths")
        host.deleteAppWidgetId(id)

        // Bütün yazı tipleri, en küçük, normal ve en büyük yazıyla, dört widget'ta.
        var n = 0
        val themes = WidgetTheme.values()
        for (kind in WidgetUpdater.ALL) for (font in WidgetFont.values()) for (size in listOf(60, 100, 160)) {
            val (w, h) = listOf(130 to 102, 276 to 110, 276 to 220, 349 to 186, 349 to 300)[n % 5]
            val style = themes[n % themes.size].style.copy(font = font, size = size)
            n++
            problems += draw(host, kind.type, w, h, style).map { "$it (${font.key}, %$size)" }
                // %60 seçildiyse küçük yazı kullanıcının isteğidir.
                .filterNot { size < 100 && it.contains("küçük") }
        }
        note("gorunum_cizimi", n)
        Phone.onMain {
            host.stopListening()
            host.deleteHost()
        }
        assertTrue(problems.joinToString("\n"), problems.isEmpty())
    }

    /** Uygulamadan tasarla: ekran açılır, hazır görünüm seçilir, ana ekrana ekleme penceresi gelir. */
    @Test
    fun w8_tasarim_ekrani() {
        needTimes()
        for (kind in WidgetUpdater.ALL) {
            Phone.home()
            openDesigner(kind.key)
            Phone.shot("tasarim_${kind.key}")
            if (kind.key == "prayer") extraTimes()
        }
        Phone.find(descriptionStarts = "Zümrüt").click()
        SystemClock.sleep(800)
        Phone.shot("tasarim_zumrut")
        assertEquals(WidgetTheme.EMERALD.style.bg, WidgetConfig.of(app, WidgetConfig.DRAFT).style.bg)
        Phone.ui.wait(androidx.test.uiautomator.Until.findObject(androidx.test.uiautomator.By.text("Ana ekrana ekle")), 5000)!!.click()
        SystemClock.sleep(2500)
        Phone.shot("ana_ekrana_ekle")
        note("ekleme_penceresi", Phone.ui.currentPackageName)
        assertTrue("Ana ekrana ekleme penceresi açılmadı", Phone.ui.currentPackageName != app.packageName)
        Phone.ui.pressBack()
    }

    private fun openDesigner(kind: String) {
        app.startActivity(
            android.content.Intent(app, WidgetConfigActivity::class.java)
                .putExtra(WidgetConfigActivity.EXTRA_KIND, kind)
                .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK or android.content.Intent.FLAG_ACTIVITY_CLEAR_TASK)
        )
        Phone.find(10_000, "Önizleme")
        SystemClock.sleep(1500)
    }

    /** Uygulamada tasarlanan görünüm yalnızca yeni eklenen widget'a geçer, ekrandakilere dokunmaz. */
    @Test
    fun w9_tasarim_yeni_widgeta_gecer() {
        val host = CheckedHost(app)
        val type = TasksWidget::class.java
        // Önceki testte eklenmeyip yarım kalan tasarım bu teste karışmasın.
        WidgetConfig.dropDraft(app)
        val old = host.allocateAppWidgetId()
        assertTrue(manager.bindAppWidgetIdIfAllowed(old, ComponentName(app, type), options(276, 220)))
        SystemClock.sleep(1500)
        val design = WidgetTheme.NIGHT.style.copy(font = WidgetFont.SERIF, size = 120, textOpacity = 80)
        WidgetConfig.of(app, WidgetConfig.DRAFT).style = design
        WidgetConfig.offerDraft(app, type)
        val fresh = host.allocateAppWidgetId()
        assertTrue(manager.bindAppWidgetIdIfAllowed(fresh, ComponentName(app, type), options(276, 220)))
        waitUntil("Tasarımın yeni widget'a geçmesi", detail = { WidgetConfig.of(app, fresh).style.toString() }) {
            WidgetConfig.of(app, fresh).style == design
        }
        assertEquals("Eski widget'ın görünümü değişti", WidgetTheme.LIGHT.style, WidgetConfig.of(app, old).style)
        host.deleteHost()
    }

    private fun check(t: TextView, root: ViewGroup, name: String): String? {
        val label = "$name \"${t.text.take(30)}\""
        val layout = t.layout ?: return null
        val cut = (0 until layout.lineCount).any { layout.getEllipsisCount(it) > 0 }
        val pos = IntArray(2)
        var v: View = t
        while (v !== root) {
            pos[0] += v.left
            pos[1] += v.top
            v = v.parent as? View ?: break
        }
        val parent = t.parent as View
        return when {
            cut -> "$label kısaldı"
            t.height < layout.height + t.totalPaddingTop + t.totalPaddingBottom -> "$label dikey kesildi"
            t.top < -1 || t.bottom > parent.height + 1 || t.right > parent.width + 1 -> "$label kutusundan taştı"
            pos[1] + t.height > root.height || pos[0] + t.width > root.width -> "$label widget'tan taştı"
            else -> null
        }
    }

    private fun all(v: View): List<View> =
        if (v.visibility != View.VISIBLE) emptyList()
        else if (v is ViewGroup) listOf<View>(v) + (0 until v.childCount).flatMap { all(v.getChildAt(it)) }
        else listOf(v)

    private fun texts(v: View): List<TextView> = all(v).filterIsInstance<TextView>().filter { it.text.isNotBlank() }

    @Test
    fun w4_odevler_uygulamayla_esitlenir() {
        Phone.resetApp("lastZikrMode" to "\"ek\"")
        waitUntil("Ödev listesi") { WidgetStore.tasks(app).items.size >= 2 }
        WidgetStore.toggleTask(app, 1)
        ZikrNativePlugin.emitTasks()
        val key = "checklist_ek_" + ZikrSessionStore.todayKey()
        waitUntil("Widget işaretinin uygulamaya geçmesi", detail = { Phone.stored(key) }) { Phone.stored(key).contains("\"1\":true") }
        Phone.js("[].slice.call(document.querySelectorAll('*')).filter(function(e){return e.children.length===0 && e.textContent.indexOf('\"Kaf\"')>=0})[0].click(); 1")
        waitUntil("Uygulama işaretinin widget'a geçmesi", detail = { "${WidgetStore.tasks(app).checked}" }) {
            WidgetStore.tasks(app).checked == setOf(0, 1)
        }
    }

    @Test
    fun w5_yenileme_alarmi_kurulur() {
        val host = CheckedHost(app)
        val id = host.allocateAppWidgetId()
        assertTrue(manager.bindAppWidgetIdIfAllowed(id, ComponentName(app, NextPrayerWidget::class.java)))
        SystemClock.sleep(1500)
        WidgetUpdater.updateAll(app)
        val alarms = Phone.shell("dumpsys alarm").lines()
        val ours = alarms.filter { it.contains(WidgetEventsReceiver.ACTION_TICK) }
        note("widget_alarmi", if (ours.isEmpty()) "yok" else "var")
        note("kesin_alarm_izni", Alarms.canBeExact(app))
        Phone.onMain { host.deleteHost() }
        assertTrue("Widget yenileme alarmı kurulmadı", ours.isNotEmpty())
        if (Build.VERSION.SDK_INT >= 33) assertTrue("Kesin alarm izni yok", Alarms.canBeExact(app))
        // 0x4: pil tasarrufunda ve telefon uyurken de çalışabilen alarm. Yoksa widget eski vakitte kalır.
        val at = alarms.indexOfFirst { it.contains(WidgetEventsReceiver.ACTION_TICK) }
        val flags = alarms.drop(at).take(6).firstNotNullOfOrNull { Regex("flags=0x([0-9a-f]+)").find(it) }?.groupValues?.get(1)
        note("widget_alarmi_bayrak", flags ?: "bulunamadı")
        assertTrue("Pil tasarrufu widget alarmını bekletir: flags=$flags", flags != null && flags.toInt(16) and 0x4 != 0)
    }

    @Test
    fun wa_tireli_okunus_widgetla_buyur() {
        val verse = Verse(89, 27, 593, "يَـٰٓأَيَّتُهَا ٱلنَّفْسُ ٱلْمُطْمَئِنَّةُ", WidgetDraw.breakable("yâ eyyetühe-nnefsü-lmuṭmeinneh."), "Ey huzur içinde olan can!")
        val draw = WidgetDraw(app, WidgetFont.SANS, 1f)
        fun size(h: Float, max: Float) =
            draw.fitAyah(verse, true, true, true, WidgetDraw.Box(draw.px(313f).toInt(), draw.px(h).toInt(), WidgetDraw.MIN_SP, max))!!.textPx
        val small = size(162f, 22f)
        val big = size(562f, 40f)
        note("tireli_okunus_px", "$small -> $big")
        assertTrue("Yazı büyümedi: $small -> $big", big > small * 1.15f)
        // Satır, kelimenin ortasından değil tireden veya boşluktan bölünmeli.
        val paint = android.text.TextPaint().apply { textSize = big * WidgetDraw.TRANSLIT_SCALE }
        val lines = android.text.StaticLayout.Builder.obtain(verse.translit, 0, verse.translit.length, paint, draw.px(303f).toInt()).build()
        val ends = (0 until lines.lineCount - 1).map { verse.translit[lines.getLineEnd(it) - 1] }
        assertTrue("Satır sonları: $ends", ends.isNotEmpty() && ends.all { it == WidgetDraw.SOFT_BREAK || it == ' ' })
    }
}
