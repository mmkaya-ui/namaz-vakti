package app.namazvezikir.android.watch.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.gestures.horizontalDrag
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.rotary.onRotaryScrollEvent
import androidx.compose.ui.layout.FirstBaseline
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.wear.compose.foundation.ExperimentalWearFoundationApi
import androidx.wear.compose.foundation.rememberActiveFocusRequester
import androidx.wear.compose.material.Text
import app.namazvezikir.android.watch.WatchData
import app.namazvezikir.android.watch.Words
import kotlinx.coroutines.delay
import kotlin.math.abs
import kotlin.math.roundToInt

val White = Color.White
val Soft = Color(0xFFB4C0BA)
val Accent = Color(0xFF34D399)
val Dark = Color(0xFF04140D)
val Card = Color(0xFF17201C)
val Button = Color(0xFF24332C)
val Gold = Color(0xFFFCD34D)
val HolyBack = Color(0xFF4A2A0C)
val HolyInk = Color(0xFFFDE68A)

val LocalWatch = compositionLocalOf<WatchData> { error("veri yok") }

@Composable
fun word(key: String): String = Words.get(LocalWatch.current.lang, key)

/** Çizimlerin birimi: ekran 384 birimdir (Pixel Watch 2'nin pikselleri). Büyük saatte her şey aynı oranda büyür. */
@Composable
fun unit(n: Float): Dp = (LocalConfiguration.current.screenWidthDp * n / 384f).dp

@Composable
fun unit(n: Int): Dp = unit(n.toFloat())

/** Yerleşimi sabit ekranlarda yazı: ortası [x], taban çizgisi [y]. [room] birimden genişse küçülür. */
@Composable
fun Label(value: String, x: Int, y: Int, size: Int, color: Color = White, weight: FontWeight = FontWeight.SemiBold, room: Int = 300) {
    val density = LocalDensity.current
    val measurer = rememberTextMeasurer()
    val base = with(density) { unit(size).toPx() }
    val limit = with(density) { unit(room).toPx() }
    val px = remember(value, base, limit, weight) {
        val width = measurer.measure(value, TextStyle(fontSize = with(density) { base.toSp() }, fontWeight = weight), softWrap = false).size.width
        if (width > limit) base * limit / width else base
    }
    val cx = with(density) { unit(x).roundToPx() }
    val cy = with(density) { unit(y).roundToPx() }
    Text(
        value, color = color, fontWeight = weight, fontSize = with(density) { px.toSp() }, maxLines = 1, softWrap = false,
        modifier = Modifier.layout { measurable, _ ->
            val p = measurable.measure(androidx.compose.ui.unit.Constraints())
            layout(0, 0) { p.place(cx - p.width / 2, cy - p[FirstBaseline]) }
        }
    )
}

/** [x],[y] sol üst köşeye [w]×[h] kutu koyar. */
@Composable
fun At(x: Int, y: Int, w: Int, h: Int, modifier: Modifier = Modifier, content: @Composable () -> Unit = {}) {
    val left = unit(x)
    val top = unit(y)
    Box(
        Modifier.layout { measurable, _ ->
            val p = measurable.measure(androidx.compose.ui.unit.Constraints())
            layout(0, 0) { p.place(left.roundToPx(), top.roundToPx()) }
        }.size(unit(w), unit(h)).then(modifier),
        contentAlignment = Alignment.Center
    ) { content() }
}

@Composable
fun Icon(id: Int, size: Int, color: Color = White) =
    Image(painterResource(id), null, Modifier.size(unit(size)), colorFilter = if (color == Color.Unspecified) null else ColorFilter.tint(color))

@Composable
fun Pill(x: Int, y: Int, w: Int, h: Int, label: String, back: Color, ink: Color, size: Int = 27, onClick: () -> Unit) {
    At(x, y, w, h, Modifier.clip(RoundedCornerShape(50)).background(back).clickable(role = Role.Button, onClick = onClick)) {
        Label0(label, size, ink, w - 28)
    }
}

