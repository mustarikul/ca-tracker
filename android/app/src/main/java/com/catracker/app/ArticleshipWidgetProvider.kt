package com.catracker.app

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.widget.RemoteViews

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
        const val PREFS_NAME = WidgetHelper.PREFS_NAME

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
            val firm = prefs.getString("firm", "ICAB Training Period") ?: "ICAB Training Period"
            val dates = prefs.getString("dates", "Open app to set dates") ?: "Open app to set dates"
            val daysLabel = prefs.getString("daysLabel", "days left") ?: "days left"
            val daysValue = prefs.getInt("daysValue", 0).coerceAtLeast(0)
            val progressPct = prefs.getFloat("progressPct", 0f).coerceIn(0f, 100f)
            val statusText = prefs.getString("statusText", "${progressPct.toInt()}% elapsed")
                ?: "${progressPct.toInt()}% elapsed"
            val elapsedDays = prefs.getInt("elapsedDays", 0).coerceAtLeast(0)
            val totalDays = prefs.getInt("totalDays", 0).coerceAtLeast(0)
            val isCompleted = daysLabel.equals("Completed", ignoreCase = true) ||
                daysLabel.equals("complete", ignoreCase = true) ||
                progressPct >= 100f

            val views = RemoteViews(context.packageName, R.layout.widget_articleship)
            views.setTextViewText(R.id.widget_firm, firm.ifBlank { "ICAB Training Period" })
            views.setTextViewText(R.id.widget_dates, dates)
            views.setTextViewText(R.id.widget_days_value, daysValue.toString())
            views.setTextViewText(R.id.widget_days_label, daysLabel)
            views.setTextViewText(R.id.widget_elapsed, statusText)
            views.setTextViewText(
                R.id.widget_days_ratio,
                if (totalDays > 0) "$elapsedDays / $totalDays days" else "Sync in app"
            )

            // Adaptive Light/Dark milestone label emphasis
            val reachedColor = WidgetHelper.color(context, R.color.widget_on_primary)
            val mutedColor = WidgetHelper.color(context, R.color.widget_on_primary_muted)
            views.setTextColor(R.id.widget_milestone_start, if (progressPct >= 0f) reachedColor else mutedColor)
            views.setTextColor(R.id.widget_milestone_y1, if (progressPct >= 33.3f) reachedColor else mutedColor)
            views.setTextColor(R.id.widget_milestone_y2, if (progressPct >= 66.6f) reachedColor else mutedColor)
            views.setTextColor(R.id.widget_milestone_finish, if (progressPct >= 100f) reachedColor else mutedColor)

            views.setImageViewBitmap(
                R.id.widget_progress_img,
                renderMilestoneBarBitmap(context, progressPct, isCompleted)
            )

            val pendingIntent = WidgetHelper.buildLaunchPendingIntent(
                context = context,
                requestCode = 101,
                tab = "journey"
            )
            // Attach to @android:id/background so Android 12-17 morphs from rounded container
            views.setOnClickPendingIntent(android.R.id.background, pendingIntent)

            manager.updateAppWidget(widgetId, views)
        }

        private fun renderMilestoneBarBitmap(
            context: Context,
            progressPct: Float,
            isCompleted: Boolean
        ): Bitmap {
            val width = 640
            val height = 36
            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            val radius = height / 2f

            val trackRect = RectF(0f, 0f, width.toFloat(), height.toFloat())
            val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = WidgetHelper.color(context, R.color.widget_track_on_primary)
                style = Paint.Style.FILL
            }
            canvas.drawRoundRect(trackRect, radius, radius, trackPaint)

            val clamped = progressPct.coerceIn(0f, 100f)
            if (clamped > 0f) {
                val fillWidth = (width * (clamped / 100f))
                    .coerceAtLeast(height.toFloat())
                    .coerceAtMost(width.toFloat())
                val fillRect = RectF(0f, 0f, fillWidth, height.toFloat())
                val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = WidgetHelper.color(
                        context,
                        if (isCompleted) R.color.widget_success else R.color.widget_accent
                    )
                    style = Paint.Style.FILL
                }
                canvas.drawRoundRect(fillRect, radius, radius, fillPaint)
            }

            // Year 1 & Year 2 marker ticks
            val tickPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = WidgetHelper.color(context, R.color.widget_bg_primary)
                alpha = 180
                style = Paint.Style.FILL
            }
            val tickW = 4f
            for (mark in listOf(0.333f, 0.666f)) {
                val tx = width * mark
                canvas.drawRoundRect(
                    RectF(tx - tickW / 2f, 6f, tx + tickW / 2f, height - 6f),
                    2f,
                    2f,
                    tickPaint
                )
            }

            return bitmap
        }
    }
}
