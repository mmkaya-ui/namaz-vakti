package app.namazvezikir.android

import android.content.Intent
import android.os.Bundle
import android.view.KeyEvent
import androidx.activity.OnBackPressedCallback
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(ZikrNativePlugin::class.java)
        if (savedInstanceState == null) readLaunchTarget(intent)
        super.onCreate(savedInstanceState)
        onBackPressedDispatcher.addCallback(this, backButton)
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
