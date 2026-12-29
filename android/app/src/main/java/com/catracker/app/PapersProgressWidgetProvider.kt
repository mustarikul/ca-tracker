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

class PapersProgressWidgetProvider : AppWidgetProvider() {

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
                ComponentName(context, PapersProgressWidgetProvider::class.java)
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
            views.setTextViewText(R.id.papers_count_value, "$passed/$total")
            views.setTextViewText(R.id.papers_val_cert, "$certDone/$certTotal")
            views.setTextViewText(R.id.papers_val_prof, "$profDone/$profTotal")
            views.setTextViewText(R.id.papers_val_adv, "$advDone/$advTotal")

            if (passed >= total) {
                views.setTextViewText(R.id.papers_status_pill, "Qualified")
                views.setInt(R.id.papers_status_pill, "setBackgroundResource", R.drawable.widget_pill_success)
                views.setTextColor(
                    R.id.papers_status_pill,
                    WidgetHelper.color(context, R.color.widget_on_success)
                )
            } else if (failures == 0) {
                views.setTextViewText(R.id.papers_status_pill, "Clean")
                views.setInt(R.id.papers_status_pill, "setBackgroundResource", R.drawable.widget_pill_success)
                views.setTextColor(
                    R.id.papers_status_pill,
                    WidgetHelper.color(context, R.color.widget_on_success)
                )
            } else {
                views.setTextViewText(
                    R.id.papers_status_pill,
                    if (failures == 1) "1 retake" else "$failures retakes"
                )
                views.setInt(R.id.papers_status_pill, "setBackgroundResource", R.drawable.widget_pill_tertiary)
                views.setTextColor(
                    R.id.papers_status_pill,
                    WidgetHelper.color(context, R.color.widget_on_tertiary)
                )
            }

            val overallRatio = (passed.toFloat() / total.toFloat()).coerceIn(0f, 1f)
            views.setImageViewBitmap(
                R.id.papers_ring_img,
                renderRingBitmap(context, overallRatio, passed >= total)
            )
            views.setImageViewBitmap(
                R.id.papers_bar_cert,
                renderLevelBarBitmap(context, certDone.toFloat() / certTotal.toFloat(), certDone >= certTotal)
            )
            views.setImageViewBitmap(
                R.id.papers_bar_prof,
                renderLevelBarBitmap(context, profDone.toFloat() / profTotal.toFloat(), profDone >= profTotal)
            )
            views.setImageViewBitmap(
                R.id.papers_bar_adv,
                renderLevelBarBitmap(context, advDone.toFloat() / advTotal.toFloat(), advDone >= advTotal)
            )

            val pendingIntent = WidgetHelper.buildLaunchPendingIntent(
                context = context,
                requestCode = 104,
                tab = "papers"
            )
            views.setOnClickPendingIntent(android.R.id.background, pendingIntent)

            manager.updateAppWidget(widgetId, views)
        }

        private fun renderRingBitmap(
            context: Context,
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
                color = WidgetHelper.color(context, R.color.widget_track)
                style = Paint.Style.STROKE
                strokeWidth = stroke
                strokeCap = Paint.Cap.ROUND
            }
            canvas.drawArc(oval, 0f, 360f, false, trackPaint)

            if (ratio > 0f) {
                val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = WidgetHelper.color(
                        context,
                        if (allComplete) R.color.widget_success else R.color.widget_accent
                    )
                    style = Paint.Style.STROKE
                    strokeWidth = stroke
                    strokeCap = Paint.Cap.ROUND
                }
                val sweep = (ratio * 360f).coerceIn(4f, 360f)
                canvas.drawArc(oval, -90f, sweep, false, fillPaint)
            }

            return bitmap
        }

        private fun renderLevelBarBitmap(
            context: Context,
            ratio: Float,
            complete: Boolean
        ): Bitmap {
            val width = 260
            val height = 20
            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            val radius = height / 2f

            val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = WidgetHelper.color(context, R.color.widget_track)
                style = Paint.Style.FILL
            }
            canvas.drawRoundRect(RectF(0f, 0f, width.toFloat(), height.toFloat()), radius, radius, trackPaint)

            val clamped = ratio.coerceIn(0f, 1f)
            if (clamped > 0f) {
                val fillW = (width * clamped).coerceAtLeast(height.toFloat()).coerceAtMost(width.toFloat())
                val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = WidgetHelper.color(
                        context,
                        if (complete) R.color.widget_success else R.color.widget_accent
                    )
                    style = Paint.Style.FILL
                }
                canvas.drawRoundRect(RectF(0f, 0f, fillW, height.toFloat()), radius, radius, fillPaint)
            }

            return bitmap
        }
    }
}
