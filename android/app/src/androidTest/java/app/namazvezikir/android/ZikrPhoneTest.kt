package app.namazvezikir.android

import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.graphics.Point
import android.hardware.display.DisplayManager
import android.media.AudioManager
import android.os.Build
import android.os.SystemClock
import android.view.Display
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.Until
import app.namazvezikir.android.Phone.app
import app.namazvezikir.android.Phone.count
import app.namazvezikir.android.Phone.index
import app.namazvezikir.android.Phone.note
import app.namazvezikir.android.Phone.shot
import app.namazvezikir.android.Phone.step
import app.namazvezikir.android.Phone.ui
import app.namazvezikir.android.Phone.waitUntil
import app.namazvezikir.android.widget.WidgetStore
import java.util.regex.Pattern
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.FixMethodOrder
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.MethodSorters

/** Zikir özelliklerinin gerçek Android üzerinde denenmesi. Çalıştırma: npm run android:test */
@RunWith(AndroidJUnit4::class)
@FixMethodOrder(MethodSorters.NAME_ASCENDING)
class ZikrPhoneTest {
    private val live = Build.VERSION.SDK_INT >= 36

    @get:Rule
    val evidence = Evidence()

    @Before
    fun prepare() {
        Phone.grantPermissions()
        Phone.wake()
        Phone.stopNative()
    }

    @After
    fun finish() {
        Phone.wake()
        Phone.stopNative()
    }

    @Test
    fun a1_ekranlar_acilir() {
        Phone.resetApp()
        for (tab in listOf("times", "tasbeeh", "quran", "settings")) {
            Phone.tab(tab)
            shot("ekran_$tab")
        }
        Phone.waitJs("document.body.innerText.indexOf('Yüzen sayaç') >= 0 && document.body.innerText.indexOf('Telefon durumu') >= 0")
        Phone.js("[].slice.call(document.querySelectorAll('h3')).filter(function(h){return h.innerText.indexOf('Yüzen sayaç')>=0})[0].scrollIntoView(); 1")
        shot("ekran_settings_yuzen")
        val overflow = Phone.js("document.documentElement.scrollWidth - document.documentElement.clientWidth").toInt()
        assertTrue("Ayarlar ekranı yana $overflow px taşıyor", overflow <= 0)
    }

    @Test
    fun a2_kaldigi_yer_acilista_sifirlanmaz() {
        val today = ZikrSessionStore.todayKey()
        Phone.resetApp("lastZikrMode" to "\"morning\"", "tasbeeh_progress_morning" to "{\"date\":\"$today\",\"idx\":2,\"cnt\":5}")
        SystemClock.sleep(1500)
        assertEquals("{\"date\":\"$today\",\"idx\":2,\"cnt\":5}", Phone.stored("tasbeeh_progress_morning"))
    }

    @Test
    fun b1_kilit_ekrani_bildirimi_ve_dugmeleri() {
        Phone.resetApp("lastZikrMode" to "\"morning\"")
        Phone.tab("tasbeeh")
        Phone.clickButton("Kilit Ekranı")
        waitUntil("Bildirimin çıkması") { Phone.title().contains("Fatiha") }
        val n = Phone.notification()!!
        assertEquals("Bildirim kilit ekranında görünür olmalı", Notification.VISIBILITY_PUBLIC, n.visibility)
        if (live) {
            assertEquals("android.app.Notification\$ProgressStyle", n.extras.getString(Notification.EXTRA_TEMPLATE))
            val promotable = Notification::class.java.getMethod("hasPromotableCharacteristics").invoke(n) as Boolean
            note("canli_bildirim_kosullari_tamam", promotable)
            note("canli_bildirim_izni", ZikrNotifications.canPostLiveUpdates(app))
            note("canli_bildirim_one_cikarildi", ZikrNotifications.isPromoted(app))
            assertTrue("Android bu bildirimi canlı bildirim saymıyor", promotable)
        }
        repeat(3) {
            Phone.pressAction("+1")
            SystemClock.sleep(200)
        }
        waitUntil("Bildirimden 3 basış") { count == 3 }
        waitUntil("Uygulamanın 3'ü görmesi") { Phone.stored("tasbeeh_progress_morning").contains("\"cnt\":3") }
        Phone.tapRing()
        waitUntil("Uygulamadaki dokunuşun bildirime geçmesi") { count == 4 && shownCount() == "4 / 19" }
        ui.openNotification()
        shot("bildirim_paneli")
        ui.pressBack()
    }

    private fun shownCount(): String =
        if (live) Phone.title().substringAfter("·  ", "") else Phone.text().substringBefore(" •")

