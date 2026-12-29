package app.namazvezikir.android

import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.SystemClock
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry
import androidx.test.runner.lifecycle.Stage
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.UiObject2
import androidx.test.uiautomator.Until
import com.getcapacitor.BridgeActivity
import org.json.JSONArray
import org.json.JSONTokener
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.regex.Pattern

/** Testlerin telefonu kullanma yolları: ekran, tuşlar, bildirim ve uygulamanın web ekranı. */
object Phone {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    val app: Context = instrumentation.targetContext
    val pkg: String = app.packageName
    val ui: UiDevice = UiDevice.getInstance(instrumentation)

    /** scripts/android-test.mjs bu klasörü bilgisayara çeker. */
    val out = File(app.filesDir, "test-out").apply { mkdirs() }

    fun shell(command: String): String = ui.executeShellCommand(command).trim()

    fun onMain(work: () -> Unit) = instrumentation.runOnMainSync(work)

    /** Testin geçip kalmasından ayrı, rapora yazılan ölçüm. */
    @Synchronized
    fun note(name: String, value: Any?) {
        File(out, "olcumler.tsv").appendText("$name\t${value.toString().replace(Regex("[\\t\\r\\n]+"), " ")}\n")
    }

    fun shot(name: String) {
        SystemClock.sleep(700)
        val ok = ui.takeScreenshot(File(out, "$name.png"), 0.5f, 90)
        if (!ok) note("ekran_goruntusu_alinamadi", name)
    }

    fun waitUntil(what: String, timeoutMs: Long = 10_000, detail: () -> String = { "" }, condition: () -> Boolean) {
        val end = SystemClock.elapsedRealtime() + timeoutMs
        while (SystemClock.elapsedRealtime() < end) {
            if (condition()) return
            SystemClock.sleep(80)
        }
        if (condition()) return
        throw AssertionError("$what ($timeoutMs ms beklendi) ${detail()}")
    }

    // ---- İzinler ------------------------------------------------------------

    fun grantPermissions() {
        if (Build.VERSION.SDK_INT >= 33) shell("pm grant $pkg android.permission.POST_NOTIFICATIONS")
        // Konum penceresi açılıp ekranların önünü kapatmasın.
        shell("pm grant $pkg android.permission.ACCESS_COARSE_LOCATION")
        shell("pm grant $pkg android.permission.ACCESS_FINE_LOCATION")
        shell("pm grant $pkg android.permission.CAMERA")
        shell("appops set $pkg SYSTEM_ALERT_WINDOW allow")
        shell("appwidget grantbind --package $pkg --user 0")
        waitUntil("Üstte gösterme izni") { ZikrNativePlugin.canDrawOverlays(app) }
    }

    // ---- Ekran --------------------------------------------------------------

    fun wake() {
        if (!ui.isScreenOn) ui.wakeUp()
        shell("wm dismiss-keyguard")
        SystemClock.sleep(400)
    }

    fun home() {
        wake()
        ui.pressHome()
        // Öndeki uygulama ağırsa ana ekran geç gelir ve sonraki adımın açtığı ekranın üstüne çıkabilir.
        val end = SystemClock.uptimeMillis() + 8_000
        while ("launcher" !in ui.currentPackageName.orEmpty() && SystemClock.uptimeMillis() < end) SystemClock.sleep(200)
        ui.waitForIdle(2000)
    }

    /**
     * Sanal telefonlar kilit ekranı kapalı gelir. Öyleyken uyuyan telefonda tuşu alacak pencere kalmaz
     * ve yapay ses tuşu kaybolur; gerçek tuş bu yoldan geçmez.
     */
    fun enableLock() {
        shell("locksettings set-disabled false")
    }

    fun screenOff() {
        enableLock()
        if (ui.isScreenOn) ui.sleep()
        waitUntil("Ekranın kapanması") { !ui.isScreenOn }
        SystemClock.sleep(1200)
    }

    /** Güç tuşuna basıp ekranı kilitler, sonra yeniden açar; kilit ekranı karşıda kalır. */
    fun lockScreen() {
        enableLock()
        shell("input keyevent KEYCODE_POWER")
        waitUntil("Ekranın kapanması") { !ui.isScreenOn }
        SystemClock.sleep(1500)
        ui.wakeUp()
        SystemClock.sleep(1500)
    }

