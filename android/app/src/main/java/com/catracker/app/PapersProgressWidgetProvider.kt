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

class PapersProgressWidgetProvider : AppWidgetProvider() {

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
        private const val TAG = "PapersProgressWidget"

        fun refreshAll(context: Context) {
            try {
                val manager = AppWidgetManager.getInstance(context)
                val ids = manager.getAppWidgetIds(
                    ComponentName(context, PapersProgressWidgetProvider::class.java)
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

                val passed = prefs.getInt("papers_passed", 0).coerceAtLeast(0)
                val total = prefs.getInt("papers_total", 17).coerceAtLeast(1)
                val certDone = prefs.getInt("papers_certDone", 0).coerceAtLeast(0)
                val certTotal = prefs.getInt("papers_certTotal", 7).coerceAtLeast(1)
                val profDone = prefs.getInt("papers_profDone", 0).coerceAtLeast(0)
                val profTotal = prefs.getInt("papers_profTotal", 7).coerceAtLeast(1)
                val advDone = prefs.getInt("papers_advDone", 0).coerceAtLeast(0)
                val advTotal = prefs.getInt("papers_advTotal", 3).coerceAtLeast(1)
                val failures = prefs.getInt("papers_failures", 0).coerceAtLeast(0)

                val views = RemoteViews(context.packageName, R.layout.widget_papers_progress)
                WidgetHelper.applyBgTint(views, android.R.id.background, palette.bgSurface)

                views.setTextViewText(R.id.papers_count_value, "$passed/$total")
                views.setTextColor(R.id.papers_count_value, palette.onSurface)
                views.setTextColor(R.id.papers_passed_label, palette.onSurfaceMuted)
                views.setTextColor(R.id.papers_title, palette.onSurface)
                views.setTextColor(R.id.papers_label_cert, palette.onSurfaceMuted)
                views.setTextColor(R.id.papers_label_prof, palette.onSurfaceMuted)
                views.setTextColor(R.id.papers_label_adv, palette.onSurfaceMuted)
                views.setTextViewText(R.id.papers_val_cert, "$certDone/$certTotal")
                views.setTextColor(R.id.papers_val_cert, palette.onSurface)
                views.setTextViewText(R.id.papers_val_prof, "$profDone/$profTotal")
                views.setTextColor(R.id.papers_val_prof, palette.onSurface)
                views.setTextViewText(R.id.papers_val_adv, "$advDone/$advTotal")
                views.setTextColor(R.id.papers_val_adv, palette.onSurface)

                if (passed >= total) {
                    views.setTextViewText(R.id.papers_status_pill, "Qualified")
                    views.setInt(R.id.papers_status_pill, "setBackgroundResource", R.drawable.widget_pill_success)
                    WidgetHelper.applyBgTint(views, R.id.papers_status_pill, palette.successBg)
                    views.setTextColor(R.id.papers_status_pill, palette.onSuccess)
                } else if (failures == 0) {
                    views.setTextViewText(R.id.papers_status_pill, "Clean")
                    views.setInt(R.id.papers_status_pill, "setBackgroundResource", R.drawable.widget_pill_success)
                    WidgetHelper.applyBgTint(views, R.id.papers_status_pill, palette.successBg)
                    views.setTextColor(R.id.papers_status_pill, palette.onSuccess)
                } else {
                    views.setTextViewText(
                        R.id.papers_status_pill,
                        if (failures == 1) "1 retake" else "$failures retakes"
                    )
                    views.setInt(R.id.papers_status_pill, "setBackgroundResource", R.drawable.widget_pill_tertiary)
                    WidgetHelper.applyBgTint(views, R.id.papers_status_pill, palette.bgPrimary)
                    views.setTextColor(R.id.papers_status_pill, palette.onPrimary)
                }

                val overallRatio = (passed.toFloat() / total.toFloat()).coerceIn(0f, 1f)
                views.setImageViewBitmap(
                    R.id.papers_ring_img,
                    renderRingBitmap(palette, overallRatio, passed >= total)
                )
                views.setImageViewBitmap(
                    R.id.papers_bar_cert,
                    renderLevelBarBitmap(palette, certDone.toFloat() / certTotal.toFloat(), certDone >= certTotal)
                )
                views.setImageViewBitmap(
                    R.id.papers_bar_prof,
                    renderLevelBarBitmap(palette, profDone.toFloat() / profTotal.toFloat(), profDone >= profTotal)
                )
                views.setImageViewBitmap(
                    R.id.papers_bar_adv,
                    renderLevelBarBitmap(palette, advDone.toFloat() / advTotal.toFloat(), advDone >= advTotal)
                )

                val pendingIntent = WidgetHelper.buildLaunchPendingIntent(
                    context = context,
                    requestCode = 104,
                    tab = "papers"
                )
                views.setOnClickPendingIntent(android.R.id.background, pendingIntent)

                manager.updateAppWidget(widgetId, views)
            } catch (e: Exception) {
                Log.e(TAG, "updateWidget failed for id=$widgetId", e)
            }
        }

        private fun renderRingBitmap(
            palette: WidgetHelper.WidgetPalette,
            ratio: Float,
            allComplete: Boolean
        ): Bitmap {
            val size = 220
            val stroke = 20f
            val inset = stroke / 2f + 6f
            val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            val oval = RectF(inset, inset, size - inset, size - inset)

            val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = palette.track
                style = Paint.Style.STROKE
                strokeWidth = stroke
                strokeCap = Paint.Cap.ROUND
            }
            canvas.drawArc(oval, 0f, 360f, false, trackPaint)

            if (ratio > 0f) {
                val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = if (allComplete) palette.success else palette.accent
                    style = Paint.Style.STROKE
                    strokeWidth = stroke
                    strokeCap = Paint.Cap.ROUND
                }
                val sweep = (ratio * 360f).coerceIn(6f, 360f)
                canvas.drawArc(oval, -90f, sweep, false, fillPaint)
            }

            return bitmap
        }

        private fun renderLevelBarBitmap(
            palette: WidgetHelper.WidgetPalette,
            ratio: Float,
            complete: Boolean
        ): Bitmap {
            val width = 260
            val height = 20
            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            val radius = height / 2f

            val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = palette.track
                style = Paint.Style.FILL
            }
            canvas.drawRoundRect(RectF(0f, 0f, width.toFloat(), height.toFloat()), radius, radius, trackPaint)

            val clamped = ratio.coerceIn(0f, 1f)
            if (clamped > 0f) {
                val fillW = (width * clamped).coerceAtLeast(height.toFloat()).coerceAtMost(width.toFloat())
                val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = if (complete) palette.success else palette.accent
                    style = Paint.Style.FILL
                }
                canvas.drawRoundRect(RectF(0f, 0f, fillW, height.toFloat()), radius, radius, fillPaint)
            }

            return bitmap
        }
    }
}
