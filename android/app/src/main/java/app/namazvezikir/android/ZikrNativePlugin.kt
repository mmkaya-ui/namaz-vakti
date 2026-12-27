package app.namazvezikir.android

import android.Manifest
import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.activity.result.ActivityResult
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import app.namazvezikir.android.widget.BaseWidget
import app.namazvezikir.android.widget.TasksWidget
import app.namazvezikir.android.widget.WidgetConfig
import app.namazvezikir.android.widget.WidgetConfigActivity
import app.namazvezikir.android.widget.WidgetStore
import app.namazvezikir.android.widget.WidgetStyle
import app.namazvezikir.android.widget.WidgetUpdater
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.lang.ref.WeakReference
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import org.json.JSONArray
import org.json.JSONObject

@CapacitorPlugin(
    name = "ZikrNative",
    permissions = [
        Permission(
            alias = "notifications",
            strings = [Manifest.permission.POST_NOTIFICATIONS]
        ),
        Permission(
            alias = "location",
            strings = [Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION]
        )
    ]
)
class ZikrNativePlugin : Plugin() {

    override fun load() {
        super.load()
        instanceRef = WeakReference(this)
    }

    @PluginMethod
    fun setVolumeCaptureActive(call: PluginCall) {
        volumeCaptureActive = call.getBoolean("active", false) ?: false
        call.resolve()
    }

    @PluginMethod
    fun checkOverlayPermission(call: PluginCall) {
        val granted = canDrawOverlays(context)
        call.resolve(JSObject().put("granted", granted))
    }

    @PluginMethod
    fun requestOverlayPermission(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(context)) {
            val intent = Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:${context.packageName}")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        }
        call.resolve()
    }

    @PluginMethod
    fun openAppDetailsSettings(call: PluginCall) {
        val intent = Intent(
            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.parse("package:${context.packageName}")
        ).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        call.resolve()
    }

    // ---- Konum --------------------------------------------------------------

    @PluginMethod
    fun getLocation(call: PluginCall) {
        if (PhoneLocation.allowed(context)) findLocation(call)
        else requestPermissionForAlias("location", call, "locationPermsCallback")
    }

    @PermissionCallback
    private fun locationPermsCallback(call: PluginCall) {
        if (PhoneLocation.allowed(context)) findLocation(call)
        else call.resolve(JSObject().put("problem", "denied"))
    }

    private fun findLocation(call: PluginCall) {
        mainHandler.post {
            PhoneLocation.find(context) { found, problem ->
                call.resolve(
                    if (found != null) JSObject().put("lat", found.latitude).put("lng", found.longitude)
                    else JSObject().put("problem", problem)
                )
            }
        }
    }

    @PluginMethod
    fun openLocationSettings(call: PluginCall) {
        context.startActivity(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        call.resolve()
    }

    // ---- Kıble --------------------------------------------------------------

    private val orientation by lazy {
        OrientationSensor(context) { notifyListeners("orientation", JSObject.fromJSONObject(it)) }
    }
    private var orientationWanted = false

    @PluginMethod
    fun startOrientation(call: PluginCall) {
        orientationWanted = true
        orientation.start()
        call.resolve(
            JSObject().put("compass", orientation.hasCompass).put("focal", OrientationSensor.cameraFocal(context))
        )
    }

    @PluginMethod
    fun stopOrientation(call: PluginCall) {
        orientationWanted = false
        orientation.stop()
        call.resolve()
    }

    // Ekran arkadayken sensör dinlenmez.
    override fun handleOnPause() {
        if (orientationWanted) orientation.stop()
        super.handleOnPause()
    }

    override fun handleOnResume() {
        super.handleOnResume()
        if (orientationWanted) orientation.start()
    }

    @PluginMethod
    fun getAppInfo(call: PluginCall) {
        val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            context.packageManager.getPackageInfo(
                context.packageName,
                PackageManager.PackageInfoFlags.of(0)
            )
        } else {
            @Suppress("DEPRECATION")
            context.packageManager.getPackageInfo(context.packageName, 0)
        }
        val versionName = info.versionName ?: "0.0.0"
        val versionCode = PackageInfoCompat.getLongVersionCode(info).toInt()
        call.resolve(
            JSObject()
                .put("versionName", versionName)
                .put("versionCode", versionCode)
        )
    }

