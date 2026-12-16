package app.namazvezikir.android

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.lang.ref.WeakReference

@CapacitorPlugin(name = "ZikrNative")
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
    }
}
