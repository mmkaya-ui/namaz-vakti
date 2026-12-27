package app.namazvezikir.android.widget

import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Rect
import android.os.Bundle
import android.os.SystemClock
import android.util.SizeF
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.TextClock
import android.widget.TextView
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.filters.SdkSuppress
import androidx.test.uiautomator.By
import androidx.test.uiautomator.Until
import app.namazvezikir.android.Evidence
import app.namazvezikir.android.MainActivity
import app.namazvezikir.android.Phone
import app.namazvezikir.android.Phone.app
import app.namazvezikir.android.Phone.note
import app.namazvezikir.android.Phone.waitUntil
import app.namazvezikir.android.R
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.FixMethodOrder
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.MethodSorters
import java.io.File

/** Ramazan, hicri takvim ve saat widget'ları ile uygulamadaki takvim ve yedekleme. */
@RunWith(AndroidJUnit4::class)
@FixMethodOrder(MethodSorters.NAME_ASCENDING)
@SdkSuppress(minSdkVersion = 31)
class BoardPhoneTest {
    private val manager = AppWidgetManager.getInstance(app)
    private val density = app.resources.displayMetrics.density
    private val host = AppWidgetHost(app, 78)

    @get:Rule
    val evidence = Evidence()

    @Before
    fun prepare() {
        Phone.grantPermissions()
        Phone.wake()
        Phone.resetApp()
        waitUntil("Takvimin widget'a yazılması", 20_000) { WidgetStore.data(app)?.calendar != null }
        Phone.onMain { host.startListening() }
    }

    @After
    fun clean() {
        Phone.onMain {
            host.stopListening()
            host.deleteHost()
        }
    }

