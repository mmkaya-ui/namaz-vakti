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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import app.namazvezikir.android.R
import app.namazvezikir.android.watch.Compass
import app.namazvezikir.android.watch.Heading
import app.namazvezikir.android.watch.Sky
import kotlin.math.abs
import kotlin.math.roundToInt

/** Bu kadar yakınsa kıble bulunmuş sayılır; bir kez bulununca titremede hemen kaybolmasın diye payı geniştir. */
private const val FOUND = 4.0
private const val LOST = 7.0

@Composable
fun QiblaScreen(close: () -> Unit) {
    val data = LocalWatch.current
    if (!data.hasPlace) return Screen { Label(word("noDataHow"), 192, 200, 26, Soft, FontWeight.Normal, 330) }
    val context = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val view = LocalView.current
    var pose by remember { mutableStateOf<Heading?>(null) }
    val compass = remember(data) { Compass(context, data.lat, data.lng) { pose = it } }
    val sun = Sky.sun(rememberNow(), data.lat, data.lng)
    val sunUsable = sun.altitude >= Sky.LOW_SUN && compass.hasGyro
    var bySun by remember { mutableStateOf(data.qiblaStart == "sun" || (!compass.hasCompass && data.qiblaStart != "compass")) }
    /** Güneş üstteyken dokunulduğunda: o anki güneş yönü ile jiroskop yönü arasındaki fark. */
    var locked by remember { mutableStateOf<Double?>(null) }
    val qibla = data.qibla

    DisposableEffect(compass, owner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) compass.start()
            if (event == Lifecycle.Event.ON_PAUSE) {
                compass.stop()
                // Sensör durunca jiroskopun başlangıcı değişebilir; güneş yeniden gösterilir.
                locked = null
            }
        }
        owner.lifecycle.addObserver(observer)
        view.keepScreenOn = true
        onDispose {
            owner.lifecycle.removeObserver(observer)
            compass.stop()
            view.keepScreenOn = false
        }
    }

    val gyro = pose?.gyro
    val heading = if (!bySun) pose?.north else locked?.let { l -> gyro?.let { Sky.turn(it + l) } }
    val gap = heading?.let { Sky.turnTo(it, qibla) }
    val error = pose?.error
    val metal = !bySun && pose?.metal == true
    val unsure = !bySun && (metal || pose?.needsCalibration == true || (error != null && error > 20))
    var found by remember { mutableStateOf(false) }
    val near = gap != null && !unsure && pose?.flat != false && abs(gap) <= if (found) LOST else FOUND
    LaunchedEffect(near) {
        if (near && !found) context.getSystemService(Vibrator::class.java)?.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 90, 70, 180), -1))
        found = near
    }

    val aiming = bySun && locked == null
    Screen(Modifier.verticalSwipe(down = close)) {
        // Kadran, güneş beklenirken güneş üstteymiş gibi çizilir; pusula yoksa kuzey üstte durur.
        Dial(
            top = heading ?: if (aiming && sunUsable) sun.azimuth else 0.0, qibla = qibla, sun = if (bySun && sunUsable) sun.azimuth else null,
            spread = if (bySun) 5.0 else (error ?: 6.0).coerceIn(3.0, 45.0), warn = unsure, found = near, arrow = if (aiming) Gold else if (near) Accent else White,
            letters = if (data.lang == "tr") "KDGB" else if (data.lang == "de") "NOSW" else "NESW"
        )
        val source = remember { MutableInteractionSource() }
        when {
            bySun && !sunUsable -> {
                Label(word("sunLow"), 192, 180, 34, White, FontWeight.SemiBold, 230)
                Label(word("sunLowHow"), 192, 214, 25, Soft, FontWeight.Normal, 230)
                if (compass.hasCompass) Pill(112, 238, 160, 50, word("useCompass"), Button, White, 25) { bySun = false }
            }
            aiming -> {
                Icon0(R.drawable.ic_sun, Gold)
                Label(word("sun1"), 192, 176, 32, White, FontWeight.SemiBold, 220)
                Label(word("sun2"), 192, 210, 32, White, FontWeight.SemiBold, 220)
                Label(word("sunShadow"), 192, 242, 22, Soft, FontWeight.Normal, 220)
                Label(word("sunTap"), 192, 272, 24, Gold, FontWeight.SemiBold, 200)
                Box(Modifier.fillMaxSize().clickable(source, null) { gyro?.let { locked = Sky.turnTo(it, sun.azimuth) } })
            }
            gap == null -> Label(if (compass.hasCompass) "…" else word("noCompass"), 192, 200, 34, White, FontWeight.SemiBold, 220)
            pose?.flat == false -> Label(word("flat"), 192, 204, 30, White, FontWeight.SemiBold, 224)
            unsure -> {
                Icon0(R.drawable.ic_warn, Color(0xFFFDBA74))
                Label(word(if (metal) "metal" else "calibrate"), 192, 188, 32, White, FontWeight.SemiBold, 224)
                val second = if (metal && error != null) word("error").replace("{n}", "${error.roundToInt()}") else word("calibrateHow")
                Label(second, 192, 222, 26, Color(0xFFFDBA74), FontWeight.SemiBold, 224)
                if (sunUsable) Pill(107, 244, 170, 52, word("useSun"), Gold, Color(0xFF3B2503), 25) { bySun = true }
            }
            near -> {
                Label(word("qibla"), 192, 196, 58, White, FontWeight.Bold, 210)
                Label("${qibla.roundToInt()}°", 192, 236, 32, White, FontWeight.Medium)
                Label(if (bySun) word("bySun") else error?.let { word("error").replace("{n}", "${it.roundToInt()}") }.orEmpty(), 192, 270, 24, Color(0xFFC8E9DB), FontWeight.Normal, 200)
            }
            else -> {
                Label("${abs(gap).roundToInt()}°", 196, 200, 84, White, FontWeight.Bold)
                Label(word(if (gap > 0) "right" else "leftTurn"), 192, 238, 29, White, FontWeight.Medium, 210)
                Label(if (bySun) word("bySun") else error?.let { word("error").replace("{n}", "${it.roundToInt()}") }.orEmpty(), 192, 272, 24, Soft, FontWeight.Normal, 200)
                if (!bySun && sunUsable) RoundButton(166, 284, 52, R.drawable.ic_sun, word("useSun"), Button, Gold, 28) { bySun = true }
                if (bySun) RoundButton(166, 284, 52, R.drawable.ic_sun, word("useSun"), Button, Gold, 28) { locked = null }
            }
        }
    }
}

