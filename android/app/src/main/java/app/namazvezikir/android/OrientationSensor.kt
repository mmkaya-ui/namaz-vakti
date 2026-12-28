package app.namazvezikir.android

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.os.Build
import android.os.SystemClock
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Kıble ekranı için telefonun duruşu. İki ayrı duruş yollanır: "abs" pusulaya bağlıdır (manyetik kuzey),
 * "rel" yalnızca jiroskop ve yerçekimindendir; kuzeyi bilmez ama metalden etkilenmez.
 */
class OrientationSensor(context: Context, private val emit: (JSONObject) -> Unit, private val emitTurn: (JSONObject) -> Unit) : SensorEventListener {
    private val manager = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
    private val absolute = manager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
    private val relative = manager.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR)
    private val magnet = manager.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD)

    private var abs: JSONArray? = null
    private var error = -1.0
    private var field: Double? = null
    private var down: Double? = null
    /** Dünyanın yukarısı, telefonun eksenlerinde. */
    private var up: DoubleArray? = null
    private var sentAt = 0L
    private var running = false
    private var run = 0
    private var turn: TurnMeter? = null

    val hasCompass: Boolean get() = absolute != null && magnet != null
    val canTurn: Boolean get() = hasCompass && relative != null

    fun start() {
        if (running) return
        running = true
        run++
        for (sensor in listOfNotNull(absolute.takeIf { hasCompass }, relative, magnet)) {
            manager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_GAME)
        }
    }

    fun stop() {
        running = false
        stopTurn()
        manager.unregisterListener(this)
        abs = null
        field = null
        down = null
    }

    /** Bir tur dönerek ayar. Beklenen yatay ve aşağı alan mikrotesladır. */
    fun startTurn(horizontal: Double, down: Double) {
        stopTurn()
        if (!running || !canTurn) return
        turn = TurnMeter(manager) { progress, result ->
            val report = JSONObject().put("progress", progress).put("run", run)
            if (result != null) {
                report.put("north", result.north).put("error", result.error)
                stopTurn()
            }
            emitTurn(report)
        }.also { it.start(horizontal, down) }
    }

    fun stopTurn() {
        turn?.stop()
        turn = null
    }

    override fun onSensorChanged(event: SensorEvent) {
        // Alan aşırı bozulunca sistem sayı olmayan bir duruş verebilir.
        if (event.values.any { it.isNaN() }) {
            if (event.sensor.type == Sensor.TYPE_ROTATION_VECTOR) abs = null
            return
        }
        when (event.sensor.type) {
            Sensor.TYPE_MAGNETIC_FIELD -> {
                val (x, y, z) = event.values
                field = smooth(field, sqrt((x * x + y * y + z * z).toDouble()))
                up?.let { down = smooth(down, -(it[0] * x + it[1] * y + it[2] * z)) }
            }
            Sensor.TYPE_ROTATION_VECTOR -> {
                abs = json(quaternion(event.values))
                // Beşinci değer sensörün kendi hata tahminidir (radyan); bilinmiyorsa eksi.
                error = event.values.getOrNull(4)?.takeIf { it >= 0 }?.let { Math.toDegrees(it.toDouble()) } ?: -1.0
                if (relative == null) send(null, event.timestamp)
            }
            Sensor.TYPE_GAME_ROTATION_VECTOR -> {
                val q = quaternion(event.values)
                val (w, x, y, z) = q.map { it.toDouble() }
                up = doubleArrayOf(2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y))
                send(json(q), event.timestamp)
            }
        }
    }

    private fun smooth(old: Double?, now: Double) = if (old == null) now else old + (now - old) * 0.1

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    private fun send(rel: JSONArray?, measured: Long) {
        val now = SystemClock.elapsedRealtime()
        if (now - sentAt < EVERY_MS) return
        sentAt = now
        // Bazı telefonlarda sensörün saati farklıdır; o zaman ölçüm şimdi yapılmış sayılır.
        val age = (SystemClock.elapsedRealtimeNanos() - measured) / 1_000_000
        emit(
            JSONObject().put("abs", abs).put("rel", rel).put("error", error).put("field", field ?: -1.0).put("down", down)
                .put("at", System.currentTimeMillis() - if (age in 0..200) age else 0).put("run", run)
        )
    }

    /** w, x, y, z */
    private fun quaternion(values: FloatArray): FloatArray =
        FloatArray(4).also { SensorManager.getQuaternionFromVector(it, if (values.size > 4) values.copyOf(4) else values) }

    /** x, y, z, w */
    private fun json(q: FloatArray): JSONArray = JSONArray().put(q[1].toDouble()).put(q[2].toDouble()).put(q[3].toDouble()).put(q[0].toDouble())

    companion object {
        private const val EVERY_MS = 30L

        /**
         * Arka kameranın merceği; kamera izni gerekmez, bilinmiyorsa null. focal: odak uzaklığı / uzun kenar.
         * x, y: merceğin ortasının görüntünün ortasından telefonun sağına ve yukarısına kayması, odak uzaklığına oranla.
         */
        fun cameraLens(context: Context): JSONObject? = try {
            val cameras = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
            cameras.cameraIdList.asSequence()
                .map { cameras.getCameraCharacteristics(it) }
                .firstOrNull { it.get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_BACK }
                ?.let { lens(it) }
        } catch (_: Exception) {
            null
        }

        private fun lens(camera: CameraCharacteristics): JSONObject? {
            val focal = camera.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)?.firstOrNull() ?: return null
            val size = camera.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE) ?: return null
            val ratio = focal.toDouble() / max(size.width, size.height)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val inner = camera.get(CameraCharacteristics.LENS_INTRINSIC_CALIBRATION)
                val area = camera.get(CameraCharacteristics.SENSOR_INFO_PRE_CORRECTION_ACTIVE_ARRAY_SIZE)
                if (inner != null && inner.size >= 4 && area != null) {
                    val measured = LensMath.of(inner, area.width(), area.height(), camera.get(CameraCharacteristics.SENSOR_ORIENTATION) ?: 90)
                    if (measured != null && abs(measured.focal / ratio - 1) < 0.1) {
                        return JSONObject().put("focal", measured.focal).put("x", measured.x).put("y", measured.y).put("exact", true)
                    }
                }
            }
            return JSONObject().put("focal", ratio).put("x", 0).put("y", 0).put("exact", false)
        }
    }
}

/** Üreticinin mercek ölçümünden telefonun eksenlerine. */
object LensMath {
    class Lens(val focal: Double, val x: Double, val y: Double)

    /** [inner]: fx, fy, cx, cy (piksel). [turned]: görüntünün dik durması için saat yönünde kaç derece döneceği. */
    fun of(inner: FloatArray, width: Int, height: Int, turned: Int): Lens? {
        val focal = inner[0].toDouble()
        if (!(focal > 0) || width <= 0 || height <= 0) return null
        val right = (inner[2] - width / 2.0) / focal
        val down = (inner[3] - height / 2.0) / focal
        // Ortası görüntünün ortasından çok uzaksa değerler güvenilir değildir.
        if (!(abs(right) < 0.06 && abs(down) < 0.06)) return null
        val a = Math.toRadians(turned.toDouble())
        return Lens(focal / max(width, height), right * cos(a) - down * sin(a), -(right * sin(a) + down * cos(a)))
    }
}
