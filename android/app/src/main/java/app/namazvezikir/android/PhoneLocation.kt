package app.namazvezikir.android

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import androidx.core.os.CancellationSignal

/**
 * Telefonun yeri. Web ekranının kendi konum isteği kapalı yerde 10 saniyede cevap alamayınca nedenini
 * söylemeden vazgeçiyordu. Burada telefonun az önce bulduğu yer hemen kullanılır, yoksa bütün konum
 * kaynaklarına birden sorulur ve ilk gelen alınır. Konum yeni açıldıysa kaynaklar ilk anda hazır olmaz ve
 * hemen "yok" der; bu yüzden süre dolana kadar yeniden sorulur.
 */
object PhoneLocation {
    const val OFF = "off"
    const val TIMEOUT = "timeout"

    private const val FRESH_MS = 10 * 60_000L
    private const val USABLE_MS = 60 * 60_000L
    private const val WAIT_MS = 25_000L
    private const val RETRY_MS = 1_000L

    /** Yaklaşık konum da yeter; vakitler şehir düzeyinde hesaplanır. */
    fun allowed(context: Context): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    /** Ana iş parçacığında çağrılır. [done] bir kez çağrılır: ya yer ya da [OFF] / [TIMEOUT]. */
    fun find(context: Context, done: (Location?, String?) -> Unit) {
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return done(null, OFF)
        if (!LocationManagerCompat.isLocationEnabled(manager)) return done(null, OFF)
        val last = lastKnown(manager)
        if (last != null && ageMs(last) <= FRESH_MS) return done(last, null)

        val main = Handler(Looper.getMainLooper())
        val cancel = CancellationSignal()
        var finished = false
        fun finish(found: Location?) {
            if (finished) return
            finished = true
            main.removeCallbacksAndMessages(null)
            cancel.cancel()
            val place = found ?: last?.takeIf { ageMs(it) <= USABLE_MS }
            done(place, if (place == null) TIMEOUT else null)
        }
        val waiting = mutableSetOf<String>()
        fun ask() {
            // "passive" kendisi yer aramaz, başka uygulamaların bulduğunu bekler.
            for (provider in manager.getProviders(true).filter { it != LocationManager.PASSIVE_PROVIDER && it !in waiting }) {
                try {
                    waiting += provider
                    LocationManagerCompat.getCurrentLocation(manager, provider, cancel, { main.post(it) }) { found ->
                        waiting -= provider
                        if (found != null) finish(found)
                    }
                } catch (_: SecurityException) {
                    // Yalnızca yaklaşık konuma izin verildiyse uydu kullanılamaz; bir daha sorulmaz.
                }
            }
            main.postDelayed({ ask() }, RETRY_MS)
        }
        main.postDelayed({ finish(null) }, WAIT_MS)
        ask()
    }

    private fun lastKnown(manager: LocationManager): Location? = manager.getProviders(true)
        .mapNotNull {
            try {
                manager.getLastKnownLocation(it)
            } catch (_: SecurityException) {
                null
            }
        }
        .minByOrNull { ageMs(it) }

    private fun ageMs(location: Location): Long = (SystemClock.elapsedRealtimeNanos() - location.elapsedRealtimeNanos) / 1_000_000L
}
