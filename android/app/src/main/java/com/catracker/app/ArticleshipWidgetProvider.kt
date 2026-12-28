package com.catracker.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.widget.RemoteViews
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

class ArticleshipWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (widgetId in appWidgetIds) {
            updateWidget(context, appWidgetManager, widgetId)
        }
    }

    companion object {
        const val PREFS_NAME = "ca_tracker_widget_prefs"

        fun refreshAll(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(
                ComponentName(context, ArticleshipWidgetProvider::class.java)
            )
            for (id in ids) {
                updateWidget(context, manager, id)
            }
        }

        private fun updateWidget(
            context: Context,
            manager: AppWidgetManager,
            widgetId: Int
        ) {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val firm = prefs.getString("firm", "ICAB Articleship") ?: "ICAB Articleship"
            val dates = prefs.getString("dates", "Open app to set dates") ?: "Open app to set dates"
            val daysLabel = prefs.getString("daysLabel", "days left") ?: "days left"
            val daysValue = prefs.getInt("daysValue", 0).coerceAtLeast(0)
            val progressPct = prefs.getFloat("progressPct", 0f).coerceIn(0f, 100f)
            val statusText = prefs.getString("statusText", "${progressPct.toInt()}% elapsed")
                ?: "${progressPct.toInt()}% elapsed"

            val views = RemoteViews(context.packageName, R.layout.widget_articleship)
            views.setTextViewText(R.id.widget_firm, firm.ifBlank { "ICAB Articleship" })
            views.setTextViewText(R.id.widget_dates, dates)
            views.setTextViewText(R.id.widget_elapsed, statusText)
            views.setImageViewBitmap(
                R.id.widget_sundial_img,
                renderSundialBitmap(daysValue, daysLabel, progressPct)
            )

            val launchIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pendingIntent = PendingIntent.getActivity(
                context,
                0,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_root, pendingIntent)

            manager.updateAppWidget(widgetId, views)
        }

        /**
         * Renders the symmetric 12-lobe Material 3 Expressive sundial medallion
         * with rounded precision arc and centered tabular days-left number.
         */
        private fun renderSundialBitmap(
            daysValue: Int,
            daysLabel: String,
            progressPct: Float
        ): Bitmap {
            val size = 320
            val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            val cx = size / 2f
            val cy = size / 2f

            // Symmetric 12-lobe scalloped medallion
            val path = Path()
            val lobes = 12
            val baseR = size * 0.435f
            val amp = size * 0.032f
            val steps = 180
            for (i in 0 until steps) {
                val theta = (i.toFloat() / steps) * (Math.PI * 2.0)
                val r = baseR + (cos(theta * lobes) * amp).toFloat()
                val x = cx + (cos(theta) * r).toFloat()
                val y = cy + (sin(theta) * r).toFloat()
                if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
            }
            path.close()

            val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.argb(120, 255, 255, 255)
                style = Paint.Style.FILL
            }
            canvas.drawPath(path, fillPaint)

            // Progress arc track & fill
            val ringR = size * 0.36f
            val oval = RectF(cx - ringR, cy - ringR, cx + ringR, cy + ringR)
            val strokeW = size * 0.038f

            val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.argb(42, 154, 20, 26)
                style = Paint.Style.STROKE
                strokeWidth = strokeW
            }
            canvas.drawOval(oval, trackPaint)

            val sweep = (min(100f, progressPct) / 100f) * 360f
            val arcPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.parseColor("#9A141A")
                style = Paint.Style.STROKE
                strokeCap = Paint.Cap.ROUND
                strokeWidth = strokeW
            }
            if (sweep > 0.5f) {
                canvas.drawArc(oval, -90f, sweep, false, arcPaint)
            }

            // Centered days left number
            val numPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.parseColor("#410004")
                textAlign = Paint.Align.CENTER
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                textSize = if (daysValue >= 1000) size * 0.21f else size * 0.255f
            }
            canvas.drawText(daysValue.toString(), cx, cy + size * 0.05f, numPaint)

            // Subtle label under number
            val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.parseColor("#6B1D21")
                textAlign = Paint.Align.CENTER
                typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
                textSize = size * 0.072f
            }
            canvas.drawText(daysLabel, cx, cy + size * 0.145f, labelPaint)

            return bitmap
        }
    }
}
