package com.catracker.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProviderInfo
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.os.Build
import android.util.Log
import android.widget.RemoteViews
import androidx.core.content.ContextCompat
import java.time.LocalDate
import java.time.format.TextStyle
import java.time.temporal.ChronoUnit
import java.util.Locale
import kotlin.math.cos
import kotlin.math.sin
import org.json.JSONArray
import org.json.JSONObject

/**
 * Shared engine for CA Tracker home screen widgets.
 *
 * Design & Reliability architecture:
 * - Solid pre-baked opaque rounded backgrounds swapped via setBackgroundResource()
 *   (universally reliable across Android 8–17 & all OEM launchers; zero reflection issues)
 * - @android:id/background + @dimen/widget_corner_radius + clipToOutline for silky
 *   Android 12–17 widget-to-app launch morphing matching Light/Dark + Settings color themes
 * - Live Material You dynamic wallpaper tokens on API 31+ when palette == "system"
 * - Offline live date recalculations via java.time.LocalDate (countdown & midnight rollover)
 * - Expressive Material 3 shapes (soft scalloped cookie badge, thick rounded-cap ring,
 *   capsule 7-day bar chart, milestone bar with Year 1 / Year 2 ticks) rendered cleanly
 *   as compact anti-aliased bitmaps
 * - Android 15+ (API 35) AppWidgetManager.setWidgetPreview() for live themed picker previews
 */
object WidgetHelper {
    const val PREFS_NAME = "ca_tracker_widget_prefs"
    const val EXTRA_OPEN_TAB = "extra_open_tab"
    private const val TAG = "CATrackerWidget"
    private const val PREVIEW_THROTTLE_MS = 35L * 60L * 1000L
    private const val KEY_LAST_PREVIEW_PUSH_MS = "last_preview_push_ms"
    private const val KEY_LAST_PREVIEW_SIG = "last_preview_sig"
    const val KEY_HAS_SYNCED_DATA = "has_synced_data"

    private val LIVE_UPDATE_ACTIONS = setOf(
        Intent.ACTION_DATE_CHANGED,
        Intent.ACTION_TIME_CHANGED,
        Intent.ACTION_TIMEZONE_CHANGED,
        Intent.ACTION_MY_PACKAGE_REPLACED,
    )

    data class WidgetDrawables(
        val bgPrimary: Int,
        val bgSurface: Int,
        val chipOnPrimary: Int,
        val chipSecondary: Int,
        val chipSuccess: Int,
        val chipError: Int,
        val chipTertiary: Int,
    )

    data class WidgetPalette(
        val id: String,
        val isDark: Boolean,
        val drawables: WidgetDrawables,
        val bgPrimary: Int,
        val onPrimary: Int,
        val onPrimaryMuted: Int,
        val bgSurface: Int,
        val surfaceHigh: Int,
        val onSurface: Int,
        val onSurfaceMuted: Int,
        val bgSecondary: Int,
        val onSecondary: Int,
        val bgTertiary: Int,
        val onTertiary: Int,
        val accent: Int,
        val onAccent: Int,
        val successBg: Int,
        val onSuccess: Int,
        val success: Int,
        val errorBg: Int,
        val onError: Int,
        val track: Int,
        val trackOnPrimary: Int,
    )

    private data class DayPoint(
        val label: String,
        val mins: Int,
        val isToday: Boolean
    )

    fun isNightMode(context: Context): Boolean {
        val mode = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        return mode == Configuration.UI_MODE_NIGHT_YES
    }

    private fun themedContext(context: Context, useDark: Boolean): Context {
        val desiredNight = if (useDark) Configuration.UI_MODE_NIGHT_YES else Configuration.UI_MODE_NIGHT_NO
        val currentNight = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        if (currentNight == desiredNight) return context
        val config = Configuration(context.resources.configuration).apply {
            uiMode = (uiMode and Configuration.UI_MODE_NIGHT_MASK.inv()) or desiredNight
        }
        return context.createConfigurationContext(config)
    }

    private fun color(context: Context, resId: Int): Int {
        return ContextCompat.getColor(context, resId)
    }