    @Test
    fun b2_zikir_bitince_bildirim_sonrakine_gecer() {
        Phone.resetApp("lastZikrMode" to "\"morning\"")
        Phone.clickButton("Kilit Ekranı")
        waitUntil("Bildirim") { Phone.title().contains("Fatiha") }
        Phone.home()
        repeat(19) {
            Phone.pressAction("+1")
            SystemClock.sleep(120)
        }
        waitUntil("İkinci zikre geçiş", detail = { "adım $index sayı $count" }) { index == 1 && count == 0 }
        waitUntil("Bildirimin yeni zikri göstermesi", detail = { Phone.title() }) { Phone.title().contains("Estağfirullah") }
        val n = Phone.notification()!!
        assertTrue("Süreli zikirde geri sayım yok", !live || n.extras.getBoolean(Notification.EXTRA_CHRONOMETER_COUNT_DOWN))
        Phone.pressAction("Sonraki")
        waitUntil("Bildirimdeki Sonraki düğmesi") { index == 2 && Phone.title().contains("Adem") }
        Phone.openApp()
        waitUntil("Uygulamanın aynı adımda olması") { Phone.stored("tasbeeh_progress_morning").contains("\"idx\":2") }
    }

    @Test
    fun b3_kilit_ekraninda_gorunur() {
        Phone.openApp()
        Phone.startNative(true, false, step(StepKind.STANDARD, "Salavat", 10), step(StepKind.STANDARD, "Fatiha", 7))
        repeat(6) { ZikrSessionController.increment(app, ZikrEngine.Source.TOUCH) }
        Phone.home()
        Phone.lockScreen()
        shot("kilit_ekrani")
        val locked = app.getSystemService(android.app.KeyguardManager::class.java).isKeyguardLocked
        assertTrue("Telefon kilitlenmedi, test geçersiz", locked)
        val seen = ui.wait(Until.hasObject(By.textContains("Salavat")), 4000)
        if (!seen) ui.dumpWindowHierarchy(java.io.File(Phone.out, "kilit_ekrani.xml"))
        assertTrue("Kilit ekranında zikir görünmüyor", seen)
    }

    @Test
    fun b4_her_zaman_acik_ekran() {
        Phone.shell("settings put secure doze_always_on 1")
        Phone.shell("settings put secure doze_enabled 1")
        Phone.openApp()
        Phone.startNative(true, false, step(StepKind.STANDARD, "Salavat", 10)) {
            putString(ZikrSettings.KEY_SCREEN_MODE, ZikrSettings.SCREEN_AOD)
        }
        Phone.home()
        Phone.screenOff()
        SystemClock.sleep(4000)
        val display = app.getSystemService(DisplayManager::class.java).getDisplay(Display.DEFAULT_DISPLAY)
        note("ekran_kapaliyken_durum", when (display.state) {
            Display.STATE_OFF -> "tamamen kapalı (bu sanal telefonda her zaman açık ekran yok)"
            Display.STATE_DOZE, Display.STATE_DOZE_SUSPEND -> "her zaman açık ekran"
            else -> "durum ${display.state}"
        })
        note("canli_bildirim_one_cikarildi_aod", ZikrNotifications.isPromoted(app))
        shot("her_zaman_acik_ekran")
        assertTrue("Ekran kapanınca servis durdu", ZikrSessionService.isRunning)
    }

    @Test
    fun b5_sure_dolunca_haber_verir() {
        Phone.openApp()
        Phone.startNative(true, false, step(StepKind.TIMER, "İstiğfar", seconds = 5), step(StepKind.STANDARD, "Salavat", 10))
        Phone.home()
        Phone.screenOff()
        val start = SystemClock.elapsedRealtime()
        waitUntil("Süre doldu yazısı", 20_000, { Phone.text() }) { Phone.text().contains("Süre doldu") }
        note("sure_doldu_bildirimi_sn", (SystemClock.elapsedRealtime() - start) / 1000)
        Phone.pressAction("+1")
        waitUntil("Sonraki zikre geçiş") { index == 1 }
    }

    /** Uygulama ekranı sayıyı yazarken basılan düğme kaybolmaz. */
    @Test
    fun b6_ekran_yazarken_basis_kaybolmaz() {
        Phone.startNative(true, false, step(StepKind.STANDARD, "Salavat", 5000))
        val app = Phone.app
        val stop = java.util.concurrent.atomic.AtomicBoolean(false)
        val writes = java.util.concurrent.atomic.AtomicInteger()
        val screen = kotlin.concurrent.thread {
            while (!stop.get()) {
                val seen = ZikrSessionController.current(app) ?: continue
                ZikrSessionController.syncFromApp(app, seen.rev) { seen }
                writes.incrementAndGet()
            }
        }
        repeat(400) { ZikrSessionController.increment(app, ZikrEngine.Source.TOUCH) }
        stop.set(true)
        screen.join()
        assertEquals("Kaybolan basış var", 400, count)
        // Ekran burada ara vermeden yazar; biriken haberler bitmeden servis durdurulamaz.
        val end = SystemClock.elapsedRealtime()
        Phone.onMain {}
        note("yazarken_basis", "${writes.get()} ekran yazısı, birikenler ${SystemClock.elapsedRealtime() - end} ms sonra bitti")
    }

    @Test
    fun c1_ses_tusu_uygulama_arkadayken() {
        Phone.openApp()
        Phone.startNative(false, true, step(StepKind.STANDARD, "Salavat", 100))
        Phone.home()
        SystemClock.sleep(1000)
        Phone.volumeKey(5)
        SystemClock.sleep(500)
        note("ses_tusu_ekran_acik", "$count / 5")
        Phone.out.resolve("ses_oturumu_ekran_acik.txt").writeText(Phone.shell("dumpsys media_session"))
        assertEquals("Ekran açık, uygulama arkada", 5, count)
    }

