package com.catracker.app

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.util.Log

class StudyRhythmWidgetProvider : AppWidgetProvider() {

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        WidgetHelper.handleLiveUpdateBroadcast(context, intent, Companion::refreshAll)
    }

    override fun onEnabled(context: Context) {
        super.onEnabled(context)
        refreshAll(context)
        WidgetHelper.maybePushGeneratedPreviews(context, force = false)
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
        WidgetHelper.maybePushGeneratedPreviews(context, force = false)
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

        private fun updateWidget(
            context: Context,
            manager: AppWidgetManager,
            widgetId: Int
        ) {
            try {
                val (wDp, hDp) = WidgetHelper.getWidgetSizeDp(context, manager, widgetId, 360, 165)
                val views = WidgetHelper.buildStudyRhythmViews(
                    context = context,
                    isPreview = false,
                    widgetWidthDp = wDp,
                    widgetHeightDp = hDp
                )
                manager.updateAppWidget(widgetId, views)
            } catch (e: Exception) {
                Log.e(TAG, "updateWidget failed for id=$widgetId", e)
            }
        }
    }
}
