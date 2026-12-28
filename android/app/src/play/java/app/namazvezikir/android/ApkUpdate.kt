package app.namazvezikir.android

import android.content.Context

/** Google Play'den kurulan sürüm yalnızca Play üzerinden güncellenir; burada indirme ve kurma kodu yoktur. */
object ApkUpdate {
    const val STORE = "play"

    fun allowed(context: Context): Boolean = false

    fun openPermission(context: Context) = Unit

    fun start(
        context: Context,
        urlStr: String,
        progress: (Int, Long, Long) -> Unit,
        done: () -> Unit,
        failed: (String, String?) -> Unit
    ) = failed("STORE_VERSION", null)
}
