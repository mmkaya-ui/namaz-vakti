package app.namazvezikir.android.watch

import android.content.Context
import androidx.wear.phone.interactions.notifications.BridgingConfig
import androidx.wear.phone.interactions.notifications.BridgingManager
import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.DataItem
import com.google.android.gms.wearable.Wearable
import com.google.android.gms.wearable.WearableListenerService
import java.io.ByteArrayInputStream
import java.util.zip.GZIPInputStream

/** Telefon uygulamasının verisi. Arada internet yoktur: saat ile telefon kendi bağlantılarını kullanır. */
object PhoneLink {
    const val PATH_TIMES = "/vakitler"
    const val PATH_ASK = "/vakit-iste"

    /** Telefonun vakit hatırlatmaları bu etiketle ve vaktin adıyla gelir. */
    private const val TAG = "vakit-"

    fun receive(context: Context, item: DataItem) {
        if (item.uri.path != PATH_TIMES) return
        val raw = try {
            GZIPInputStream(ByteArrayInputStream(item.data ?: return)).use { it.readBytes().toString(Charsets.UTF_8) }
        } catch (_: Exception) {
            return
        }
        if (WatchStore.save(context, raw)) Refresh.all(context)
    }

    /** Eldeki en yeni veriyi alır, telefondan da yenisini ister. */
    fun ask(context: Context) {
        val app = context.applicationContext
        try {
            Wearable.getDataClient(app).dataItems.addOnSuccessListener { items ->
                try {
                    for (item in items) receive(app, item)
                } finally {
                    items.release()
                }
            }
            Wearable.getNodeClient(app).connectedNodes.addOnSuccessListener { nodes ->
                for (node in nodes) Wearable.getMessageClient(app).sendMessage(node.id, PATH_ASK, ByteArray(0))
            }
        } catch (_: Exception) {
            // Google Play hizmetleri olmayan saat: veri gelmez, ekran bunu söyler.
        }
    }

    /** Saatin kendisinin çaldığı vakit telefondan ikinci kez gelmesin; saatte kapalı olan gelsin. */
    fun dropDoubleReminders(context: Context) {
        try {
            WatchStore.data(context)
            val own = WatchStore.alarms.value.minutes.keys.map { TAG + it.key }
            BridgingManager.fromContext(context).setConfig(BridgingConfig.Builder(context, true).addExcludedTags(own).build())
        } catch (_: Exception) {
            // Köprü ayarı olmayan sistemde en fazla iki bildirim görünür.
        }
    }
}

class PhoneLinkService : WearableListenerService() {
    override fun onDataChanged(events: DataEventBuffer) {
        for (event in events) if (event.type == DataEvent.TYPE_CHANGED) PhoneLink.receive(this, event.dataItem)
    }
}
