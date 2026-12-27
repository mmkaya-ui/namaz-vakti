package app.namazvezikir.android.watch

import androidx.concurrent.futures.ResolvableFuture
import androidx.wear.protolayout.ActionBuilders
import androidx.wear.protolayout.ColorBuilders.argb
import androidx.wear.protolayout.DeviceParametersBuilders.DeviceParameters
import androidx.wear.protolayout.DimensionBuilders.dp
import androidx.wear.protolayout.DimensionBuilders.expand
import androidx.wear.protolayout.DimensionBuilders.sp
import androidx.wear.protolayout.LayoutElementBuilders.Box
import androidx.wear.protolayout.LayoutElementBuilders.Column
import androidx.wear.protolayout.LayoutElementBuilders.FONT_WEIGHT_BOLD
import androidx.wear.protolayout.LayoutElementBuilders.FONT_WEIGHT_NORMAL
import androidx.wear.protolayout.LayoutElementBuilders.FontStyle
import androidx.wear.protolayout.LayoutElementBuilders.LayoutElement
import androidx.wear.protolayout.LayoutElementBuilders.Row
import androidx.wear.protolayout.LayoutElementBuilders.Spacer
import androidx.wear.protolayout.LayoutElementBuilders.Text
import androidx.wear.protolayout.ModifiersBuilders.Background
import androidx.wear.protolayout.ModifiersBuilders.Clickable
import androidx.wear.protolayout.ModifiersBuilders.Corner
import androidx.wear.protolayout.ModifiersBuilders.Modifiers
import androidx.wear.protolayout.ModifiersBuilders.Padding
import androidx.wear.protolayout.ResourceBuilders
import androidx.wear.protolayout.TimelineBuilders.Timeline
import androidx.wear.tiles.RequestBuilders
import androidx.wear.tiles.TileBuilders.Tile
import androidx.wear.tiles.TileService
import app.namazvezikir.android.widget.Days
import com.google.common.util.concurrent.ListenableFuture

/** Kadrandan yana kaydırınca açılan ekran. İki görünümü telefondaki "Saat" ayarından seçilir. */
class TimesTile : TileService() {
    override fun onTileResourcesRequest(request: RequestBuilders.ResourcesRequest): ListenableFuture<ResourceBuilders.Resources> =
        done(ResourceBuilders.Resources.Builder().setVersion("1").build())

    override fun onTileRequest(request: RequestBuilders.TileRequest): ListenableFuture<Tile> {
        val data = WatchStore.data(this).value
        val u = request.deviceConfiguration.screenWidthDp / 384f
        val font = request.deviceConfiguration.fontScale.takeIf { it > 0 } ?: 1f
        val now = System.currentTimeMillis()
        val at = data?.now(now)
        val page = Page(u, font)
        val body = when {
            data == null || at == null -> page.message(if (data == null) "noData" else "stale", WatchStore.lang(this))
            data.tileAll -> page.all(data, now)
            else -> page.next(data, now)
        }
        return done(
            Tile.Builder().setResourcesVersion("1")
                // Kalan dakika ekrandayken de doğru kalsın.
                .setFreshnessIntervalMillis(60_000 - now % 60_000 + 200)
                .setTileTimeline(Timeline.fromLayoutElement(page.root(body)))
                .build()
        )
    }

    private fun <T> done(value: T): ListenableFuture<T> = ResolvableFuture.create<T>().apply { set(value) }

