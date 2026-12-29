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
import org.json.JSONArray

class StudyRhythmWidgetProvider : AppWidgetProvider() {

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
        fun refreshAll(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(
                ComponentName(context, StudyRhythmWidgetProvider::class.java)
            )
            for (id in ids) {
                updateWidget(context, manager, id)
            }
        }

        private data class DayPoint(
            val label: String,
            val mins: Int,
            val isToday: Boolean
        )

        private fun updateWidget(
            context: Context,
            manager: AppWidgetManager,
            widgetId: Int
        ) {
            val prefs = context.getSharedPreferences(WidgetHelper.PREFS_NAME, Context.MODE_PRIVATE)
            val todayMins = prefs.getInt("rhythm_todayMins", 0).coerceAtLeast(0)
            val weekMins = prefs.getInt("rhythm_weekMins", 0).coerceAtLeast(0)
            val streak = prefs.getInt("rhythm_streak", 0).coerceAtLeast(0)
            val activeDays = prefs.getInt("rhythm_activeDays", 0).coerceIn(0, 7)
            val daysJson = prefs.getString("rhythm_daysJson", "[]") ?: "[]"

            val points = parseDayPoints(daysJson)

            val views = RemoteViews(context.packageName, R.layout.widget_study_rhythm)
            views.setTextViewText(
                R.id.rhythm_today_value,
                "${WidgetHelper.formatDuration(todayMins)} today"
            )
            views.setTextViewText(R.id.rhythm_streak_pill, "${streak}d streak")
            views.setTextViewText(
                R.id.rhythm_week_total,
                "7d total: ${WidgetHelper.formatDuration(weekMins)}"
            )
            views.setTextViewText(R.id.rhythm_active_days, "$activeDays/7 active days")
            views.setImageViewBitmap(
                R.id.rhythm_chart_img,
                renderCapsuleChartBitmap(context, points)
            )

            val pendingIntent = WidgetHelper.buildLaunchPendingIntent(
                context = context,
                requestCode = 103,
                tab = "study"
            )
            views.setOnClickPendingIntent(android.R.id.background, pendingIntent)

            manager.updateAppWidget(widgetId, views)
        }

        private fun parseDayPoints(raw: String): List<DayPoint> {
            return try {
                val arr = JSONArray(raw)
                val out = mutableListOf<DayPoint>()
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    out.add(
                        DayPoint(
                            label = obj.optString("label", "").take(1),
                            mins = obj.optInt("mins", 0).coerceAtLeast(0),
                            isToday = obj.optBoolean("isToday", i == arr.length() - 1)
                        )
                    )
                }
                if (out.size == 7) out else defaultDayPoints()
            } catch (_: Exception) {
                defaultDayPoints()
            }
        }

        private fun defaultDayPoints(): List<DayPoint> {
            val labels = listOf("M", "T", "W", "T", "F", "S", "S")
            return labels.mapIndexed { idx, lbl -> DayPoint(lbl, 0, idx == 6) }
        }

        private fun renderCapsuleChartBitmap(
            context: Context,
            points: List<DayPoint>
        ): Bitmap {
            val width = 640
            val height = 160
            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)

            val trackColor = WidgetHelper.color(context, R.color.widget_track)
            val accentColor = WidgetHelper.color(context, R.color.widget_accent)
            val mutedBarColor = WidgetHelper.color(context, R.color.widget_on_surface_muted)
            val mutedTextColor = WidgetHelper.color(context, R.color.widget_on_surface_muted)

            val barPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
            val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                textAlign = Paint.Align.CENTER
                textSize = 26f
                isFakeBoldText = true
            }

            val labelArea = 38f
            val topPad = 10f
            val barBottom = height - labelArea
            val maxBarHeight = (barBottom - topPad).coerceAtLeast(24f)
            val maxMins = (points.maxOfOrNull { it.mins } ?: 0).coerceAtLeast(60)
            val colWidth = width / 7f
            val barWidth = (colWidth * 0.50f).coerceAtMost(46f)

            points.forEachIndexed { idx, day ->
                val cx = colWidth * idx + colWidth / 2f
                val left = cx - barWidth / 2f
                val right = cx + barWidth / 2f
                val radius = barWidth / 2f

                // Background capsule track
                barPaint.color = trackColor
                barPaint.alpha = 90
                canvas.drawRoundRect(RectF(left, topPad, right, barBottom), radius, radius, barPaint)

                // Active fill capsule
                if (day.mins > 0) {
                    val ratio = (day.mins.toFloat() / maxMins.toFloat()).coerceIn(0f, 1f)
                    val filledH = (maxBarHeight * ratio).coerceAtLeast(barWidth * 0.72f)
                    val top = (barBottom - filledH).coerceAtLeast(topPad)
                    barPaint.color = if (day.isToday) accentColor else mutedBarColor
                    barPaint.alpha = if (day.isToday) 255 else 150
                    canvas.drawRoundRect(RectF(left, top, right, barBottom), radius, radius, barPaint)
                }

                // Day label
                textPaint.color = if (day.isToday) accentColor else mutedTextColor
                canvas.drawText(day.label, cx, height - 8f, textPaint)
            }

            return bitmap
        }
    }
}
