package com.catracker.app

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import androidx.core.content.ContextCompat

/**
 * Shared helpers for CA Tracker home screen widgets.
 * Supports adaptive Light/Dark color resolution and deep-link tab routing
 * with Android 12–17 widget-to-app launch morphing on @android:id/background.
 */
object WidgetHelper {
    const val PREFS_NAME = "ca_tracker_widget_prefs"
    const val EXTRA_OPEN_TAB = "extra_open_tab"

    fun isNightMode(context: Context): Boolean {
        val mode = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        return mode == Configuration.UI_MODE_NIGHT_YES
    }

    fun color(context: Context, resId: Int): Int {
        return ContextCompat.getColor(context, resId)
    }

    fun buildLaunchPendingIntent(
        context: Context,
        requestCode: Int,
        tab: String
    ): PendingIntent {
        val launchIntent = Intent(context, MainActivity::class.java).apply {
            action = "com.catracker.app.OPEN_TAB_$tab"
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra(EXTRA_OPEN_TAB, tab)
        }
        return PendingIntent.getActivity(
            context,
            requestCode,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    fun formatDuration(mins: Int): String {
        val safe = mins.coerceAtLeast(0)
        if (safe < 60) return "${safe}m"
        val h = safe / 60
        val m = safe % 60
        return if (m == 0) "${h}h" else "${h}h ${m}m"
    }

    fun refreshAll(context: Context) {
        ArticleshipWidgetProvider.refreshAll(context)
        ExamCountdownWidgetProvider.refreshAll(context)
        StudyRhythmWidgetProvider.refreshAll(context)
        PapersProgressWidgetProvider.refreshAll(context)
    }
}
