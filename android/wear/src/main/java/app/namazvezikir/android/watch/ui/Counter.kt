package app.namazvezikir.android.watch.ui

import android.os.VibrationEffect
import android.os.Vibrator
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import app.namazvezikir.android.R
import app.namazvezikir.android.watch.Dhikr
import app.namazvezikir.android.watch.WatchStore
import kotlinx.coroutines.delay

/** Ekran, son sayıştan sonra bu kadar açık kalır. */
private const val AWAKE_MS = 120_000L

/** Ekranın her yerine dokunmak ve tekerleği iki yana çevirmek sayar. Sayı sıfırlanana kadar saklanır. */
@Composable
fun CounterScreen(close: () -> Unit) {
    val context = LocalContext.current
    val view = LocalView.current
    val vibrator = remember { context.getSystemService(Vibrator::class.java) }
    var count by remember { mutableStateOf(WatchStore.dhikr(context)) }
    /** Yanlışlıkla sıfırlanan sayı; yeniden saymaya başlayana kadar geri alınabilir. */
    var erased by remember { mutableIntStateOf(0) }
    fun put(total: Int, target: Int = count.target) {
        count = Dhikr(total, target)
        WatchStore.setDhikr(context, count)
    }
    fun add() {
        erased = 0
        put(count.total + 1)
        vibrator?.vibrate(
            if (count.completes) VibrationEffect.createWaveform(longArrayOf(0, 160, 90, 320), -1)
            else VibrationEffect.createPredefined(VibrationEffect.EFFECT_CLICK)
        )
    }
    LaunchedEffect(count) {
        view.keepScreenOn = true
        delay(AWAKE_MS)
        view.keepScreenOn = false
    }
    DisposableEffect(Unit) { onDispose { view.keepScreenOn = false } }

    Screen(Modifier.verticalSwipe(up = close).wheel(60f) { add() }) {
        Canvas(Modifier.fillMaxSize()) {
            val line = size.minDimension * 12 / 384
            val area = Size(size.width - line, size.height - line)
            val corner = Offset(line / 2, line / 2)
            drawArc(Button, 0f, 360f, false, corner, area, style = Stroke(line))
            if (count.total > 0) drawArc(Accent, -90f, 360 * count.progress, false, corner, area, style = Stroke(line, cap = StrokeCap.Round))
        }
        val source = remember { MutableInteractionSource() }
        Box(Modifier.fillMaxSize().clickable(source, null, onClickLabel = word("count")) { add() })
        Label("${count.shown}", 192, 212, if (count.shown > 999) 96 else 124, if (count.completes) Accent else White, FontWeight.Bold, 300)
        if (count.total > count.shown) Label(word("total").replace("{n}", "${count.total}"), 192, 256, 27, Soft, FontWeight.Medium, 300)
        val target = if (count.target == 0) word("noTarget") else word("target").replace("{n}", "${count.target}")
        Pill(112, 44, 160, 50, target, Card, White, 25) { put(count.total, count.nextTarget()) }
        if (count.total > 0) {
            RoundButton(92, 280, 56, R.drawable.ic_minus, word("less"), Card, iconSize = 30) { put(count.total - 1) }
            Pill(156, 283, 136, 50, word("reset"), Card, White, 24) {
                erased = count.total
                put(0)
            }
        } else if (erased > 0) Pill(124, 283, 136, 50, word("undo"), Card, Accent, 24) { put(erased) }
    }
}
