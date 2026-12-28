package app.namazvezikir.android.watch

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.view.KeyEvent
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.font.FontWeight
import app.namazvezikir.android.R
import app.namazvezikir.android.watch.ui.Accent
import app.namazvezikir.android.watch.ui.Button
import app.namazvezikir.android.watch.ui.Dark
import app.namazvezikir.android.watch.ui.Label
import app.namazvezikir.android.watch.ui.Pill
import app.namazvezikir.android.watch.ui.RoundButton
import app.namazvezikir.android.watch.ui.Screen
import app.namazvezikir.android.watch.ui.Soft
import app.namazvezikir.android.watch.ui.White

/** Alarm çalarken açılan ekran. Ekrandan nasıl çıkılırsa çıkılsın (tuş, kaydırma, geri) alarm susar. */
class AlarmActivity : ComponentActivity() {
    private var shown by mutableStateOf<Ring?>(null)
    private var answered = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setShowWhenLocked(true)
        setTurnScreenOn(true)
        shown = Ring.of(intent) ?: return finish()
        open = this
        val data = WatchStore.data(this).value
        val lang = WatchStore.lang(this)
        setContent {
            val ring = shown ?: return@setContent
            val now = System.currentTimeMillis()
            Screen {
                RoundButton(160, 34, 64, R.drawable.ic_bell, Words.get(lang, "alarm"), Accent, Dark, 34) {}
                Label(ring.title(data, now), 192, 146, 42, White, FontWeight.Bold, 330)
                Label(ring.detail(data, now), 192, 184, 27, Soft, FontWeight.Normal, 320)
                Pill(44, 212, 296, 60, Words.get(lang, "stop"), Accent, Dark, 29) { act(RingService.STOP) }
                Pill(82, 284, 220, 54, Words.get(lang, "snooze"), Button, White, 27) { act(RingService.SNOOZE) }
            }
        }
    }

    /** Ekran açıkken başka bir alarm çalarsa onu gösterir. */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        Ring.of(intent)?.let { shown = it }
    }

    override fun onResume() {
        super.onResume()
        visible = true
        RingService.seen(this)
    }

    override fun onPause() {
        visible = false
        super.onPause()
    }

    private fun act(action: String) {
        answer(action)
        finish()
    }

    private fun answer(action: String) {
        if (answered || RingService.ringing == null) return
        answered = true
        RingService.send(this, action)
    }

    /** Geri tuşu ve kaydırarak kapatma da buradan geçer. */
    override fun finish() {
        answer(RingService.STOP)
        super.finish()
    }

    /** Saatin ana tuşu uygulamaya haber vermeden kadrana döner; ekrandan kullanıcının çıktığı buradan anlaşılır. */
    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        act(RingService.STOP)
    }

    /** Uygulamaya iletilen diğer tuşlar: bazı saatlerde ikinci, üçüncü tuş. */
    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode !in KeyEvent.KEYCODE_STEM_PRIMARY..KeyEvent.KEYCODE_STEM_3) return super.onKeyDown(keyCode, event)
        act(RingService.STOP)
        return true
    }

    override fun onDestroy() {
        if (open === this) open = null
        super.onDestroy()
    }

    companion object {
        private var open: AlarmActivity? = null

        var visible = false
            private set

        private fun intent(context: Context, ring: Ring) = ring.put(Intent(context, AlarmActivity::class.java))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_NO_USER_ACTION)

        fun pending(context: Context, ring: Ring): PendingIntent =
            PendingIntent.getActivity(context, 7, intent(context, ring), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

        /** Sistem arka plandan ekran açmaya izin vermezse bildirim görünür; ona dokununca açılır. */
        fun show(context: Context, ring: Ring) {
            try {
                context.startActivity(intent(context, ring))
            } catch (_: Exception) {
                // Bildirim yeter.
            }
        }

        fun close() {
            open?.finish()
        }
    }
}