    private inner class Page(val u: Float, val font: Float) {
        private fun text(value: String, size: Int, color: Int, bold: Boolean = false): LayoutElement = Text.Builder().setText(value).setMaxLines(2)
            // Yerleşim sabittir; büyük yazı ayarında taşmasın diye ölçek geri alınır.
            .setFontStyle(FontStyle.Builder().setSize(sp(size * u / font)).setColor(argb(color)).setWeight(if (bold) FONT_WEIGHT_BOLD else FONT_WEIGHT_NORMAL).build())
            .build()

        private fun gap(size: Int): LayoutElement = Spacer.Builder().setHeight(dp(size * u)).build()

        private fun open(screen: String) = Clickable.Builder().setId(screen).setOnClick(
            ActionBuilders.LaunchAction.Builder().setAndroidActivity(
                ActionBuilders.AndroidActivity.Builder().setPackageName(packageName).setClassName(MainActivity::class.java.name)
                    .addKeyToExtraMapping(MainActivity.SCREEN, ActionBuilders.stringExtra(screen)).build()
            ).build()
        ).build()

        fun root(body: LayoutElement): LayoutElement = Box.Builder().setWidth(expand()).setHeight(expand())
            .setModifiers(Modifiers.Builder().setClickable(open("home")).build()).addContent(body).build()

        fun message(key: String, lang: String): LayoutElement = Column.Builder().setWidth(dp(300 * u))
            .addContent(text(Words.get(lang, key), 30, WHITE, true)).addContent(gap(12)).addContent(text(Words.get(lang, "noDataHow"), 25, SOFT)).build()

        private fun cell(data: WatchData, p: app.namazvezikir.android.widget.Prayer, ms: Long, width: Int, on: Boolean): LayoutElement =
            Box.Builder().setWidth(dp(width * u)).setModifiers(
                Modifiers.Builder().setPadding(Padding.Builder().setTop(dp(5 * u)).setBottom(dp(5 * u)).build()).apply {
                    if (on) setBackground(Background.Builder().setColor(argb(ACCENT)).setCorner(Corner.Builder().setRadius(dp(20 * u)).build()).build())
                }.build()
            ).addContent(
                Column.Builder().addContent(text(data.shortName(p), if (data.shortName(p).length > 7) 21 else 25, if (on) DARK else SOFT, on))
                    .addContent(text(clock(ms), 32, if (on) DARK else WHITE, true)).build()
            ).build()

        private fun button(label: String, screen: String): LayoutElement = Box.Builder().setHeight(dp(48 * u)).setWidth(dp(120 * u)).setModifiers(
            Modifiers.Builder().setClickable(open(screen))
                .setBackground(Background.Builder().setColor(argb(0xFF17241E.toInt())).setCorner(Corner.Builder().setRadius(dp(24 * u)).build()).build()).build()
        ).addContent(text(label, 26, ACCENT, true)).build()

        fun next(data: WatchData, now: Long): LayoutElement {
            val list = data.coming(now, 4)
            val (p, ms) = list[0]
            val row = Row.Builder()
            for ((q, t) in list.drop(1)) row.addContent(cell(data, q, t, 104, false))
            return Column.Builder()
                .addContent(text(Words.get(data.lang, "tile"), 24, SOFT)).addContent(gap(2))
                .addContent(text(data.name(p), 34, ACCENT, true))
                .addContent(text(clock(ms), 82, WHITE, true))
                .addContent(text(Words.get(data.lang, "left").replace("{t}", Words.span(data.lang, minutesLeft(now, ms))), 26, SOFT))
                .addContent(gap(4)).addContent(row.build()).addContent(gap(6))
                .addContent(button(Words.get(data.lang, "allShort"), "times")).build()
        }

        fun all(data: WatchData, now: Long): LayoutElement {
            val (next, ms) = data.coming(now, 1)[0]
            val today = data.times(Days.of(now))
            val column = Column.Builder()
                .addContent(text("${data.name(next)}, ${Words.span(data.lang, minutesLeft(now, ms))}", 27, ACCENT, true)).addContent(gap(10))
            for (chunk in data.shown.chunked(3)) {
                val row = Row.Builder()
                for (p in chunk) row.addContent(cell(data, p, if (p == next) ms else today?.let { p.at(it) } ?: ms, 108, p == next))
                column.addContent(row.build()).addContent(gap(4))
            }
            return column.build()
        }
    }

    private companion object {
        const val WHITE = 0xFFFFFFFF.toInt()
        const val SOFT = 0xFFB4C0BA.toInt()
        const val ACCENT = 0xFF34D399.toInt()
        const val DARK = 0xFF04140D.toInt()
    }
}