    private fun resolveDrawables(paletteId: String, useDark: Boolean): WidgetDrawables {
        val chipSuccess = if (useDark) R.drawable.widget_chip_success_dark else R.drawable.widget_chip_success_light
        val chipError = if (useDark) R.drawable.widget_chip_error_dark else R.drawable.widget_chip_error_light
        val chipTertiary = if (useDark) R.drawable.widget_chip_tertiary_dark else R.drawable.widget_chip_tertiary_light
        return when (paletteId) {
            "system" -> if (useDark) {
                WidgetDrawables(
                    R.drawable.widget_bg_system_primary_dark,
                    R.drawable.widget_bg_system_surface_dark,
                    R.drawable.widget_chip_system_on_primary_dark,
                    R.drawable.widget_chip_system_secondary_dark,
                    chipSuccess,
                    chipError,
                    chipTertiary,
                )
            } else {
                WidgetDrawables(
                    R.drawable.widget_bg_system_primary_light,
                    R.drawable.widget_bg_system_surface_light,
                    R.drawable.widget_chip_system_on_primary_light,
                    R.drawable.widget_chip_system_secondary_light,
                    chipSuccess,
                    chipError,
                    chipTertiary,
                )
            }
            "iris" -> if (useDark) {
                WidgetDrawables(
                    R.drawable.widget_bg_iris_primary_dark,
                    R.drawable.widget_bg_iris_surface_dark,
                    R.drawable.widget_chip_iris_on_primary_dark,
                    R.drawable.widget_chip_iris_secondary_dark,
                    chipSuccess,
                    chipError,
                    chipTertiary,
                )
            } else {
                WidgetDrawables(
                    R.drawable.widget_bg_iris_primary_light,
                    R.drawable.widget_bg_iris_surface_light,
                    R.drawable.widget_chip_iris_on_primary_light,
                    R.drawable.widget_chip_iris_secondary_light,
                    chipSuccess,
                    chipError,
                    chipTertiary,
                )
            }
            "ocean" -> if (useDark) {
                WidgetDrawables(
                    R.drawable.widget_bg_ocean_primary_dark,
                    R.drawable.widget_bg_ocean_surface_dark,
                    R.drawable.widget_chip_ocean_on_primary_dark,
                    R.drawable.widget_chip_ocean_secondary_dark,
                    chipSuccess,
                    chipError,
                    chipTertiary,
                )
            } else {
                WidgetDrawables(
                    R.drawable.widget_bg_ocean_primary_light,
                    R.drawable.widget_bg_ocean_surface_light,
                    R.drawable.widget_chip_ocean_on_primary_light,
                    R.drawable.widget_chip_ocean_secondary_light,
                    chipSuccess,
                    chipError,
                    chipTertiary,
                )
            }
            "forest" -> if (useDark) {
                WidgetDrawables(
                    R.drawable.widget_bg_forest_primary_dark,
                    R.drawable.widget_bg_forest_surface_dark,
                    R.drawable.widget_chip_forest_on_primary_dark,
                    R.drawable.widget_chip_forest_secondary_dark,
                    chipSuccess,
                    chipError,
                    chipTertiary,
                )
            } else {
                WidgetDrawables(
                    R.drawable.widget_bg_forest_primary_light,
                    R.drawable.widget_bg_forest_surface_light,
                    R.drawable.widget_chip_forest_on_primary_light,
                    R.drawable.widget_chip_forest_secondary_light,
                    chipSuccess,
                    chipError,
                    chipTertiary,
                )
            }
            "terracotta" -> if (useDark) {
                WidgetDrawables(
                    R.drawable.widget_bg_terracotta_primary_dark,
                    R.drawable.widget_bg_terracotta_surface_dark,
                    R.drawable.widget_chip_terracotta_on_primary_dark,
                    R.drawable.widget_chip_terracotta_secondary_dark,
                    chipSuccess,
                    chipError,
                    chipTertiary,
                )
            } else {
                WidgetDrawables(
                    R.drawable.widget_bg_terracotta_primary_light,
                    R.drawable.widget_bg_terracotta_surface_light,
                    R.drawable.widget_chip_terracotta_on_primary_light,
                    R.drawable.widget_chip_terracotta_secondary_light,
                    chipSuccess,
                    chipError,
                    chipTertiary,
                )
            }
            "berry" -> if (useDark) {
                WidgetDrawables(
                    R.drawable.widget_bg_berry_primary_dark,
                    R.drawable.widget_bg_berry_surface_dark,
                    R.drawable.widget_chip_berry_on_primary_dark,
                    R.drawable.widget_chip_berry_secondary_dark,
                    chipSuccess,
                    chipError,
                    chipTertiary,
                )
            } else {
                WidgetDrawables(
                    R.drawable.widget_bg_berry_primary_light,
                    R.drawable.widget_bg_berry_surface_light,
                    R.drawable.widget_chip_berry_on_primary_light,
                    R.drawable.widget_chip_berry_secondary_light,
                    chipSuccess,
                    chipError,
                    chipTertiary,
                )
            }
            else -> if (useDark) {
                WidgetDrawables(
                    R.drawable.widget_bg_ca_primary_dark,
                    R.drawable.widget_bg_ca_surface_dark,
                    R.drawable.widget_chip_ca_on_primary_dark,
                    R.drawable.widget_chip_ca_secondary_dark,
                    chipSuccess,
                    chipError,
                    chipTertiary,
                )
            } else {
                WidgetDrawables(
                    R.drawable.widget_bg_ca_primary_light,
                    R.drawable.widget_bg_ca_surface_light,
                    R.drawable.widget_chip_ca_on_primary_light,
                    R.drawable.widget_chip_ca_secondary_light,
                    chipSuccess,
                    chipError,
                    chipTertiary,
                )
            }
        }
    }

