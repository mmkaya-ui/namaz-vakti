package app.namazvezikir.android

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.os.SystemClock
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.sqrt

/**
 * Kıble ekranı için telefonun duruşu. İki ayrı duruş yollanır: "abs" pusulaya bağlıdır (manyetik kuzey),
 * "rel" yalnızca jiroskop ve yerçekimindendir; kuzeyi bilmez ama metalden etkilenmez.
 */
class OrientationSensor(context: Context, private val emit: (JSONObject) -> Unit) : SensorEventListener {
    private val manager = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
    private val absolute = manager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
    private val relative = manager.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR)
    private val magnet = manager.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD)

    private var abs: JSONArray? = null
    private var error = -1.0
    private var field = -1.0
    private var sentAt = 0L
    private var running = false
    private var run = 0

    val hasCompass: Boolean get() = absolute != null && magnet != null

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
        manager.unregisterListener(this)
        abs = null
    }

    override fun onSensorChanged(event: SensorEvent) {
        when (event.sensor.type) {
            Sensor.TYPE_MAGNETIC_FIELD -> {
                val (x, y, z) = event.values
                field = sqrt((x * x + y * y + z * z).toDouble())
            }
            Sensor.TYPE_ROTATION_VECTOR -> {
                abs = quaternion(event.values)
                // Beşinci değer sensörün kendi hata tahminidir (radyan); bilinmiyorsa eksi.
                error = event.values.getOrNull(4)?.takeIf { it >= 0 }?.let { Math.toDegrees(it.toDouble()) } ?: -1.0
                if (relative == null) send(null)
            }
            Sensor.TYPE_GAME_ROTATION_VECTOR -> send(quaternion(event.values))
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    private fun send(rel: JSONArray?) {
        val now = SystemClock.elapsedRealtime()
        if (now - sentAt < EVERY_MS) return
        sentAt = now
        emit(JSONObject().put("abs", abs).put("rel", rel).put("error", error).put("field", field).put("run", run))
    }

    /** x, y, z, w */
    private fun quaternion(values: FloatArray): JSONArray {
        val q = FloatArray(4)
        SensorManager.getQuaternionFromVector(q, if (values.size > 4) values.copyOf(4) else values)
        return JSONArray().put(q[1].toDouble()).put(q[2].toDouble()).put(q[3].toDouble()).put(q[0].toDouble())
    }

    companion object {
        private const val EVERY_MS = 30L

        /** Arka kameranın odak uzaklığının algılayıcının uzun kenarına oranı. Kamera izni gerekmez; bilinmiyorsa null. */
        fun cameraFocal(context: Context): Double? = try {
            val cameras = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
            cameras.cameraIdList.asSequence()
                .map { cameras.getCameraCharacteristics(it) }
                .firstOrNull { it.get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_BACK }
                ?.let { camera ->
                    val focal = camera.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)?.firstOrNull()
                    val sensor = camera.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE)
                    if (focal == null || sensor == null) null else focal.toDouble() / max(sensor.width, sensor.height)
                }
        } catch (_: Exception) {
            null
        }
    }
}
