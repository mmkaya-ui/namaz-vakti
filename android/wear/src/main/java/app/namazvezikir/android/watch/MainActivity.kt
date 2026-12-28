package app.namazvezikir.android.watch

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.wear.compose.navigation.SwipeDismissableNavHost
import androidx.wear.compose.navigation.composable
import androidx.wear.compose.navigation.rememberSwipeDismissableNavController
import app.namazvezikir.android.watch.ui.AlarmEdit
import app.namazvezikir.android.watch.ui.AlarmLength
import app.namazvezikir.android.watch.ui.AlarmList
import app.namazvezikir.android.watch.ui.CounterScreen
import app.namazvezikir.android.watch.ui.DayScreen
import app.namazvezikir.android.watch.ui.LocalWatch
import app.namazvezikir.android.watch.ui.MainPages
import app.namazvezikir.android.watch.ui.NoData
import app.namazvezikir.android.watch.ui.PAGES
import app.namazvezikir.android.watch.ui.QiblaScreen
import app.namazvezikir.android.watch.ui.SkipList
import app.namazvezikir.android.widget.Prayer
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    /** Element veya kutucuktan gelen istek; açık uygulamada da o ekrana gider. */
    private var target by mutableStateOf<Pair<String, Long>?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val first = intent.getStringExtra(SCREEN)?.takeIf { it in SCREENS } ?: "home"
        PhoneLink.ask(this)
        setContent {
            val data by WatchStore.data(this).collectAsStateWithLifecycle()
            val watch = data
            if (watch == null) {
                NoData(WatchStore.lang(this)) { PhoneLink.ask(this) }
                return@setContent
            }
            CompositionLocalProvider(LocalWatch provides watch) {
                val nav = rememberSwipeDismissableNavController()
                val pager = rememberPagerState(initialPage = PAGES.indexOf(first).takeIf { it >= 0 } ?: PAGES.indexOf("home")) { PAGES.size }
                val scope = rememberCoroutineScope()
                LaunchedEffect(target) {
                    val screen = target?.first ?: return@LaunchedEffect
                    if (screen in PAGES) {
                        nav.popBackStack("home", false)
                        pager.scrollToPage(PAGES.indexOf(screen))
                    } else nav.navigate(screen) { popUpTo("home") }
                }
                SwipeDismissableNavHost(nav, startDestination = "home") {
                    composable("home") {
                        MainPages(pager) { screen ->
                            if (screen in PAGES) scope.launch { pager.animateScrollToPage(PAGES.indexOf(screen)) }
                            else nav.navigate(screen) { launchSingleTop = true }
                        }
                    }
                    composable("day/{day}") { DayScreen(it.arguments?.getString("day")?.toLongOrNull() ?: 0L) }
                    composable("alarms") { AlarmList(skip = { nav.navigate("skip") }, length = { nav.navigate("length") }, edit = { nav.navigate("alarm/${it.key}") }) }
                    composable("alarm/{prayer}") { entry ->
                        val prayer = Prayer.values().firstOrNull { it.key == entry.arguments?.getString("prayer") } ?: Prayer.FAJR
                        AlarmEdit(prayer, done = { nav.popBackStack() })
                    }
                    composable("skip") { SkipList() }
                    composable("length") { AlarmLength(done = { nav.popBackStack() }) }
                    composable("dhikr") { CounterScreen(close = { nav.popBackStack("home", false) }) }
                    composable("qibla") { QiblaScreen(close = { nav.popBackStack("home", false) }) }
                }
                LaunchedEffect(Unit) { if (first !in PAGES && target == null) nav.navigate(first) }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        intent.getStringExtra(SCREEN)?.takeIf { it in SCREENS }?.let { target = it to System.nanoTime() }
    }

    override fun onStart() {
        super.onStart()
        visible = true
        Refresh.all(this)
        RingService.ringing?.let { AlarmActivity.show(this, it) }
    }

    override fun onStop() {
        visible = false
        super.onStop()
    }

    companion object {
        var visible = false
            private set

        const val SCREEN = "ekran"
        private val SCREENS = setOf("home", "times", "calendar", "alarms", "qibla", "dhikr")

        fun pending(context: Context, screen: String, code: Int): PendingIntent = PendingIntent.getActivity(
            context, code, Intent(context, MainActivity::class.java).putExtra(SCREEN, screen).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }
}
