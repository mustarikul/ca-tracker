package com.catracker.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.view.HapticFeedbackConstants
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import org.json.JSONObject

class MainActivity : AppCompatActivity() {

    private lateinit var rootContainer: FrameLayout
    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingBackupJson: String? = null
    private val updateExecutor = Executors.newSingleThreadExecutor()
    private var insetTopDp: Int = 0
    private var insetBottomDp: Int = 0
    private var lastBarLeftPx: Int = 0
    private var lastBarTopPx: Int = 0
    private var lastBarRightPx: Int = 0
    private var lastBarBottomPx: Int = 0
    private var fullscreenFocusActive: Boolean = false
    private var previousInterruptionFilter: Int? = null
    private var appEnabledDnd: Boolean = false
    private var lastNotifSignature: String = ""
    private var lastNotifPostMs: Long = 0L
    private var timerActionReceiverRegistered = false

    private val timerActionReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val action = when (intent?.action) {
                ACTION_TIMER_TOGGLE -> "toggle"
                ACTION_TIMER_RESET -> "reset"
                ACTION_TIMER_FINISH -> "finish"
                else -> return
            }
            emitUpdateEvent("catracker-timer-action", JSONObject().put("action", action))
        }
    }

    private val notifPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            notifyPermissionState(granted)
        }

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
            filePathCallback?.onReceiveValue(uris)
            filePathCallback = null
        }

    private val createBackupLauncher =
        registerForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
            val payload = pendingBackupJson
            pendingBackupJson = null
            if (uri != null && payload != null) {
                try {
                    contentResolver.openOutputStream(uri)?.use { out ->
                        out.write(payload.toByteArray(Charsets.UTF_8))
                    }
                    runOnUiThread {
                        webView.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('catracker-backup-saved', { detail: { ok: true } }));",
                            null
                        )
                    }
                } catch (_: Exception) {
                    runOnUiThread {
                        webView.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('catracker-backup-saved', { detail: { ok: false } }));",
                            null
                        )
                    }
                }
            } else {
                runOnUiThread {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('catracker-backup-saved', { detail: { ok: false } }));",
                        null
                    )
                }
            }
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        ensureNotificationChannel()
        registerTimerReceiver()

        val isSystemDark = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
            Configuration.UI_MODE_NIGHT_YES
        val initialBgHex = if (isSystemDark) "#181111" else "#FFF8F7"
        val initialBgColor = Color.parseColor(initialBgHex)
        window.setBackgroundDrawable(ColorDrawable(initialBgColor))
        window.decorView.setBackgroundColor(initialBgColor)

        rootContainer = FrameLayout(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(initialBgColor)
        }

        webView = WebView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(Color.TRANSPARENT)
        }

        rootContainer.addView(webView)
        setContentView(rootContainer)

        val density = resources.displayMetrics.density.coerceAtLeast(1f)
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            val bottomPx = maxOf(bars.bottom, ime.bottom)
            lastBarLeftPx = bars.left
            lastBarTopPx = bars.top
            lastBarRightPx = bars.right
            lastBarBottomPx = bottomPx
            if (fullscreenFocusActive) {
                view.setPadding(0, 0, 0, 0)
            } else {
                view.setPadding(bars.left, bars.top, bars.right, bottomPx)
            }

            insetTopDp = (bars.top / density).toInt()
            insetBottomDp = (bars.bottom / density).toInt()
            insets
        }

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = false
            cacheMode = WebSettings.LOAD_DEFAULT
            mediaPlaybackRequiresUserGesture = false
            textZoom = 100
        }

        webView.addJavascriptInterface(NativeBridge(), "CATrackerBridge")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                val url = request.url
                if (url.host == "appassets.androidplatform.net") {
                    val path = url.path ?: "/"
                    val rewritten = when {
                        path == "/" || path.isEmpty() ->
                            Uri.parse("https://appassets.androidplatform.net/www/index.html")
                        !path.startsWith("/www/") ->
                            Uri.parse("https://appassets.androidplatform.net/www$path")
                        else -> url
                    }
                    return assetLoader.shouldInterceptRequest(rewritten)
                }
                return super.shouldInterceptRequest(view, request)
            }

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean {
                val url = request.url
                if (url.host == "appassets.androidplatform.net") return false
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, url))
                    true
                } catch (_: Exception) {
                    false
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                params: FileChooserParams?
            ): Boolean {
                filePathCallback?.onReceiveValue(null)
                filePathCallback = callback
                val intent = params?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                    type = "application/json"
                    addCategory(Intent.CATEGORY_OPENABLE)
                }
                return try {
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: Exception) {
                    filePathCallback = null
                    false
                }
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript(
                    "Boolean(window.__caTrackerHandleBack && window.__caTrackerHandleBack())"
                ) { result ->
                    if (result != "true") {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                        isEnabled = true
                    }
                }
            }
        })

        webView.loadUrl("https://appassets.androidplatform.net/www/index.html")
    }

    override fun onResume() {
        super.onResume()
        // Notify web layer of fresh permission states (DND / Live Updates) when returning from Settings
        val nm = getSystemService(NOTIFICATION_SERVICE) as? NotificationManager
        val dndGranted = nm?.isNotificationPolicyAccessGranted ?: false
        val promotedAllowed = checkCanPostPromotedNotifications()
        emitUpdateEvent(
            "catracker-permissions-changed",
            JSONObject()
                .put("dndGranted", dndGranted)
                .put("dndEnabled", isDndCurrentlyActive())
                .put("promotedAllowed", promotedAllowed)
        )
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus && fullscreenFocusActive) {
            val controller = WindowInsetsControllerCompat(window, window.decorView)
            controller.systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            controller.hide(WindowInsetsCompat.Type.systemBars())
            rootContainer.setPadding(0, 0, 0, 0)
        }
    }

    override fun onDestroy() {
        if (timerActionReceiverRegistered) {
            try {
                unregisterReceiver(timerActionReceiver)
            } catch (_: Exception) {
                // ignore
            }
            timerActionReceiverRegistered = false
        }
        updateExecutor.shutdownNow()
        super.onDestroy()
    }

    private fun registerTimerReceiver() {
        if (timerActionReceiverRegistered) return
        val filter = IntentFilter().apply {
            addAction(ACTION_TIMER_TOGGLE)
            addAction(ACTION_TIMER_RESET)
            addAction(ACTION_TIMER_FINISH)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(timerActionReceiver, filter, RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("UnspecifiedRegisterReceiverFlag")
            registerReceiver(timerActionReceiver, filter)
        }
        timerActionReceiverRegistered = true
    }

    private fun emitUpdateEvent(eventName: String, detail: JSONObject) {
        val safeJson = detail.toString()
        runOnUiThread {
            if (!isFinishing && ::webView.isInitialized) {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('$eventName', { detail: $safeJson }));",
                    null
                )
            }
        }
    }

    private fun checkCanPostPromotedNotifications(): Boolean {
        val manager = getSystemService(NOTIFICATION_SERVICE) as? NotificationManager ?: return false
        return try {
            val method = manager.javaClass.getMethod("canPostPromotedNotifications")
            method.invoke(manager) as? Boolean ?: true
        } catch (_: Exception) {
            true
        }
    }

    private fun isDndCurrentlyActive(): Boolean {
        val manager = getSystemService(NOTIFICATION_SERVICE) as? NotificationManager ?: return false
        val filter = manager.currentInterruptionFilter
        return filter == NotificationManager.INTERRUPTION_FILTER_PRIORITY ||
            filter == NotificationManager.INTERRUPTION_FILTER_ALARMS ||
            filter == NotificationManager.INTERRUPTION_FILTER_NONE
    }

    private fun applyFullscreenAndLockScreen(enabled: Boolean, showOverLockScreen: Boolean) {
        fullscreenFocusActive = enabled
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        if (enabled) {
            controller.systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            controller.hide(WindowInsetsCompat.Type.systemBars())
            rootContainer.setPadding(0, 0, 0, 0)
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val attrs = window.attributes
                attrs.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                window.attributes = attrs
            }
        } else {
            controller.show(WindowInsetsCompat.Type.systemBars())
            rootContainer.setPadding(lastBarLeftPx, lastBarTopPx, lastBarRightPx, lastBarBottomPx)
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val attrs = window.attributes
                attrs.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT
                window.attributes = attrs
            }
        }

        val allowLockOverlay = enabled && showOverLockScreen
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(allowLockOverlay)
            setTurnScreenOn(allowLockOverlay)
        } else {
            @Suppress("DEPRECATION")
            if (allowLockOverlay) {
                window.addFlags(
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                        WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                )
            } else {
                @Suppress("DEPRECATION")
                window.clearFlags(
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                        WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                )
            }
        }
    }

    private fun ensureNotificationChannel() {
        val manager = getSystemService(NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val channel = NotificationChannel(
            STUDY_CHANNEL_ID,
            "Live study timer",
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
            description = "Promoted live progress updates for your active CA Tracker focus session."
            setShowBadge(false)
            setSound(null, null)
            enableVibration(false)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }
        manager.createNotificationChannel(channel)
    }

    private fun hasNotifPermission(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    private fun notifyPermissionState(granted: Boolean) {
        runOnUiThread {
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('catracker-notif-permission', { detail: { granted: $granted } }));",
                null
            )
        }
    }

    private fun hexColor(resId: Int): String {
        val value = ContextCompat.getColor(this, resId) and 0xFFFFFF
        return String.format("#%06X", value)
    }

    inner class NativeBridge {
        @JavascriptInterface
        fun isAndroidApp(): Boolean = true

        @JavascriptInterface
        fun getSystemInsetsJson(): String {
            return JSONObject()
                .put("top", insetTopDp)
                .put("bottom", insetBottomDp)
                .toString()
        }

        @JavascriptInterface
        fun setSystemBarsAppearance(bgHex: String, isLight: Boolean) {
            runOnUiThread {
                try {
                    val color = Color.parseColor(bgHex)
                    rootContainer.setBackgroundColor(color)
                    window.decorView.setBackgroundColor(color)
                    val controller = WindowInsetsControllerCompat(window, window.decorView)
                    controller.isAppearanceLightStatusBars = isLight
                    controller.isAppearanceLightNavigationBars = isLight
                } catch (_: Exception) {
                    // ignore invalid hex
                }
            }
        }

        @JavascriptInterface
        fun getDynamicColorsJson(): String {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return ""
            return try {
                val light = JSONObject().apply {
                    put("--m3-primary", hexColor(android.R.color.system_accent1_600))
                    put("--m3-on-primary", "#FFFFFF")
                    put("--m3-primary-container", hexColor(android.R.color.system_accent1_100))
                    put("--m3-on-primary-container", hexColor(android.R.color.system_accent1_900))
                    put("--m3-secondary", hexColor(android.R.color.system_accent2_600))
                    put("--m3-on-secondary", "#FFFFFF")
                    put("--m3-secondary-container", hexColor(android.R.color.system_accent2_100))
                    put("--m3-on-secondary-container", hexColor(android.R.color.system_accent2_900))
                    put("--m3-tertiary", hexColor(android.R.color.system_accent3_600))
                    put("--m3-on-tertiary", "#FFFFFF")
                    put("--m3-tertiary-container", hexColor(android.R.color.system_accent3_100))
                    put("--m3-on-tertiary-container", hexColor(android.R.color.system_accent3_900))
                    put("--m3-surface", hexColor(android.R.color.system_neutral1_10))
                    put("--m3-surface-dim", hexColor(android.R.color.system_neutral1_200))
                    put("--m3-surface-container-lowest", "#FFFFFF")
                    put("--m3-surface-container-low", hexColor(android.R.color.system_neutral1_50))
                    put("--m3-surface-container", hexColor(android.R.color.system_neutral2_50))
                    put("--m3-surface-container-high", hexColor(android.R.color.system_neutral2_100))
                    put("--m3-surface-container-highest", hexColor(android.R.color.system_neutral1_100))
                    put("--m3-on-surface", hexColor(android.R.color.system_neutral1_900))
                    put("--m3-on-surface-variant", hexColor(android.R.color.system_neutral2_700))
                    put("--m3-outline", hexColor(android.R.color.system_neutral2_500))
                    put("--m3-outline-variant", hexColor(android.R.color.system_neutral2_200))
                }
                val dark = JSONObject().apply {
                    put("--m3-primary", hexColor(android.R.color.system_accent1_200))
                    put("--m3-on-primary", hexColor(android.R.color.system_accent1_800))
                    put("--m3-primary-container", hexColor(android.R.color.system_accent1_700))
                    put("--m3-on-primary-container", hexColor(android.R.color.system_accent1_100))
                    put("--m3-secondary", hexColor(android.R.color.system_accent2_200))
                    put("--m3-on-secondary", hexColor(android.R.color.system_accent2_800))
                    put("--m3-secondary-container", hexColor(android.R.color.system_accent2_700))
                    put("--m3-on-secondary-container", hexColor(android.R.color.system_accent2_100))
                    put("--m3-tertiary", hexColor(android.R.color.system_accent3_200))
                    put("--m3-on-tertiary", hexColor(android.R.color.system_accent3_800))
                    put("--m3-tertiary-container", hexColor(android.R.color.system_accent3_700))
                    put("--m3-on-tertiary-container", hexColor(android.R.color.system_accent3_100))
                    put("--m3-surface", hexColor(android.R.color.system_neutral1_900))
                    put("--m3-surface-dim", hexColor(android.R.color.system_neutral1_1000))
                    put("--m3-surface-container-lowest", hexColor(android.R.color.system_neutral1_1000))
                    put("--m3-surface-container-low", hexColor(android.R.color.system_neutral1_900))
                    put("--m3-surface-container", hexColor(android.R.color.system_neutral2_800))
                    put("--m3-surface-container-high", hexColor(android.R.color.system_neutral1_800))
                    put("--m3-surface-container-highest", hexColor(android.R.color.system_neutral2_700))
                    put("--m3-on-surface", hexColor(android.R.color.system_neutral1_100))
                    put("--m3-on-surface-variant", hexColor(android.R.color.system_neutral2_200))
                    put("--m3-outline", hexColor(android.R.color.system_neutral2_400))
                    put("--m3-outline-variant", hexColor(android.R.color.system_neutral2_700))
                }
                JSONObject()
                    .put("light", light)
                    .put("dark", dark)
                    .toString()
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun haptic(kind: String) {
            runOnUiThread {
                try {
                    val view = rootContainer
                    when (kind) {
                        "longPress" -> view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
                        "confirm" -> {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                                view.performHapticFeedback(HapticFeedbackConstants.CONFIRM)
                            } else {
                                view.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                            }
                        }
                        "reject" -> {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                                view.performHapticFeedback(HapticFeedbackConstants.REJECT)
                            } else {
                                view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
                            }
                        }
                        else -> view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                    }
                } catch (_: Exception) {
                    try {
                        val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                            (getSystemService(VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
                        } else {
                            @Suppress("DEPRECATION")
                            getSystemService(VIBRATOR_SERVICE) as Vibrator
                        }
                        vibrator.vibrate(
                            VibrationEffect.createOneShot(18, VibrationEffect.DEFAULT_AMPLITUDE)
                        )
                    } catch (_: Exception) {
                        // ignore
                    }
                }
            }
        }

        @JavascriptInterface
        fun hasNotificationPermission(): Boolean = hasNotifPermission()

        @JavascriptInterface
        fun requestNotificationPermission() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                if (hasNotifPermission()) {
                    notifyPermissionState(true)
                } else {
                    runOnUiThread {
                        notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                    }
                }
            } else {
                notifyPermissionState(true)
            }
        }

        @JavascriptInterface
        fun showStudyNotification(
            title: String,
            body: String,
            clockText: String,
            isRunning: Boolean
        ) {
            updateLiveStudyNotification(
                title,
                body,
                "Focus",
                clockText,
                0f,
                isRunning,
                false,
                0L,
                System.currentTimeMillis()
            )
        }

        @JavascriptInterface
        fun canPostPromotedNotifications(): Boolean = checkCanPostPromotedNotifications()

        @JavascriptInterface
        fun openPromotedNotificationsSettings() {
            runOnUiThread {
                try {
                    val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                            putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                    } else {
                        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                            data = Uri.parse("package:$packageName")
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                    }
                    startActivity(intent)
                } catch (_: Exception) {
                    // ignore
                }
            }
        }

        @JavascriptInterface
        fun hasDndPermission(): Boolean {
            val manager = getSystemService(NOTIFICATION_SERVICE) as? NotificationManager ?: return false
            return manager.isNotificationPolicyAccessGranted
        }

        @JavascriptInterface
        fun requestDndPermission() {
            runOnUiThread {
                try {
                    val intent = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    startActivity(intent)
                } catch (_: Exception) {
                    // ignore
                }
            }
        }

        @JavascriptInterface
        fun isDndEnabled(): Boolean = isDndCurrentlyActive()

        @JavascriptInterface
        fun setDndEnabled(enabled: Boolean): Boolean {
            val manager = getSystemService(NOTIFICATION_SERVICE) as? NotificationManager ?: return false
            if (!manager.isNotificationPolicyAccessGranted) return false
            return try {
                if (enabled) {
                    if (!appEnabledDnd) {
                        previousInterruptionFilter = manager.currentInterruptionFilter
                    }
                    manager.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY)
                    appEnabledDnd = true
                    true
                } else {
                    if (appEnabledDnd) {
                        val restore = previousInterruptionFilter ?: NotificationManager.INTERRUPTION_FILTER_ALL
                        manager.setInterruptionFilter(restore)
                        appEnabledDnd = false
                        previousInterruptionFilter = null
                    } else {
                        manager.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL)
                    }
                    true
                }
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun setFocusFullscreenMode(enabled: Boolean, showOverLockScreen: Boolean) {
            runOnUiThread {
                applyFullscreenAndLockScreen(enabled, showOverLockScreen)
            }
        }

        @JavascriptInterface
        fun updateLiveStudyNotification(
            paperTitle: String,
            subtitle: String,
            modeLabel: String,
            clockText: String,
            progressPct: Float,
            isRunning: Boolean,
            isCountdown: Boolean,
            targetEndEpochMs: Long,
            startedEpochMs: Long
        ) {
            if (!hasNotifPermission()) return
            val manager = getSystemService(NOTIFICATION_SERVICE) as? NotificationManager ?: return

            // Deduplicate identical updates so Android 16 doesn't throttle or demote our Live Update pill
            val bucketPct = (progressPct.toInt() / 2) * 2
            val roundedAnchor = if (isCountdown) targetEndEpochMs / 2000L else startedEpochMs / 2000L
            val sig = "$paperTitle|$subtitle|$modeLabel|$isRunning|$isCountdown|$roundedAnchor|$bucketPct"
            val nowMs = System.currentTimeMillis()
            if (isRunning && sig == lastNotifSignature && nowMs - lastNotifPostMs < 15000L) {
                return
            }
            lastNotifSignature = sig
            lastNotifPostMs = nowMs

            val launchIntent = Intent(this@MainActivity, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val contentPending = PendingIntent.getActivity(
                this@MainActivity,
                1001,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val togglePending = PendingIntent.getBroadcast(
                this@MainActivity,
                1002,
                Intent(ACTION_TIMER_TOGGLE).setPackage(packageName),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val resetPending = PendingIntent.getBroadcast(
                this@MainActivity,
                1003,
                Intent(ACTION_TIMER_RESET).setPackage(packageName),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val finishPending = PendingIntent.getBroadcast(
                this@MainActivity,
                1004,
                Intent(ACTION_TIMER_FINISH).setPackage(packageName),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val accentColor = Color.parseColor("#9A141A")
            val stateLabel = if (isRunning) "Active" else "Paused"
            val pctInt = progressPct.toInt().coerceIn(0, 100)
            val headline = paperTitle.ifBlank { "CA Tracker Focus" }
            val modeSummary = "$modeLabel · $stateLabel"
            val bodyLine = if (subtitle.isBlank()) {
                if (isCountdown) "$pctInt% complete" else "Elapsed study session"
            } else {
                subtitle
            }

            // IMPORTANT for Android 16+ (Pixel 8a) Live Updates promotion:
            // 1. Must NOT set setColorized(true) — colorized notifications are disqualified from promotion.
            // 2. Must be ongoing + CATEGORY_PROGRESS / CATEGORY_STOPWATCH + IMPORTANCE_DEFAULT.
            // 3. Uses native chronometer (descending for Deep Flow, ascending for Stopwatch) so the status-bar pill ticks live!
            val builder = Notification.Builder(this@MainActivity, STUDY_CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_ca)
                .setContentTitle(headline)
                .setContentText(if (isRunning) bodyLine else "$clockText · $bodyLine")
                .setSubText(modeSummary)
                .setColor(accentColor)
                .setColorized(false)
                .setCategory(Notification.CATEGORY_PROGRESS)
                .setOngoing(isRunning)
                .setOnlyAlertOnce(true)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(contentPending)
                .setStyle(
                    Notification.BigTextStyle()
                        .setBigContentTitle(headline)
                        .bigText(
                            if (isCountdown) {
                                "$bodyLine\n$pctInt% of $modeLabel completed"
                            } else {
                                "$bodyLine\nOpen-ended stopwatch running"
                            }
                        )
                        .setSummaryText(modeSummary)
                )
                .addAction(
                    Notification.Action.Builder(
                        null,
                        if (isRunning) "Pause" else "Resume",
                        togglePending
                    ).build()
                )
                .addAction(Notification.Action.Builder(null, "Reset", resetPending).build())
                .addAction(Notification.Action.Builder(null, "Finish", finishPending).build())

            if (isRunning) {
                builder.setShowWhen(true)
                builder.setUsesChronometer(true)
                if (isCountdown && targetEndEpochMs > 0L) {
                    builder.setChronometerCountDown(true)
                    builder.setWhen(targetEndEpochMs)
                } else {
                    builder.setChronometerCountDown(false)
                    builder.setWhen(if (startedEpochMs > 0L) startedEpochMs else System.currentTimeMillis())
                }
            } else {
                builder.setShowWhen(false)
                builder.setUsesChronometer(false)
            }

            if (isCountdown) {
                builder.setProgress(100, pctInt, false)
            } else {
                builder.setProgress(0, 0, false)
            }

            // Promote to Android 16+ Live Update status-bar chip via both extras and reflection.
            // Keep chronometer live while running (don't overwrite with frozen shortCriticalText).
            builder.addExtras(
                Bundle().apply {
                    putBoolean("android.requestPromotedOngoing", isRunning)
                }
            )
            try {
                builder.javaClass.getMethod("setRequestPromotedOngoing", Boolean::class.javaPrimitiveType)
                    .invoke(builder, isRunning)
                if (!isRunning) {
                    builder.javaClass.getMethod("setShortCriticalText", CharSequence::class.java)
                        .invoke(builder, clockText)
                }
            } catch (_: Exception) {
                // Gracefully skipped on Android 15 and below
            }

            val notification = builder.build()
            if (isRunning) {
                notification.flags = notification.flags or Notification.FLAG_ONGOING_EVENT
            }
            manager.notify(STUDY_NOTIFICATION_ID, notification)
        }

        @JavascriptInterface
        fun cancelStudyNotification() {
            lastNotifSignature = ""
            val manager = getSystemService(NOTIFICATION_SERVICE) as? NotificationManager ?: return
            manager.cancel(STUDY_NOTIFICATION_ID)
        }

        @JavascriptInterface
        fun saveBackupFile(filename: String, jsonContent: String) {
            pendingBackupJson = jsonContent
            runOnUiThread {
                createBackupLauncher.launch(filename.ifBlank { "ca-tracker-backup.json" })
            }
        }

        @JavascriptInterface
        fun syncWidget(
            firm: String,
            dates: String,
            daysValue: Int,
            daysLabel: String,
            progressPct: Float,
            statusText: String,
            elapsedDays: Int,
            totalDays: Int
        ) {
            val prefs = getSharedPreferences(ArticleshipWidgetProvider.PREFS_NAME, MODE_PRIVATE)
            prefs.edit()
                .putString("firm", firm)
                .putString("dates", dates)
                .putInt("daysValue", daysValue.coerceAtLeast(0))
                .putString("daysLabel", daysLabel)
                .putFloat("progressPct", progressPct.coerceIn(0f, 100f))
                .putString("statusText", statusText)
                .putInt("elapsedDays", elapsedDays.coerceAtLeast(0))
                .putInt("totalDays", totalDays.coerceAtLeast(0))
                .apply()
            ArticleshipWidgetProvider.refreshAll(this@MainActivity)
        }

        @JavascriptInterface
        fun getAppVersionName(): String = BuildConfig.VERSION_NAME

        @JavascriptInterface
        fun getAppVersionCode(): Int = BuildConfig.VERSION_CODE

        @JavascriptInterface
        fun canInstallApks(): Boolean = canRequestApkInstall()

        @JavascriptInterface
        fun openInstallPermissionSettings() {
            runOnUiThread {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        val intent = Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:$packageName")
                        ).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        startActivity(intent)
                    }
                } catch (_: Exception) {
                    emitUpdateEvent(
                        "catracker-update-error",
                        JSONObject().put("message", "Unable to open install permission settings.")
                    )
                }
            }
        }

        @JavascriptInterface
        fun fetchReleaseMetadata(@Suppress("UNUSED_PARAMETER") repoSlug: String) {
            val slug = OFFICIAL_REPO_SLUG

            updateExecutor.execute {
                // Helper to GET over HTTPS following redirects (zero WebView CORS restrictions)
                fun httpGetText(urlStr: String, accept: String): Pair<Int, String> {
                    var current = urlStr
                    var hops = 0
                    while (hops < 6) {
                        val conn = (URL(current).openConnection() as HttpURLConnection).apply {
                            instanceFollowRedirects = true
                            connectTimeout = 15000
                            readTimeout = 20000
                            setRequestProperty("Accept", accept)
                            setRequestProperty("User-Agent", "CATracker-Android/${BuildConfig.VERSION_NAME}")
                        }
                        conn.connect()
                        val code = conn.responseCode
                        if (code in 300..399) {
                            val loc = conn.getHeaderField("Location")
                            conn.disconnect()
                            if (loc.isNullOrBlank() || !loc.startsWith("https://")) {
                                return Pair(code, "")
                            }
                            current = loc
                            hops++
                            continue
                        }
                        val body = if (code in 200..299) {
                            conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                        } else {
                            ""
                        }
                        conn.disconnect()
                        return Pair(code, body)
                    }
                    return Pair(0, "")
                }

                try {
                    // 1. Try direct rate-limit-free version.json
                    val metaUrl = "https://github.com/$slug/releases/latest/download/version.json?ts=${System.currentTimeMillis()}"
                    val (metaCode, metaBody) = httpGetText(metaUrl, "application/json")
                    if (metaCode in 200..299 && metaBody.isNotBlank()) {
                        val json = JSONObject(metaBody)
                        val version = json.optString("version", "").trim()
                        val versionCode = json.optInt("versionCode", 0)
                        val apkAsset = json.optString("apkAsset", "").trim()
                        val apkUrl = json.optString("apkUrl", "").trim().ifBlank {
                            if (apkAsset.isNotBlank()) {
                                "https://github.com/$slug/releases/latest/download/${Uri.encode(apkAsset)}"
                            } else ""
                        }
                        if (version.isNotBlank() && apkUrl.startsWith("https://")) {
                            emitUpdateEvent(
                                "catracker-update-check-result",
                                JSONObject()
                                    .put("ok", true)
                                    .put("version", version)
                                    .put("versionCode", versionCode)
                                    .put("apkAsset", apkAsset)
                                    .put("apkUrl", apkUrl)
                                    .put("releaseNotes", json.optString("releaseNotes", ""))
                            )
                            return@execute
                        }
                    }

                    // 2. Fallback to GitHub Releases REST API
                    val apiUrl = "https://api.github.com/repos/$slug/releases/latest"
                    val (apiCode, apiBody) = httpGetText(apiUrl, "application/vnd.github+json")
                    if (apiCode == 404) {
                        emitUpdateEvent(
                            "catracker-update-check-result",
                            JSONObject()
                                .put("ok", false)
                                .put("error", "No published GitHub release found for $slug yet.")
                        )
                        return@execute
                    }
                    if (apiCode !in 200..299 || apiBody.isBlank()) {
                        emitUpdateEvent(
                            "catracker-update-check-result",
                            JSONObject()
                                .put("ok", false)
                                .put("error", "Could not reach GitHub Releases (HTTP $apiCode).")
                        )
                        return@execute
                    }

                    val rel = JSONObject(apiBody)
                    val tag = rel.optString("tag_name", "").removePrefix("v").trim()
                    val notes = rel.optString("body", "").trim()
                    val assets = rel.optJSONArray("assets")
                    var foundApkUrl = ""
                    var foundApkName = ""
                    if (assets != null) {
                        for (i in 0 until assets.length()) {
                            val asset = assets.optJSONObject(i) ?: continue
                            val name = asset.optString("name", "")
                            if (name.endsWith(".apk", ignoreCase = true)) {
                                foundApkName = name
                                foundApkUrl = asset.optString("browser_download_url", "")
                                break
                            }
                        }
                    }
                    if (tag.isBlank() || foundApkUrl.isBlank()) {
                        emitUpdateEvent(
                            "catracker-update-check-result",
                            JSONObject()
                                .put("ok", false)
                                .put("error", "Latest release does not contain an APK asset.")
                        )
                        return@execute
                    }
                    emitUpdateEvent(
                        "catracker-update-check-result",
                        JSONObject()
                            .put("ok", true)
                            .put("version", tag)
                            .put("versionCode", 0)
                            .put("apkAsset", foundApkName)
                            .put("apkUrl", foundApkUrl)
                            .put("releaseNotes", notes)
                    )
                } catch (e: Exception) {
                    emitUpdateEvent(
                        "catracker-update-check-result",
                        JSONObject()
                            .put("ok", false)
                            .put("error", e.message ?: "Failed to check GitHub Releases.")
                    )
                }
            }
        }

        @JavascriptInterface
        fun openExternalUrl(url: String) {
            val trimmed = url.trim()
            if (!trimmed.startsWith("https://") && !trimmed.startsWith("mailto:")) return
            runOnUiThread {
                try {
                    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(trimmed)).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    startActivity(intent)
                } catch (_: Exception) {
                    // ignore
                }
            }
        }
    }

    companion object {
        private const val OFFICIAL_REPO_SLUG = "mustarikul/ca-tracker"
        private const val STUDY_CHANNEL_ID = "ca_tracker_live_focus_v3"
        private const val STUDY_NOTIFICATION_ID = 4201
        private const val ACTION_TIMER_TOGGLE = "com.catracker.app.ACTION_TIMER_TOGGLE"
        private const val ACTION_TIMER_RESET = "com.catracker.app.ACTION_TIMER_RESET"
        private const val ACTION_TIMER_FINISH = "com.catracker.app.ACTION_TIMER_FINISH"
    }
}