    fun resolvePalette(context: Context): WidgetPalette {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val paletteId = prefs.getString("theme_palette", "ca") ?: "ca"
        val themeMode = prefs.getString("theme_mode", "system") ?: "system"
        val useDark = when (themeMode) {
            "dark" -> true
            "light" -> false
            else -> isNightMode(context)
        }
        val tCtx = themedContext(context, useDark)
        val drawables = resolveDrawables(paletteId, useDark)

        // Live Material You dynamic wallpaper tokens on Android 12+ when System palette is selected
        if (paletteId == "system" && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return WidgetPalette(
                id = paletteId,
                isDark = useDark,
                drawables = drawables,
                bgPrimary = color(tCtx, R.color.widget_sys_bg_primary),
                onPrimary = color(tCtx, R.color.widget_sys_on_primary),
                onPrimaryMuted = color(tCtx, R.color.widget_sys_on_primary_muted),
                bgSurface = color(tCtx, R.color.widget_sys_bg_surface),
                surfaceHigh = color(tCtx, R.color.widget_sys_surface_high),
                onSurface = color(tCtx, R.color.widget_sys_on_surface),
                onSurfaceMuted = color(tCtx, R.color.widget_sys_on_surface_muted),
                bgSecondary = color(tCtx, R.color.widget_sys_bg_secondary),
                onSecondary = color(tCtx, R.color.widget_sys_on_secondary),
                bgTertiary = color(tCtx, R.color.widget_bg_tertiary),
                onTertiary = color(tCtx, R.color.widget_on_tertiary),
                accent = color(tCtx, R.color.widget_sys_accent),
                onAccent = color(tCtx, R.color.widget_sys_on_accent),
                successBg = color(tCtx, R.color.widget_success_bg),
                onSuccess = color(tCtx, R.color.widget_on_success),
                success = color(tCtx, R.color.widget_success),
                errorBg = color(tCtx, R.color.widget_error_bg),
                onError = color(tCtx, R.color.widget_on_error),
                track = color(tCtx, R.color.widget_sys_track),
                trackOnPrimary = if (useDark) Color.argb(68, 255, 255, 255) else Color.argb(190, 255, 255, 255),
            )
        }

        val fallback = WidgetPalette(
            id = paletteId,
            isDark = useDark,
            drawables = drawables,
            bgPrimary = color(tCtx, R.color.widget_bg_primary),
            onPrimary = color(tCtx, R.color.widget_on_primary),
            onPrimaryMuted = color(tCtx, R.color.widget_on_primary_muted),
            bgSurface = color(tCtx, R.color.widget_bg_surface),
            surfaceHigh = color(tCtx, R.color.widget_surface_high),
            onSurface = color(tCtx, R.color.widget_on_surface),
            onSurfaceMuted = color(tCtx, R.color.widget_on_surface_muted),
            bgSecondary = color(tCtx, R.color.widget_bg_secondary),
            onSecondary = color(tCtx, R.color.widget_on_secondary),
            bgTertiary = color(tCtx, R.color.widget_bg_tertiary),
            onTertiary = color(tCtx, R.color.widget_on_tertiary),
            accent = color(tCtx, R.color.widget_accent),
            onAccent = color(tCtx, R.color.widget_on_accent),
            successBg = color(tCtx, R.color.widget_success_bg),
            onSuccess = color(tCtx, R.color.widget_on_success),
            success = color(tCtx, R.color.widget_success),
            errorBg = color(tCtx, R.color.widget_error_bg),
            onError = color(tCtx, R.color.widget_on_error),
            track = color(tCtx, R.color.widget_track),
            trackOnPrimary = color(tCtx, R.color.widget_track_on_primary),
        )

        val rawJson = prefs.getString(
            if (useDark) "theme_dark_json" else "theme_light_json",
            ""
        ).orEmpty()
        if (rawJson.isBlank()) return fallback

        return try {
            val obj = JSONObject(rawJson)
            fun parse(key: String, def: Int): Int {
                val hex = obj.optString(key, "").trim()
                if (hex.isEmpty()) return def
                return try {
                    Color.parseColor(hex)
                } catch (_: Exception) {
                    def
                }
            }
            WidgetPalette(
                id = paletteId,
                isDark = useDark,
                drawables = drawables,
                bgPrimary = parse("bgPrimary", fallback.bgPrimary),
                onPrimary = parse("onPrimary", fallback.onPrimary),
                onPrimaryMuted = parse("onPrimaryMuted", fallback.onPrimaryMuted),
                bgSurface = parse("bgSurface", fallback.bgSurface),
                surfaceHigh = parse("surfaceHigh", fallback.surfaceHigh),
                onSurface = parse("onSurface", fallback.onSurface),
                onSurfaceMuted = parse("onSurfaceMuted", fallback.onSurfaceMuted),
                bgSecondary = parse("bgSecondary", fallback.bgSecondary),
                onSecondary = parse("onSecondary", fallback.onSecondary),
                bgTertiary = parse("bgTertiary", fallback.bgTertiary),
                onTertiary = parse("onTertiary", fallback.onTertiary),
                accent = parse("accent", fallback.accent),
                onAccent = parse("onAccent", fallback.onAccent),
                successBg = parse("successBg", fallback.successBg),
                onSuccess = parse("onSuccess", fallback.onSuccess),
                success = parse("success", fallback.success),
                errorBg = fallback.errorBg,
                onError = fallback.onError,
                track = parse("track", fallback.track),
                trackOnPrimary = parse("trackOnPrimary", fallback.trackOnPrimary),
            )
        } catch (e: Exception) {
            Log.e(TAG, "Failed to parse saved widget theme tokens", e)
            fallback
        }
    }

    /**
     * Universally swaps an opaque rounded shape background via setBackgroundResource().
     * Avoids ActionException / stale tints caused by setBackgroundTintList reflection on OEM launchers.
     */
    fun applyBgResource(views: RemoteViews, viewId: Int, drawableResId: Int) {
        views.setInt(viewId, "setBackgroundResource", drawableResId)
    }

    fun blendOpaque(fg: Int, bg: Int, fgAlpha: Float): Int {
        val a = fgAlpha.coerceIn(0f, 1f)
        val inv = 1f - a
        val r = (Color.red(fg) * a + Color.red(bg) * inv).toInt().coerceIn(0, 255)
        val g = (Color.green(fg) * a + Color.green(bg) * inv).toInt().coerceIn(0, 255)
        val b = (Color.blue(fg) * a + Color.blue(bg) * inv).toInt().coerceIn(0, 255)
        return Color.rgb(r, g, b)
    }

