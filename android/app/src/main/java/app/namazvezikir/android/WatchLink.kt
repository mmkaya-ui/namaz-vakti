package app.namazvezikir.android

import android.content.Context
import app.namazvezikir.android.widget.WidgetStore
import com.google.android.gms.tasks.Tasks
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.MessageEvent
import com.google.android.gms.wearable.PutDataRequest
import com.google.android.gms.wearable.Wearable
import com.google.android.gms.wearable.WearableListenerService
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.TimeUnit
import java.util.zip.GZIPOutputStream

/** Bağlı saate vakitleri, konumu ve saat ayarlarını yollar. İnternet kullanmaz; saat yoksa hiçbir şey yapmaz. */
object WatchLink {
    const val PATH_ASK = "/vakit-iste"
    private const val PATH_TIMES = "/vakitler"
    private const val CAPABILITY = "namaz_saat"
    private const val PREFS = "watch_link"
    private const val KEY_SETTINGS = "settings"
    private const val WAIT_S = 4L

    private fun prefs(context: Context) = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun saveSettings(context: Context, settings: JSONObject) {
        prefs(context).edit().putString(KEY_SETTINGS, settings.toString()).commit()
        push(context)
    }

    /** Saatin okuduğu metin. Sure adları saatte kullanılmaz. */
    fun payload(table: String, reminders: JSONObject, settings: String?): ByteArray {
        val o = JSONObject(table)
        o.remove("surahs")
        o.remove("since")
        o.put("reminders", reminders)
        if (settings != null) o.put("watch", JSONObject(settings))
        return ByteArrayOutputStream().also { out -> GZIPOutputStream(out).use { it.write(o.toString().toByteArray()) } }.toByteArray()
    }

    /** Aynı veri ikinci kez yollanmaz; saat uzaktaysa yeniden bağlanınca kendisi alır. */
    fun push(context: Context) {
        try {
            val table = WidgetStore.raw(context) ?: return
            val data = payload(table, PrayerReminders.minutes(context), prefs(context).getString(KEY_SETTINGS, null))
            Wearable.getDataClient(context.applicationContext).putDataItem(PutDataRequest.create(PATH_TIMES).setData(data).setUrgent())
        } catch (_: Exception) {
            // Google Play hizmetleri olmayan telefon.
        }
    }

    /** Bağlı saatin adı ve uygulamanın orada yüklü olup olmadığı. Arka planda çağrılır. */
    fun status(context: Context): Pair<String?, Boolean> = try {
        val app = context.applicationContext
        val nodes = Tasks.await(Wearable.getNodeClient(app).connectedNodes, WAIT_S, TimeUnit.SECONDS)
        val ready = Tasks.await(
            Wearable.getCapabilityClient(app).getCapability(CAPABILITY, CapabilityClient.FILTER_REACHABLE), WAIT_S, TimeUnit.SECONDS
        ).nodes
        val watch = ready.firstOrNull() ?: nodes.firstOrNull()
        Pair(watch?.displayName, ready.isNotEmpty())
    } catch (_: Exception) {
        Pair(null, false)
    }
}

/** Saat açılınca vakitleri ister. */
class WatchLinkService : WearableListenerService() {
    override fun onMessageReceived(event: MessageEvent) {
        if (event.path == WatchLink.PATH_ASK) WatchLink.push(this)
    }
}
