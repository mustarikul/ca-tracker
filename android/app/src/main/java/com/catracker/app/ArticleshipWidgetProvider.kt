package com.catracker.app

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.os.Bundle
import android.util.Log
import android.widget.RemoteViews
import java.time.LocalDate
import java.time.temporal.ChronoUnit

class ArticleshipWidgetProvider : AppWidgetProvider() {

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        WidgetHelper.handleLiveUpdateBroadcast(context, intent, Companion::refreshAll)
    }

    override fun onEnabled(context: Context) {
        super.onEnabled(context)
        refreshAll(context)
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle
    ) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions)
        updateWidget(context, appWidgetManager, appWidgetId)
    }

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
        private const val TAG = "ArticleshipWidget"

        fun refreshAll(context: Context) {
            try {
                val manager = AppWidgetManager.getInstance(context)
                val ids = manager.getAppWidgetIds(
                    ComponentName(context, ArticleshipWidgetProvider::class.java)
                )
                for (id in ids) {
                    updateWidget(context, manager, id)
                }
            } catch (e: Exception) {
                Log.e(TAG, "refreshAll failed", e)
            }
        }

        private fun updateWidget(
            context: Context,
            manager: AppWidgetManager,
            widgetId: Int
        ) {
            try {
                val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                val palette = WidgetHelper.resolvePalette(context)

                val firm = prefs.getString("firm", "ICAB Training Period") ?: "ICAB Training Period"
                val dates = prefs.getString("dates", "Open app to set dates") ?: "Open app to set dates"
                val startDate = WidgetHelper.parseLocalDate(prefs.getString("art_startDateIso", ""))
                val endDate = WidgetHelper.parseLocalDate(prefs.getString("art_endDateIso", ""))
                val confirmedComplete = prefs.getBoolean("art_confirmedComplete", false)

                var daysLabel = prefs.getString("daysLabel", "days left") ?: "days left"
                var daysValue = prefs.getInt("daysValue", 0).coerceAtLeast(0)
                var progressPct = prefs.getFloat("progressPct", 0f).coerceIn(0f, 100f)
                var elapsedDays = prefs.getInt("elapsedDays", 0).coerceAtLeast(0)
                var totalDays = prefs.getInt("totalDays", 0).coerceAtLeast(0)
                var statusText = prefs.getString("statusText", "${progressPct.toInt()}% elapsed")
                    ?: "${progressPct.toInt()}% elapsed"

                // Recompute fresh from LocalDate.now() so countdown updates even when app stays closed
                if (startDate != null && endDate != null && !endDate.isBefore(startDate)) {
                    val today = LocalDate.now()
                    val span = ChronoUnit.DAYS.between(startDate, endDate).coerceAtLeast(1L)
                    totalDays = span.toInt()
                    when {
                        confirmedComplete -> {
                            elapsedDays = totalDays
                            daysValue = 0
                            daysLabel = "complete"
                            progressPct = 100f
                            statusText = "Completed"
                        }
                        today.isBefore(startDate) -> {
                            elapsedDays = 0
                            daysValue = ChronoUnit.DAYS.between(today, startDate).toInt().coerceAtLeast(0)
                            daysLabel = "to start"
                            progressPct = 0f
                            statusText = "0% elapsed"
                        }
                        today.isAfter(endDate) -> {
                            elapsedDays = totalDays
                            daysValue = 0
                            daysLabel = "ended"
                            progressPct = 100f
                            statusText = "100% elapsed"
                        }
                        else -> {
                            elapsedDays = ChronoUnit.DAYS.between(startDate, today).toInt().coerceIn(0, totalDays)
                            daysValue = ChronoUnit.DAYS.between(today, endDate).toInt().coerceAtLeast(0)
                            daysLabel = if (daysValue == 1) "day left" else "days left"
                            progressPct = ((elapsedDays.toFloat() / totalDays.toFloat()) * 100f).coerceIn(0f, 100f)
                            statusText = "${Math.round(progressPct)}% elapsed"
                        }
                    }
                }

                val isCompleted = daysLabel.equals("Completed", ignoreCase = true) ||
                    daysLabel.equals("complete", ignoreCase = true) ||
                    confirmedComplete

                val views = RemoteViews(context.packageName, R.layout.widget_articleship)
                WidgetHelper.applyBgTint(views, android.R.id.background, palette.bgPrimary)

                views.setTextViewText(R.id.widget_eyebrow, "Articleship")
                views.setTextColor(R.id.widget_eyebrow, palette.onPrimaryMuted)
                views.setTextViewText(R.id.widget_firm, firm.ifBlank { "ICAB Training Period" })
                views.setTextColor(R.id.widget_firm, palette.onPrimary)
                views.setTextViewText(R.id.widget_dates, dates)
                views.setTextColor(R.id.widget_dates, palette.onPrimaryMuted)
                views.setTextViewText(R.id.widget_days_value, daysValue.toString())
                views.setTextColor(R.id.widget_days_value, palette.onPrimary)
                views.setTextViewText(R.id.widget_days_label, daysLabel)
                views.setTextColor(R.id.widget_days_label, palette.onPrimaryMuted)
                views.setTextViewText(R.id.widget_elapsed, statusText)
                views.setTextColor(R.id.widget_elapsed, palette.onPrimary)
                views.setTextViewText(
                    R.id.widget_days_ratio,
                    if (totalDays > 0) "$elapsedDays / $totalDays days" else "Open app to sync"
                )
                views.setTextColor(R.id.widget_days_ratio, palette.onPrimaryMuted)

                views.setTextColor(
                    R.id.widget_milestone_start,
                    if (progressPct >= 0f) palette.onPrimary else palette.onPrimaryMuted
                )
                views.setTextColor(
                    R.id.widget_milestone_y1,
                    if (progressPct >= 33.3f) palette.onPrimary else palette.onPrimaryMuted
                )
                views.setTextColor(
                    R.id.widget_milestone_y2,
                    if (progressPct >= 66.6f) palette.onPrimary else palette.onPrimaryMuted
                )
                views.setTextColor(
                    R.id.widget_milestone_finish,
                    if (progressPct >= 100f) palette.onPrimary else palette.onPrimaryMuted
                )

                views.setImageViewBitmap(
                    R.id.widget_progress_img,
                    renderMilestoneBarBitmap(palette, progressPct, isCompleted)
                )

                val pendingIntent = WidgetHelper.buildLaunchPendingIntent(
                    context = context,
                    requestCode = 101,
                    tab = "journey"
                )
                views.setOnClickPendingIntent(android.R.id.background, pendingIntent)

                manager.updateAppWidget(widgetId, views)
            } catch (e: Exception) {
                Log.e(TAG, "updateWidget failed for id=$widgetId", e)
            }
        }

        private fun renderMilestoneBarBitmap(
            palette: WidgetHelper.WidgetPalette,
            progressPct: Float,
            isCompleted: Boolean
        ): Bitmap {
            val width = 640
            val height = 36
            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            val radius = height / 2f

            val trackColor = WidgetHelper.blendOpaque(
                if (palette.isDark) 0xFFFFFFFF.toInt() else 0xFFFFFFFF.toInt(),
                palette.bgPrimary,
                if (palette.isDark) 0.22f else 0.72f
            )
            val trackRect = RectF(0f, 0f, width.toFloat(), height.toFloat())
            val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = trackColor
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
                    color = if (isCompleted) palette.success else palette.accent
                    style = Paint.Style.FILL
                }
                canvas.drawRoundRect(fillRect, radius, radius, fillPaint)
            }

            // Year 1 & Year 2 marker ticks
            val tickPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = palette.bgPrimary
                alpha = 200
                style = Paint.Style.FILL
            }
            val tickW = 5f
            for (mark in listOf(0.333f, 0.666f)) {
                val tx = width * mark
                canvas.drawRoundRect(
                    RectF(tx - tickW / 2f, 5f, tx + tickW / 2f, height - 5f),
                    2.5f,
                    2.5f,
                    tickPaint
                )
            }

            return bitmap
        }
    }
}