    fun parseLocalDate(iso: String?): LocalDate? {
        if (iso.isNullOrBlank()) return null
        return try {
            LocalDate.parse(iso.trim().take(10))
        } catch (_: Exception) {
            null
        }
    }

    fun daysFromTodayTo(iso: String?): Long? {
        val target = parseLocalDate(iso) ?: return null
        return ChronoUnit.DAYS.between(LocalDate.now(), target)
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

    /**
     * Reads the current launcher cell size in dp so rendered bars and charts match
     * the actual widget aspect ratio edge-to-edge without clipping or stretching.
     */
    fun getWidgetSizeDp(
        context: Context,
        manager: AppWidgetManager,
        widgetId: Int,
        defaultWidthDp: Int = 320,
        defaultHeightDp: Int = 118
    ): Pair<Int, Int> {
        return try {
            val opts = manager.getAppWidgetOptions(widgetId)
            val isLandscape =
                context.resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
            val w = opts.getInt(
                if (isLandscape) AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH
                else AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH,
                defaultWidthDp
            )
            val h = opts.getInt(
                if (isLandscape) AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT
                else AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT,
                defaultHeightDp
            )
            Pair(
                if (w > 0) w else defaultWidthDp,
                if (h > 0) h else defaultHeightDp
            )
        } catch (_: Exception) {
            Pair(defaultWidthDp, defaultHeightDp)
        }
    }

    // =========================================================================
    // Shared RemoteViews builders (used for live widgets AND API 35+ previews)
    // =========================================================================

    fun buildArticleshipViews(
        context: Context,
        isPreview: Boolean = false,
        widgetWidthDp: Int = 320
    ): RemoteViews {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val palette = resolvePalette(context)

        val firm = if (isPreview && prefs.getString("firm", "").isNullOrBlank()) {
            "ICAB Training Firm"
        } else {
            prefs.getString("firm", "ICAB Training Period")?.ifBlank { "ICAB Training Period" }
                ?: "ICAB Training Period"
        }
        val dates = if (isPreview && prefs.getString("dates", "").isNullOrBlank()) {
            "1 Jan 2025 – 31 Dec 2027"
        } else {
            prefs.getString("dates", "Open app to set dates")?.ifBlank { "Open app to set dates" }
                ?: "Open app to set dates"
        }
        val startDate = parseLocalDate(prefs.getString("art_startDateIso", ""))
        val endDate = parseLocalDate(prefs.getString("art_endDateIso", ""))
        val confirmedComplete = prefs.getBoolean("art_confirmedComplete", false)

        var daysLabel = prefs.getString("daysLabel", "days left") ?: "days left"
        var daysValue = prefs.getInt("daysValue", 0).coerceAtLeast(0)
        var progressPct = prefs.getFloat("progressPct", 0f).coerceIn(0f, 100f)
        var elapsedDays = prefs.getInt("elapsedDays", 0).coerceAtLeast(0)
        var totalDays = prefs.getInt("totalDays", 0).coerceAtLeast(0)
        var statusText = prefs.getString("statusText", "${progressPct.toInt()}% elapsed")
            ?: "${progressPct.toInt()}% elapsed"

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
        } else if (isPreview && totalDays == 0) {
            daysValue = 678
            daysLabel = "days left"
            elapsedDays = 417
            totalDays = 1095
            progressPct = 38f
            statusText = "38% elapsed"
        }

        val isCompleted = confirmedComplete ||
            daysLabel.equals("Completed", ignoreCase = true) ||
            daysLabel.equals("complete", ignoreCase = true)
        val isEndedPending = !isCompleted && daysLabel.equals("ended", ignoreCase = true)

        val views = RemoteViews(context.packageName, R.layout.widget_articleship)
        applyBgResource(views, android.R.id.background, palette.drawables.bgPrimary)

        when {
            isCompleted -> {
                applyBgResource(views, R.id.widget_elapsed, palette.drawables.chipSuccess)
                views.setTextColor(R.id.widget_elapsed, palette.onSuccess)
            }
            isEndedPending -> {
                applyBgResource(views, R.id.widget_elapsed, palette.drawables.chipTertiary)
                views.setTextColor(R.id.widget_elapsed, palette.onTertiary)
                statusText = "Confirm end"
            }
            else -> {
                applyBgResource(views, R.id.widget_elapsed, palette.drawables.chipOnPrimary)
                views.setTextColor(R.id.widget_elapsed, palette.onPrimary)
            }
        }

        views.setTextViewText(R.id.widget_eyebrow, "ARTICLESHIP")
        views.setTextColor(R.id.widget_eyebrow, palette.onPrimaryMuted)
        views.setTextViewText(R.id.widget_elapsed, statusText)
        views.setTextViewText(R.id.widget_firm, firm)
        views.setTextColor(R.id.widget_firm, palette.onPrimary)
        views.setTextViewText(R.id.widget_dates, dates)
        views.setTextColor(R.id.widget_dates, palette.onPrimaryMuted)

        val badgeColor = when {
            isCompleted -> palette.successBg
            isEndedPending -> palette.bgTertiary
            else -> blendOpaque(
                Color.WHITE,
                palette.bgPrimary,
                if (palette.isDark) 0.16f else 0.72f
            )
        }
        val badgeTextColor = when {
            isCompleted -> palette.onSuccess
            isEndedPending -> palette.onTertiary
            else -> palette.onPrimary
        }
        val badgeSubColor = when {
            isCompleted -> palette.onSuccess
            isEndedPending -> palette.onTertiary
            else -> palette.onPrimaryMuted
        }
        views.setImageViewBitmap(
            R.id.widget_days_badge_bg,
            renderExpressivePillBitmap(164, 104, badgeColor)
        )
        views.setTextViewText(R.id.widget_days_value, daysValue.toString())
        views.setTextColor(R.id.widget_days_value, badgeTextColor)
        views.setTextViewText(R.id.widget_days_label, daysLabel)
        views.setTextColor(R.id.widget_days_label, badgeSubColor)

        views.setTextColor(R.id.widget_milestone_start, palette.onPrimary)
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
        views.setTextViewText(
            R.id.widget_days_ratio,
            if (totalDays > 0) "$elapsedDays/$totalDays d" else "Set dates"
        )
        views.setTextColor(R.id.widget_days_ratio, palette.onPrimaryMuted)

        val barWidthPx = ((widgetWidthDp - 32).coerceIn(180, 360) * 2).coerceAtMost(720)
        views.setImageViewBitmap(
            R.id.widget_progress_img,
            renderMilestoneBarBitmap(palette, progressPct, isCompleted, barWidthPx, 24)
        )

        if (!isPreview) {
            views.setOnClickPendingIntent(
                android.R.id.background,
                buildLaunchPendingIntent(context, 101, "journey")
            )
        }
        return views
    }

