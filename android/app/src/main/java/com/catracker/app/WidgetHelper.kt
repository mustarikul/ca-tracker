package com.catracker.app

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.Color
import android.os.Build
import android.util.Log
import android.widget.RemoteViews
import androidx.core.content.ContextCompat
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import org.json.JSONObject

/**
 * Shared helpers for CA Tracker home screen widgets.
 * Supports dynamic theme syncing from Settings (plus Android Light/Dark mode),
 * offline live date calculations via java.time.LocalDate, broadcast lifecycle
 * refreshes, and Android 12–17 widget-to-app launch morphing on @android:id/background.
 */
object WidgetHelper {
    const val PREFS_NAME = "ca_tracker_widget_prefs"
    const val EXTRA_OPEN_TAB = "extra_open_tab"
    private const val TAG = "CATrackerWidget"

    private val LIVE_UPDATE_ACTIONS = setOf(
        Intent.ACTION_DATE_CHANGED,
        Intent.ACTION_TIME_CHANGED,
        Intent.ACTION_TIMEZONE_CHANGED,
        Intent.ACTION_MY_PACKAGE_REPLACED,
    )

    data class WidgetPalette(
        val isDark: Boolean,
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
        val track: Int,
        val trackOnPrimary: Int,
    )

    fun isNightMode(context: Context): Boolean {
        val mode = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        return mode == Configuration.UI_MODE_NIGHT_YES
    }

    fun color(context: Context, resId: Int): Int {
        return ContextCompat.getColor(context, resId)
    }

    fun resolvePalette(context: Context): WidgetPalette {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val themeMode = prefs.getString("theme_mode", "system") ?: "system"
        val useDark = when (themeMode) {
            "dark" -> true
            "light" -> false
            else -> isNightMode(context)
        }

        val fallback = WidgetPalette(
            isDark = useDark,
            bgPrimary = color(context, R.color.widget_bg_primary),
            onPrimary = color(context, R.color.widget_on_primary),
            onPrimaryMuted = color(context, R.color.widget_on_primary_muted),
            bgSurface = color(context, R.color.widget_bg_surface),
            surfaceHigh = color(context, R.color.widget_surface_high),
            onSurface = color(context, R.color.widget_on_surface),
            onSurfaceMuted = color(context, R.color.widget_on_surface_muted),
            bgSecondary = color(context, R.color.widget_bg_secondary),
            onSecondary = color(context, R.color.widget_on_secondary),
            bgTertiary = color(context, R.color.widget_bg_tertiary),
            onTertiary = color(context, R.color.widget_on_tertiary),
            accent = color(context, R.color.widget_accent),
            onAccent = if (useDark) Color.parseColor("#690008") else Color.WHITE,
            successBg = color(context, R.color.widget_success_bg),
            onSuccess = color(context, R.color.widget_on_success),
            success = color(context, R.color.widget_success),
            track = color(context, R.color.widget_track),
            trackOnPrimary = color(context, R.color.widget_track_on_primary),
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
                isDark = useDark,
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
                track = parse("track", fallback.track),
                trackOnPrimary = parse("trackOnPrimary", fallback.trackOnPrimary),
            )
        } catch (e: Exception) {
            Log.e(TAG, "Failed to parse saved widget theme tokens", e)
            fallback
        }
    }

    /**
     * Blends a foreground color over an opaque background color and returns a fully opaque ARGB int.
     * Used for pill badges tinted via SRC_ATOP so rounded shape corners remain razor-sharp.
     */
    fun blendOpaque(fg: Int, bg: Int, fgAlpha: Float): Int {
        val a = fgAlpha.coerceIn(0f, 1f)
        val inv = 1f - a
        val r = (Color.red(fg) * a + Color.red(bg) * inv).toInt().coerceIn(0, 255)
        val g = (Color.green(fg) * a + Color.green(bg) * inv).toInt().coerceIn(0, 255)
        val b = (Color.blue(fg) * a + Color.blue(bg) * inv).toInt().coerceIn(0, 255)
        return Color.rgb(r, g, b)
    }

    /**
     * Dynamically tints an opaque rounded shape background while preserving Android 12–17
     * system_app_widget_background_radius corners for widget-to-app launch morphing.
     */
    fun applyBgTint(views: RemoteViews, viewId: Int, opaqueColor: Int) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            try {
                views.setColorStateList(
                    viewId,
                    "setBackgroundTintList",
                    ColorStateList.valueOf(opaqueColor)
                )
            } catch (e: Exception) {
                Log.e(TAG, "applyBgTint failed for viewId=$viewId", e)
            }
        }
    }

    fun parseLocalDate(iso: String?): LocalDate? {
        if (iso.isNullOrBlank()) return null
        return try {
            val clean = iso.trim().take(10)
            LocalDate.parse(clean)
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
