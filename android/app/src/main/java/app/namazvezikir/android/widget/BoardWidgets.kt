package app.namazvezikir.android.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.graphics.Paint
import android.view.Gravity
import android.widget.RemoteViews
import app.namazvezikir.android.R
import app.namazvezikir.android.Txt

/** [Board] üzerine çizilen widget'lar. Her yazının kendi dokunma alanı vardır. */
abstract class BoardWidget : BaseWidget() {
    protected abstract fun paint(frame: WidgetFrame, board: Board, scene: Scene): Tap

    override fun render(frame: WidgetFrame): RemoteViews {
        val scene = scene(frame) ?: return PrayerTimesWidget.emptyPrayer(frame)
        val board = Board(frame.width, frame.height, frame.context.resources.displayMetrics.density, frame.style, frame.ratio)
        // Alanların dışına dokununca widget'ın asıl ekranı açılır.
        val main = paint(frame, board, scene)
        val v = frame.views(R.layout.widget_board)
        v.setImageViewBitmap(R.id.board_image, board.bitmap)
        v.setContentDescription(R.id.board_image, board.spoken)
        v.setOnClickPendingIntent(R.id.widget_root, intent(frame, main, scene.today))
        v.removeAllViews(R.id.board_layers)
        for (live in board.live) v.addView(R.id.board_layers, slot(frame, board, live))
        for (zone in board.zones) v.addView(R.id.board_layers, hit(frame, board, zone, scene.today))
        return v
    }

    /** Canlı yazıyı, resimde kendisine ayrılan yere oranla yerleştirir. */
    private fun slot(frame: WidgetFrame, board: Board, live: Live): RemoteViews {
        val (side, width) = when (live.align) {
            Paint.Align.RIGHT -> Gravity.LEFT to live.x
            Paint.Align.CENTER -> around(live.x, board.w, Gravity.LEFT, Gravity.RIGHT)
            else -> Gravity.RIGHT to board.w - live.x
        }
        val (edge, height) = around(live.middle, board.h, Gravity.TOP, Gravity.BOTTOM)
        val align = when (live.align) {
            Paint.Align.RIGHT -> Gravity.RIGHT
            Paint.Align.CENTER -> Gravity.CENTER_HORIZONTAL
            else -> Gravity.LEFT
        }
        return RemoteViews(frame.context.packageName, R.layout.widget_board_slot).apply {
            setInt(R.id.slot_height, "setGravity", edge)
            setFloat(R.id.slot_height, "setWeightSum", board.h / height)
            setInt(R.id.slot_width, "setGravity", side)
            setFloat(R.id.slot_width, "setWeightSum", board.w / width)
            setInt(R.id.board_slot, "setGravity", align or Gravity.CENTER_VERTICAL)
            addView(R.id.board_slot, if (live.targetMs == null) frame.clock(live.color, live.sizePx) else frame.timer(live.targetMs, live.color, live.sizePx))
        }
    }

    /** Ortası [middle] olan ve bir kenara yaslanan en geniş kutu: yaslandığı kenar ve uzunluğu. */
    private fun around(middle: Float, total: Float, start: Int, end: Int): Pair<Int, Float> =
        if (middle * 2 <= total) start to (middle * 2).coerceAtLeast(1f) else end to ((total - middle) * 2).coerceAtLeast(1f)

    private fun hit(frame: WidgetFrame, board: Board, zone: Zone, today: Long) =
        RemoteViews(frame.context.packageName, R.layout.widget_board_zone).apply {
            val b = zone.box
            setViewPadding(R.id.zone_box, b.left.toInt(), b.top.toInt(), (board.w - b.right).toInt(), (board.h - b.bottom).toInt())
            setContentDescription(R.id.zone_hit, zone.label)
            setOnClickPendingIntent(R.id.zone_hit, intent(frame, zone.tap, today))
        }