    fun buildExamCountdownViews(context: Context, isPreview: Boolean = false): RemoteViews {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val palette = resolvePalette(context)

        var hasSession = prefs.getBoolean("exam_hasSession", false)
        var name = prefs.getString("exam_name", "Set upcoming sitting") ?: "Set upcoming sitting"
        var dateLabel = prefs.getString("exam_dateLabel", "Date TBA") ?: "Date TBA"
        val startDateIso = prefs.getString("exam_startDateIso", "")
        var daysLeft = prefs.getInt("exam_daysLeft", 0)
        var ended = prefs.getBoolean("exam_ended", false)
        var targetCount = prefs.getInt("exam_targetCount", 0).coerceAtLeast(0)

        val liveDiff = daysFromTodayTo(startDateIso)
        if (hasSession && liveDiff != null) {
            if (liveDiff < 0) {
                ended = true
                daysLeft = 0
            } else {
                ended = false
                daysLeft = liveDiff.toInt()
            }
        } else if (isPreview && !hasSession) {
            hasSession = true
            name = "May 2027"
            dateLabel = "1 May"
            daysLeft = 121
            ended = false
            targetCount = 3
        }

        val views = RemoteViews(context.packageName, R.layout.widget_exam_countdown)
        applyBgResource(views, android.R.id.background, palette.drawables.bgPrimary)

        val isSprint = hasSession && !ended && daysLeft in 0..14
        val badgeColor = if (isSprint) {
            palette.bgTertiary
        } else {
            blendOpaque(
                Color.WHITE,
                palette.bgPrimary,
                if (palette.isDark) 0.16f else 0.76f
            )
        }
        val badgeTextColor = if (isSprint) palette.onTertiary else palette.onPrimary
        val badgeSubColor = if (isSprint) palette.onTertiary else palette.onPrimaryMuted
        views.setImageViewBitmap(
            R.id.exam_badge_shape,
            renderExpressiveCookieBitmap(120, badgeColor, lobes = 8, amplitude = 0.065f)
        )

        views.setTextColor(R.id.exam_eyebrow, palette.onPrimaryMuted)
        views.setTextColor(R.id.exam_name, palette.onPrimary)
        views.setTextColor(R.id.exam_meta, palette.onPrimaryMuted)
        views.setTextColor(R.id.exam_days_value, badgeTextColor)
        views.setTextColor(R.id.exam_days_label, badgeSubColor)

        if (!hasSession) {
            views.setTextViewText(R.id.exam_eyebrow, "NEXT EXAM")
            views.setTextViewText(R.id.exam_name, "No sitting scheduled")
            views.setTextViewText(R.id.exam_meta, "Tap to select upcoming session")
            views.setTextViewText(R.id.exam_days_value, "—")
            views.setTextViewText(R.id.exam_days_label, "add")
        } else {
            views.setTextViewText(
                R.id.exam_eyebrow,
                when {
                    ended -> "PAST SITTING"
                    daysLeft <= 0 -> "EXAM DAY"
                    isSprint -> "FINAL SPRINT"
                    else -> "NEXT EXAM"
                }
            )
            views.setTextViewText(R.id.exam_name, name.ifBlank { "Upcoming Sitting" })
            val papersStr = if (targetCount == 1) "1 paper" else "$targetCount papers"
            views.setTextViewText(R.id.exam_meta, "${dateLabel.ifBlank { "Date TBA" }} · $papersStr")

            when {
                ended -> {
                    views.setTextViewText(R.id.exam_days_value, "Done")
                    views.setTextViewText(R.id.exam_days_label, "past")
                }
                daysLeft <= 0 -> {
                    views.setTextViewText(R.id.exam_days_value, "Now")
                    views.setTextViewText(R.id.exam_days_label, "today")
                }
                daysLeft == 1 -> {
                    views.setTextViewText(R.id.exam_days_value, "1")
                    views.setTextViewText(R.id.exam_days_label, "day")
                }
                else -> {
                    views.setTextViewText(R.id.exam_days_value, daysLeft.toString())
                    views.setTextViewText(R.id.exam_days_label, "days")
                }
            }
        }

        if (!isPreview) {
            views.setOnClickPendingIntent(
                android.R.id.background,
                buildLaunchPendingIntent(context, 102, "sessions")
            )
        }
        return views
    }

