package app.namazvezikir.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class VolumeGuardTest {
    @Test
    fun `her basis bir sayilir ve ses geri alinir`() {
        val g = VolumeGuard(0, 15, 7)
        var at = 1000L
        var presses = 0
        repeat(10) {
            val step = g.onChange(if (it % 2 == 0) 8 else 6, at)
            if (step.press) presses++
            assertTrue(step.restore)
            // Sesi geri almamız da bir değişim olarak döner, sayılmaz.
            assertFalse(g.onChange(7, at + 5).press)
            at += 250
        }
        assertEquals(10, presses)
        assertEquals(7, g.base)
    }

    @Test
    fun `basili tutmak tek basistir`() {
        val g = VolumeGuard(0, 25, 10)
        var presses = 0
        for (i in 0 until 20) if (g.onChange(11, 1000L + i * 50).press) presses++
        assertEquals(1, presses)
    }

    @Test
    fun `uclarda tusun calisabilecegi yer birakilir`() {
        assertEquals(14, VolumeGuard(0, 15, 15).base)
        assertEquals(1, VolumeGuard(0, 15, 0).base)
        assertEquals(7, VolumeGuard(0, 15, 7).base)
    }

    @Test
    fun `kaydiriciyla yapilan ayar sayilmaz ve korunur`() {
        val g = VolumeGuard(0, 15, 3)
        val step = g.onChange(12, 1000L)
        assertFalse(step.press)
        assertFalse(step.restore)
        assertEquals(12, g.base)
        assertTrue(g.movedByUser)
        assertTrue(g.onChange(13, 2000L).press)
    }
}