    /** Gerçek tuşla aynı yoldan gider: sistemin tuş dağıtıcısına basış ve bırakış yollar. */
    fun volumeKey(times: Int, gapMs: Long = 250) = repeat(times) {
        shell("input keyevent KEYCODE_VOLUME_UP")
        SystemClock.sleep(gapMs)
    }

    fun find(timeoutMs: Long = 6_000, descriptionStarts: String): UiObject2 =
        ui.wait(Until.findObject(By.desc(Pattern.compile(Pattern.quote(descriptionStarts) + ".*", Pattern.DOTALL))), timeoutMs)
            ?: throw AssertionError("Ekranda bulunamadı: \"$descriptionStarts\"")

    // ---- Uygulama ekranı ----------------------------------------------------

    private fun activity(): BridgeActivity? {
        var found: BridgeActivity? = null
        onMain {
            val monitor = ActivityLifecycleMonitorRegistry.getInstance()
            found = listOf(Stage.RESUMED, Stage.PAUSED, Stage.STOPPED)
                .flatMap { monitor.getActivitiesInStage(it) }
                .filterIsInstance<MainActivity>()
                .firstOrNull()
        }
        return found
    }

    fun openApp(configure: Intent.() -> Unit = {}) {
        wake()
        app.startActivity(
            Intent(app, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .apply(configure)
        )
        waitUntil("Uygulamanın açılması", 30_000) { MainActivity.isVisible && activity() != null }
        waitJs("document.querySelectorAll('nav button').length === 4", 60_000)
    }

    /** Web ekranında kod çalıştırır; sonucu metin olarak döner. */
    fun js(code: String, seconds: Long = 5): String {
        val view = activity()?.bridge?.webView ?: throw AssertionError("Uygulama ekranı açık değil")
        val latch = CountDownLatch(1)
        var raw = "null"
        onMain {
            view.evaluateJavascript(code) {
                raw = it ?: "null"
                latch.countDown()
            }
        }
        if (!latch.await(seconds, TimeUnit.SECONDS)) throw AssertionError("Web ekranı cevap vermedi: $code")
        return JSONTokener(raw).nextValue().toString()
    }

    fun waitJs(expression: String, timeoutMs: Long = 10_000) =
        waitUntil("Web ekranı: $expression", timeoutMs, { js("document.body ? document.body.innerText.slice(0, 200) : ''") }) {
            // Sayfa yenilenirken gelen soru cevapsız kalabilir; bir sonraki denemede cevap gelir.
            try {
                js("Boolean($expression)") == "true"
            } catch (_: AssertionError) {
                false
            }
        }

    /** Uygulamayı boş veya verilen kayıtla yeniden başlatır. Değerler JSON metnidir. */
    fun resetApp(vararg stored: Pair<String, String>) {
        openApp()
        val values = listOf("appLang" to "\"tr\"", "coords" to "{\"lat\":41.0082,\"lng\":28.9784}", "locName" to "\"İstanbul\"", "appSettings" to "{\"autoZikrMode\":false}") + stored
        val sets = values.joinToString("") { (k, v) -> "localStorage.setItem(${quote(k)}, ${quote(v)});" }
        // Yeni açılmış sanal telefonda bütün sistem yavaştır; ilk sayfa birkaç saniyede hazır olmayabilir.
        js("localStorage.clear(); $sets window.__old = true; history.replaceState(null, '', '/'); location.reload(); 1", 40)
        waitJs("!window.__old && document.querySelectorAll('nav button').length === 4", 60_000)
        SystemClock.sleep(1500)
    }

    fun tab(id: String) {
        js("document.querySelector('nav button[aria-label=' + JSON.stringify(${quote(tabLabel(id))}) + ']').click(); 1")
        SystemClock.sleep(500)
    }

    private fun tabLabel(id: String) = when (id) {
        "times" -> "Vakitler"
        "tasbeeh" -> "Tesbihat"
        "quran" -> "Kur'an"
        else -> "Ayarlar"
    }

    fun clickButton(startsWith: String) {
        val done = js(
            "(function(){var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){" +
                "return x.innerText.trim().indexOf(${quote(startsWith)})===0})[0]; if(!b) return false; b.click(); return true})()"
        )
        if (done != "true") throw AssertionError("Düğme bulunamadı: $startsWith")
    }

    /** Yalnız simgesi olan düğme, adıyla. */
    fun clickLabel(label: String) {
        val done = js("(function(){var b=document.querySelector('button[aria-label=' + JSON.stringify(${quote(label)}) + ']'); if(!b) return false; b.click(); return true})()")
        if (done != "true") throw AssertionError("Düğme bulunamadı: $label")
    }

    /** Uygulama ekranındaki sayaca dokunur. */
    fun tapRing() {
        val done = js(
            "(function(){var r=document.querySelector('[role=button][aria-label*=\" - \"]'); if(!r) return false; r.click(); return true})()"
        )
        if (done != "true") throw AssertionError("Uygulamadaki sayaç bulunamadı")
    }

    fun stored(key: String): String = js("localStorage.getItem(${quote(key)}) || ''")

    private fun quote(s: String): String = JSONArray().put(s).toString().let { it.substring(1, it.length - 1) }

    // ---- Oturum ve bildirim -------------------------------------------------

    val count: Int get() = ZikrSessionController.current(app)?.count ?: -1
    val index: Int get() = ZikrSessionController.current(app)?.index ?: -1

    fun step(kind: StepKind, title: String, target: Int = 0, seconds: Int = 0) =
        ZikrStep(kind = kind, id = title, title = title, target = target, durationSec = seconds, skippable = true)

    fun startNative(lock: Boolean, floating: Boolean, vararg steps: ZikrStep, configure: android.content.SharedPreferences.Editor.() -> Unit = {}) {
        // Yeni açılan uygulama ayarlarını bir saniye içinde telefona yazar; testin ayarı ondan sonra gelmeli.
        SystemClock.sleep(1500)
        val now = System.currentTimeMillis()
        ZikrSettings.prefs(app).edit()
            .putBoolean(ZikrSettings.KEY_LOCK_ON, lock)
            .putBoolean(ZikrSettings.KEY_FLOATING_ON, floating)
            .apply { configure() }
            .commit()
        onMain {
            ZikrSessionController.replaceFromApp(
                app,
                ZikrEngine.enter(ZikrSession("test", "tr", steps.toList(), date = ZikrSessionStore.todayKey(now)), 0, now)
            )
            ZikrSessionService.sync(app)
        }
        waitUntil("Zikir servisinin başlaması") { ZikrSessionService.isRunning }
        // Ağır açılan web ekranı kendi ayarını yine de sonradan yazmış olabilir.
        SystemClock.sleep(1000)
        ZikrSettings.prefs(app).edit().apply { configure() }.commit()
    }

    fun stopNative() {
        app.stopService(Intent(app, ZikrSessionService::class.java))
        waitUntil("Zikir servisinin durması") { !ZikrSessionService.isRunning }
        ZikrSettings.prefs(app).edit().clear().commit()
    }

    fun notification(): Notification? = app.getSystemService(NotificationManager::class.java)
        .activeNotifications.firstOrNull { it.id == ZikrNotifications.NOTIFICATION_ID }?.notification

    fun title(): String = notification()?.extras?.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()

    fun text(): String = notification()?.extras?.getCharSequence(Notification.EXTRA_TEXT)?.toString().orEmpty()

    fun pressAction(label: String) {
        val action = notification()?.actions?.firstOrNull { it.title.toString() == label }
            ?: throw AssertionError("Bildirimde \"$label\" düğmesi yok: ${notification()?.actions?.map { it.title }}")
        action.actionIntent.send()
    }
}

/** Kalan testin o anki ekranını, ekran yapısını ve kayıtlarını saklar. */
class Evidence : TestWatcher() {
    override fun starting(description: Description) {
        // Android'in bir kez gösterdiği "Tam ekran görüntüleniyor" uyarısı dokunuşları yutmasın.
        Phone.shell("settings put secure immersive_mode_confirmations confirmed")
        Phone.shell("log -t TELEFONTESTI basladi ${description.methodName}")
    }

    override fun failed(e: Throwable, description: Description) {
        val name = "HATA_${description.methodName}"
        try {
            Phone.shot(name)
            Phone.ui.dumpWindowHierarchy(File(Phone.out, "$name.xml"))
            val log = Phone.shell("logcat -d -v time -t 30000")
            File(Phone.out, "$name.txt").writeText("$e\n\n" + log.substringAfterLast("basladi ${description.methodName}"))
        } catch (problem: Exception) {
            Phone.note("kanit_alinamadi", "$name: $problem")
        }
    }
}