    fun buildStudyRhythmViews(
        context: Context,
        isPreview: Boolean = false,
        widgetWidthDp: Int = 320,
        widgetHeightDp: Int = 118
    ): RemoteViews {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val palette = resolvePalette(context)

        val savedTodayDate = parseLocalDate(prefs.getString("rhythm_todayIso", ""))
        var todayMins = prefs.getInt("rhythm_todayMins", 0).coerceAtLeast(0)
        var streak = prefs.getInt("rhythm_streak", 0).coerceAtLeast(0)
        val daysJson = prefs.getString("rhythm_daysJson", "[]") ?: "[]"

        var points = parseDayPoints(daysJson)

        if (savedTodayDate != null) {
            val shift = ChronoUnit.DAYS.between(savedTodayDate, LocalDate.now()).toInt()
            if (shift > 0) {
                val today = LocalDate.now()
                points = (0..6).map { idx ->
                    val dayDate = today.minusDays((6 - idx).toLong())
                    val lbl = dayDate.dayOfWeek.getDisplayName(TextStyle.NARROW, Locale.US).take(1)
                    val oldIdx = idx + shift
                    val mins = if (oldIdx in points.indices) points[oldIdx].mins else 0
                    DayPoint(label = lbl, mins = mins, isToday = idx == 6)
                }
                todayMins = 0
                if (shift > 1 || (points.getOrNull(5)?.mins ?: 0) == 0) {
                    streak = 0
                }
            }
        } else if (isPreview && points.all { it.mins == 0 }) {
            val sample = listOf(45, 95, 60, 0, 120, 80, 105)
            val labels = listOf("M", "T", "W", "T", "F", "S", "S")
            points = sample.mapIndexed { i, m -> DayPoint(labels[i], m, i == 6) }
            todayMins = 105
            streak = 3
        }

        val weekMins = points.sumOf { it.mins }
        val activeDays = points.count { it.mins > 0 }

        val views = RemoteViews(context.packageName, R.layout.widget_study_rhythm)
        applyBgResource(views, android.R.id.background, palette.drawables.bgSurface)
        if (streak >= 7) {
            applyBgResource(views, R.id.rhythm_streak_pill, palette.drawables.chipSuccess)
            views.setTextColor(R.id.rhythm_streak_pill, palette.onSuccess)
        } else {
            applyBgResource(views, R.id.rhythm_streak_pill, palette.drawables.chipSecondary)
            views.setTextColor(R.id.rhythm_streak_pill, palette.onSecondary)
        }

        views.setTextColor(R.id.rhythm_eyebrow, palette.onSurfaceMuted)
        views.setTextColor(R.id.rhythm_today_value, palette.onSurface)
        views.setTextColor(R.id.rhythm_week_total, palette.onSurface)
        views.setTextColor(R.id.rhythm_active_days, palette.onSurfaceMuted)

        views.setTextViewText(R.id.rhythm_today_value, "${formatDuration(todayMins)} today")
        views.setTextViewText(R.id.rhythm_streak_pill, "${streak}d streak")
        views.setTextViewText(R.id.rhythm_week_total, "7d: ${formatDuration(weekMins)}")
        views.setTextViewText(R.id.rhythm_active_days, "$activeDays/7 active")

        val chartWidthPx = ((widgetWidthDp - 32).coerceIn(180, 360) * 2).coerceAtMost(720)
        val chartHeightPx = ((widgetHeightDp - 72).coerceIn(56, 150) * 2).coerceAtMost(300)
        views.setImageViewBitmap(
            R.id.rhythm_chart_img,
            renderCapsuleChartBitmap(palette, points, chartWidthPx, chartHeightPx)
        )

        if (!isPreview) {
            views.setOnClickPendingIntent(
                android.R.id.background,
                buildLaunchPendingIntent(context, 103, "study")
            )
        }
        return views
    }