    @PluginMethod
    fun canRequestPackageInstalls(call: PluginCall) {
        val granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.O ||
            context.packageManager.canRequestPackageInstalls()
        call.resolve(JSObject().put("granted", granted))
    }

    @PluginMethod
    fun openUnknownAppSourcesSettings(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val intent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${context.packageName}")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        }
        call.resolve()
    }

    @PluginMethod
    fun downloadAndInstallApk(call: PluginCall) {
        val urlStr = call.getString("url")?.trim() ?: ""
        val parsed = try {
            Uri.parse(urlStr)
        } catch (_: Exception) {
            null
        }
        if (parsed == null || parsed.scheme != "https" || parsed.host != ALLOWED_UPDATE_HOST) {
            call.reject("INVALID_URL")
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !context.packageManager.canRequestPackageInstalls()
        ) {
            call.reject("INSTALL_PERMISSION_REQUIRED")
            return
        }

        if (!apkDownloading.compareAndSet(false, true)) {
            call.reject("DOWNLOAD_IN_PROGRESS")
            return
        }

        val appContext = context.applicationContext
        updateExecutor.execute {
            val updatesDir = File(appContext.cacheDir, "updates").apply { mkdirs() }
            val tmpFile = File(updatesDir, "namaz-ve-zikir.apk.tmp")
            val finalFile = File(updatesDir, "namaz-ve-zikir.apk")
            try {
                if (tmpFile.exists()) tmpFile.delete()
                if (finalFile.exists()) finalFile.delete()

                var currentUrl = URL(urlStr)
                var conn: HttpURLConnection? = null
                try {
                    for (redirectCount in 0..5) {
                        val candidate = (currentUrl.openConnection() as HttpURLConnection).apply {
                            instanceFollowRedirects = false
                            connectTimeout = 15_000
                            readTimeout = 30_000
                            requestMethod = "GET"
                        }
                        val status = candidate.responseCode
                        if (status in listOf(301, 302, 303, 307, 308)) {
                            val location = candidate.getHeaderField("Location")
                            candidate.disconnect()
                            if (location.isNullOrBlank()) {
                                throw IllegalStateException("Redirect without Location header")
                            }
                            val nextUrl = URL(currentUrl, location)
                            if (nextUrl.protocol != "https") {
                                throw SecurityException("Non-HTTPS redirect blocked")
                            }
                            currentUrl = nextUrl
                            continue
                        }
                        conn = candidate
                        break
                    }

                    val activeConn = conn ?: throw IllegalStateException("Too many redirects")
                    val status = activeConn.responseCode
                    if (status != HttpURLConnection.HTTP_OK) {
                        throw IllegalStateException("HTTP $status")
                    }

                    val totalBytes = activeConn.contentLengthLong
                    var downloadedBytes = 0L
                    var lastPercent = -1
                    var lastEmitTime = 0L
                    val buffer = ByteArray(8192)
                    activeConn.inputStream.use { input ->
                        FileOutputStream(tmpFile).use { output ->
                            while (true) {
                                val read = input.read(buffer)
                                if (read <= 0) break
                                if (downloadedBytes == 0L) {
                                    if (buffer[0] != 0x50.toByte() || (read >= 2 && buffer[1] != 0x4B.toByte())) {
                                        throw IllegalStateException("Invalid APK header")
                                    }
                                } else if (downloadedBytes == 1L) {
                                    if (buffer[0] != 0x4B.toByte()) {
                                        throw IllegalStateException("Invalid APK header")
                                    }
                                }
                                output.write(buffer, 0, read)
                                downloadedBytes += read

                                val now = System.currentTimeMillis()
                                val percent = if (totalBytes > 0) {
                                    ((downloadedBytes * 100L) / totalBytes).toInt().coerceIn(0, 99)
                                } else {
                                    0
                                }
                                if (percent != lastPercent || now - lastEmitTime >= 100L) {
                                    lastPercent = percent
                                    lastEmitTime = now
                                    emitApkDownloadProgress(percent, downloadedBytes, totalBytes)
                                }
                            }
                            output.flush()
                        }
                    }

                    if (downloadedBytes < 100_000L) {
                        throw IllegalStateException("Downloaded APK too small: $downloadedBytes bytes")
                    }

                    if (!tmpFile.renameTo(finalFile)) {
                        tmpFile.copyTo(finalFile, overwrite = true)
                        tmpFile.delete()
                    }

                    emitApkDownloadProgress(100, downloadedBytes, if (totalBytes > 0) totalBytes else downloadedBytes)

                    mainHandler.post {
                        try {
                            val apkUri = FileProvider.getUriForFile(
                                appContext,
                                "${appContext.packageName}.fileprovider",
                                finalFile
                            )
                            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                                setDataAndType(apkUri, "application/vnd.android.package-archive")
                                addFlags(
                                    Intent.FLAG_GRANT_READ_URI_PERMISSION or
                                        Intent.FLAG_ACTIVITY_NEW_TASK
                                )
                            }
                            appContext.startActivity(installIntent)
                            call.resolve(JSObject().put("started", true))
                        } catch (e: Exception) {
                            call.reject("DOWNLOAD_FAILED", e.message ?: "Failed to launch installer")
                        }
                    }
                } finally {
                    conn?.disconnect()
                }
            } catch (e: Exception) {
                if (tmpFile.exists()) tmpFile.delete()
                mainHandler.post {
                    call.reject("DOWNLOAD_FAILED", e.message ?: "Download failed")
                }
            } finally {
                apkDownloading.set(false)
            }
        }
    }

    // ---- Zikir oturumu ------------------------------------------------------

    /** surface: "lock" (kilit ekranı bildirimi) veya "floating" (yüzen sayaç). */
    @PluginMethod
    fun startSession(call: PluginCall) {
        val floating = call.getString("surface") == SURFACE_FLOATING
        if (floating && !canDrawOverlays(context)) {
            call.reject("PERMISSION_REQUIRED")
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            getPermissionState("notifications") != PermissionState.GRANTED
        ) {
            requestPermissionForAlias("notifications", call, "notificationsPermsCallback")
            return
        }
        startSessionInternal(call)
    }

    @PermissionCallback
    private fun notificationsPermsCallback(call: PluginCall) {
        val floating = call.getString("surface") == SURFACE_FLOATING
        // Yüzen sayaç bildirim izni olmadan da çalışır; kilit ekranı çalışmaz.
        if (floating || getPermissionState("notifications") == PermissionState.GRANTED) {
            startSessionInternal(call)
        } else {
            call.reject("NOTIFICATION_PERMISSION_REQUIRED")
        }
    }

    private fun startSessionInternal(call: PluginCall) {
        val session = sessionFrom(call.data, null)
        if (session == null) {
            call.reject("EMPTY_SESSION")
            return
        }
        saveSettings(call.data.optJSONObject("settings"))
        val edit = ZikrSettings.prefs(context).edit()
        if (!ZikrSessionService.isRunning) {
            // Önceki çalışmadan kalan yüzeyler kendiliğinden açılmasın.
            edit.putBoolean(ZikrSettings.KEY_LOCK_ON, false).putBoolean(ZikrSettings.KEY_FLOATING_ON, false)
        }
        val floating = call.getString("surface") == SURFACE_FLOATING
        edit.putBoolean(if (floating) ZikrSettings.KEY_FLOATING_ON else ZikrSettings.KEY_LOCK_ON, true).apply()
        ZikrSessionController.replaceFromApp(context, session)
        try {
            ZikrSessionService.sync(context)
        } catch (e: Exception) {
            call.reject("START_FAILED", e.message ?: "Service could not start")
            return
        }
        call.resolve(stateJson(context, running = true))
    }

    /** Uygulama ekranındaki değişiklik. Android tarafı daha yeniyse reddeder ve kendi durumunu döner. */
    @PluginMethod
    fun syncSession(call: PluginCall) {
        if (!ZikrSessionService.isRunning) {
            call.resolve(stateJson(context).put("applied", false))
            return
        }
        val native = ZikrSessionStore.load(context)
        val next = sessionFrom(call.data, native)
        val baseRev = call.data.optLong("baseRev", -1L)
        val stale = native != null && next != null &&
            native.mode == next.mode && native.date == next.date && baseRev < native.rev
        if (next == null || stale) {
            call.resolve(stateJson(context).put("applied", false))
            return
        }
        ZikrSessionController.replaceFromApp(context, next)
        call.resolve(stateJson(context).put("applied", true))
    }

    @PluginMethod
    fun updateZikrSettings(call: PluginCall) {
        saveSettings(call.data)
        syncService()
        call.resolve(stateJson(context))
    }

    @PluginMethod
    fun stopSurface(call: PluginCall) {
        val floating = call.getString("surface") == SURFACE_FLOATING
        ZikrSettings.prefs(context).edit()
            .putBoolean(if (floating) ZikrSettings.KEY_FLOATING_ON else ZikrSettings.KEY_LOCK_ON, false)
            .apply()
        val settings = ZikrSettings.load(context)
        val keep = ZikrSessionService.isRunning && (settings.lockOn || settings.floatingOn)
        if (keep) syncService() else context.stopService(Intent(context, ZikrSessionService::class.java))
        call.resolve(stateJson(context, running = keep))
    }

    @PluginMethod
    fun getSession(call: PluginCall) {
        call.resolve(stateJson(context))
    }

    @PluginMethod
    fun ackSession(call: PluginCall) {
        ZikrSessionController.acknowledge(context, call.data.optLong("rev", -1L))
        call.resolve()
    }

    /** Uygulamada Tesbihat sayfasına girildi: kapatılmış siyah ekran yeniden görünebilir. */
    @PluginMethod
    fun zikrPageOpened(call: PluginCall) {
        if (ZikrSessionService.isRunning) {
            ZikrSessionStore.load(context)?.takeIf { !it.finished }?.let { BlackScreen.enter(context, it) }
        }
        call.resolve()
    }

    @PluginMethod
    fun openZikrScreen(call: PluginCall) {
        if (ZikrSessionStore.load(context) == null) {
            call.reject("EMPTY_SESSION")
            return
        }
        context.startActivity(ZikrScreenActivity.intent(context, false))
        call.resolve()
    }

    private fun syncService() {
        if (!ZikrSessionService.isRunning) return
        try {
            ZikrSessionService.sync(context)
        } catch (_: Exception) {
            // Uygulama o anda arka plana geçtiyse ayar bir sonraki değişimde uygulanır.
        }
    }

    private fun sessionFrom(data: JSONObject, previous: ZikrSession?): ZikrSession? {
        val queue = ZikrSessionStore.parseQueue(data.optJSONArray("queue"))
        if (queue.isEmpty()) return null
        val now = System.currentTimeMillis()
        val mode = data.optString("mode", "morning")
        val index = data.optInt("index", 0).coerceIn(0, queue.size - 1)
        val count = data.optInt("count", 0).coerceAtLeast(0)
        val finished = data.optBoolean("finished", false)
        val step = queue[index]
        var endAt = 0L
        if (step.kind.hasTimer && !finished) {
            val remaining = if (step.savedRemainingSec >= 0) step.savedRemainingSec else step.durationSec
            endAt = now + remaining * 1000L
            // Her dokunuşta süre birkaç yüz milisaniye kaymasın.
            val old = previous?.takeIf { it.mode == mode && it.current?.id == step.id }?.timerEndAt ?: 0L
            if (old > 0L && Math.abs(old - endAt) < 2500L) endAt = old
        }
        return ZikrSession(
            mode = mode,
            lang = data.optString("lang", "tr"),
            queue = queue,
            index = index,
            count = count,
            finished = finished,
            date = data.optString("date", "").ifEmpty { ZikrSessionStore.todayKey(now) },
            counts = List(queue.size) { i -> if (i == index) count else queue[i].savedCount },
            timerEndAt = endAt
        )
    }

    private fun saveSettings(o: JSONObject?) {
        if (o == null) return
        // Siyah ekran yeni seçildiyse hemen denenebilsin.
        if (o.optString("screenMode") == ZikrSettings.SCREEN_BLACK && ZikrSettings.load(context).screenMode != ZikrSettings.SCREEN_BLACK) {
            ZikrSessionStore.load(context)?.let { BlackScreen.enter(context, it) }
        }
        val edit = ZikrSettings.prefs(context).edit()
        fun text(key: String, pref: String) {
            if (o.has(key)) edit.putString(pref, o.optString(key))
        }
        fun flag(key: String, pref: String) {
            if (o.has(key)) edit.putBoolean(pref, o.optBoolean(key, true))
        }
        fun number(key: String, pref: String) {
            if (o.has(key)) edit.putFloat(pref, o.optDouble(key, 1.0).toFloat().coerceIn(0f, 1f))
        }
        text("shape", ZikrSettings.KEY_SHAPE)
        text("bgColor", ZikrSettings.KEY_BG_COLOR)
        number("bgOpacity", ZikrSettings.KEY_BG_OPACITY)
        text("textColor", ZikrSettings.KEY_TEXT_COLOR)
        number("textOpacity", ZikrSettings.KEY_TEXT_OPACITY)
        flag("vibration", ZikrSettings.KEY_VIBRATION)
        flag("floatingVolumeKeys", ZikrSettings.KEY_FLOATING_VOLUME)
        flag("lockVolumeKeys", ZikrSettings.KEY_LOCK_VOLUME)
        text("screenMode", ZikrSettings.KEY_SCREEN_MODE)
        edit.apply()
    }

    // ---- Telefon durumu -----------------------------------------------------

    @PluginMethod
    fun getDeviceStatus(call: PluginCall) {
        val prefs = ZikrSettings.prefs(context)
        call.resolve(
            JSObject()
                .put("sdk", Build.VERSION.SDK_INT)
                .put("release", Build.VERSION.RELEASE ?: "")
                .put("model", "${Build.MANUFACTURER} ${Build.MODEL}")
                .put("overlay", canDrawOverlays(context))
                .put("notifications", NotificationManagerCompat.from(context).areNotificationsEnabled())
                .put("exactAlarm", Alarms.canBeExact(context))
                .put("liveSupported", ZikrNotifications.supportsLiveUpdates)
                .put("liveAllowed", ZikrNotifications.canPostLiveUpdates(context))
                .put("livePromoted", ZikrNotifications.isPromoted(context))
                .put("volumeScreenOn", prefs.getInt(ZikrSettings.KEY_VOL_SCREEN_ON, 0))
                .put("volumeScreenOff", prefs.getInt(ZikrSettings.KEY_VOL_SCREEN_OFF, 0))
        )
    }

    /** Canlı bildirim izni ekranı; telefonda yoksa uygulamanın bildirim ayarları. */
    @PluginMethod
    fun openLiveUpdateSettings(call: PluginCall) {
        val actions = ArrayList<String>()
        if (ZikrNotifications.supportsLiveUpdates) actions.add(ACTION_LIVE_UPDATE_SETTINGS)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) actions.add(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
        for (action in actions) {
            try {
                context.startActivity(
                    Intent(action)
                        .putExtra(EXTRA_APP_PACKAGE, context.packageName)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                )
                call.resolve()
                return
            } catch (_: Exception) {
                // Sıradaki ekranı dene.
            }
        }
        openAppDetailsSettings(call)
    }

    // ---- Widget'lar ---------------------------------------------------------

    @PluginMethod
    fun setWidgetData(call: PluginCall) {
        val data = JSONObject(call.data.toString())
        background {
            WidgetStore.saveData(context, data)
            WidgetUpdater.updateAll(context)
            PrayerReminders.schedule(context)
            WatchLink.push(context)
        }
        call.resolve()
    }

    @PluginMethod
    fun setWatchSettings(call: PluginCall) {
        val settings = JSONObject(call.data.toString())
        background { WatchLink.saveSettings(context, settings) }
        call.resolve()
    }

    @PluginMethod
    fun getWatchStatus(call: PluginCall) {
        background {
            val (name, app) = WatchLink.status(context)
            call.resolve(JSObject().put("name", name ?: "").put("app", app))
        }
    }

    // ---- Vakit hatırlatmaları ------------------------------------------------

    @PluginMethod
    fun setReminders(call: PluginCall) {
        val config = JSONObject(call.data.toString())
        background {
            PrayerReminders.save(context, config)
            WatchLink.push(context)
        }
        call.resolve()
    }

    /** Önceki ayar yazıldıktan sonra çalışsın diye aynı sıraya girer. */
    @PluginMethod
    fun testReminder(call: PluginCall) {
        background { PrayerReminders.test(context) }
        call.resolve()
    }

    @PluginMethod
    fun requestNotifications(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            getPermissionState("notifications") != PermissionState.GRANTED
        ) {
            requestPermissionForAlias("notifications", call, "reminderPermsCallback")
        } else {
            reminderPermsCallback(call)
        }
    }

    @PermissionCallback
    private fun reminderPermsCallback(call: PluginCall) {
        call.resolve(JSObject().put("granted", NotificationManagerCompat.from(context).areNotificationsEnabled()))
    }

    // ---- Ana ekran widget'ları -----------------------------------------------

    /** Widget'ı ana ekrana eklemek için telefonun kendi onay penceresini açar. */
    @PluginMethod
    fun designWidget(call: PluginCall) {
        val intent = Intent(context, WidgetConfigActivity::class.java)
        val id = call.getInt("id")
        if (id != null) intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
        else intent.putExtra(WidgetConfigActivity.EXTRA_KIND, call.getString("type"))
        activity.startActivity(intent)
        call.resolve()
    }

    /** Ana ekranda duran widget'lar. Boyut, tasarım listesinde birbirinden ayırt etmek içindir. */
    @PluginMethod
    fun listWidgets(call: PluginCall) {
        val manager = AppWidgetManager.getInstance(context)
        val list = JSONArray()
        if (manager != null) for (kind in WidgetUpdater.ALL) {
            for (id in BaseWidget.ids(context, kind.type)) {
                val (width, height) = kind.create().currentSize(manager.getAppWidgetOptions(id))
                val style = WidgetConfig.of(context, id).style
                list.put(
                    JSONObject().put("id", id).put("type", kind.key).put("width", width).put("height", height)
                        .put("bg", WidgetStyle.hex(style.bg)).put("bgOpacity", style.bgOpacity / 100.0)
                        .put("text", WidgetStyle.hex(style.text))
                )
            }
        }
        call.resolve(JSObject().put("widgets", list))
    }

    @PluginMethod
    fun setTasks(call: PluginCall) {
        val tasks = WidgetStore.tasks(context)
        val date = call.data.optString("date", "")
        if (tasks.dirty && tasks.date == date && call.data.optLong("baseRev", -1L) < tasks.rev) {
            // Widget'tan yapılan işaretleme henüz okunmadı; onun üzerine yazma.
            WidgetStore.saveTaskItems(context, call.data.optJSONArray("items"))
        } else {
            WidgetStore.saveTasks(context, date, call.data.optJSONArray("items"), call.data.optJSONArray("checked"))
        }
        background { WidgetUpdater.update(context, TasksWidget::class.java) }
        call.resolve(tasksJson(context))
    }

    @PluginMethod
    fun getTasks(call: PluginCall) {
        call.resolve(tasksJson(context))
    }

    @PluginMethod
    fun ackTasks(call: PluginCall) {
        WidgetStore.acknowledgeTasks(context, call.data.optLong("rev", -1L))
        call.resolve()
    }

    // ---- Yedekleme -------------------------------------------------------------

    /** Telefonun "Kaydet" penceresiyle metin dosyası yazar. */
    @PluginMethod
    fun saveTextFile(call: PluginCall) {
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/json")
            .putExtra(Intent.EXTRA_TITLE, call.getString("name"))
        pickFile(call, intent, "textFileSaved")
    }

    @ActivityCallback
    private fun textFileSaved(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val uri = result.data?.data.takeIf { result.resultCode == Activity.RESULT_OK }
        if (uri == null) {
            call.resolve(JSObject().put("saved", false))
            return
        }
        try {
            // "wt": var olan daha uzun bir dosyanın üzerine yazılırsa sonunda eski metin kalmaz.
            val out = context.contentResolver.openOutputStream(uri, "wt") ?: throw IOException("no stream")
            out.use { it.write(call.getString("text").orEmpty().toByteArray()) }
            call.resolve(JSObject().put("saved", true))
        } catch (e: Exception) {
            call.reject("WRITE_FAILED", e)
        }
    }

    /** Dosya seçtirir. Yedeğin uzantısını bazı telefonlar tanımadığı için bütün dosyalar seçilebilir; içeriği uygulama denetler. */
    @PluginMethod
    fun openTextFile(call: PluginCall) {
        pickFile(call, Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), "textFileOpened")
    }

    @ActivityCallback
    private fun textFileOpened(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val uri = result.data?.data.takeIf { result.resultCode == Activity.RESULT_OK }
        if (uri == null) {
            call.resolve(JSObject())
            return
        }
        try {
            val input = context.contentResolver.openInputStream(uri) ?: throw IOException("no stream")
            // Yanlışlıkla seçilen büyük bir dosya belleği doldurmasın.
            val bytes = input.use { stream ->
                val buffer = ByteArrayOutputStream()
                val part = ByteArray(16_384)
                while (buffer.size() <= MAX_BACKUP_BYTES) {
                    val n = stream.read(part)
                    if (n < 0) break
                    buffer.write(part, 0, n)
                }
                buffer.toByteArray()
            }
            call.resolve(JSObject().put("text", if (bytes.size > MAX_BACKUP_BYTES) "" else String(bytes)))
        } catch (e: Exception) {
            call.reject("READ_FAILED", e)
        }
    }

    private fun pickFile(call: PluginCall, intent: Intent, callback: String) {
        try {
            startActivityForResult(call, intent, callback)
        } catch (e: ActivityNotFoundException) {
            call.reject("NO_FILE_APP", e)
        }
    }

    @PluginMethod
    fun exportWidgetDesigns(call: PluginCall) {
        call.resolve(JSObject().put("designs", WidgetConfig.exportDesigns(context)))
    }

    @PluginMethod
    fun importWidgetDesigns(call: PluginCall) {
        call.data.optJSONObject("designs")?.let { WidgetConfig.importDesigns(context, it) }
        call.resolve()
    }

    /** Widget veya bildirimden gelindiyse açılacak sekme; bir kez okunur. */
    @PluginMethod
    fun getLaunchTarget(call: PluginCall) {
        val out = JSObject()
        MainActivity.launchTab?.let {
            out.put("tab", it)
            out.put("mode", MainActivity.launchMode ?: "")
            out.put("page", MainActivity.launchPage)
        }
        MainActivity.launchTab = null
        call.resolve(out)
    }

    private fun background(work: () -> Unit) {
        widgetExecutor.execute {
            try {
                work()
            } catch (_: Exception) {
            }
        }
    }

    private fun dispatchEvent(name: String, payload: JSObject) {
        notifyListeners(name, payload)
    }

    companion object {
        private const val SURFACE_FLOATING = "floating"
        private const val MAX_BACKUP_BYTES = 2_000_000
        private const val ACTION_LIVE_UPDATE_SETTINGS = "android.settings.APP_NOTIFICATION_PROMOTION_SETTINGS"
        private const val EXTRA_APP_PACKAGE = "android.provider.extra.APP_PACKAGE"

        @Volatile
        var volumeCaptureActive: Boolean = false

        @Volatile
        private var instanceRef: WeakReference<ZikrNativePlugin>? = null

        private val mainHandler = Handler(Looper.getMainLooper())
        private val updateExecutor = Executors.newSingleThreadExecutor()
        private val widgetExecutor = Executors.newSingleThreadExecutor()
        private val apkDownloading = AtomicBoolean(false)
        private const val ALLOWED_UPDATE_HOST = "namazvezikir.app"

        fun canDrawOverlays(context: Context): Boolean {
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Settings.canDrawOverlays(context)
            } else {
                true
            }
        }

        fun emitVolumeTap(direction: String) {
            mainHandler.post {
                instanceRef?.get()?.dispatchEvent(
                    "volumeKeyTap",
                    JSObject().put("direction", direction)
                )
            }
        }

        /** Uygulama, yüzen sayaç ve bildirimin ortak durumu. */
        fun stateJson(context: Context, running: Boolean = ZikrSessionService.isRunning): JSObject {
            val settings = ZikrSettings.load(context)
            val out = JSObject()
                .put("running", running)
                .put("lockOn", running && settings.lockOn)
                .put("floatingOn", running && settings.floatingOn)
                .put("floatingVolumeKeys", settings.floatingVolumeKeys)
            val s = ZikrSessionStore.load(context) ?: return out
            val now = System.currentTimeMillis()
            val steps = JSONArray()
            s.queue.forEachIndexed { i, step ->
                // Süresi olmayan adımda -1; etkin adımda o anki kalan süre.
                val remaining = when {
                    !step.kind.hasTimer -> -1
                    i == s.index && !s.finished -> ((s.remainingMs(now) + 999L) / 1000L).toInt()
                    else -> step.savedRemainingSec
                }
                steps.put(
                    JSONObject().put("id", step.id).put("count", s.counts.getOrNull(i) ?: 0).put("remaining", remaining)
                )
            }
            return out
                .put("mode", s.mode)
                .put("index", s.index)
                .put("count", s.count)
                .put("finished", s.finished)
                .put("date", s.date)
                .put("rev", s.rev)
                .put("dirty", s.dirty)
                .put("steps", steps)
        }

        private fun tasksJson(context: Context): JSObject {
            val t = WidgetStore.tasks(context)
            return JSObject()
                .put("date", t.date)
                .put("checked", JSONArray(t.checked.sorted()))
                .put("rev", t.rev)
                .put("dirty", t.dirty)
        }

        fun emitSession() = emit("sessionChanged") { stateJson(it) }

        fun emitTasks() = emit("tasksChanged") { tasksJson(it) }

        fun emitLaunchTarget() = emit("launchTarget") { JSObject() }

        private fun emit(name: String, payload: (Context) -> JSObject) {
            mainHandler.post {
                val plugin = instanceRef?.get() ?: return@post
                plugin.dispatchEvent(name, payload(plugin.context))
            }
        }

        fun emitApkDownloadProgress(percent: Int, downloadedBytes: Long, totalBytes: Long) {
            mainHandler.post {
                instanceRef?.get()?.dispatchEvent(
                    "apkDownloadProgress",
                    JSObject()
                        .put("percent", percent)
                        .put("downloadedBytes", downloadedBytes)
                        .put("totalBytes", totalBytes)
                )
            }
        }
    }
}
