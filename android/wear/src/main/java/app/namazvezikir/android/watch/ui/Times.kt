package app.namazvezikir.android.watch.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.PagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.sp
import androidx.wear.compose.foundation.ExperimentalWearFoundationApi
import androidx.wear.compose.foundation.HierarchicalFocusCoordinator
import androidx.wear.compose.foundation.lazy.ScalingLazyColumn
import androidx.wear.compose.foundation.lazy.ScalingLazyListScope
import androidx.wear.compose.foundation.lazy.ScalingLazyListState
import androidx.wear.compose.foundation.lazy.rememberScalingLazyListState
import androidx.wear.compose.material.PositionIndicator
import androidx.wear.compose.material.Scaffold
import androidx.wear.compose.material.Text
import androidx.wear.compose.material.TimeText
import androidx.wear.compose.material.TimeTextDefaults
import androidx.wear.compose.material.scrollAway
import app.namazvezikir.android.R
import app.namazvezikir.android.watch.Words
import app.namazvezikir.android.watch.clock
import app.namazvezikir.android.watch.minutesLeft
import app.namazvezikir.android.widget.Days
import app.namazvezikir.android.widget.Prayer

/** Veri henüz gelmediyse tek yapılacak iş telefonda uygulamayı açmaktır. */
@Composable
fun NoData(lang: String, retry: () -> Unit) = Screen {
    Column(Modifier.fillMaxSize().padding(horizontal = unit(44)), Arrangement.Center, Alignment.CenterHorizontally) {
        Icon(R.drawable.ic_stat_zikr, 58, Accent)
        Spacer(Modifier.height(unit(10)))
        Text(Words.get(lang, "noData"), color = White, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, textAlign = TextAlign.Center)
        Spacer(Modifier.height(unit(6)))
        Text(Words.get(lang, "noDataHow"), color = Soft, fontSize = 13.sp, textAlign = TextAlign.Center)
        Spacer(Modifier.height(unit(16)))
        Box(Modifier.clip(RoundedCornerShape(50)).background(Accent).clickable(role = Role.Button, onClick = retry).padding(horizontal = unit(34), vertical = unit(15))) {
            Text(Words.get(lang, "retry"), color = Dark, fontWeight = FontWeight.Bold, fontSize = 14.sp)
        }
    }
}

/** Yan yana duran ekranlar, soldan sağa. */
val PAGES = listOf("times", "home", "calendar")

/** Ana ekran ortadadır: sağa kaydırınca bütün vakitler, sola kaydırınca takvim, yukarı kaydırınca kıble, aşağı kaydırınca zikir gelir. */
@OptIn(ExperimentalWearFoundationApi::class)
@Composable
fun MainPages(pager: PagerState, open: (String) -> Unit) = HorizontalPager(pager, Modifier.fillMaxSize().background(Color.Black)) { page ->
    // Tekerlek yalnızca görünen sayfayı çevirir.
    val active = pager.settledPage == page
    HierarchicalFocusCoordinator({ active }) {
        when (PAGES[page]) {
            "times" -> TimesList(edit = { open("alarm/${it.key}") })
            "calendar" -> CalendarScreen(openDay = { open("day/$it") })
            else -> Home(open)
        }
    }
}

@Composable
fun Home(open: (String) -> Unit) = Screen(Modifier.verticalSwipe(up = { open("qibla") }, down = { open("dhikr") })) {
    val data = LocalWatch.current
    val now = rememberNow()
    val at = data.now(now)
    val hijri = data.calendar?.hijriText(Days.of(now), false).orEmpty()
    Label(clock(now), 192, if (hijri.isEmpty()) 46 else 31, 25, Soft, FontWeight.Medium)
    Label(hijri, 192, 55, 22, Soft, FontWeight.Medium, 225)
    if (at == null) {
        Label(word("times"), 192, 110, 34)
        Label(word("stale"), 192, 160, 25, Soft, FontWeight.Normal, 330)
    } else {
        Label(data.name(at.next), 192, 97, 34, Accent)
        Label(clock(at.nextMs), 192, 171, 85, White, FontWeight.Bold)
        Label(word("left").replace("{t}", Words.span(data.lang, minutesLeft(now, at.nextMs))), 192, 206, 27, Soft, FontWeight.Normal)
    }
    RoundButton(54, 226, 76, R.drawable.ic_calendar, word("calendar")) { open("calendar") }
    RoundButton(154, 226, 76, R.drawable.ic_bell, word("alarm")) { open("alarms") }
    RoundButton(254, 226, 76, R.drawable.kaaba, word("qibla"), ink = Color.Unspecified, iconSize = 46) { open("qibla") }
    Pill(80, 310, 116, 46, word("times"), Card, White, 23) { open("times") }
    Pill(204, 310, 100, 46, word("dhikr"), Card, White, 23) { open("dhikr") }
    // İki yanda birer sayfa daha olduğunu gösterir.
    for (i in PAGES.indices) At(173 + i * 15, 368, 8, 8, Modifier.clip(CircleShape).background(if (PAGES[i] == "home") White else Color(0xFF5B6963)))
}

/** Parmakla ve tekerle kayan liste. */
@Composable
fun WheelList(state: ScalingLazyListState, content: ScalingLazyListScope.() -> Unit) {
    Scaffold(Modifier.background(Color.Black), positionIndicator = { PositionIndicator(state) }, timeText = { TimeText(Modifier.scrollAway(state), timeSource = TimeTextDefaults.timeSource("HH:mm")) }) {
        ScalingLazyColumn(
            Modifier.fillMaxSize(), state = state, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = unit(20), vertical = unit(60)),
            verticalArrangement = Arrangement.spacedBy(unit(8)), content = content
        )
    }
}

@Composable
fun ListTitle(text: String) = Text(text, color = White, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())

@Composable
fun TimesList(edit: (Prayer) -> Unit) {
    val data = LocalWatch.current
    val now = rememberNow()
    val at = data.now(now) ?: return Screen { Label(word("stale"), 192, 192, 25, Soft, FontWeight.Normal, 340) }
    val today = data.times(Days.of(now))
    val state = rememberScalingLazyListState(initialCenterItemIndex = 1 + data.shown.indexOf(at.next))
    WheelList(state) {
        item { ListTitle(word("times")) }
        for (p in data.shown) item {
            val on = p == at.next
            val ms = if (on) at.nextMs else today?.let { p.at(it) } ?: return@item
            val ink = if (on) Dark else if (ms <= now) Color(0xFFA9B5AF) else White
            Column(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(unit(34))).background(if (on) Accent else Card)
                    .clickable(role = Role.Button) { edit(p) }.padding(horizontal = unit(28), vertical = unit(if (on) 14 else 12))
            ) {
                Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                    Text(data.name(p), Modifier.weight(1f, false), color = ink, fontWeight = FontWeight.SemiBold, fontSize = if (on) 17.sp else 15.sp, maxLines = 1)
                    Text(clock(ms), color = ink, fontWeight = FontWeight.Bold, fontSize = if (on) 21.sp else 16.sp, maxLines = 1)
                }
                if (on) Text(word("left").replace("{t}", Words.span(data.lang, minutesLeft(now, ms))), color = ink, fontWeight = FontWeight.Medium, fontSize = 14.sp)
            }
        }
        if (data.location.isNotBlank()) item {
            Text(data.location, Modifier.widthIn(max = unit(260)), color = Soft, fontSize = 12.sp, textAlign = TextAlign.Center, maxLines = 2)
        }
    }
}
