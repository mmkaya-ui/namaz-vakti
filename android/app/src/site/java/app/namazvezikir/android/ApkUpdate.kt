package app.namazvezikir.android

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/** Siteden kurulan sürüm kendi APK'sını indirip günceller. Play sürümünde bu dosyanın yerini src/play alır. */
object ApkUpdate {
    const val STORE = "site"
    private const val ALLOWED_HOST = "namazvezikir.app"

    private val main = Handler(Looper.getMainLooper())
    private val executor = Executors.newSingleThreadExecutor()
    private val downloading = AtomicBoolean(false)

    fun allowed(context: Context): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.O || context.packageManager.canRequestPackageInstalls()

    fun openPermission(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        context.startActivity(
            Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
    }

    fun start(
        context: Context,
        urlStr: String,
        progress: (Int, Long, Long) -> Unit,
        done: () -> Unit,
        failed: (String, String?) -> Unit
    ) {
        val parsed = try {
            Uri.parse(urlStr)
        } catch (_: Exception) {
            null
        }
        if (parsed == null || parsed.scheme != "https" || parsed.host != ALLOWED_HOST) return failed("INVALID_URL", null)
        if (!allowed(context)) return failed("INSTALL_PERMISSION_REQUIRED", null)
        if (!downloading.compareAndSet(false, true)) return failed("DOWNLOAD_IN_PROGRESS", null)

        val appContext = context.applicationContext
        executor.execute {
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
                                    progress(percent, downloadedBytes, totalBytes)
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

                    progress(100, downloadedBytes, if (totalBytes > 0) totalBytes else downloadedBytes)

                    main.post {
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
                            done()
                        } catch (e: Exception) {
                            failed("DOWNLOAD_FAILED", e.message ?: "Failed to launch installer")
                        }
                    }
                } finally {
                    conn?.disconnect()
                }
            } catch (e: Exception) {
                if (tmpFile.exists()) tmpFile.delete()
                main.post {
                    failed("DOWNLOAD_FAILED", e.message ?: "Download failed")
                }
            } finally {
                downloading.set(false)
            }
        }
    }
}