    private fun options(w: Int, h: Int) = Bundle().apply {
        putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, w)
        putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, w)
        putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, h)
        putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, h)
        putParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES, arrayListOf(SizeF(w.toFloat(), h.toFloat())))
    }

    private fun all(v: View): List<View> =
        if (v is ViewGroup) listOf<View>(v) + (0 until v.childCount).flatMap { all(v.getChildAt(it)) } else listOf(v)

    private fun place(type: Class<out BaseWidget>, w: Int, h: Int, configure: WidgetConfig.() -> Unit = {}): AppWidgetHostView {
        val id = host.allocateAppWidgetId()
        WidgetConfig.of(app, id).configure()
        assertTrue("Widget eklenemedi", manager.bindAppWidgetIdIfAllowed(id, ComponentName(app, type), options(w, h)))
        lateinit var view: AppWidgetHostView
        Phone.onMain {
            view = host.createView(app, id, manager.getAppWidgetInfo(id))
            view.setPadding(0, 0, 0, 0)
        }
        waitUntil("${type.simpleName} ${w}x$h çizimi", 15_000) {
            var ready = false
            Phone.onMain { ready = (view.findViewById<ImageView>(R.id.board_image)?.drawable) != null }
            ready
        }
        Phone.onMain { lay(view, w, h) }
        return view
    }

    private fun lay(view: View, w: Int, h: Int) {
        val width = (w * density).toInt()
        val height = (h * density).toInt()
        // Ekrana konmamış bir saatin yazısı boştur; ölçülebilsin diye doldurulur.
        all(view).filterIsInstance<TextClock>().forEach { it.text = "08:58" }
        view.measure(
            View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY)
        )
        view.layout(0, 0, width, height)
    }

    /** Canlı saat ve geri sayım widget'ın içinde mi ve resimdeki bir yazının üstüne binmiyor mu? */
    private fun problems(view: AppWidgetHostView, name: String, exact: Boolean = true): List<String> {
        val found = ArrayList<String>()
        val image = (view.findViewById<ImageView>(R.id.board_image).drawable as android.graphics.drawable.BitmapDrawable).bitmap
        if (exact && (kotlin.math.abs(image.width - view.width) > 1 || kotlin.math.abs(image.height - view.height) > 1)) {
            found.add("$name resmi widget boyutunda değil: ${image.width}x${image.height}, widget ${view.width}x${view.height}")
        }
        val readable = Bitmap.createScaledBitmap(image.copy(Bitmap.Config.ARGB_8888, false), view.width, view.height, true)
        for (t in all(view).filterIsInstance<TextView>()) {
            val box = Rect(0, 0, t.width, t.height)
            view.offsetDescendantRectToMyCoords(t, box)
            if (box.left < -1 || box.right > view.width + 1 || box.top < -t.textSize * 0.2f || box.bottom > view.height + t.textSize * 0.25f) {
                found.add("$name \"${t.text}\" widget'tan taştı: $box")
            }
            if (t.layout != null && t.layout.getLineWidth(0) > t.width + 1) found.add("$name \"${t.text}\" kesildi")
            var ink = 0
            for (y in (box.top + t.textSize * 0.25f).toInt().coerceAtLeast(0) until (box.top + t.textSize * 0.9f).toInt().coerceAtMost(readable.height)) {
                for (x in box.left.coerceAtLeast(0) until box.right.coerceAtMost(readable.width)) if (Color.alpha(readable.getPixel(x, y)) > 120) ink++
            }
            if (ink > 12) found.add("$name \"${t.text}\" başka bir yazının üstünde ($ink nokta)")
        }
        return found
    }

    /** Bugünü Ramazan'ın 7. günü gibi gösterir; vakitler gerçek kalır. */
    private fun pretendRamadan() {
        val prefs = app.getSharedPreferences("zikr_widget_data", Context.MODE_PRIVATE)
        val json = JSONObject(prefs.getString("data", "{}")!!)
        val today = Days.of(System.currentTimeMillis())
        json.getJSONObject("calendar").put(
            "months", JSONArray(listOf(listOf(today - 36, 30, 1448, 8), listOf(today - 6, 29, 1448, 9), listOf(today + 23, 30, 1448, 10)).map { JSONArray(it) })
        )
        prefs.edit().putString("data", json.toString()).commit()
    }

    @Test
    fun t1_butun_gorunumler_cizilir() {
        val found = ArrayList<String>()
        val pictures = ArrayList<Bitmap>()
        val themes = listOf(WidgetTheme.LIGHT, WidgetTheme.GOLD, WidgetTheme.BLACK, WidgetTheme.NIGHT)
        fun draw(type: Class<out BaseWidget>, name: String, w: Int, h: Int, configure: WidgetConfig.() -> Unit = {}) {
            val look = themes[pictures.size % themes.size].style.copy(size = listOf(100, 100, 130, 80)[pictures.size % 4])
            val view = place(type, w, h) {
                style = look
                configure()
            }
            Phone.onMain {
                found += problems(view, "$name ${w}x$h")
                val picture = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
                view.draw(Canvas(picture))
                pictures.add(Bitmap.createScaledBitmap(picture, (w * 1.5f).toInt(), (h * 1.5f).toInt(), true))
                // Telefon widget'ı bildirdiğinden farklı boyda gösterse de canlı yazı resimdeki yerinde kalmalı.
                lay(view, w * 11 / 10, h * 12 / 10)
                found += problems(view, "$name ${w}x$h, büyük gösterim", exact = false)
            }
        }
        for (look in Look.of(CalendarWidget.KEY)) draw(CalendarWidget::class.java, look.key, look.width, look.height) { this.look = look.key }
        for ((w, h) in listOf(130 to 48, 203 to 102, 276 to 220, 349 to 400)) draw(CalendarWidget::class.java, "takvim", w, h)
        for (tiny in listOf("clock", "dates", "all", "left")) draw(ClockWidget::class.java, "saat_$tiny", 72, 76) { this.tiny = tiny }
        for ((w, h) in listOf(160 to 76, 166 to 166, 320 to 76, 349 to 186, 349 to 300, 130 to 102)) draw(ClockWidget::class.java, "saat", w, h)
        for (look in Look.of(RamadanWidget.KEY)) draw(RamadanWidget::class.java, "${look.key}_normal", look.width, look.height) { this.look = look.key }
        pretendRamadan()
        for (look in Look.of(RamadanWidget.KEY)) draw(RamadanWidget::class.java, "${look.key}_ramazan", look.width, look.height) { this.look = look.key }
        save(pictures)
        note("takvim_widget_cizimi", pictures.size)
        assertTrue(found.joinToString("\n"), found.isEmpty())
    }

    private fun save(pictures: List<Bitmap>) {
        val rows = pictures.chunked(6)
        val sheet = Bitmap.createBitmap(
            rows.maxOf { row -> row.sumOf { it.width + 12 } } + 12, rows.sumOf { row -> row.maxOf { it.height } + 12 } + 12, Bitmap.Config.ARGB_8888
        )
        val canvas = Canvas(sheet).apply { drawColor(Color.parseColor("#8FA3B5")) }
        var y = 12f
        for (row in rows) {
            var x = 12f
            for (p in row) {
                canvas.drawBitmap(p, x, y, null)
                x += p.width + 12
            }
            y += row.maxOf { it.height } + 12
        }
        File(Phone.out, "takvim_widgetlari.png").outputStream().use { sheet.compress(Bitmap.CompressFormat.PNG, 90, it) }
    }

    private fun tap(view: View, label: String) {
        var hit: View? = null
        Phone.onMain { hit = all(view).firstOrNull { it.id == R.id.zone_hit && it.contentDescription?.startsWith(label) == true } }
        assertNotNull("\"$label\" dokunma alanı yok", hit)
        Phone.onMain { hit!!.performClick() }
    }

    @Test
    fun t2_her_yazi_kendi_yerine_goturur() {
        val view = place(ClockWidget::class.java, 349, 186)
        Phone.onMain { assertTrue("Canlı saat yok", all(view).any { it is TextClock }) }
        val calendar = WidgetStore.data(app)!!.calendar!!
        val today = Days.of(System.currentTimeMillis())

        Phone.home()
        tap(view, "Saat")
        waitUntil("Telefonun saat uygulaması", 12_000, { Phone.ui.currentPackageName }) { "clock" in Phone.ui.currentPackageName }
        note("saat_uygulamasi", Phone.ui.currentPackageName)
        Phone.shot("dokunma_saat")

        Phone.home()
        tap(view, calendar.fullDate(today))
        // Google hesabı olmayan telefonda takvim açılır açılmaz kendi hesap ekranını öne getirir.
        waitUntil("Telefonun takvimi", 12_000, { Phone.ui.currentPackageName }) {
            "calendar" in Phone.ui.currentPackageName || Phone.ui.currentPackageName == "com.google.android.gms"
        }
        note("takvim_uygulamasi", Phone.ui.currentPackageName)
        Phone.shot("dokunma_takvim")

        Phone.home()
        tap(view, calendar.hijriText(today))
        waitUntil("Uygulamanın öne gelmesi", 12_000) { Phone.ui.currentPackageName == app.packageName }
        Phone.waitJs("location.hash === '#calendar-month' && document.body.innerText.indexOf('Mübarek Günler') >= 0")
        Phone.shot("dokunma_hicri")

        Phone.home()
        tap(view, WidgetStore.data(app)!!.let { d -> d.until(PrayerTimeline.at(d.days, System.currentTimeMillis(), setOf(Prayer.DUHA))!!.next) })
        waitUntil("Uygulamanın öne gelmesi", 12_000) { Phone.ui.currentPackageName == app.packageName }
        Phone.waitJs("location.hash === '#times' && document.body.innerText.indexOf('Kerahat') >= 0")
    }

    @Test
    fun t3_ay_oklari_calisir() {
        val view = place(CalendarWidget::class.java, 349, 300) { look = Look.MONTH.key }
        val calendar = WidgetStore.data(app)!!.calendar!!
        val today = Days.of(System.currentTimeMillis())
        fun title(shift: Int) = Days.firstOfMonth(today, shift).let { "${calendar.monthName(it)} ${Days.year(it)}" }
        fun shown(): String {
            var text = ""
            Phone.onMain { text = view.findViewById<View>(R.id.board_image).contentDescription.toString() }
            return text
        }
        assertTrue(shown(), shown().startsWith(title(0)))
        tap(view, "Sonraki ay")
        waitUntil("Sonraki ay", 10_000, ::shown) { shown().startsWith(title(1)) }
        tap(view, "Önceki ay")
        waitUntil("Önceki ay", 10_000, ::shown) { shown().startsWith(title(0)) }
    }

    @Test
    fun t4_widget_tasarimi_yedekten_gelir() {
        val design = WidgetTheme.CREAM.style.copy(font = WidgetFont.SERIF, accentOpacity = 60)
        place(CalendarWidget::class.java, 160, 160) {
            style = design
            look = Look.LEAF.key
        }
        val saved = WidgetConfig.exportDesigns(app).toString()
        Phone.onMain { host.deleteHost() }
        waitUntil("Eski widget'ın silinmesi") { BaseWidget.ids(app, CalendarWidget::class.java).isEmpty() }
        WidgetConfig.importDesigns(app, JSONObject(saved))
        Phone.onMain { host.startListening() }
        place(CalendarWidget::class.java, 160, 160)
        val fresh = BaseWidget.ids(app, CalendarWidget::class.java).single()
        waitUntil("Tasarımın gelmesi") { WidgetConfig.of(app, fresh).style == design }
        assertEquals(Look.LEAF.key, WidgetConfig.of(app, fresh).look)
    }

    @Test
    fun t5_yedek_dosyaya_yazilir_ve_geri_yuklenir() {
        Phone.resetApp("customZikrs" to "[{\"id\":\"y1\",\"title\":\"Yedek Zikri\",\"type\":\"standard\",\"target\":33,\"duration\":0,\"minTarget\":0,\"text\":\"\"}]")
        Phone.tab("settings")
        Phone.clickButton("Yedekle")
        val save = Phone.ui.wait(Until.findObject(By.res("android:id/button1")), 15_000)
        Phone.shot("yedek_kaydet")
        assertNotNull("Telefonun kaydetme penceresi açılmadı", save)
        save.click()
        Phone.waitJs("(localStorage.getItem('lastBackupAt') || '').length > 10", 15_000)
        Phone.js("localStorage.setItem('customZikrs', '[]'); 1")
        Phone.clickButton("Yedekten")
        val file = Phone.ui.wait(Until.findObject(By.textStartsWith("namaz-ve-zikir-yedek")), 15_000)
        Phone.shot("yedek_sec")
        assertNotNull("Kaydedilen yedek dosya penceresinde görünmüyor", file)
        file.click()
        Phone.waitJs("document.body.innerText.indexOf('Yedek bulundu') >= 0", 15_000)
        SystemClock.sleep(500)
        Phone.shot("yedek_bulundu")
        Phone.js("window.__old = true; 1")
        Phone.clickButton("Geri Yükle")
        Phone.waitJs("!window.__old && (localStorage.getItem('customZikrs') || '').indexOf('Yedek Zikri') >= 0", 30_000)
    }

    @Test
    fun t6_takvim_ve_hatirlatma_ekranlari() {
        Phone.clickButton(WidgetStore.data(app)!!.calendar!!.hijriText(Days.of(System.currentTimeMillis())))
        Phone.waitJs("location.hash === '#calendar-month'")
        SystemClock.sleep(600)
        Phone.shot("uygulama_takvim")
        Phone.ui.pressBack()
        Phone.waitJs("location.hash !== '#calendar-month' && document.body.innerText.indexOf('Kerahat') >= 0")
        Phone.tab("settings")
        Phone.js(
            "(function(){var s=document.getElementById('reminder-suhoor');var set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;" +
                "set.call(s,'45');s.dispatchEvent(new Event('change',{bubbles:true}));s.scrollIntoView({block:'center'});return 1})()"
        )
        Phone.waitJs("JSON.parse(localStorage.getItem('appSettings')).reminders.suhoor === 45")
        waitUntil("Sahur ayarının telefona yazılması") {
            app.getSharedPreferences("prayer_reminders", Context.MODE_PRIVATE).getString("config", "").orEmpty().contains("\"suhoor\":45")
        }
        SystemClock.sleep(600)
        Phone.shot("uygulama_hatirlatma")
        Phone.clickButton("Sıfırla (Tüm")
        Phone.waitJs("!!document.querySelector('[aria-modal=\"true\"]')")
        Phone.ui.pressBack()
        Phone.waitJs("!document.querySelector('[aria-modal=\"true\"]') && location.hash !== '#times'")
        Phone.ui.pressBack()
        Phone.waitJs("location.hash === '#times'")
        Phone.ui.pressBack()
        waitUntil("Vakitler'de geri tuşuyla çıkılması") { !MainActivity.isVisible }
    }
}
