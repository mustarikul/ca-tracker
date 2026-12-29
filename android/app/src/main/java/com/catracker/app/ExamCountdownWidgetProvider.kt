package com.catracker.app

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.widget.RemoteViews

class ExamCountdownWidgetProvider : AppWidgetProvider() {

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
                ComponentName(context, ExamCountdownWidgetProvider::class.java)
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
            val prefs = context.getSharedPreferences(WidgetHelper.PREFS_NAME, Context.MODE_PRIVATE)
            val hasSession = prefs.getBoolean("exam_hasSession", false)
            val name = prefs.getString("exam_name", "Set upcoming sitting") ?: "Set upcoming sitting"
            val dateLabel = prefs.getString("exam_dateLabel", "Date TBA") ?: "Date TBA"
            val daysLeft = prefs.getInt("exam_daysLeft", 0)
            val ended = prefs.getBoolean("exam_ended", false)
            val targetCount = prefs.getInt("exam_targetCount", 0).coerceAtLeast(0)

            val views = RemoteViews(context.packageName, R.layout.widget_exam_countdown)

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
        }
    }
}