    @Test
    fun c2_ses_tusu_ekran_kapaliyken() {
        Phone.openApp()
        Phone.startNative(true, false, step(StepKind.STANDARD, "Salavat", 100))
        Phone.home()
        Phone.screenOff()
        Phone.volumeKey(5)
        SystemClock.sleep(500)
        note("ses_tusu_ekran_kapali", "$count / 5")
        Phone.out.resolve("ses_oturumu_ekran_kapali.txt").writeText(Phone.shell("dumpsys media_session"))
        assertEquals("Ekran kapalı", 5, count)
    }

    @Test
    fun c3_ses_tusu_uygulama_icinde() {
        Phone.resetApp("lastZikrMode" to "\"morning\"")
        Phone.tab("tasbeeh")
        Phone.volumeKey(4)
        waitUntil("Uygulama içinde 4 basış", detail = { Phone.stored("tasbeeh_progress_morning") }) {
            Phone.stored("tasbeeh_progress_morning").contains("\"cnt\":4")
        }
    }

    /** Tuşu bize iletmeyen telefonlar için olan ikinci yol, birincisi kapalıyken tek başına. */
    @Test
    fun c4_ses_tusu_ikinci_yol() {
        val audio = app.getSystemService(AudioManager::class.java)
        val volume = { audio.getStreamVolume(AudioManager.STREAM_MUSIC) }
        Phone.openApp()
        Phone.startNative(true, false, step(StepKind.STANDARD, "Salavat", 100))
        Phone.home()
        // Birinci yol açık kalırsa tuşları o alır. Uygulama kendi ayarını geri yazabildiği için kapanana dek denenir.
        waitUntil("Birinci yolun kapanması", 15_000) {
            ZikrSettings.prefs(app).edit().putBoolean(ZikrSettings.KEY_LOCK_VOLUME, false).commit()
            Phone.onMain { ZikrSessionService.sync(app) }
            SystemClock.sleep(700)
            !Phone.shell("dumpsys media_session").substringAfter("Sessions Stack").substringBefore("Audio playback").contains("NamazZikrVolumeKeys")
        }
        val before = volume()
        var presses = 0
        val keys = VolumeKeyCapture(app, direct = false) { presses++ }
        Phone.onMain { keys.start() }
        SystemClock.sleep(1000)
        Phone.volumeKey(5)
        SystemClock.sleep(800)
        val screenOn = presses
        Phone.screenOff()
        Phone.volumeKey(5)
        SystemClock.sleep(800)
        val screenOff = presses - screenOn
        Phone.onMain { keys.stop() }
        SystemClock.sleep(500)
        note("ses_tusu_ikinci_yol", "ekran açık $screenOn / 5, kapalı $screenOff / 5, ses $before -> ${volume()}")
        assertEquals("İkinci yol, ekran açık", 5, screenOn)
        assertEquals("İkinci yol, ekran kapalı", 5, screenOff)
        assertEquals("Ses seviyesi eski hâline dönmedi", before, volume())
    }

    @Test
    fun d1_yuzen_sayac_uc_bicim() {
        Phone.openApp()
        for (shape in listOf(ZikrSettings.SHAPE_RING, ZikrSettings.SHAPE_PILL, ZikrSettings.SHAPE_PLAIN)) {
            Phone.stopNative()
            Phone.startNative(false, true, step(StepKind.STANDARD, "Salavat-ı Şerife", 3), step(StepKind.STANDARD, "Fatiha", 7)) {
                putString(ZikrSettings.KEY_SHAPE, shape)
                putFloat(ZikrSettings.KEY_BG_OPACITY, 0.6f)
            }
            Phone.home()
            val counter = if (shape == ZikrSettings.SHAPE_PILL) {
                ui.wait(Until.findObject(By.text("0")), 6000) ?: throw AssertionError("Hap biçimi görünmüyor")
            } else {
                Phone.find(descriptionStarts = "Bir artır")
            }
            counter.click()
            waitUntil("$shape: dokunuş") { count == 1 }
            shot("yuzen_$shape")
            if (shape == ZikrSettings.SHAPE_RING) {
                // Düğmeler panelin kenarından kırpılmamalı.
                val least = 40 * app.resources.displayMetrics.density
                for (label in listOf("volumeKeys", "nextZikr", "close")) {
                    val box = Phone.find(descriptionStarts = Txt.get("tr", label)).visibleBounds
                    assertTrue("$label düğmesi kırpılmış: $box", box.width() >= least && box.height() >= least)
                }
            }
            if (shape != ZikrSettings.SHAPE_PLAIN) {
                Phone.find(descriptionStarts = "Sonraki zikir").click()
                waitUntil("$shape: sonraki zikir") { index == 1 }
            }
        }
    }

