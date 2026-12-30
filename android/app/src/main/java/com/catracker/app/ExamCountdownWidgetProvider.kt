package com.catracker.app

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.util.Log
import android.widget.RemoteViews

class ExamCountdownWidgetProvider : AppWidgetProvider() {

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
        private const val TAG = "ExamCountdownWidget"

        fun refreshAll(context: Context) {
            try {
                val manager = AppWidgetManager.getInstance(context)
                val ids = manager.getAppWidgetIds(
                    ComponentName(context, ExamCountdownWidgetProvider::class.java)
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
                val prefs = context.getSharedPreferences(WidgetHelper.PREFS_NAME, Context.MODE_PRIVATE)
                val palette = WidgetHelper.resolvePalette(context)

                val hasSession = prefs.getBoolean("exam_hasSession", false)
                val name = prefs.getString("exam_name", "Set upcoming sitting") ?: "Set upcoming sitting"
                val dateLabel = prefs.getString("exam_dateLabel", "Date TBA") ?: "Date TBA"
                val startDateIso = prefs.getString("exam_startDateIso", "")
                var daysLeft = prefs.getInt("exam_daysLeft", 0)
                var ended = prefs.getBoolean("exam_ended", false)
                val targetCount = prefs.getInt("exam_targetCount", 0).coerceAtLeast(0)

                // Recompute live from LocalDate.now() so the countdown never goes stale offline
                val liveDiff = WidgetHelper.daysFromTodayTo(startDateIso)
                if (hasSession && liveDiff != null) {
                    if (liveDiff < 0) {
                        ended = true
                        daysLeft = 0
                    } else {
                        ended = false
                        daysLeft = liveDiff.toInt()
                    }
                }

                val views = RemoteViews(context.packageName, R.layout.widget_exam_countdown)
                // Cohesive Material 3 primaryContainer palette matching the app's Sessions & Journey cards
                WidgetHelper.applyBgTint(views, android.R.id.background, palette.bgPrimary)

                val chipBg = WidgetHelper.blendOpaque(
                    if (palette.isDark) Color.WHITE else Color.WHITE,
                    palette.bgPrimary,
                    if (palette.isDark) 0.16f else 0.70f
                )
                WidgetHelper.applyBgTint(views, R.id.exam_days_badge, chipBg)

                views.setTextColor(R.id.exam_eyebrow, palette.onPrimaryMuted)
                views.setTextColor(R.id.exam_name, palette.onPrimary)
                views.setTextColor(R.id.exam_date_chip, palette.onPrimaryMuted)
                views.setTextColor(R.id.exam_dot, palette.onPrimaryMuted)
                views.setTextColor(R.id.exam_sub_pill, palette.onPrimaryMuted)
                views.setTextColor(R.id.exam_days_value, palette.onPrimary)
                views.setTextColor(R.id.exam_days_label, palette.onPrimaryMuted)

                if (!hasSession) {
                    views.setTextViewText(R.id.exam_eyebrow, "Next exam session")
                    views.setTextViewText(R.id.exam_name, "No sitting scheduled")
                    views.setTextViewText(R.id.exam_date_chip, "Open app")
                    views.setTextViewText(R.id.exam_days_value, "—")
                    views.setTextViewText(R.id.exam_days_label, "tap to add")
                    views.setTextViewText(R.id.exam_sub_pill, "0 target papers")
                } else {
                    views.setTextViewText(
                        R.id.exam_eyebrow,
                        if (ended) "Latest exam session" else "Next exam session"
                    )
                    views.setTextViewText(R.id.exam_name, name.ifBlank { "Upcoming Sitting" })
                    views.setTextViewText(R.id.exam_date_chip, dateLabel.ifBlank { "Date TBA" })

                    when {
                        ended -> {
                            views.setTextViewText(R.id.exam_days_value, "Done")
                            views.setTextViewText(R.id.exam_days_label, "completed")
                        }
                        daysLeft <= 0 -> {
                            views.setTextViewText(R.id.exam_days_value, "Today")
                            views.setTextViewText(R.id.exam_days_label, "exam day")
                        }
                        daysLeft == 1 -> {
                            views.setTextViewText(R.id.exam_days_value, "1")
                            views.setTextViewText(R.id.exam_days_label, "day left")
                        }
                        else -> {
                            views.setTextViewText(R.id.exam_days_value, daysLeft.toString())
                            views.setTextViewText(R.id.exam_days_label, "days left")
                        }
                    }

                    views.setTextViewText(
                        R.id.exam_sub_pill,
                        if (targetCount == 1) "1 target paper" else "$targetCount target papers"
                    )
                }

                val pendingIntent = WidgetHelper.buildLaunchPendingIntent(
                    context = context,
                    requestCode = 102,
                    tab = "sessions"
                )
                views.setOnClickPendingIntent(android.R.id.background, pendingIntent)

                manager.updateAppWidget(widgetId, views)
            } catch (e: Exception) {
                Log.e(TAG, "updateWidget failed for id=$widgetId", e)
            }
        }
    }
}
