package app.namazvezikir.android.watch.ui

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.wear.compose.foundation.lazy.rememberScalingLazyListState
import androidx.wear.compose.material.Text
import app.namazvezikir.android.R
import app.namazvezikir.android.watch.PrayerAlarm
import app.namazvezikir.android.watch.RingLength
import app.namazvezikir.android.watch.WatchStore
import app.namazvezikir.android.watch.Words
import app.namazvezikir.android.watch.clock
import app.namazvezikir.android.widget.Days
import app.namazvezikir.android.widget.Prayer

@Composable
private fun beforeText(minutes: Int): String = if (minutes == 0) word("atTime") else word("beforeN").replace("{n}", "$minutes")

/** Bildirim izni: yoksa alarm titrer ama ekranda görünmez. */
@Composable
private fun rememberNotify(): Pair<Boolean, () -> Unit> {
    val context = LocalContext.current
    fun granted() = Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    var ok by remember { mutableStateOf(granted()) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok = granted() }
    return ok to { if (Build.VERSION.SDK_INT >= 33 && !ok) ask.launch(Manifest.permission.POST_NOTIFICATIONS) }
}

@Composable
fun AlarmList(skip: () -> Unit, length: () -> Unit, edit: (Prayer) -> Unit) {
    val data = LocalWatch.current
    val context = LocalContext.current
    val alarms by WatchStore.alarms.collectAsStateWithLifecycle()
    val (allowed, ask) = rememberNotify()
    val now = rememberNow()
    WheelList(rememberScalingLazyListState(initialCenterItemIndex = 1)) {
        item { ListTitle(word("alarm")) }
        if (!allowed && alarms.minutes.isNotEmpty()) item {
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(unit(34))).background(HolyBack).clickable(onClick = ask).padding(unit(20)), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(word("allowAlarm"), color = HolyInk, fontSize = 13.sp, textAlign = TextAlign.Center)
                Text(word("allow"), color = HolyInk, fontWeight = FontWeight.Bold, fontSize = 14.sp)
            }
        }
        if (alarms.minutes.isNotEmpty()) item {
            Box(Modifier.clip(RoundedCornerShape(50)).background(Button).clickable(role = Role.Button, onClick = skip).padding(horizontal = unit(34), vertical = unit(15))) {
                Text(word("skip"), color = White, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            }
        }
        // Kuşluk gösterilmese de alarmı telefondan gelmiş olabilir; kapatılabilsin.
        for (p in Prayer.values().filter { it in data.shown || it in alarms.minutes || it in alarms.known }) item {
            val minutes = alarms.minutes[p]
            val silent = minutes != null && data.nextTime(p, minutes, now)?.let { alarms.skips(p, it) } == true
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(unit(38))).background(Card), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f).clickable(role = Role.Button) { edit(p) }.padding(start = unit(26), top = unit(12), bottom = unit(12))) {
                    Text(data.shortName(p), color = White, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, maxLines = 1)
                    Text(if (minutes == null) word("off") else if (silent) word("skipped") else beforeText(minutes), color = if (silent) Gold else Soft, fontSize = 12.sp, maxLines = 1)
                }
                Switch(minutes != null, data.name(p)) { on ->
                    if (on) ask()
                    WatchStore.setAlarm(context, p, alarms.lastMinutes(p), on)
                    PrayerAlarm.schedule(context)
                }
            }
        }
        item {
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(unit(38))).background(Card).clickable(role = Role.Button, onClick = length).padding(horizontal = unit(26), vertical = unit(12))) {
                Text(word("length"), color = White, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, maxLines = 1)
                val long = Words.seconds(data.lang, RingLength.totalMs(alarms.ring, alarms.repeats))
                Text(word("repeat").replace("{n}", "${alarms.repeats}").replace("{t}", long), color = Soft, fontSize = 12.sp, maxLines = 1)
            }
        }
    }
}

/** Açık alarmların sıradaki çalışları. Kapatılan yalnızca o sefer çalmaz, sonra kendiliğinden sürer. */
@Composable
fun SkipList() {
    val data = LocalWatch.current
    val context = LocalContext.current
    val alarms by WatchStore.alarms.collectAsStateWithLifecycle()
    val now = rememberNow()
    val coming = alarms.minutes.mapNotNull { (p, before) -> data.nextTime(p, before, now)?.let { Triple(p, it, it - before * 60_000L) } }.sortedBy { it.third }
    WheelList(rememberScalingLazyListState(initialCenterItemIndex = 1)) {
        item { ListTitle(word("skip")) }
        item { Text(word("skipHow"), Modifier.padding(horizontal = unit(24)), color = Soft, fontSize = 12.sp, textAlign = TextAlign.Center) }
        for ((p, prayerMs, ringMs) in coming) item {
            val silent = alarms.skips(p, prayerMs)
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(unit(38))).background(Card), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f).padding(start = unit(26), top = unit(12), bottom = unit(12))) {
                    Text(data.shortName(p), color = White, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, maxLines = 1)
                    val day = word(if (Days.of(ringMs) == Days.of(now)) "today" else "tomorrow")
                    Text(if (silent) word("skipped") else "$day ${clock(ringMs)}", color = if (silent) Gold else Soft, fontSize = 12.sp, maxLines = 1)
                }
                Switch(!silent, data.name(p)) { on ->
                    WatchStore.setSkip(context, p, prayerMs, !on)
                    PrayerAlarm.schedule(context)
                }
            }
        }
    }
}

