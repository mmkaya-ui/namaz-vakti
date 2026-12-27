package app.namazvezikir.android.watch

import android.content.Context
import android.hardware.GeomagneticField
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.hardware.display.DisplayManager
import android.view.Display
import kotlin.math.abs
import kotlin.math.asin
import kotlin.math.atan2
import kotlin.math.sqrt

/** Saatin duruşu. Yönler derecedir. */
class Heading(
    /** Ekranın üst kenarının gerçek kuzeye göre yönü; pusula yoksa null. */
    val north: Double?,
    /** Aynı kenarın yalnızca jiroskoptan gelen yönü: kuzeyi bilmez, metalden etkilenmez. */
    val gyro: Double?,
    /** Sensörün kendi hata tahmini; bilinmiyorsa null. */
    val error: Double?,
    /** Ölçülen manyetik alan, bulunulan yerde olması gerekenden çok farklı. */
    val metal: Boolean,
    val needsCalibration: Boolean,
    val flat: Boolean
)

class Compass(context: Context, lat: Double, lng: Double, private val emit: (Heading) -> Unit) : SensorEventListener {
    private val manager = context.getSystemService(SensorManager::class.java)
    private val absolute = manager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
    private val relative = manager.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR)
    private val magnet = manager.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD)
    private val display = context.getSystemService(DisplayManager::class.java).getDisplay(Display.DEFAULT_DISPLAY)

    /** Dünyanın manyetik alanı: pusula kuzeyi ile gerçek kuzey arasındaki fark ve beklenen güç. */
    private val earth = GeomagneticField(lat.toFloat(), lng.toFloat(), 0f, System.currentTimeMillis())

    private var north: Double? = null
    private var gyro: Double? = null
    private var error: Double? = null
    private var field: Double? = null
    private var status = SensorManager.SENSOR_STATUS_ACCURACY_HIGH
    private var flat = true

    val hasCompass: Boolean get() = absolute != null && magnet != null
    val hasGyro: Boolean get() = relative != null

    fun start() {
        for (sensor in listOfNotNull(absolute.takeIf { hasCompass }, relative, magnet)) manager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_GAME)
    }

    fun stop() = manager.unregisterListener(this)

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {
        if (sensor?.type == Sensor.TYPE_MAGNETIC_FIELD) status = accuracy
    }

    override fun onSensorChanged(event: SensorEvent) {
        when (event.sensor.type) {
            Sensor.TYPE_MAGNETIC_FIELD -> {
                val (x, y, z) = event.values
                val now = sqrt((x * x + y * y + z * z).toDouble())
                field = field?.let { it + (now - it) * 0.1 } ?: now
                return
            }
            Sensor.TYPE_ROTATION_VECTOR -> {
                north = Sky.turn(top(event.values) + earth.declination)
                error = event.values.getOrNull(4)?.takeIf { it > 0 }?.let { Math.toDegrees(it.toDouble()) }
            }
            Sensor.TYPE_GAME_ROTATION_VECTOR -> gyro = top(event.values)
        }
        val expected = earth.fieldStrength / 1000.0
        emit(
            Heading(
                north, gyro, error,
                metal = field?.let { abs(it / expected - 1) > METAL } ?: false,
                needsCalibration = status <= SensorManager.SENSOR_STATUS_ACCURACY_LOW,
                flat = flat
            )
        )
    }

    /** Ekranın üst kenarının baktığı yön. Saat sağ kola ters takılınca ekran döner; o da hesaba katılır. */
    private fun top(values: FloatArray): Double {
        val r = FloatArray(9)
        SensorManager.getRotationMatrixFromVector(r, if (values.size > 4) values.copyOf(4) else values)
        val turned = display.rotation * 90
        val (x, y) = when (turned) {
            90 -> Pair(1f, 0f)
            180 -> Pair(0f, -1f)
            270 -> Pair(-1f, 0f)
            else -> Pair(0f, 1f)
        }
        flat = abs(Math.toDegrees(asin((r[6] * x + r[7] * y).toDouble().coerceIn(-1.0, 1.0)))) < 60
        return Sky.turn(Math.toDegrees(atan2((r[0] * x + r[1] * y).toDouble(), (r[3] * x + r[4] * y).toDouble())))
    }

    private companion object {
        /** Telefondaki eşikle aynı. */
        const val METAL = 0.25
    }
}