    private fun intent(frame: WidgetFrame, tap: Tap, today: Long): PendingIntent = when (tap) {
        Tap.CLOCK -> PhoneApps.openClock(frame.context)
        Tap.PHONE_CALENDAR -> PhoneApps.openCalendar(frame.context, today)
        Tap.MONTH -> openApp(frame.context, 33, "times", "calendar-month")
        Tap.TIMETABLE -> openApp(frame.context, 33, "times", "calendar-table")
        Tap.HOLY_DAYS -> openApp(frame.context, 33, "times", "calendar-days")
        Tap.TIMES -> openApp(frame.context, 31, "times")
        Tap.PREVIOUS -> CalendarWidget.turn(frame.context, frame.id, -1)
        Tap.NEXT -> CalendarWidget.turn(frame.context, frame.id, 1)
    }

    private fun scene(f: WidgetFrame): Scene? {
        val now = System.currentTimeMillis()
        val data = WidgetStore.data(f.context) ?: return null
        val calendar = data.calendar ?: return null
        val today = Days.of(now)
        val times = data.times(today) ?: return null
        if (calendar.of(today) == null) return null
        // Kuşluk bu widget'larda gösterilmediği için geri sayım da onda durmaz.
        val state = PrayerTimeline.at(data.days, now, setOf(Prayer.DUHA)) ?: return null
        val word = { key: String -> Txt.get(data.lang, key) }
        val fasting = calendar.fasting(today, data.times(today - 1), times, data.times(today + 1), now)
        val target = if (fasting != null) {
            val fajr = data.name(Prayer.FAJR)
            val iftar = word("iftar")
            Target(
                word(if (fasting.iftar) "untilIftar" else "untilImsak"), if (fasting.iftar) iftar else fajr,
                fasting.toMs, fasting.fraction(now), if (fasting.iftar) fajr else iftar, fasting.fromMs, true
            )
        } else {
            Target(data.until(state.next), data.name(state.next), state.nextMs, state.fraction(now), data.name(state.current), state.sinceMs, false)
        }
        return Scene(
            now, today, data.location, calendar, state, target, data::times, data::name, data::columnName, data::until, word,
            f.config.monthShift(today), f.config.tiny, BaseWidget::time
        )
    }
}

/** Ramazan'da iftara ve imsaka, diğer zamanlarda sıradaki vakte kalan süre; beş günlük imsakiye. */
class RamadanWidget : BoardWidget() {
    override fun paint(frame: WidgetFrame, board: Board, scene: Scene): Tap {
        val look = Look.pick(KEY, frame.config.look, frame.width, frame.height)
        Looks(board, scene).draw(look)
        return if (look == Look.DAYS) Tap.TIMETABLE else Tap.TIMES
    }

    companion object {
        const val KEY = "ramadan"
    }
}

/** Hicri takvim: tarih, hafta, ay, sıradaki mübarek günler. */
class CalendarWidget : BoardWidget() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == ACTION_TURN) {
            val app = context.applicationContext
            val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0)
            WidgetConfig.of(app, id).turnMonth(Days.of(System.currentTimeMillis()), intent.getIntExtra(EXTRA_BY, 0))
            draw(app, AppWidgetManager.getInstance(app), id)
            return
        }
        super.onReceive(context, intent)
    }

    override fun paint(frame: WidgetFrame, board: Board, scene: Scene): Tap {
        val look = Look.pick(KEY, frame.config.look, frame.width, frame.height)
        Looks(board, scene).draw(look)
        return when (look) {
            Look.LIST, Look.NEXT_DAY -> Tap.HOLY_DAYS
            Look.TIMES -> Tap.TIMES
            else -> Tap.MONTH
        }
    }

    companion object {
        const val KEY = "calendar"
        private const val ACTION_TURN = "app.namazvezikir.android.WIDGET_TURN_MONTH"
        private const val EXTRA_BY = "by"

        fun turn(context: Context, id: Int, by: Int): PendingIntent = PendingIntent.getBroadcast(
            context,
            id * 2 + if (by > 0) 1 else 0,
            Intent(context, CalendarWidget::class.java).setAction(ACTION_TURN)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id).putExtra(EXTRA_BY, by),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }
}

/** Saat, hicri ve miladi tarih; büyüdükçe sonraki vakit ve günün vakitleri. */
class ClockWidget : BoardWidget() {
    override fun paint(frame: WidgetFrame, board: Board, scene: Scene): Tap {
        Looks(board, scene).clock()
        return Tap.TIMES
    }

    companion object {
        const val KEY = "clock"
    }
}
