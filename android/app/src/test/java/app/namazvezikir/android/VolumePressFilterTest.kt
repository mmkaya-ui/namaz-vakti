package app.namazvezikir.android

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class VolumePressFilterTest {
    @Test
    fun `ayri basislar tek tek sayilir`() {
        val f = VolumePressFilter()
        var counted = 0
        for (i in 0 until 33) {
            val at = 10_000L + i * 400L
            if (f.accept(1, at)) counted++
            f.accept(0, at + 90)
        }
        assertTrue("$counted", counted == 33)
    }

    @Test
    fun `tus basili tutulunca bir kez sayilir`() {
        val f = VolumePressFilter()
        assertTrue(f.accept(-1, 10_000))
        for (i in 1..40) assertFalse(f.accept(-1, 10_000L + i * 50L))
        f.accept(0, 12_050)
        assertTrue(f.accept(-1, 12_400))
    }
}
