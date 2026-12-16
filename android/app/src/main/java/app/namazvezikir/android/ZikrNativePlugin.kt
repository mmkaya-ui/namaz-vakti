package app.namazvezikir.android

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.io.File
import java.io.FileOutputStream
import java.lang.ref.WeakReference
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

@CapacitorPlugin(
    name = "ZikrNative",
    permissions = [
        Permission(
            alias = "notifications",
            strings = [Manifest.permission.POST_NOTIFICATIONS]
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

    @PluginMethod
    fun startFloating(call: PluginCall) {
        if (!canDrawOverlays(context)) {
            call.reject("PERMISSION_REQUIRED")
            return
        }

        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val editor = prefs.edit()

        val opacity = (call.getFloat("opacity") ?: prefs.getFloat(KEY_OPACITY, 0.85f)).coerceIn(0.15f, 1.0f)
        val color = call.getString("color") ?: prefs.getString(KEY_COLOR, "#059669") ?: "#059669"
        val vibration = call.getBoolean("vibrationEnabled") ?: prefs.getBoolean(KEY_VIBRATION, true)
        val hasCount = call.data.has("count")
        val count = if (hasCount) (call.getInt("count") ?: 0).coerceAtLeast(0) else prefs.getInt(KEY_COUNT, 0)

        editor.putFloat(KEY_OPACITY, opacity)
        editor.putString(KEY_COLOR, color)
        editor.putBoolean(KEY_VIBRATION, vibration)
        if (hasCount) {
            editor.putInt(KEY_COUNT, count)
        }
        editor.apply()

        val intent = Intent(context, FloatingZikrService::class.java).apply {
            action = FloatingZikrService.ACTION_START_OR_UPDATE
        }
        ContextCompat.startForegroundService(context, intent)

        call.resolve(
            JSObject()
                .put("running", true)
                .put("count", count)
        )
    }

    @PluginMethod
    fun updateFloatingConfig(call: PluginCall) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val editor = prefs.edit()

        if (call.data.has("opacity")) {
            val opacity = (call.getFloat("opacity") ?: 0.85f).coerceIn(0.15f, 1.0f)
            editor.putFloat(KEY_OPACITY, opacity)
        }
        if (call.data.has("color")) {
            val color = call.getString("color") ?: "#059669"
            editor.putString(KEY_COLOR, color)
        }
        if (call.data.has("vibrationEnabled")) {
            editor.putBoolean(KEY_VIBRATION, call.getBoolean("vibrationEnabled", true) ?: true)
        }
        if (call.data.has("count")) {
            editor.putInt(KEY_COUNT, (call.getInt("count") ?: 0).coerceAtLeast(0))
        }
        editor.apply()

        if (FloatingZikrService.isRunning) {
            val intent = Intent(context, FloatingZikrService::class.java).apply {
                action = FloatingZikrService.ACTION_UPDATE_CONFIG
            }
            ContextCompat.startForegroundService(context, intent)
        }

        val currentCount = prefs.getInt(KEY_COUNT, 0)
        call.resolve(
            JSObject()
                .put("running", FloatingZikrService.isRunning)
                .put("count", currentCount)
        )
    }

    @PluginMethod
    fun stopFloating(call: PluginCall) {
        context.stopService(Intent(context, FloatingZikrService::class.java))
        call.resolve(JSObject().put("running", false))
    }

    @PluginMethod
    fun getFloatingState(call: PluginCall) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val result = JSObject()
            .put("running", FloatingZikrService.isRunning)
            .put("count", prefs.getInt(KEY_COUNT, 0))
            .put("opacity", prefs.getFloat(KEY_OPACITY, 0.85f).toDouble())
            .put("color", prefs.getString(KEY_COLOR, "#059669") ?: "#059669")
            .put("hasPermission", canDrawOverlays(context))
        call.resolve(result)
    }

    @PluginMethod
    fun startLockscreenZikr(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            getPermissionState("notifications") != PermissionState.GRANTED
        ) {
            requestPermissionForAlias("notifications", call, "notificationsPermsCallback")
            return
        }
        startLockscreenInternal(call)
    }

    @PermissionCallback
    private fun notificationsPermsCallback(call: PluginCall) {
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            startLockscreenInternal(call)
        } else {
            call.reject("NOTIFICATION_PERMISSION_REQUIRED")
        }
    }

    private fun startLockscreenInternal(call: PluginCall) {
        val prefs = context.getSharedPreferences(ZikrLockscreenService.PREFS_NAME, Context.MODE_PRIVATE)
        val mode = call.getString("mode") ?: "morning"
        val lang = call.getString("lang") ?: "tr"
        val index = (call.getInt("index") ?: 0).coerceAtLeast(0)
        val count = (call.getInt("count") ?: 0).coerceAtLeast(0)
        val finished = call.getBoolean("finished", false) ?: false
        val vibration = call.getBoolean("vibrationEnabled", true) ?: true
        val volumeKeys = call.getBoolean("volumeKeysEnabled", true) ?: true
        val queueJson = call.getArray("queue")?.toString() ?: "[]"

        prefs.edit()
            .putString(ZikrLockscreenService.KEY_MODE, mode)
            .putString(ZikrLockscreenService.KEY_LANG, lang)
            .putString(ZikrLockscreenService.KEY_QUEUE_JSON, queueJson)
            .putInt(ZikrLockscreenService.KEY_INDEX, index)
            .putInt(ZikrLockscreenService.KEY_COUNT, count)
            .putBoolean(ZikrLockscreenService.KEY_FINISHED, finished)
            .putBoolean(ZikrLockscreenService.KEY_VIBRATION, vibration)
            .putBoolean(ZikrLockscreenService.KEY_VOLUME_KEYS, volumeKeys)
            .apply()

        val intent = Intent(context, ZikrLockscreenService::class.java).apply {
            action = ZikrLockscreenService.ACTION_START_OR_SYNC
        }
        ContextCompat.startForegroundService(context, intent)

        call.resolve(
            JSObject()
                .put("running", true)
                .put("mode", mode)
                .put("index", index)
                .put("count", count)
                .put("finished", finished)
        )
    }

    @PluginMethod
    fun syncLockscreenZikr(call: PluginCall) {
        if (!ZikrLockscreenService.isRunning) {
            call.resolve(JSObject().put("running", false))
            return
        }

        val prefs = context.getSharedPreferences(ZikrLockscreenService.PREFS_NAME, Context.MODE_PRIVATE)
        val editor = prefs.edit()

        call.getString("mode")?.let { editor.putString(ZikrLockscreenService.KEY_MODE, it) }
        call.getString("lang")?.let { editor.putString(ZikrLockscreenService.KEY_LANG, it) }
        call.getArray("queue")?.let { editor.putString(ZikrLockscreenService.KEY_QUEUE_JSON, it.toString()) }
        if (call.data.has("index")) {
            editor.putInt(ZikrLockscreenService.KEY_INDEX, (call.getInt("index") ?: 0).coerceAtLeast(0))
        }
        if (call.data.has("count")) {
            editor.putInt(ZikrLockscreenService.KEY_COUNT, (call.getInt("count") ?: 0).coerceAtLeast(0))
        }
        if (call.data.has("finished")) {
            editor.putBoolean(ZikrLockscreenService.KEY_FINISHED, call.getBoolean("finished", false) ?: false)
        }
        if (call.data.has("vibrationEnabled")) {
            editor.putBoolean(ZikrLockscreenService.KEY_VIBRATION, call.getBoolean("vibrationEnabled", true) ?: true)
        }
        if (call.data.has("volumeKeysEnabled")) {
            editor.putBoolean(ZikrLockscreenService.KEY_VOLUME_KEYS, call.getBoolean("volumeKeysEnabled", true) ?: true)
        }
        editor.apply()

        val intent = Intent(context, ZikrLockscreenService::class.java).apply {
            action = ZikrLockscreenService.ACTION_START_OR_SYNC
        }
        ContextCompat.startForegroundService(context, intent)

        call.resolve(JSObject().put("running", true))
    }

    @PluginMethod
    fun stopLockscreenZikr(call: PluginCall) {
        context.stopService(Intent(context, ZikrLockscreenService::class.java))
        call.resolve(JSObject().put("running", false))
    }

    @PluginMethod
    fun getLockscreenZikrState(call: PluginCall) {
        val prefs = context.getSharedPreferences(ZikrLockscreenService.PREFS_NAME, Context.MODE_PRIVATE)
        val result = JSObject()
            .put("running", ZikrLockscreenService.isRunning)
            .put("mode", prefs.getString(ZikrLockscreenService.KEY_MODE, "morning") ?: "morning")
            .put("index", prefs.getInt(ZikrLockscreenService.KEY_INDEX, 0))
            .put("count", prefs.getInt(ZikrLockscreenService.KEY_COUNT, 0))
            .put("finished", prefs.getBoolean(ZikrLockscreenService.KEY_FINISHED, false))
        call.resolve(result)
    }

    private fun dispatchEvent(name: String, payload: JSObject) {
        notifyListeners(name, payload)
    }

    companion object {
        const val PREFS_NAME = "zikr_floating_prefs"
        const val KEY_COUNT = "count"
        const val KEY_OPACITY = "opacity"
        const val KEY_COLOR = "color"
        const val KEY_VIBRATION = "vibrationEnabled"
        const val KEY_POS_X = "posX"
        const val KEY_POS_Y = "posY"

        @Volatile
        var volumeCaptureActive: Boolean = false

        @Volatile
        private var instanceRef: WeakReference<ZikrNativePlugin>? = null

        private val mainHandler = Handler(Looper.getMainLooper())
        private val updateExecutor = Executors.newSingleThreadExecutor()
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

        fun emitFloatingState(running: Boolean, count: Int) {
            mainHandler.post {
                instanceRef?.get()?.dispatchEvent(
                    "floatingZikrChanged",
                    JSObject()
                        .put("running", running)
                        .put("count", count)
                )
            }
        }

        fun emitLockscreenState(
            running: Boolean,
            mode: String,
            index: Int,
            count: Int,
            finished: Boolean
        ) {
            mainHandler.post {
                instanceRef?.get()?.dispatchEvent(
                    "lockscreenZikrChanged",
                    JSObject()
                        .put("running", running)
                        .put("mode", mode)
                        .put("index", index)
                        .put("count", count)
                        .put("finished", finished)
                )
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