@Composable
private fun Switch(on: Boolean, label: String, change: (Boolean) -> Unit) {
    Box(
        Modifier.toggleable(on, role = Role.Switch) { change(it) }.semantics { contentDescription = label }.padding(horizontal = unit(20), vertical = unit(24))
    ) {
        Box(Modifier.size(unit(60), unit(34)).clip(CircleShape).background(if (on) Accent else Color(0xFF4B5652)).padding(unit(4)), if (on) Alignment.CenterEnd else Alignment.CenterStart) {
            Box(Modifier.size(unit(26)).clip(CircleShape).background(if (on) Dark else Color(0xFFD5DCD8)))
        }
    }
}

private val STEPS = listOf(0, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180)
private val RINGS = listOf("both", "vibrate", "sound")

@Composable
fun AlarmEdit(prayer: Prayer, done: () -> Unit) {
    val data = LocalWatch.current
    val context = LocalContext.current
    val saved = WatchStore.alarms.value
    var minutes by remember { mutableIntStateOf(saved.lastMinutes(prayer)) }
    var ring by remember { mutableStateOf(saved.ring) }
    val (_, ask) = rememberNotify()
    val now = rememberNow()
    val at = data.nextTime(prayer, minutes, now) ?: return
    fun change(by: Int) {
        minutes = if (by > 0) STEPS.firstOrNull { it > minutes } ?: STEPS.last() else STEPS.lastOrNull { it < minutes } ?: 0
    }
    Screen(Modifier.wheel(60f) { change(it) }) {
        Label("${data.name(prayer)} ${clock(at)}", 192, 58, 27, Soft, FontWeight.Medium, 220)
        Label("$minutes", 192, 158, 84, White, FontWeight.Bold, 160)
        Label(if (minutes == 0) word("atTime") else word("before"), 192, 194, 26, Soft, FontWeight.Normal, 180)
        RoundButton(34, 110, 72, R.drawable.ic_minus, word("less"), iconSize = 40) { change(-1) }
        RoundButton(278, 110, 72, R.drawable.ic_plus, word("more"), iconSize = 40) { change(1) }
        Label(word("ringsAt").replace("{t}", clock(at - minutes * 60_000L)), 192, 232, 26, Accent, FontWeight.SemiBold, 320)
        Pill(64, 250, 256, 48, word(ring), Card, White, 24) { ring = RINGS[(RINGS.indexOf(ring) + 1) % RINGS.size] }
        Pill(116, 306, 152, 50, word("set"), Accent, Dark, 27) {
            ask()
            WatchStore.setRing(context, ring)
            WatchStore.setAlarm(context, prayer, minutes, true)
            PrayerAlarm.schedule(context)
            done()
        }
    }
}

/** Alarmın kaç kez çalacağı: kaydırıcı, düğmeler ya da tekerlek. Seçim hemen saklanır. */
@Composable
fun AlarmLength(done: () -> Unit) {
    val data = LocalWatch.current
    val context = LocalContext.current
    val alarms by WatchStore.alarms.collectAsStateWithLifecycle()
    val n = alarms.repeats
    fun put(to: Int) {
        if (to in 1..RingLength.MAX && to != WatchStore.alarms.value.repeats) WatchStore.setRepeats(context, to)
    }
    Screen(Modifier.wheel(60f) { put(WatchStore.alarms.value.repeats + it) }) {
        Label(word("length"), 192, 58, 27, Soft, FontWeight.Medium, 220)
        Label("$n", 192, 150, 80, White, FontWeight.Bold, 160)
        Label(word(if (n == 1) "times1" else "timesN"), 192, 184, 26, Soft, FontWeight.Normal, 160)
        RoundButton(34, 100, 72, R.drawable.ic_minus, word("less"), iconSize = 40) { put(n - 1) }
        RoundButton(278, 100, 72, R.drawable.ic_plus, word("more"), iconSize = 40) { put(n + 1) }
        Slider(42, 196, 300, 56, n, RingLength.MAX, word("length")) { put(it) }
        Label(word("about").replace("{t}", Words.seconds(data.lang, RingLength.totalMs(alarms.ring, n))), 192, 282, 26, Accent, FontWeight.SemiBold, 270)
        Pill(116, 306, 152, 50, word("done"), Accent, Dark, 27, done)
    }
}
