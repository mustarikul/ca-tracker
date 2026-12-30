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
import java.time.format.TextStyle
import java.time.temporal.ChronoUnit
import java.util.Locale
import org.json.JSONArray

class StudyRhythmWidgetProvider : AppWidgetProvider() {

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
        private const val TAG = "StudyRhythmWidget"

        fun refreshAll(context: Context) {
            try {
                val manager = AppWidgetManager.getInstance(context)
                val ids = manager.getAppWidgetIds(
                    ComponentName(context, StudyRhythmWidgetProvider::class.java)
                )
                for (id in ids) {
                    updateWidget(context, manager, id)
                }
            } catch (e: Exception) {
                Log.e(TAG, "refreshAll failed", e)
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
            try {
                val prefs = context.getSharedPreferences(WidgetHelper.PREFS_NAME, Context.MODE_PRIVATE)
                val palette = WidgetHelper.resolvePalette(context)

                val savedTodayDate = WidgetHelper.parseLocalDate(prefs.getString("rhythm_todayIso", ""))
                var todayMins = prefs.getInt("rhythm_todayMins", 0).coerceAtLeast(0)
                var streak = prefs.getInt("rhythm_streak", 0).coerceAtLeast(0)
                val daysJson = prefs.getString("rhythm_daysJson", "[]") ?: "[]"

                var points = parseDayPoints(daysJson)

                // Handle midnight / day rollover offline so "today" stays accurate even if app is closed
                if (savedTodayDate != null) {
                    val shift = ChronoUnit.DAYS.between(savedTodayDate, LocalDate.now()).toInt()
                    if (shift > 0) {
                        val today = LocalDate.now()
                        val shifted = MutableList(7) { idx ->
                            val dayDate = today.minusDays((6 - idx).toLong())
                            val lbl = dayDate.dayOfWeek.getDisplayName(TextStyle.NARROW, Locale.US).take(1)
                            val oldIdx = idx + shift
                            val mins = if (oldIdx in points.indices) points[oldIdx].mins else 0
                            DayPoint(label = lbl, mins = mins, isToday = idx == 6)
                        }
                        points = shifted
                        todayMins = 0
                        if (shift > 1) {
                            streak = 0
                        } else if ((points.getOrNull(5)?.mins ?: 0) == 0) {
                            streak = 0
                        }
                    }
                }

                val weekMins = points.sumOf { it.mins }
                val activeDays = points.count { it.mins > 0 }

                val views = RemoteViews(context.packageName, R.layout.widget_study_rhythm)
                WidgetHelper.applyBgTint(views, android.R.id.background, palette.bgSurface)
                WidgetHelper.applyBgTint(views, R.id.rhythm_streak_pill, palette.bgSecondary)

                views.setTextColor(R.id.rhythm_eyebrow, palette.onSurfaceMuted)
                views.setTextColor(R.id.rhythm_today_value, palette.onSurface)
                views.setTextColor(R.id.rhythm_streak_pill, palette.onSecondary)
                views.setTextColor(R.id.rhythm_week_total, palette.onSurface)
                views.setTextColor(R.id.rhythm_active_days, palette.onSurfaceMuted)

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
                    renderCapsuleChartBitmap(palette, points)
                )

                val pendingIntent = WidgetHelper.buildLaunchPendingIntent(
                    context = context,
                    requestCode = 103,
                    tab = "study"
                )
                views.setOnClickPendingIntent(android.R.id.background, pendingIntent)

                manager.updateAppWidget(widgetId, views)
            } catch (e: Exception) {
                Log.e(TAG, "updateWidget failed for id=$widgetId", e)
            }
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
            val today = LocalDate.now()
            return (0..6).map { idx ->
                val dayDate = today.minusDays((6 - idx).toLong())
                val lbl = dayDate.dayOfWeek.getDisplayName(TextStyle.NARROW, Locale.US).take(1)
                DayPoint(lbl, 0, idx == 6)
            }
        }

        private fun renderCapsuleChartBitmap(
            palette: WidgetHelper.WidgetPalette,
            points: List<DayPoint>
        ): Bitmap {
            val width = 640
            val height = 160
            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)

            val trackColor = palette.track
            val accentColor = palette.accent
            val mutedBarColor = palette.onSurfaceMuted
            val mutedTextColor = palette.onSurfaceMuted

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

                barPaint.color = trackColor
                barPaint.alpha = if (palette.isDark) 130 else 115
                canvas.drawRoundRect(RectF(left, topPad, right, barBottom), radius, radius, barPaint)

                if (day.mins > 0) {
                    val ratio = (day.mins.toFloat() / maxMins.toFloat()).coerceIn(0f, 1f)
                    val filledH = (maxBarHeight * ratio).coerceAtLeast(barWidth * 0.72f)
                    val top = (barBottom - filledH).coerceAtLeast(topPad)
                    barPaint.color = if (day.isToday) accentColor else mutedBarColor
                    barPaint.alpha = if (day.isToday) 255 else 155
                    canvas.drawRoundRect(RectF(left, top, right, barBottom), radius, radius, barPaint)
                }

                textPaint.color = if (day.isToday) accentColor else mutedTextColor
                canvas.drawText(day.label, cx, height - 8f, textPaint)
            }

            return bitmap
        }
    }
}