    @Test
    fun d2_yuzen_sayac_suruklenir_ve_kapanir() {
        Phone.openApp()
        Phone.startNative(false, true, step(StepKind.STANDARD, "Salavat", 100))
        Phone.home()
        val ring = Phone.find(descriptionStarts = "Bir artır")
        val before = ring.visibleCenter
        ring.drag(Point(ui.displayWidth - 40, ui.displayHeight - 200))
        SystemClock.sleep(600)
        val after = Phone.find(descriptionStarts = "Bir artır").visibleCenter
        assertTrue("Sürüklenmedi: $before -> $after", after.x > before.x + 50 && after.y > before.y + 100)
        assertEquals("Sürüklemek sayıyı değiştirmemeli", 0, count)
        shot("yuzen_kosede")
        Phone.find(descriptionStarts = "Kapat").click()
        waitUntil("Kapat düğmesi") { !ZikrSessionService.isRunning }
        waitUntil("Bildirimin kalkması") { Phone.notification() == null }
    }

    @Test
    fun e1_siyah_ekran() {
        Phone.openApp()
        Phone.startNative(true, false, step(StepKind.STANDARD, "Salavat", 100)) {
            putString(ZikrSettings.KEY_SCREEN_MODE, ZikrSettings.SCREEN_BLACK)
        }
        Phone.home()
        ui.sleep()
        val ring = Phone.find(12_000, "Bir artır, 0")
        ring.click()
        waitUntil("Siyah ekranda dokunuş") { count == 1 }
        Phone.volumeKey(3)
        waitUntil("Siyah ekranda ses tuşu", detail = { "$count" }) { count == 4 }
        shot("siyah_ekran")
        ui.wait(Until.findObject(By.text("Kapat")), 3000)?.click()
    }

    @Test
    fun e2_siyah_ekran_ne_zaman_gorunur() {
        val ring = { n: Int -> By.desc(Pattern.compile("Bir artır, $n.*", Pattern.DOTALL)) }
        fun staysOff(why: String) {
            SystemClock.sleep(9000)
            assertTrue("$why: ekran kendiliğinden yeniden açıldı", !ui.isScreenOn)
        }
        Phone.resetApp()
        Phone.startNative(true, false, step(StepKind.STANDARD, "Salavat", 100)) {
            putString(ZikrSettings.KEY_SCREEN_MODE, ZikrSettings.SCREEN_BLACK)
        }
        Phone.home()
        Phone.enableLock()
        ui.sleep()
        Phone.find(12_000, "Bir artır, 0")
        ui.wait(Until.findObject(By.text("Got it")), 2000)?.click()
        Phone.find(6000, "Bir artır, 0")
        ui.findObject(By.text("Kapat")).click()
        waitUntil("Kapat düğmesi") { !ZikrScreenActivity.isVisible }
        // Kapandıktan sonraki üç saniyede zaten açılmaz; asıl denenen sonrası.
        SystemClock.sleep(5000)
        ui.sleep()
        staysOff("Kapat'tan sonra")
        ui.wakeUp()
        SystemClock.sleep(2000)
        assertTrue("Kapat'tan sonra güç tuşu zikri yeniden getirdi", !ui.hasObject(ring(0)))
        // Yapay ses tuşu, uyuyan kilitsiz sanal telefonda pencere bulamayıp kaybolabilir (c2 onu ayrıca dener).
        Phone.screenOff()
        Phone.pressAction("+1")
        waitUntil("Ekran kapalıyken bildirimden sayma") { count == 1 }
        staysOff("Kapat'tan sonra uygulama dışında sayınca")

        // Tesbihat sayfasına girince yeniden görünür.
        Phone.openApp()
        Phone.tab("times")
        Phone.tab("tasbeeh")
        waitUntil("Uygulamadan giriş") { BlackScreen.mayOpen(app) }
        Phone.home()
        SystemClock.sleep(3500)
        val timeout = Phone.shell("settings get system screen_off_timeout")
        Phone.shell("settings put system screen_off_timeout 15000")
        try {
            ui.sleep()
            Phone.find(12_000, "Bir artır, 1")
            // İki dakika sayılmayınca telefon uyur; güç tuşuyla kaldığı yerden sürer.
            waitUntil("Sayılmayınca ekranın uyuması", BlackScreen.IDLE_MS + 60_000) { !ui.isScreenOn }
            staysOff("Uyuduktan sonra")
            ui.wakeUp()
            assertTrue("Güç tuşundan sonra zikir görünmedi", ui.wait(Until.hasObject(ring(1)), 6000))
            // Yarım saat geçmiş gibi: bu kez güç tuşu zikri getirmez.
            ui.sleep()
            SystemClock.sleep(1500)
            ZikrSettings.prefs(app).edit().putLong(ZikrSettings.KEY_BLACK_UNTIL, 1L).commit()
            ui.wakeUp()
            SystemClock.sleep(3000)
            assertTrue("Yarım saat sonra zikir hâlâ görünüyor", !ui.hasObject(ring(1)))
        } finally {
            Phone.shell("settings put system screen_off_timeout $timeout")
        }
    }