    fun buildPapersProgressViews(
        context: Context,
        isPreview: Boolean = false,
        widgetWidthDp: Int = 320
    ): RemoteViews {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val palette = resolvePalette(context)

        var passed = prefs.getInt("papers_passed", 0).coerceAtLeast(0)
        val total = prefs.getInt("papers_total", 17).coerceAtLeast(1)
        var certDone = prefs.getInt("papers_certDone", 0).coerceAtLeast(0)
        val certTotal = prefs.getInt("papers_certTotal", 7).coerceAtLeast(1)
        var profDone = prefs.getInt("papers_profDone", 0).coerceAtLeast(0)
        val profTotal = prefs.getInt("papers_profTotal", 7).coerceAtLeast(1)
        var advDone = prefs.getInt("papers_advDone", 0).coerceAtLeast(0)
        val advTotal = prefs.getInt("papers_advTotal", 3).coerceAtLeast(1)
        val failures = prefs.getInt("papers_failures", 0).coerceAtLeast(0)

        if (isPreview && passed == 0 && !prefs.contains("papers_passed")) {
            passed = 10
            certDone = 7
            profDone = 3
            advDone = 0
        }

        val views = RemoteViews(context.packageName, R.layout.widget_papers_progress)
        applyBgResource(views, android.R.id.background, palette.drawables.bgSurface)

        val overallRatio = (passed.toFloat() / total.toFloat()).coerceIn(0f, 1f)
        val overallPct = Math.round(overallRatio * 100f)
        val remaining = (total - passed).coerceAtLeast(0)

        views.setTextViewText(R.id.papers_count_value, "$passed/$total")
        views.setTextColor(R.id.papers_count_value, palette.onSurface)
        views.setTextViewText(
            R.id.papers_passed_label,
            if (passed >= total) "cleared" else "passed"
        )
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
        views.setTextViewText(
            R.id.papers_footer_summary,
            if (remaining == 0) {
                "100% complete · All $total cleared"
            } else {
                "$overallPct% complete · $remaining remaining"
            }
        )
        views.setTextColor(R.id.papers_footer_summary, palette.onSurfaceMuted)

        if (passed >= total || failures == 0) {
            views.setTextViewText(
                R.id.papers_status_pill,
                if (passed >= total) "Qualified" else "Clean"
            )
            applyBgResource(views, R.id.papers_status_pill, palette.drawables.chipSuccess)
            views.setTextColor(R.id.papers_status_pill, palette.onSuccess)
        } else {
            views.setTextViewText(
                R.id.papers_status_pill,
                if (failures == 1) "1 retake" else "$failures retakes"
            )
            applyBgResource(views, R.id.papers_status_pill, palette.drawables.chipError)
            views.setTextColor(R.id.papers_status_pill, palette.onError)
        }

        val levelBarWidthPx = ((widgetWidthDp - 132).coerceIn(120, 280) * 2).coerceAtMost(560)
        views.setImageViewBitmap(
            R.id.papers_ring_img,
            renderRingBitmap(palette, overallRatio, passed >= total)
        )
        views.setImageViewBitmap(
            R.id.papers_bar_cert,
            renderLevelBarBitmap(palette, certDone.toFloat() / certTotal.toFloat(), certDone >= certTotal, levelBarWidthPx, 14)
        )
        views.setImageViewBitmap(
            R.id.papers_bar_prof,
            renderLevelBarBitmap(palette, profDone.toFloat() / profTotal.toFloat(), profDone >= profTotal, levelBarWidthPx, 14)
        )
        views.setImageViewBitmap(
            R.id.papers_bar_adv,
            renderLevelBarBitmap(palette, advDone.toFloat() / advTotal.toFloat(), advDone >= advTotal, levelBarWidthPx, 14)
        )

        if (!isPreview) {
            views.setOnClickPendingIntent(
                android.R.id.background,
                buildLaunchPendingIntent(context, 104, "papers")
            )
        }
        return views
    }

    // =========================================================================
    // Android 15+ (API 35) Generated Widget Previews
    // =========================================================================

