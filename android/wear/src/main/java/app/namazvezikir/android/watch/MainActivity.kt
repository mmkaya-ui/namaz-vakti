package app.namazvezikir.android.watch

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.wear.compose.navigation.SwipeDismissableNavHost
import androidx.wear.compose.navigation.composable
import androidx.wear.compose.navigation.rememberSwipeDismissableNavController
import app.namazvezikir.android.watch.ui.AlarmEdit
import app.namazvezikir.android.watch.ui.AlarmList
import app.namazvezikir.android.watch.ui.CalendarScreen
import app.namazvezikir.android.watch.ui.DayScreen
import app.namazvezikir.android.watch.ui.Home
import app.namazvezikir.android.watch.ui.LocalWatch
import app.namazvezikir.android.watch.ui.NoData
import app.namazvezikir.android.watch.ui.QiblaScreen
import app.namazvezikir.android.watch.ui.TimesList
import app.namazvezikir.android.widget.Prayer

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
                LaunchedEffect(target) { target?.let { nav.navigate(it.first) { popUpTo("home") } } }
                SwipeDismissableNavHost(nav, startDestination = "home") {
                    composable("home") { Home(open = { nav.navigate(it) }) }
                    composable("times") { TimesList(edit = { nav.navigate("alarm/${it.key}") }) }
                    composable("calendar") { CalendarScreen(openDay = { nav.navigate("day/$it") }) }
                    composable("day/{day}") { DayScreen(it.arguments?.getString("day")?.toLongOrNull() ?: 0L) }
                    composable("alarms") { AlarmList(edit = { nav.navigate("alarm/${it.key}") }) }
                    composable("alarm/{prayer}") { entry ->
                        val prayer = Prayer.values().firstOrNull { it.key == entry.arguments?.getString("prayer") } ?: Prayer.FAJR
                        AlarmEdit(prayer, done = { nav.popBackStack() })
                    }
                    composable("qibla") { QiblaScreen() }
                }
                LaunchedEffect(Unit) { if (first != "home" && target == null) nav.navigate(first) }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        intent.getStringExtra(SCREEN)?.takeIf { it in SCREENS }?.let { target = it to System.nanoTime() }
    }

    override fun onStart() {
        super.onStart()
        Refresh.all(this)
        RingService.ringing?.let { AlarmActivity.show(this, it) }
    }

    companion object {
        const val SCREEN = "ekran"
        private val SCREENS = setOf("home", "times", "calendar", "alarms", "qibla")

        fun pending(context: Context, screen: String, code: Int): PendingIntent = PendingIntent.getActivity(
            context, code, Intent(context, MainActivity::class.java).putExtra(SCREEN, screen).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }
}