    @Test
    fun e3_siyah_ekranda_sureli_zikir() {
        Phone.resetApp()
        Phone.startNative(true, false, step(StepKind.TIMER, "İstiğfar", seconds = 175), step(StepKind.STANDARD, "Salavat", 10)) {
            putString(ZikrSettings.KEY_SCREEN_MODE, ZikrSettings.SCREEN_BLACK)
        }
        val start = SystemClock.elapsedRealtime()
        Phone.home()
        Phone.enableLock()
        val timeout = Phone.shell("settings get system screen_off_timeout")
        Phone.shell("settings put system screen_off_timeout 15000")
        try {
            ui.sleep()
            Phone.find(12_000, "Bir artır, 0")
            ui.wait(Until.findObject(By.text("Got it")), 2000)?.click()
            // Dokunulmasa da süre bitene kadar açık kalır; süresiz zikirde iki dakikadan sonra uyurdu.
            while (SystemClock.elapsedRealtime() - start < 165_000) {
                assertTrue("Süre bitmeden ekran kapandı", ui.isScreenOn && ZikrScreenActivity.isVisible)
                SystemClock.sleep(3000)
            }
            assertTrue("Süre bitince haber vermedi", ui.wait(Until.hasObject(By.textStartsWith("Süre doldu")), 25_000))
            Phone.find(descriptionStarts = "Bir artır").click()
            waitUntil("Sonraki zikre geçiş") { index == 1 }
            assertTrue("Sonraki zikir görünmedi", ui.wait(Until.hasObject(By.text("Salavat")), 5000))
            waitUntil("Sonraki zikirde sayılmayınca uyuması", BlackScreen.IDLE_MS + 60_000) { !ui.isScreenOn }
        } finally {
            Phone.shell("settings put system screen_off_timeout $timeout")
        }
    }

    /**
     * Ekran kapalıyken açılan siyah ekranı Android bir an durdurup hemen geri getirir ve telefon o an uyanık sayılır.
     * Bu duraklama "kullanıcı gitti" sanılmamalı; gerçekten gidince ise ekran kapanmalı.
     */
    @Test
    fun e4_siyah_ekran_acilirken_kapanmaz() {
        Phone.startNative(true, false, step(StepKind.STANDARD, "Salavat", 100)) {
            putString(ZikrSettings.KEY_SCREEN_MODE, ZikrSettings.SCREEN_BLACK)
        }
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val monitor = instrumentation.addMonitor(ZikrScreenActivity::class.java.name, null, false)
        try {
            app.startActivity(ZikrScreenActivity.intent(app, false))
            val screen = checkNotNull(monitor.waitForActivityWithTimeout(10_000)) { "Siyah ekran açılmadı" }
            waitUntil("Siyah ekranın görünmesi") { ZikrScreenActivity.isVisible }
            Phone.onMain { instrumentation.callActivityOnStop(screen) }
            SystemClock.sleep(50)
            Phone.onMain {
                instrumentation.callActivityOnRestart(screen)
                instrumentation.callActivityOnStart(screen)
            }
            SystemClock.sleep(3000)
            assertTrue("Kısa duraklamada siyah ekran kendini kapattı", !screen.isFinishing && ZikrScreenActivity.isVisible)
            Phone.home()
            waitUntil("Ana ekrana dönünce siyah ekranın kapanması") { screen.isFinishing }
        } finally {
            instrumentation.removeMonitor(monitor)
        }
    }

    /** Planın ölçütü: karışık yüz basıştan sonra uygulama, yüzen sayaç ve bildirim aynı sayıda. */
    @Test
    fun f1_yuz_karisik_basis() {
        Phone.resetApp(
            "lastZikrMode" to "\"personal\"",
            "customZikrs" to "[{\"id\":\"z1\",\"title\":\"Salavat\",\"type\":\"standard\",\"target\":500,\"duration\":0,\"minTarget\":0,\"text\":\"\"}]"
        )
        Phone.tab("tasbeeh")
        Phone.clickButton("Yüzen Zikir")
        waitUntil("Yüzen sayacın başlaması") { ZikrSessionService.isRunning }
        Phone.js("[].slice.call(document.querySelectorAll('*')).filter(function(e){return e.children.length===0 && e.textContent==='Salavat'})[0].click(); 1")
        SystemClock.sleep(800)
        Phone.home()
        var expected = 0
        repeat(25) {
            Phone.pressAction("+1")
            expected++
            waitUntil("Bildirim basışı $expected", detail = { "$count" }) { count == expected }
            Phone.find(descriptionStarts = "Bir artır").click()
            expected++
            waitUntil("Yüzen sayaç basışı $expected", detail = { "$count" }) { count == expected }
            Phone.volumeKey(1, 0)
            expected++
            waitUntil("Ses tuşu basışı $expected", detail = { "$count" }) { count == expected }
            waitUntil("Uygulamanın yetişmesi") { Phone.stored("tasbeeh_progress_personal_id_z1").contains("\"cnt\":$expected") }
            Phone.tapRing()
            expected++
            waitUntil("Uygulama basışı $expected", detail = { "$count" }) { count == expected }
        }
        assertEquals(100, count)
        waitUntil("Uygulama kaydı") { Phone.stored("tasbeeh_progress_personal_id_z1").contains("\"cnt\":100") }
        waitUntil("Bildirim", detail = { shownCount() }) { shownCount() == "100 / 500" }
        Phone.find(descriptionStarts = "Bir artır, Salavat, 100")
    }

