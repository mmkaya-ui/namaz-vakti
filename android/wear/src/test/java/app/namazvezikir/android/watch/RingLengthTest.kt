package app.namazvezikir.android.watch

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

class RingLengthTest {
    @Test
    fun `ses bir calisa sigar`() {
        val ogg = File("../shared/res/raw/reminder_ney.ogg").readBytes()
        fun find(mark: String): Int = (ogg.size - mark.length downTo 0).first { i -> mark.indices.all { ogg[i + it] == mark[it].code.toByte() } }
        fun at(i: Int) = ByteBuffer.wrap(ogg, i, 8).order(ByteOrder.LITTLE_ENDIAN)
        val rate = at((0..200).first { ogg[it] == 1.toByte() && String(ogg, it + 1, 6, Charsets.US_ASCII) == "vorbis" } + 12).int
        val soundMs = at(find("OggS") + 6).long * 1000 / rate
        assertTrue("$soundMs", soundMs in 3_000..RingLength.beatMs("both"))
    }

    @Test
    fun `sure yazisi`() {
        assertEquals("5 sn", Words.seconds("tr", RingLength.totalMs("both", 1)))
        assertEquals("23 sn", Words.seconds("tr", RingLength.totalMs("sound", RingLength.USUAL)))
        assertEquals("1 min 30 s", Words.seconds("en", RingLength.totalMs("both", RingLength.MAX)))
        assertEquals("1 Min. 4 Sek.", Words.seconds("de", RingLength.totalMs("vibrate", RingLength.MAX)))
        assertEquals("1 dk", Words.seconds("tr", 59_600))
    }
}
