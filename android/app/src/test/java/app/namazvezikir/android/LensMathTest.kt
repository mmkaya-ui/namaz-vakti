package app.namazvezikir.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LensMathTest {
    @Test
    fun `mercegin ortasi telefonun eksenlerine cevrilir`() {
        // Yan duran algılayıcı 90 derece saat yönünde dönünce dik olur: algılayıcının sağı telefonun aşağısıdır.
        val right = LensMath.of(floatArrayOf(3000f, 3000f, 2060f, 1500f), 4000, 3000, 90)!!
        assertEquals(0.75, right.focal, 1e-9)
        assertEquals(0.0, right.x, 1e-9)
        assertEquals(-0.02, right.y, 1e-9)
        // Algılayıcının aşağısı telefonun soludur.
        val low = LensMath.of(floatArrayOf(3000f, 3000f, 2000f, 1560f), 4000, 3000, 90)!!
        assertEquals(-0.02, low.x, 1e-9)
        assertEquals(0.0, low.y, 1e-9)
        val upright = LensMath.of(floatArrayOf(3000f, 3000f, 2060f, 1560f), 4000, 3000, 0)!!
        assertEquals(0.02, upright.x, 1e-9)
        assertEquals(-0.02, upright.y, 1e-9)
    }

    @Test
    fun `bos ya da sacma degerler kullanilmaz`() {
        assertNull(LensMath.of(floatArrayOf(0f, 0f, 0f, 0f, 0f), 4000, 3000, 90))
        assertNull(LensMath.of(floatArrayOf(3000f, 3000f, 0f, 0f), 4000, 3000, 90))
        assertNull(LensMath.of(floatArrayOf(Float.NaN, 3000f, 2000f, 1500f), 4000, 3000, 90))
    }
}
