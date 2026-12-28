package app.namazvezikir.android.watch

import android.content.Context
import android.hardware.GeomagneticField
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.hardware.display.DisplayManager
import android.view.Display
import app.namazvezikir.android.TurnFit
import app.namazvezikir.android.TurnMeter
import kotlin.math.abs
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.sqrt

/** Saatin duruşu. Yönler derecedir. */
class Heading(
    /** Ekranın üst kenarının gerçek kuzeye göre yönü; pusula yoksa null. */
    val north: Double?,
    /** Aynı kenarın yalnızca jiroskoptan gelen yönü: kuzeyi bilmez, metalden etkilenmez. */
    val gyro: Double?,
    /** Hata tahmini: sensörün kendi tahmini ile ölçülen alanın bozukluğundan büyük olan; bilinmiyorsa null. */
    val error: Double?,
    /** Ölçülen manyetik alan, bulunulan yerde olması gerekenden çok farklı. */
    val metal: Boolean,
    val needsCalibration: Boolean,
    val flat: Boolean
)

/** Bir tur dönerek bulunan ayar. [offset]: jiroskop yönüne eklenince gerçek yön çıkar. */
class TurnLock(val offset: Double, private val error: Double, private val at: Long) {
    /** Jiroskop kaydıkça hata büyür: dakikada bir derece sayılır. */
    fun error(now: Long): Double = error + (now - at) / 60_000.0

    fun valid(now: Long): Boolean = error(now) < LIMIT

    private companion object {
        /** Telefondaki sınırla aynı. */
        const val LIMIT = 15.0
    }
}

/** Ölçülen alanın beklenenden sapması. Telefondaki src/services/magnetic.ts ile aynı hesap; değerler mikrotesla. */
class Disturbance(horizontal: Double, down: Double, strength: Double, measuredDown: Double) {
    private val flat = sqrt(max(0.0, strength * strength - measuredDown * measuredDown))

    /** Gücü %25 ya da eğimi 10 derece farklıysa yakında metal vardır. */
    val metal: Boolean = abs(strength / hypot(horizontal, down) - 1) > 0.25 || abs(Math.toDegrees(atan2(measuredDown, flat) - atan2(down, horizontal))) > 10

    /** Pusulada yapması beklenen hata, derece. Görülemeyen üçüncü yönde de benzer büyüklükte olduğu varsayılır. */
    val error: Double = Math.toDegrees(atan(hypot(flat - horizontal, measuredDown - down) / sqrt(2.0) / horizontal))
}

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
    private var down: Double? = null
    /** Dünyanın yukarısı, saatin eksenlerinde. */
    private var up: DoubleArray? = null
    private var turn: TurnMeter? = null
    private var status = SensorManager.SENSOR_STATUS_ACCURACY_HIGH
    private var flat = true

    val hasCompass: Boolean get() = absolute != null && magnet != null
    val hasGyro: Boolean get() = relative != null

    fun start() {
        for (sensor in listOfNotNull(absolute.takeIf { hasCompass }, relative, magnet)) manager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_GAME)
    }

    fun stop() {
        cancelTurn()
        manager.unregisterListener(this)
    }

    /**
     * Bir tur dönerek ayar. [report] dönülen kısmı (0..1), bitince de sonucu verir;
     * çevredeki metal ağır basıyorsa sonuç null, dönülen kısım 1 olur.
     */
    fun startTurn(report: (Double, TurnLock?) -> Unit) {
        cancelTurn()
        turn = TurnMeter(manager) { progress, result ->
            val lock = result?.takeIf { it.error <= TurnFit.WORST }
                ?.let { TurnLock(Sky.turnTo(it.north, earth.declination.toDouble()), it.error, System.currentTimeMillis()) }
            report(progress, lock)
        }.also { it.start(earth.horizontalStrength / 1000.0, earth.z / 1000.0) }
    }

    fun cancelTurn() {
        turn?.stop()
        turn = null
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {
        if (sensor?.type == Sensor.TYPE_MAGNETIC_FIELD) status = accuracy
    }

    override fun onSensorChanged(event: SensorEvent) {
        // Alan aşırı bozulunca sistem sayı olmayan bir duruş verebilir.
        if (event.values.any { it.isNaN() }) {
            if (event.sensor.type == Sensor.TYPE_ROTATION_VECTOR) north = null
            return
        }
        when (event.sensor.type) {
            Sensor.TYPE_MAGNETIC_FIELD -> {
                val (x, y, z) = event.values
                field = smooth(field, sqrt((x * x + y * y + z * z).toDouble()))
                up?.let { down = smooth(down, -(it[0] * x + it[1] * y + it[2] * z)) }
                return
            }
            Sensor.TYPE_ROTATION_VECTOR -> {
                north = Sky.turn(top(event.values) + earth.declination)
                error = event.values.getOrNull(4)?.takeIf { it > 0 }?.let { Math.toDegrees(it.toDouble()) }
            }
            Sensor.TYPE_GAME_ROTATION_VECTOR -> {
                gyro = top(event.values)
                up = upward(event.values)
            }
        }
        // Jiroskop yoksa yukarıyı pusulalı duruş verir.
        if (relative == null) up = upward(event.values)
        val strength = field
        val fall = down
        val around = if (strength == null || fall == null) null else Disturbance(earth.horizontalStrength / 1000.0, earth.z / 1000.0, strength, fall)
        emit(
            Heading(
                north, gyro, listOfNotNull(error, around?.error).maxOrNull(),
                metal = around?.metal == true,
                needsCalibration = status <= SensorManager.SENSOR_STATUS_ACCURACY_LOW,
                flat = flat
            )
        )
    }

    private fun smooth(old: Double?, now: Double) = if (old == null) now else old + (now - old) * 0.1

    private fun upward(values: FloatArray): DoubleArray {
        val r = FloatArray(9)
        SensorManager.getRotationMatrixFromVector(r, if (values.size > 4) values.copyOf(4) else values)
        return DoubleArray(3) { r[6 + it].toDouble() }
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
}