@Composable
private fun Icon0(id: Int, color: Color) = At(166, 100, 52, 44) { Icon(id, 42, color) }

@Composable
private fun Dial(top: Double, qibla: Double, sun: Double?, spread: Double, warn: Boolean, found: Boolean, arrow: Color, letters: String) {
    Canvas(Modifier.fillMaxSize()) {
        scale(size.minDimension / 384f, Offset.Zero) {
            val middle = Offset(192f, 192f)
            if (found) drawCircle(Color(0xFF063D2B), 192f, middle)
            rotate(-top.toFloat(), middle) {
                // Dilim, o anki hata payı kadar geniştir.
                drawArc(
                    if (warn) Color(0xFF7A3B12) else Color(0xFF1F6B50), (qibla - 90 - spread).toFloat(), (2 * spread).toFloat(), false,
                    Offset(47f, 47f), Size(290f, 290f), style = Stroke(82f)
                )
                for (i in 0 until 72) rotate(i * 5f, middle) {
                    val major = i % 18 == 0
                    val mid = i % 6 == 0
                    drawLine(
                        if (major) Color.White else if (mid) Color(0xFF98A39E) else Color(0xFF4B5652),
                        Offset(192f, 6f), Offset(192f, if (major) 28f else if (mid) 22f else 15f), if (major) 4f else 2.5f, StrokeCap.Round
                    )
                }
                for (i in 0..3) rotate(i * 90f, middle) { letter(letters[i], if (i == 0) Color(0xFFFF9C8A) else Soft) }
                if (sun != null) rotate(sun.toFloat(), middle) { drawCircle(Gold, 25f, Offset(192f, 55f)); sunRays(Offset(192f, 55f)) }
                rotate(qibla.toFloat(), middle) { kaaba(Offset(192f, 55f)) }
            }
            val pointer = Path().apply { moveTo(192f, 2f); lineTo(205f, 28f); lineTo(179f, 28f); close() }
            drawPath(pointer, Color.Black, style = Stroke(6f))
            drawPath(pointer, arrow)
        }
    }
}

private fun DrawScope.letter(value: Char, color: Color) {
    val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
        this.color = android.graphics.Color.argb((color.alpha * 255).toInt(), (color.red * 255).toInt(), (color.green * 255).toInt(), (color.blue * 255).toInt())
        textSize = 26f
        textAlign = android.graphics.Paint.Align.CENTER
        typeface = android.graphics.Typeface.DEFAULT_BOLD
    }
    drawContext.canvas.nativeCanvas.drawText("$value", 192f, 57f, paint)
}

private fun DrawScope.kaaba(at: Offset) {
    drawCircle(Accent, 25f, at)
    drawRect(Color(0xFF0B0F0D), Offset(at.x - 12.5f, at.y - 13.5f), Size(25f, 27f))
    drawRect(Gold, Offset(at.x - 11.2f, at.y - 7.5f), Size(22.4f, 4.4f))
}

private fun DrawScope.sunRays(at: Offset) {
    drawCircle(Color(0xFF3B2503), 6f, at, style = Stroke(3f))
    for (i in 0 until 8) rotate(i * 45f, at) { drawLine(Color(0xFF3B2503), Offset(at.x, at.y - 15f), Offset(at.x, at.y - 11f), 3f, StrokeCap.Round) }
}
