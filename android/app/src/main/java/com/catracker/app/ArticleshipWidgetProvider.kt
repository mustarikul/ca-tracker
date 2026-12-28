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

            // Highlight reached milestone labels to match the preview card
            val reachedColor = Color.parseColor("#410004")
            val mutedColor = Color.argb(128, 125, 43, 47)
            views.setTextColor(R.id.widget_milestone_start, if (progressPct >= 0f) reachedColor else mutedColor)
            views.setTextColor(R.id.widget_milestone_y1, if (progressPct >= 33.3f) reachedColor else mutedColor)
            views.setTextColor(R.id.widget_milestone_y2, if (progressPct >= 66.6f) reachedColor else mutedColor)
            views.setTextColor(R.id.widget_milestone_finish, if (progressPct >= 100f) reachedColor else mutedColor)

            views.setImageViewBitmap(
                R.id.widget_progress_img,
                renderMilestoneBarBitmap(progressPct, isCompleted)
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
         * Renders a crisp rounded horizontal milestone progress bar with subtle
         * Year 1 (33.3%) and Year 2 (66.6%) marker ticks to match the preview card.
         */
        private fun renderMilestoneBarBitmap(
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
                color = Color.argb(107, 255, 255, 255)
                style = Paint.Style.FILL
            }
            canvas.drawRoundRect(trackRect, radius, radius, trackPaint)

            val clamped = progressPct.coerceIn(0f, 100f)
            val fillWidth = (width * (clamped / 100f)).coerceAtLeast(height.toFloat()).coerceAtMost(width.toFloat())
            val fillRect = RectF(0f, 0f, fillWidth, height.toFloat())
            val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.parseColor(if (isCompleted) "#146C2E" else "#9A141A")
                style = Paint.Style.FILL
            }
            canvas.drawRoundRect(fillRect, radius, radius, fillPaint)

            // Subtle Year 1 & Year 2 milestone ticks
            val tickPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.argb(95, 255, 255, 255)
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