    @Test
    fun f2_uygulama_kapaliyken_cekilen_kaydolur() {
        Phone.resetApp("lastZikrMode" to "\"morning\"")
        Phone.clickButton("Kilit Ekranı")
        waitUntil("Bildirim") { Phone.title().contains("Fatiha") }
        ui.pressRecentApps()
        SystemClock.sleep(1500)
        ui.pressHome()
        repeat(7) { ZikrSessionController.increment(app, ZikrEngine.Source.TOUCH) }
        Phone.openApp()
        waitUntil("Kaydın uygulamaya geçmesi") { Phone.stored("tasbeeh_progress_morning").contains("\"cnt\":7") }
    }

    @Test
    fun g1_baglantidan_kuran_sayfasi_acilir() {
        Phone.resetApp()
        Phone.home()
        Phone.openApp {
            addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP)
            putExtra(MainActivity.EXTRA_TAB, "quran")
            putExtra(MainActivity.EXTRA_PAGE, 50)
        }
        Phone.waitJs("location.hash === '#quran'")
        waitUntil("50. sayfa", detail = { Phone.stored("last_quran_page") }) { Phone.stored("last_quran_page") == "50" }
        shot("kuran_sayfasi")
    }

    @Test
    fun h1_vakit_hatirlatmasi() {
        Phone.resetApp()
        Phone.tab("settings")
        Phone.js(
            "(function(){var s=document.getElementById('reminder-maghrib'); s.value='15';" +
                "s.dispatchEvent(new Event('change',{bubbles:true})); s.scrollIntoView({block:'center'}); return true})()"
        )
        val saved = app.getSharedPreferences("prayer_reminders", Context.MODE_PRIVATE)
        waitUntil("Ayarın telefona yazılması") { saved.getString("config", "").orEmpty().contains("\"maghrib\":15") }
        waitUntil("Alarmın kurulması") { Phone.shell("dumpsys alarm").contains(PrayerReminderReceiver.ACTION_REMIND) }
        SystemClock.sleep(600)
        shot("hatirlatma_ayari")

        // Uygulama arkada, ekran kapalı: iki dakika sonraki "akşam"ın bir dakika öncesi.
        val data = app.getSharedPreferences("zikr_widget_data", Context.MODE_PRIVATE)
        val real = data.getString("data", "").orEmpty()
        val manager = app.getSystemService(NotificationManager::class.java)
        fun reminder() = manager.activeNotifications.map { it.notification }.firstOrNull { it.category == Notification.CATEGORY_REMINDER }
        try {
            Phone.home()
            val maghrib = System.currentTimeMillis() / 60_000L + 2
            val days = (-1L..1L).joinToString(",") { d ->
                listOf(-600L, -500L, -300L, -120L, 0L, 90L).joinToString(",", "[", "]") { "${maghrib + d * 1440 + it}" }
            }
            data.edit().putString("data", JSONObject(real).put("days", JSONArray("[$days]")).toString()).commit()
            Phone.onMain { PrayerReminders.save(app, JSONObject("{\"minutes\":{\"maghrib\":1},\"vibrate\":true,\"sound\":\"ney\"}")) }
            Phone.screenOff()
            waitUntil("Hatırlatmanın çalması", 80_000) { reminder() != null }
            val late = System.currentTimeMillis() - (maghrib - 1) * 60_000L
            val shown = reminder()!!
            note("hatirlatma_gecikmesi_ms", late)
            assertEquals("Akşama 1 dakika kaldı", shown.extras.getCharSequence(Notification.EXTRA_TITLE).toString())
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val channel = manager.getNotificationChannel(shown.channelId)
                assertTrue("Titreşim kapalı", channel.shouldVibrate())
                val length = app.contentResolver.openAssetFileDescriptor(channel.sound, "r")!!.use { it.length }
                assertTrue("Ses dosyası açılamadı: ${channel.sound}", length > 10_000)
            }
            Phone.wake()
            ui.openNotification()
            SystemClock.sleep(1500)
            shot("hatirlatma_bildirimi")
            ui.pressHome()
        } finally {
            data.edit().putString("data", real).commit()
            PrayerReminders.save(app, JSONObject())
            manager.cancelAll()
        }
    }

    @Test
    fun i1_konum_bulunur_ve_kapaliyken_soyler() {
        fun notice() = Phone.js("(document.querySelector('[role=status]') || {}).innerText || ''")
        fun locate() {
            Phone.js("document.querySelector('button[aria-label=\"Bul\"]').click(); 1")
            waitUntil("Konum sonucu", 40_000) { notice().isNotEmpty() }
        }
        try {
            Phone.shell("cmd location set-location-enabled false")
            Phone.resetApp()
            Phone.tab("settings")
            locate()
            assertTrue("Konum kapalıyken: ${notice()}", notice().startsWith("Konum kapalı"))
            shot("konum_kapali")
            Phone.shell("cmd location set-location-enabled true")
            val start = SystemClock.elapsedRealtime()
            locate()
            note("konum_bulma_ms", SystemClock.elapsedRealtime() - start)
            shot("konum_acik")
            assertTrue("Konum açıkken: ${notice()}", notice().startsWith("Konum: "))
            assertFalse("Yer kaydedilmedi", Phone.stored("coords").contains("41.0082"))
        } finally {
            Phone.shell("cmd location set-location-enabled true")
        }
    }

    /** Yolculuk: yeri telefon bulduysa açılışta yenilenir ve widget ile saatin okuduğu veriye geçer. */
    @Test
    fun i5_yer_degisince_acilista_yenilenir() {
        val berlin = "{\"lat\":52.52,\"lng\":13.4"
        Phone.resetApp("coords" to "$berlin}", "locName" to "\"Berlin\"")
        SystemClock.sleep(8_000)
        assertTrue("Elle seçilen şehir değişti: ${Phone.stored("coords")}", Phone.stored("coords").contains("52.52"))
        Phone.resetApp("coords" to "$berlin,\"auto\":true}", "locName" to "\"Berlin\"")
        waitUntil("Yeni yer", 40_000) { !Phone.stored("coords").contains("52.52") }
        waitUntil("Saate giden yer", 10_000) { JSONObject(WidgetStore.raw(app) ?: "{}").optDouble("lat", 52.52) != 52.52 }
        note("yolculuk_yeri", Phone.stored("coords"))
    }

    @Test
    fun i2_geri_tusu_kisisel_zikirden_listeye_doner() {
        val zikr = "{\"id\":\"z1\",\"title\":\"Benim Zikrim\",\"type\":\"standard\",\"target\":33,\"duration\":0,\"minTarget\":0,\"text\":\"\"}"
        Phone.resetApp("customZikrs" to "[$zikr]", "lastZikrMode" to "\"personal\"")
        Phone.tab("tasbeeh")
        Phone.js("[].slice.call(document.querySelectorAll('[role=button]')).filter(function(x){return x.innerText.indexOf('Benim Zikrim')>=0})[0].click(); 1")
        val open = "[].slice.call(document.querySelectorAll('button')).some(function(x){return x.innerText.trim()==='Geri'})"
        Phone.waitJs(open)
        shot("kisisel_acik")
        ui.pressBack()
        Phone.waitJs("!($open) && document.body.innerText.indexOf('Benim Zikrim') >= 0")
        shot("kisisel_liste")
        ui.pressBack()
        Phone.waitJs("location.hash === '#times'")
    }

    @Test
    fun i3_kuran_sayfasi_kaydirilir() {
        Phone.resetApp("last_quran_page" to "50")
        Phone.tab("quran")
        val (w, h) = ui.displayWidth to ui.displayHeight
        waitUntil("50. sayfa", 30_000) { Phone.js("document.querySelectorAll('[data-testid=quran-page] p').length") != "0" }
        shot("kuran_once")
        // Sayfanın her karedeki ve hareket bittiği andaki yeri (ekran genişliğinin yüzdesi).
        Phone.js(
            "window.__yer=[]; var ekle=function(){var c=document.querySelector('[data-testid=quran-current]'); if(c) window.__yer.push(Math.round(100*c.getBoundingClientRect().left/innerWidth))};" +
                "document.addEventListener('transitionend', ekle, true); (function f(){ekle(); if(window.__yer.length<400) requestAnimationFrame(f)})(); 1"
        )
        ui.swipe(w * 3 / 4, h / 2, w / 4, h / 2, 12)
        waitUntil("51. sayfa", detail = { Phone.stored("last_quran_page") }) { Phone.stored("last_quran_page") == "51" }
        val path = Phone.js("window.__yer.filter(function(x,i,a){return x!==a[i-1]}).join(' ')")
        note("kuran_kaydirma_yolu", path)
        val out = path.split(" ").map { it.toInt() }
        assertTrue("Sayfa yana tamamen çıkmadı: $path", out.min() <= -85)
        assertTrue("Sayfa çevrilirken geri döndü: $path", out.take(out.indexOf(out.min()) + 1).zipWithNext().all { (a, b) -> b <= a })
        SystemClock.sleep(800)
        ui.swipe(w / 4, h / 2, w * 3 / 4, h / 2, 12)
        waitUntil("Yeniden 50. sayfa", detail = { Phone.stored("last_quran_page") }) { Phone.stored("last_quran_page") == "50" }
        SystemClock.sleep(800)
        ui.swipe(w / 2, h * 2 / 3, w / 2, h / 3, 12)
        SystemClock.sleep(1000)
        assertEquals("Aşağı kaydırma sayfayı değiştirdi", "50", Phone.stored("last_quran_page"))
    }

    @Test
    fun i4_kible_yonu_ve_kamera() {
        // Güneşin tepeye yakın olduğu bir boylam seçilir; test günün her saatinde kamerayı dener.
        val hour = (System.currentTimeMillis() / 3_600_000.0) % 24
        val lng = ((12 - hour) * 15).let { if (it < -180) it + 360 else it }
        Phone.resetApp("coords" to "{\"lat\":30,\"lng\":$lng}", "appSettings" to "{\"autoZikrMode\":false,\"qibla\":{\"auto\":false,\"last\":\"compass\"}}")
        Phone.clickButton("Kıble")
        val title = "document.querySelector('[data-testid=qibla-title]').innerText"
        Phone.waitJs("/dön|Kıble burada/.test($title)")
        note("kible_pusula", Phone.js("document.querySelector('section[aria-label=\"Kıble\"]').innerText"))
        shot("kible_pusula")
        note("kible_egim", Phone.js("(function(){var g=document.querySelector('[data-flat]'); return g.getAttribute('aria-label')+' '+g.getAttribute('data-flat')})()"))
        Phone.clickLabel("İpuçları")
        Phone.waitJs("document.querySelector('[role=dialog] li')")
        shot("kible_ipuclari")
        Phone.clickButton("Kapat")
        Phone.waitJs("!document.querySelector('[role=dialog]')")
        // Jiroskopun yönü oturunca düğme açılır.
        Phone.waitJs("[].some.call(document.querySelectorAll('button'), function(b){return b.innerText === 'Bir tur dönerek ayarla' && !b.disabled})")
        // Dönerek ayar açılır, sensörler sürerken yarıda bırakılır; pusula kaldığı yerden devam eder.
        Phone.clickButton("Bir tur dönerek ayarla")
        Phone.waitJs("$title === 'Yerinde bir tur dön' && document.querySelector('svg[aria-label^=\"%\"]')")
        SystemClock.sleep(1500)
        shot("kible_tur")
        Phone.clickButton("Vazgeç")
        Phone.waitJs("/dön|Kıble burada/.test($title) && $title !== 'Yerinde bir tur dön'")
        Phone.clickButton("Gölge")
        Phone.waitJs("document.querySelector('[data-angle]')")
        shot("kible_golge")
        Phone.clickButton("Güneş")
        Phone.clickButton("Kamerayı aç")
        Phone.waitJs("document.querySelector('video') && document.querySelector('video').videoWidth > 0", 20_000)
        // Karenin çekildiği an tarayıcıdan geliyorsa güneş ölçümü duruşla eşlenir.
        Phone.js("(function(){document.querySelector('video').requestVideoFrameCallback(function(n,f){window.kareAni=typeof f.captureTime+' '+Math.round(performance.now()-f.captureTime)+' ms'})})()")
        SystemClock.sleep(800)
        note("kible_kare_ani", Phone.js("window.kareAni || 'yok'"))
        note("kible_kamera", Phone.js("(function(){var v=document.querySelector('video'); return v.videoWidth+'x'+v.videoHeight+' '+JSON.stringify(v.srcObject.getVideoTracks()[0].getCapabilities().exposureCompensation||null)})()"))
        shot("kible_kamera")
        // Haritada görülen bir yere dokunulur, telefon oraya doğrultulmuş sayılır, sonrası jiroskopla izlenir.
        Phone.clickButton("Harita")
        Phone.waitJs("$title === 'Neredesin?'")
        SystemClock.sleep(3000)
        shot("kible_harita")
        Phone.clickButton("Buradayım")
        Phone.waitJs("$title === 'Gördüğün bir yere dokun'")
        val (x, y) = Phone.js("(function(){var r=document.querySelector('[data-testid=qibla-map]').getBoundingClientRect(); return Math.round((r.left+r.width*.3)*devicePixelRatio)+' '+Math.round((r.top+r.height*.4)*devicePixelRatio)})()")
            .split(" ").map { it.toInt() }
        val page = ui.findObject(By.clazz("android.webkit.WebView")).visibleBounds
        ui.click(page.left + x, page.top + y)
        Phone.waitJs("document.querySelector('[data-testid=qibla-mark]')")
        Phone.clickButton("Burayı görüyorum")
        Phone.waitJs("[].some.call(document.querySelectorAll('button'), function(b){return b.innerText === 'Oraya bakıyorum' && !b.disabled})")
        shot("kible_harita_dogrult")
        Phone.clickButton("Kamerayla nişan al")
        Phone.waitJs("document.querySelector('[data-testid=qibla-aim] video') && document.querySelector('[data-testid=qibla-aim] video').videoWidth > 0", 20_000)
        shot("kible_harita_kamera")
        Phone.clickButton("Haritaya dön")
        Phone.waitJs("document.querySelector('[data-testid=qibla-mark]')")
        Phone.clickButton("Oraya bakıyorum")
        Phone.waitJs("/dön|Kıble burada/.test($title)")
        // Telefon kıpırdamıyor: bulunan yön de kaymamalı.
        Phone.js("window.__yon=[]; window.__say=setInterval(function(){window.__yon.push($title)}, 250); 1")
        SystemClock.sleep(5000)
        val still = Phone.js("clearInterval(window.__say); window.__yon.join(' | ')")
        note("kible_harita_yon", still)
        val turns = Regex("(\\d+)° sağa").findAll(still).map { it.groupValues[1].toInt() }.toList()
        assertTrue("Telefon dururken yön kaydı: $still", turns.isEmpty() || turns.max() - turns.min() <= 5)
        note("kible_harita", Phone.js("document.querySelector('section[aria-label=\"Kıble\"]').innerText"))
        shot("kible_harita_yon")
        ui.pressBack()
        Phone.clickButton("Kıble")
        Phone.waitJs("$title === 'Yine burada mısın?'")
        ui.pressBack()
        Phone.waitJs("location.hash !== '#qibla' && document.querySelector('[data-prayer-row]')")
    }
}