    fun maybePushGeneratedPreviews(context: Context, force: Boolean = false) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return
        try {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val palette = resolvePalette(context)
            val hasData = prefs.getBoolean(KEY_HAS_SYNCED_DATA, false)
            val sig = listOf(
                palette.id,
                palette.isDark,
                hasData,
                prefs.getString("firm", ""),
                prefs.getBoolean("art_confirmedComplete", false),
                prefs.getString("exam_name", ""),
                prefs.getInt("exam_daysLeft", 0),
                prefs.getInt("exam_targetCount", 0),
                prefs.getInt("rhythm_todayMins", 0),
                prefs.getInt("rhythm_streak", 0),
                prefs.getInt("papers_passed", 0),
                prefs.getInt("papers_failures", 0),
                LocalDate.now(),
            ).joinToString("_")
            val lastPush = prefs.getLong(KEY_LAST_PREVIEW_PUSH_MS, 0L)
            val lastSig = prefs.getString(KEY_LAST_PREVIEW_SIG, "") ?: ""
            val now = System.currentTimeMillis()
            if (!force && sig == lastSig && (now - lastPush) < PREVIEW_THROTTLE_MS) {
                return
            }

            val manager = AppWidgetManager.getInstance(context) ?: return
            val category = AppWidgetProviderInfo.WIDGET_CATEGORY_HOME_SCREEN

            var anyAccepted = false
            val targets = listOf(
                ArticleshipWidgetProvider::class.java to { buildArticleshipViews(context, isPreview = true, widgetWidthDp = 360) },
                ExamCountdownWidgetProvider::class.java to { buildExamCountdownViews(context, isPreview = true) },
                StudyRhythmWidgetProvider::class.java to { buildStudyRhythmViews(context, isPreview = true, widgetWidthDp = 360, widgetHeightDp = 165) },
                PapersProgressWidgetProvider::class.java to { buildPapersProgressViews(context, isPreview = true, widgetWidthDp = 360) },
            )
            for ((cls, builder) in targets) {
                try {
                    val ok = manager.setWidgetPreview(
                        ComponentName(context, cls),
                        category,
                        builder()
                    )
                    if (ok) anyAccepted = true
                } catch (e: Exception) {
                    Log.w(TAG, "setWidgetPreview skipped for ${cls.simpleName}", e)
                }
            }
            if (anyAccepted) {
                prefs.edit()
                    .putLong(KEY_LAST_PREVIEW_PUSH_MS, now)
                    .putString(KEY_LAST_PREVIEW_SIG, sig)
                    .apply()
            }
        } catch (e: Exception) {
            Log.w(TAG, "maybePushGeneratedPreviews failed", e)
        }
    }

    // =========================================================================
    // Compact anti-aliased Expressive Canvas renderers
    // =========================================================================

    private fun renderExpressiveCookieBitmap(
        size: Int,
        fillColor: Int,
        lobes: Int = 8,
        amplitude: Float = 0.065f
    ): Bitmap {
        val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val cx = size / 2f
        val cy = size / 2f
        val baseR = size * 0.44f
        val path = Path()
        val steps = 96
        for (i in 0..steps) {
            val angle = (2.0 * Math.PI * i) / steps
            val r = baseR * (1.0 + amplitude * cos(lobes * angle))
            val x = cx + (r * cos(angle)).toFloat()
            val y = cy + (r * sin(angle)).toFloat()
            if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
        }
        path.close()
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = fillColor
            style = Paint.Style.FILL
        }
        canvas.drawPath(path, paint)
        return bitmap
    }

    private fun renderExpressivePillBitmap(width: Int, height: Int, fillColor: Int): Bitmap {
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val r = height * 0.42f
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = fillColor
            style = Paint.Style.FILL
        }
        canvas.drawRoundRect(RectF(0f, 0f, width.toFloat(), height.toFloat()), r, r, paint)
        return bitmap
    }

    private fun renderMilestoneBarBitmap(
        palette: WidgetPalette,
        progressPct: Float,
        isCompleted: Boolean,
        width: Int = 580,
        height: Int = 20
    ): Bitmap {
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val radius = height / 2f

        val trackColor = blendOpaque(
            Color.WHITE,
            palette.bgPrimary,
            if (palette.isDark) 0.22f else 0.72f
        )
        val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = trackColor
            style = Paint.Style.FILL
        }
        canvas.drawRoundRect(RectF(0f, 0f, width.toFloat(), height.toFloat()), radius, radius, trackPaint)

        val clamped = progressPct.coerceIn(0f, 100f)
        if (clamped > 0f) {
            val fillWidth = (width * (clamped / 100f))
                .coerceAtLeast(height.toFloat())
                .coerceAtMost(width.toFloat())
            val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = if (isCompleted) palette.success else palette.accent
                style = Paint.Style.FILL
            }
            canvas.drawRoundRect(RectF(0f, 0f, fillWidth, height.toFloat()), radius, radius, fillPaint)
        }

        val tickPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = palette.bgPrimary
            alpha = 215
            style = Paint.Style.FILL
        }
        val tickW = 4f
        for (mark in listOf(0.333f, 0.666f)) {
            val tx = width * mark
            canvas.drawRoundRect(
                RectF(tx - tickW / 2f, 3f, tx + tickW / 2f, height - 3f),
                2f,
                2f,
                tickPaint
            )
        }
        return bitmap
    }

    private fun renderCapsuleChartBitmap(
        palette: WidgetPalette,
        points: List<DayPoint>,
        width: Int = 580,
        height: Int = 112
    ): Bitmap {
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)

        val barPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
        val textSizePx = (height * 0.19f).coerceIn(18f, 24f)
        val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textAlign = Paint.Align.CENTER
            textSize = textSizePx
            isFakeBoldText = true
        }

        val labelArea = textSizePx + 8f
        val topPad = 4f
        val barBottom = height - labelArea
        val maxBarHeight = (barBottom - topPad).coerceAtLeast(22f)
        val maxMins = (points.maxOfOrNull { it.mins } ?: 0).coerceAtLeast(60)
        val colWidth = width / 7f
        val barWidth = (colWidth * 0.42f).coerceIn(18f, maxBarHeight * 0.46f)

        points.forEachIndexed { idx, day ->
            val cx = colWidth * idx + colWidth / 2f
            val left = cx - barWidth / 2f
            val right = cx + barWidth / 2f
            val radius = barWidth / 2f

            barPaint.color = palette.track
            barPaint.alpha = if (palette.isDark) 165 else 140
            canvas.drawRoundRect(RectF(left, topPad, right, barBottom), radius, radius, barPaint)

            if (day.mins > 0) {
                val ratio = (day.mins.toFloat() / maxMins.toFloat()).coerceIn(0f, 1f)
                val filledH = (maxBarHeight * ratio).coerceAtLeast(barWidth)
                val top = (barBottom - filledH).coerceAtLeast(topPad)
                barPaint.color = if (day.isToday) palette.accent else palette.onSurfaceMuted
                barPaint.alpha = if (day.isToday) 255 else 175
                canvas.drawRoundRect(RectF(left, top, right, barBottom), radius, radius, barPaint)
            }

            textPaint.color = if (day.isToday) palette.accent else palette.onSurfaceMuted
            canvas.drawText(day.label, cx, height - 3f, textPaint)
        }
        return bitmap
    }

    private fun renderRingBitmap(
        palette: WidgetPalette,
        ratio: Float,
        allComplete: Boolean
    ): Bitmap {
        val size = 172
        val stroke = 17f
        val inset = stroke / 2f + 4f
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
            val sweep = (ratio * 360f).coerceIn(8f, 360f)
            canvas.drawArc(oval, -90f, sweep, false, fillPaint)
        }
        return bitmap
    }

    private fun renderLevelBarBitmap(
        palette: WidgetPalette,
        ratio: Float,
        complete: Boolean,
        width: Int = 400,
        height: Int = 12
    ): Bitmap {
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

    fun handleLiveUpdateBroadcast(
        context: Context,
        intent: Intent,
        onRefresh: (Context) -> Unit
    ) {
        val action = intent.action ?: return
        if (action in LIVE_UPDATE_ACTIONS) {
            try {
                onRefresh(context)
            } catch (e: Exception) {
                Log.e(TAG, "Broadcast refresh failed for action=$action", e)
            }
        }
    }

    fun refreshAll(context: Context) {
        ArticleshipWidgetProvider.refreshAll(context)
        ExamCountdownWidgetProvider.refreshAll(context)
        StudyRhythmWidgetProvider.refreshAll(context)
        PapersProgressWidgetProvider.refreshAll(context)
    }
}
