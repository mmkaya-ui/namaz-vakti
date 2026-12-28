package app.namazvezikir.android

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.KeyEvent
import android.view.View
import androidx.activity.OnBackPressedCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(ZikrNativePlugin::class.java)
        if (savedInstanceState == null) readLaunchTarget(intent)
        super.onCreate(savedInstanceState)
        onBackPressedDispatcher.addCallback(this, backButton)
        keepClearOfBars()
    }

    /**
     * Android 15'ten beri uygulama, durum ve gezinme çubuklarının altına da çizilir. Ekran çubukların ve
     * klavyenin dışında kalır; çubukların arkasında uygulamanın kendi zemin rengi görünür.
     */
    private fun keepClearOfBars() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(android.R.id.content)) { view, insets ->
            val edge = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime()
            )
            view.setPadding(edge.left, edge.top, edge.right, edge.bottom)
            WindowInsetsCompat.CONSUMED
        }
        paintBars(getPreferences(Context.MODE_PRIVATE).getBoolean(KEY_DARK, false))
    }

    /** Çubukların zemini ve simge rengi, uygulamanın açık veya koyu temasına uyar. */
    fun paintBars(dark: Boolean) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return
        getPreferences(Context.MODE_PRIVATE).edit().putBoolean(KEY_DARK, dark).apply()
        findViewById<View>(android.R.id.content).setBackgroundColor(if (dark) Color.BLACK else LIGHT)
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = !dark
            isAppearanceLightNavigationBars = !dark
        }
    }

    /** Geri tuşunu önce ekrana sorar: pencere, takvim veya sekme kapanır; kapanacak bir şey yoksa uygulamadan çıkılır. */
    private val backButton = object : OnBackPressedCallback(true) {
        private var asking = false

        override fun handleOnBackPressed() {
            val web = bridge?.webView
            // Ekran önceki basışa cevap veremediyse kullanıcı uygulamada hapsolmasın.
            if (web == null || asking) return leave()
            asking = true
            web.evaluateJavascript("window.namazVeZikirBack ? window.namazVeZikirBack() : false") { handled ->
                asking = false
                if (handled != "true") leave()
            }
        }

        private fun leave() {
            asking = false
            isEnabled = false
            onBackPressedDispatcher.onBackPressed()
            isEnabled = true
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (readLaunchTarget(intent)) ZikrNativePlugin.emitLaunchTarget()
    }

    override fun onStart() {
        super.onStart()
        isVisible = true
    }

    override fun onStop() {
        isVisible = false
        super.onStop()
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (ZikrNativePlugin.volumeCaptureActive &&
            (event.keyCode == KeyEvent.KEYCODE_VOLUME_UP || event.keyCode == KeyEvent.KEYCODE_VOLUME_DOWN)
        ) {
            if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) {
                val direction = if (event.keyCode == KeyEvent.KEYCODE_VOLUME_UP) "up" else "down"
                ZikrNativePlugin.emitVolumeTap(direction)
            }
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    /** Widget veya bildirimden gelindiyse açılacak sekmeyi (ve Kur'an sayfasını) saklar. */
    private fun readLaunchTarget(intent: Intent?): Boolean {
        val tab = intent?.getStringExtra(EXTRA_TAB) ?: return false
        launchTab = tab
        launchMode = intent.getStringExtra(EXTRA_MODE)
        launchPage = intent.getIntExtra(EXTRA_PAGE, 0)
        return true
    }

    companion object {
        private const val KEY_DARK = "dark"
        private val LIGHT = Color.parseColor("#F8FAFC")

        const val EXTRA_TAB = "launch_tab"
        const val EXTRA_MODE = "launch_mode"
        const val EXTRA_PAGE = "launch_page"

        @Volatile
        var isVisible: Boolean = false
            private set

        @Volatile
        var launchTab: String? = null

        @Volatile
        var launchMode: String? = null

        @Volatile
        var launchPage: Int = 0
    }
}
