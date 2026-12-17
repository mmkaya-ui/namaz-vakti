package app.namazvezikir.android.widget

import android.content.Context
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.RemoteViews
import android.widget.TextView
import app.namazvezikir.android.R

/** Widget çizimini bellekte açıp yazıların kutusuna sığıp sığmadığına bakar. */
object WidgetFit {
    fun fits(context: Context, views: RemoteViews, widthDp: Int, heightDp: Int): Boolean = try {
        val density = context.resources.displayMetrics.density
        val width = (widthDp * density).toInt()
        val height = (heightDp * density).toInt()
        val root = views.apply(context.applicationContext, FrameLayout(context.applicationContext))
        root.measure(
            View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY)
        )
        root.layout(0, 0, width, height)
        !overflows(root)
    } catch (_: Exception) {
        // Ölçülemeyen çizim olduğu gibi gönderilir.
        true
    }

    private fun overflows(view: View): Boolean {
        if (view.visibility != View.VISIBLE) return false
        if (view is ViewGroup) return (0 until view.childCount).any { overflows(view.getChildAt(it)) }
        if (view is TextView) return view.text.isNotEmpty() && (cut(view) || outside(view))
        return view is ImageView && view.id == R.id.ayah_arabic && outside(view)
    }

    private fun cut(view: TextView): Boolean {
        val layout = view.layout ?: return false
        return (0 until layout.lineCount).any { layout.getEllipsisCount(it) > 0 } ||
            view.height < layout.height + view.totalPaddingTop + view.totalPaddingBottom
    }

    private fun outside(view: View): Boolean {
        var child = view
        var parent = view.parent as? View
        while (parent != null && parent.width > 0) {
            if (child.top < -1 || child.left < -1 || child.bottom > parent.height + 1 || child.right > parent.width + 1) return true
            child = parent
            parent = parent.parent as? View
        }
        return false
    }
}