/** Bulunduğu kutunun ortasında, [room] birime sığan tek satır. */
@Composable
fun Label0(value: String, size: Int, color: Color, room: Int, weight: FontWeight = FontWeight.Bold) {
    val density = LocalDensity.current
    val measurer = rememberTextMeasurer()
    val base = with(density) { unit(size).toPx() }
    val limit = with(density) { unit(room).toPx() }
    val px = remember(value, base, limit) {
        val width = measurer.measure(value, TextStyle(fontSize = with(density) { base.toSp() }, fontWeight = weight), softWrap = false).size.width
        if (width > limit) base * limit / width else base
    }
    Text(value, color = color, fontWeight = weight, fontSize = with(density) { px.toSp() }, maxLines = 1, softWrap = false)
}

@Composable
fun RoundButton(x: Int, y: Int, d: Int, icon: Int, label: String, back: Color = Button, ink: Color = White, iconSize: Int = d * 9 / 20, onClick: () -> Unit) {
    At(x, y, d, d, Modifier.clip(CircleShape).background(back).clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = label }) {
        Icon(icon, iconSize, ink)
    }
}

@Composable
fun Screen(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    Box(modifier.fillMaxSize().background(Color.Black)) { content() }
}

/** Parmak ekranın altıda biri kadar dikey kayınca, kaldırılması beklenmeden, bir kez çağrılır. */
@Composable
fun Modifier.verticalSwipe(up: () -> Unit = {}, down: () -> Unit = {}): Modifier {
    val onUp by rememberUpdatedState(up)
    val onDown by rememberUpdatedState(down)
    return pointerInput(Unit) {
        var sum = 0f
        var done = false
        detectVerticalDragGestures(onDragStart = { sum = 0f; done = false }) { _, by ->
            sum += by
            if (!done && abs(sum) > size.height / 6f) {
                done = true
                if (sum < 0) onUp() else onDown()
            }
        }
    }
}

/** Saatin tekerleği her [step] kadar dönünce bir kez çağrılır: ileri 1, geri -1. */
@OptIn(ExperimentalWearFoundationApi::class)
@Composable
fun Modifier.wheel(step: Float, turn: (Int) -> Unit): Modifier {
    val onTurn by rememberUpdatedState(turn)
    val focus = rememberActiveFocusRequester()
    val sum = remember { floatArrayOf(0f) }
    return onRotaryScrollEvent {
        sum[0] += it.verticalScrollPixels
        if (abs(sum[0]) > step) {
            onTurn(if (sum[0] > 0) 1 else -1)
            sum[0] = 0f
        }
        true
    }.focusRequester(focus).focusable()
}

/** 1 ile [max] arasında tam sayı seçilen yatay kaydırıcı. Parmak değdiği anda onundur; sağa çekince ekran kapanmaz. */
@Composable
fun Slider(x: Int, y: Int, w: Int, h: Int, value: Int, max: Int, label: String, change: (Int) -> Unit) {
    val onChange by rememberUpdatedState(change)
    val touch = Modifier.pointerInput(max) {
        val edge = size.height / 2f
        fun put(at: Float) = onChange(1 + ((at - edge) / (size.width - 2 * edge) * (max - 1)).roundToInt().coerceIn(0, max - 1))
        awaitEachGesture {
            val down = awaitFirstDown()
            down.consume()
            put(down.position.x)
            horizontalDrag(down.id) {
                it.consume()
                put(it.position.x)
            }
        }
    }
    val spoken = Modifier.semantics {
        contentDescription = label
        progressBarRangeInfo = ProgressBarRangeInfo(value.toFloat(), 1f..max.toFloat(), max - 2)
        setProgress { onChange(it.roundToInt().coerceIn(1, max)); true }
    }
    At(x, y, w, h, spoken.then(touch).drawBehind {
        val edge = size.height / 2f
        val at = edge + (size.width - 2 * edge) * (value - 1) / (max - 1)
        val thick = size.height * 0.26f
        drawLine(Button, Offset(edge, edge), Offset(size.width - edge, edge), thick, StrokeCap.Round)
        drawLine(Accent, Offset(edge, edge), Offset(at, edge), thick, StrokeCap.Round)
        drawCircle(White, size.height * 0.32f, Offset(at, edge))
    })
}

/** Ekran açıkken her dakika başında yenilenen saat. */
@Composable
fun rememberNow(): Long {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    val owner = LocalLifecycleOwner.current
    androidx.compose.runtime.LaunchedEffect(owner) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                now = System.currentTimeMillis()
                delay(60_000 - now % 60_000 + 30)
            }
        }
    }
    return now
}
