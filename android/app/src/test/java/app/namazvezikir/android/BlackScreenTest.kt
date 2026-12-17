package app.namazvezikir.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BlackScreenTest {
    private val now = 1_800_000_000_000L
    private val minute = 60_000L

    @Test
    fun `son sayimdan yarim saat sonra gorunmez`() {
        val until = BlackScreen.until(now, 0L)
        assertTrue(BlackScreen.open(now + 29 * minute, until))
        assertFalse(BlackScreen.open(now + 30 * minute, until))
    }

    @Test
    fun `sureli adimda yarim saat, sure bitince baslar`() {
        assertEquals(now + 40 * minute, BlackScreen.until(now, now + 10 * minute))
    }

    @Test
    fun `kapatilinca veya saat geri alininca gorunmez`() {
        assertFalse(BlackScreen.open(now, 0L))
        assertFalse(BlackScreen.open(now - 24 * 60 * minute, BlackScreen.until(now, 0L)))
    }
}
