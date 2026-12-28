package app.namazvezikir.android

import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager

/** Bir tur dönerek ayar sırasında sensörleri dinler; hesap [TurnFit] içindedir. Bitince sonucu bir kez verir ve susar. */
class TurnMeter(private val manager: SensorManager, private val report: (Double, TurnFit.Result?) -> Unit) : SensorEventListener {
    private val fit = TurnFit()
    private var bias: DoubleArray? = null
    private var horizontal = 0.0
    private var down = 0.0
    private var told = -1.0

    fun start(horizontal: Double, down: Double) {
        this.horizontal = horizontal
        this.down = down
        // Sistem kendi ayarını dönüşün ortasında değiştirebilir; ham alan ve ilk andaki ayar bunu önler.
        val raw = manager.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD_UNCALIBRATED) ?: manager.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD)
        for (sensor in listOfNotNull(manager.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR), raw)) {
            manager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_GAME)
        }
        report(0.0, null)
    }

    fun stop() = manager.unregisterListener(this)

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    override fun onSensorChanged(event: SensorEvent) {
        val v = event.values
        if (v.any { it.isNaN() }) return
        if (event.sensor.type != Sensor.TYPE_GAME_ROTATION_VECTOR) {
            val b = bias ?: DoubleArray(3) { v.getOrNull(it + 3)?.toDouble() ?: 0.0 }.also { bias = it }
            fit.field(event.timestamp, v[0] - b[0], v[1] - b[1], v[2] - b[2])
            return
        }
        val q = FloatArray(4)
        SensorManager.getQuaternionFromVector(q, if (v.size > 4) v.copyOf(4) else v)
        fit.pose(event.timestamp, DoubleArray(4) { q[it].toDouble() })
        val progress = fit.progress
        if (progress == told) return
        told = progress
        val result = fit.solve(horizontal, down)
        if (result != null) stop()
        report(progress, result)
    }
}
