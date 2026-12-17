package app.namazvezikir.android.widget

import org.junit.Assert.assertEquals
import org.junit.Test

class ArabicTextTest {
    @Test
    fun `ilk ayetteki besmele ayrilir`() {
        val ayah = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ قُلْ هُوَ ٱللَّهُ أَحَدٌ"
        assertEquals("قُلْ هُوَ ٱللَّهُ أَحَدٌ", ArabicText.withoutBasmala(ayah))
    }

    @Test
    fun `besmele olmayan metin degismez`() {
        val ayah = "ٱلَّذِينَ يُؤْمِنُونَ بِٱلْغَيْبِ وَيُقِيمُونَ ٱلصَّلَوٰةَ"
        assertEquals(ayah, ArabicText.withoutBasmala(ayah))
    }
}
