package app.namazvezikir.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PixelDriftTest {
    @Test
    fun `her adim en cok bir piksel ve butun alan gezilir`() {
        for (range in listOf(1, 18, 30)) {
            val path = (0..8 * range).map { PixelDrift.offset(it, range) }
            assertTrue(path.zipWithNext().all { (a, b) -> kotlin.math.abs(a - b) == 1 })
            assertEquals((-range..range).toSet(), path.toSet())
        }
        assertEquals(0, PixelDrift.offset(5, 0))
    }
}
