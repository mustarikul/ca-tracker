package com.catracker.app

import android.annotation.SuppressLint
import android.app.NotificationManager
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.text.format.DateFormat
import android.util.Log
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
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import org.json.JSONArray
import org.json.JSONObject

class MainActivity : AppCompatActivity() {

    private lateinit var rootContainer: FrameLayout
    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingBackupJson: String? = null
    private val updateExecutor = Executors.newSingleThreadExecutor()
    private val chimeExecutor = Executors.newSingleThreadExecutor()
    private var insetTopDp: Int = 0
    private var insetBottomDp: Int = 0
    private var lastBarLeftPx: Int = 0
    private var lastBarTopPx: Int = 0
    private var lastBarRightPx: Int = 0
    private var lastBarBottomPx: Int = 0
    private var lastImeBottomPx: Int = 0
    private var fullscreenFocusActive: Boolean = false
    private var fullscreenLockOverlayActive: Boolean = false
    private var previousInterruptionFilter: Int? = null
    private var appEnabledDnd: Boolean = false
    private var pendingUpdateApkFile: File? = null
    private var pendingOpenTab: String? = null
    private var webPageLoaded: Boolean = false
    private var lastNightMode: Int = Configuration.UI_MODE_NIGHT_UNDEFINED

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

        val isSystemDark = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
            Configuration.UI_MODE_NIGHT_YES
        lastNightMode = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        captureOpenTabIntent(intent)
        val dndPrefs = getSharedPreferences("ca_tracker_dnd_prefs", MODE_PRIVATE)
        appEnabledDnd = dndPrefs.getBoolean("app_enabled_dnd", false)
        previousInterruptionFilter = if (dndPrefs.contains("prev_filter")) {
            dndPrefs.getInt("prev_filter", NotificationManager.INTERRUPTION_FILTER_ALL)
        } else {
            null
        }
        val initialBgHex = if (isSystemDark) "#181111" else "#FFF8F7"
        val initialBgColor = Color.parseColor(initialBgHex)
        window.setBackgroundDrawable(ColorDrawable(initialBgColor))
        window.decorView.setBackgroundColor(initialBgColor)
        @Suppress("DEPRECATION")
        window.statusBarColor = Color.TRANSPARENT
        @Suppress("DEPRECATION")
        window.navigationBarColor = Color.TRANSPARENT
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isNavigationBarContrastEnforced = false
            window.isStatusBarContrastEnforced = false
        }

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
            lastBarLeftPx = bars.left
            lastBarTopPx = bars.top
            lastBarRightPx = bars.right
            lastBarBottomPx = bars.bottom
            lastImeBottomPx = ime.bottom
            if (fullscreenFocusActive) {
                view.setPadding(0, 0, 0, 0)
            } else {
                // Draw edge-to-edge behind Android's navigation gesture pill;
                // only reserve bottom space when the soft keyboard (IME) is open.
                view.setPadding(bars.left, bars.top, bars.right, ime.bottom)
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

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                webPageLoaded = true
                dispatchOpenTabIfReady()
                emitUpdateEvent("catracker-request-widget-sync", JSONObject())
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
        WidgetHelper.refreshAll(this)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        captureOpenTabIntent(intent)
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        val newNightMode = newConfig.uiMode and Configuration.UI_MODE_NIGHT_MASK
        if (newNightMode != lastNightMode) {
            lastNightMode = newNightMode
            // Immediately refresh home screen widgets & picker previews for the new Light/Dark palette
            WidgetHelper.refreshAll(this)
            WidgetHelper.maybePushGeneratedPreviews(this, force = true)
        }
    }

    private fun captureOpenTabIntent(incoming: Intent?) {
        val tab = incoming?.getStringExtra(WidgetHelper.EXTRA_OPEN_TAB)?.trim()
        if (tab.isNullOrEmpty()) return
        val allowed = setOf("journey", "papers", "sessions", "study", "widgets", "settings")
        if (tab !in allowed) return
        pendingOpenTab = tab
        incoming.removeExtra(WidgetHelper.EXTRA_OPEN_TAB)
        dispatchOpenTabIfReady()
    }

    private fun dispatchOpenTabIfReady() {
        val tab = pendingOpenTab ?: return
        if (!webPageLoaded || !::webView.isInitialized) return
        pendingOpenTab = null
        emitUpdateEvent(
            "catracker-open-tab",
            JSONObject().put("tab", tab)
        )
    }

    override fun onResume() {
        super.onResume()
        val nm = getSystemService(NOTIFICATION_SERVICE) as? NotificationManager
        val dndGranted = nm?.isNotificationPolicyAccessGranted ?: false
        // Sync Android 12h / 24h clock format and DND policy status whenever user returns
        emitUpdateEvent(
            "catracker-system-format",
            JSONObject()
                .put("is24Hour", DateFormat.is24HourFormat(this))
                .put("dndGranted", dndGranted)
                .put("dndEnabled", isDndCurrentlyActive())
        )
        if (fullscreenFocusActive) {
            applyFullscreenAndLockScreen(true, fullscreenLockOverlayActive)
        }
        // Automatically resume install prompt once user grants "Install unknown apps"
        val pendingApk = pendingUpdateApkFile
        if (pendingApk != null && pendingApk.exists() && canRequestApkInstall()) {
            pendingUpdateApkFile = null
            launchApkInstaller(pendingApk)
        }
        WidgetHelper.refreshAll(this)
        if (webPageLoaded) {
            emitUpdateEvent("catracker-request-widget-sync", JSONObject())
        }
    }

    private fun canRequestApkInstall(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            packageManager.canRequestPackageInstalls()
        } else {
            true
        }
    }

    private fun launchApkInstaller(apkFile: File) {
        runOnUiThread {
            try {
                val apkUri = FileProvider.getUriForFile(
                    this,
                    "$packageName.fileprovider",
                    apkFile
                )
                val installIntent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(apkUri, "application/vnd.android.package-archive")
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                startActivity(installIntent)
            } catch (e: Exception) {
                emitUpdateEvent(
                    "catracker-update-error",
                    JSONObject().put("message", e.message ?: "Unable to launch package installer.")
                )
            }
        }
    }

    private fun isDndCurrentlyActive(): Boolean {
        val manager = getSystemService(NOTIFICATION_SERVICE) as? NotificationManager ?: return false
        val filter = manager.currentInterruptionFilter
        return filter == NotificationManager.INTERRUPTION_FILTER_PRIORITY ||
            filter == NotificationManager.INTERRUPTION_FILTER_ALARMS ||
            filter == NotificationManager.INTERRUPTION_FILTER_NONE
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
        updateExecutor.shutdownNow()
        chimeExecutor.shutdownNow()
        super.onDestroy()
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

    private fun applyFullscreenAndLockScreen(enabled: Boolean, showOverLockScreen: Boolean) {
        fullscreenFocusActive = enabled
        fullscreenLockOverlayActive = enabled && showOverLockScreen
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        // Always allow normal Android screen timeout even in fullscreen focus mode
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (enabled) {
            controller.systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            controller.hide(WindowInsetsCompat.Type.systemBars())
            rootContainer.setPadding(0, 0, 0, 0)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val attrs = window.attributes
                attrs.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                window.attributes = attrs
            }
        } else {
            controller.show(WindowInsetsCompat.Type.systemBars())
            rootContainer.setPadding(lastBarLeftPx, lastBarTopPx, lastBarRightPx, lastImeBottomPx)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val attrs = window.attributes
                attrs.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT
                window.attributes = attrs
            }
        }

        val allowLockOverlay = fullscreenLockOverlayActive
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

    private fun hexColor(resId: Int): String {
        val value = ContextCompat.getColor(this, resId) and 0xFFFFFF
        return String.format("#%06X", value)
    }

    inner class NativeBridge {
        @JavascriptInterface
        fun isAndroidApp(): Boolean = true

        @JavascriptInterface
        fun is24HourFormat(): Boolean = DateFormat.is24HourFormat(this@MainActivity)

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
                    @Suppress("DEPRECATION")
                    window.statusBarColor = Color.TRANSPARENT
                    @Suppress("DEPRECATION")
                    window.navigationBarColor = Color.TRANSPARENT
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        window.isNavigationBarContrastEnforced = false
                        window.isStatusBarContrastEnforced = false
                    }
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
        fun setFocusFullscreenMode(enabled: Boolean, showOverLockScreen: Boolean) {
            runOnUiThread {
                applyFullscreenAndLockScreen(enabled, showOverLockScreen)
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
            val dndPrefs = getSharedPreferences("ca_tracker_dnd_prefs", MODE_PRIVATE)
            return try {
                if (enabled) {
                    if (!appEnabledDnd) {
                        val current = manager.currentInterruptionFilter
                        previousInterruptionFilter =
                            if (current == NotificationManager.INTERRUPTION_FILTER_ALL) {
                                current
                            } else {
                                NotificationManager.INTERRUPTION_FILTER_ALL
                            }
                    }
                    manager.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY)
                    appEnabledDnd = true
                    dndPrefs.edit()
                        .putBoolean("app_enabled_dnd", true)
                        .putInt("prev_filter", previousInterruptionFilter ?: NotificationManager.INTERRUPTION_FILTER_ALL)
                        .apply()
                    true
                } else {
                    if (appEnabledDnd || isDndCurrentlyActive()) {
                        val saved = previousInterruptionFilter
                        val restore = if (
                            saved == NotificationManager.INTERRUPTION_FILTER_ALL
                        ) {
                            saved
                        } else {
                            NotificationManager.INTERRUPTION_FILTER_ALL
                        }
                        manager.setInterruptionFilter(restore)
                    }
                    appEnabledDnd = false
                    previousInterruptionFilter = null
                    dndPrefs.edit()
                        .putBoolean("app_enabled_dnd", false)
                        .remove("prev_filter")
                        .apply()
                    true
                }
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun playCallChannelChime() {
            chimeExecutor.execute {
                var track: AudioTrack? = null
                try {
                    val sampleRate = 24000
                    val totalDurationSec = 2.65
                    val numSamples = (sampleRate * totalDurationSec).toInt()
                    val pcm = ShortArray(numSamples)

                    // Warm ascending 4-note acoustic chime: C5 -> E5 -> G5 -> C6
                    val notes = listOf(
                        Triple(523.25, 0.00, 1.35 to 0.24),
                        Triple(659.25, 0.22, 1.45 to 0.22),
                        Triple(783.99, 0.44, 1.65 to 0.22),
                        Triple(1046.50, 0.68, 1.95 to 0.18)
                    )

                    val mix = DoubleArray(numSamples)
                    for ((freq, delaySec, durPeak) in notes) {
                        val (durSec, peak) = durPeak
                        val startIdx = (delaySec * sampleRate).toInt()
                        val endIdx = minOf(numSamples, startIdx + (durSec * sampleRate).toInt())
                        val attackSamples = (0.028 * sampleRate).toInt().coerceAtLeast(1)
                        val twoPiF = 2.0 * Math.PI * freq
                        val twoPiF2 = 2.0 * Math.PI * (freq * 2.0)
                        for (i in startIdx until endIdx) {
                            val local = i - startIdx
                            val t = local.toDouble() / sampleRate
                            val env = if (local < attackSamples) {
                                local.toDouble() / attackSamples
                            } else {
                                Math.exp(-3.4 * (t - 0.028) / durSec)
                            }
                            val fundamental = Math.sin(twoPiF * t)
                            val shimmer = 0.16 * Math.sin(twoPiF2 * t) * Math.exp(-5.0 * t / durSec)
                            mix[i] += (fundamental + shimmer) * peak * env
                        }
                    }

                    for (i in 0 until numSamples) {
                        val clamped = mix[i].coerceIn(-0.92, 0.92)
                        pcm[i] = (clamped * Short.MAX_VALUE).toInt().toShort()
                    }

                    val attributes = AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()

                    val format = AudioFormat.Builder()
                        .setSampleRate(sampleRate)
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build()

                    val minBuf = AudioTrack.getMinBufferSize(
                        sampleRate,
                        AudioFormat.CHANNEL_OUT_MONO,
                        AudioFormat.ENCODING_PCM_16BIT
                    )
                    val bufferSizeBytes = maxOf(minBuf, pcm.size * 2)

                    track = AudioTrack.Builder()
                        .setAudioAttributes(attributes)
                        .setAudioFormat(format)
                        .setBufferSizeInBytes(bufferSizeBytes)
                        .setTransferMode(AudioTrack.MODE_STATIC)
                        .build()

                    track.write(pcm, 0, pcm.size)
                    track.play()
                    Thread.sleep((totalDurationSec * 1000).toLong() + 150L)
                } catch (_: Exception) {
                    // Safely ignore if audio hardware is unavailable
                } finally {
                    try {
                        track?.stop()
                    } catch (_: Exception) {}
                    try {
                        track?.release()
                    } catch (_: Exception) {}
                }
            }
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
        fun syncAllWidgets(jsonPayload: String) {
            try {
                val root = JSONObject(jsonPayload)
                val prefs = getSharedPreferences(WidgetHelper.PREFS_NAME, MODE_PRIVATE)
                val editor = prefs.edit()

                root.optJSONObject("theme")?.let { t ->
                    editor
                        .putString("theme_palette", t.optString("palette", "ca"))
                        .putString("theme_mode", t.optString("mode", "system"))
                        .putBoolean("theme_isDark", t.optBoolean("isDark", false))
                        .putString("theme_light_json", t.optJSONObject("light")?.toString() ?: "")
                        .putString("theme_dark_json", t.optJSONObject("dark")?.toString() ?: "")
                }

                root.optJSONObject("articleship")?.let { a ->
                    editor
                        .putString("firm", a.optString("firm", "ICAB Training Period"))
                        .putString("dates", a.optString("dates", "Open app to set dates"))
                        .putString("art_startDateIso", a.optString("startDateIso", ""))
                        .putString("art_endDateIso", a.optString("endDateIso", ""))
                        .putBoolean("art_confirmedComplete", a.optBoolean("confirmedComplete", false))
                        .putInt("daysValue", a.optInt("daysValue", 0).coerceAtLeast(0))
                        .putString("daysLabel", a.optString("daysLabel", "days left"))
                        .putFloat("progressPct", a.optDouble("progressPct", 0.0).toFloat().coerceIn(0f, 100f))
                        .putString("statusText", a.optString("statusText", "0% elapsed"))
                        .putInt("elapsedDays", a.optInt("elapsedDays", 0).coerceAtLeast(0))
                        .putInt("totalDays", a.optInt("totalDays", 0).coerceAtLeast(0))
                }

                root.optJSONObject("exam")?.let { e ->
                    editor
                        .putBoolean("exam_hasSession", e.optBoolean("hasSession", false))
                        .putString("exam_name", e.optString("name", "No sitting scheduled"))
                        .putString("exam_dateLabel", e.optString("dateLabel", "Date TBA"))
                        .putString("exam_startDateIso", e.optString("startDateIso", ""))
                        .putInt("exam_daysLeft", e.optInt("daysLeft", 0))
                        .putBoolean("exam_ended", e.optBoolean("ended", false))
                        .putInt("exam_targetCount", e.optInt("targetCount", 0).coerceAtLeast(0))
                }

                root.optJSONObject("rhythm")?.let { r ->
                    editor
                        .putString("rhythm_todayIso", r.optString("todayIso", ""))
                        .putInt("rhythm_todayMins", r.optInt("todayMins", 0).coerceAtLeast(0))
                        .putInt("rhythm_weekMins", r.optInt("weekMins", 0).coerceAtLeast(0))
                        .putInt("rhythm_streak", r.optInt("streak", 0).coerceAtLeast(0))
                        .putInt("rhythm_activeDays", r.optInt("activeDays", 0).coerceIn(0, 7))
                        .putString("rhythm_daysJson", r.optJSONArray("days")?.toString() ?: "[]")
                }

                root.optJSONObject("papers")?.let { p ->
                    editor
                        .putInt("papers_passed", p.optInt("passed", 0).coerceAtLeast(0))
                        .putInt("papers_total", p.optInt("total", 17).coerceAtLeast(1))
                        .putInt("papers_certDone", p.optInt("certDone", 0).coerceAtLeast(0))
                        .putInt("papers_certTotal", p.optInt("certTotal", 7).coerceAtLeast(1))
                        .putInt("papers_profDone", p.optInt("profDone", 0).coerceAtLeast(0))
                        .putInt("papers_profTotal", p.optInt("profTotal", 7).coerceAtLeast(1))
                        .putInt("papers_advDone", p.optInt("advDone", 0).coerceAtLeast(0))
                        .putInt("papers_advTotal", p.optInt("advTotal", 3).coerceAtLeast(1))
                        .putInt("papers_failures", p.optInt("failures", 0).coerceAtLeast(0))
                }

                val firstRealSync = !prefs.getBoolean(WidgetHelper.KEY_HAS_SYNCED_DATA, false)
                val prevPalette = prefs.getString("theme_palette", "")
                val prevMode = prefs.getString("theme_mode", "")
                val prevIsDark = prefs.getBoolean("theme_isDark", false)
                val nextThemeObj = root.optJSONObject("theme")
                val themeChanged = nextThemeObj != null && (
                    nextThemeObj.optString("palette", "ca") != prevPalette ||
                        nextThemeObj.optString("mode", "system") != prevMode ||
                        nextThemeObj.optBoolean("isDark", false) != prevIsDark
                    )

                editor.putBoolean(WidgetHelper.KEY_HAS_SYNCED_DATA, true)
                editor.commit()
                WidgetHelper.refreshAll(this@MainActivity)
                WidgetHelper.maybePushGeneratedPreviews(
                    this@MainActivity,
                    force = themeChanged || firstRealSync
                )
            } catch (e: Exception) {
                Log.e("CATrackerWidget", "syncAllWidgets failed", e)
            }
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
        fun installDownloadedApk() {
            val file = pendingUpdateApkFile ?: File(File(cacheDir, "updates"), "ca-tracker-update.apk")
            if (!file.exists()) {
                emitUpdateEvent(
                    "catracker-update-error",
                    JSONObject().put("message", "Downloaded update file not found. Please retry.")
                )
                return
            }
            if (!canRequestApkInstall()) {
                pendingUpdateApkFile = file
                emitUpdateEvent(
                    "catracker-update-permission-needed",
                    JSONObject().put("fileName", file.name)
                )
                return
            }
            pendingUpdateApkFile = null
            launchApkInstaller(file)
        }

        @JavascriptInterface
        fun downloadAndInstallApk(apkUrl: String, fileName: String) {
            val cleanUrl = apkUrl.trim()
            if (!cleanUrl.startsWith("https://")) {
                emitUpdateEvent(
                    "catracker-update-error",
                    JSONObject().put("message", "Invalid update download URL.")
                )
                return
            }
            val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_")
                .ifBlank { "ca-tracker-update.apk" }

            updateExecutor.execute {
                var conn: HttpURLConnection? = null
                try {
                    val updatesDir = File(cacheDir, "updates")
                    if (!updatesDir.exists()) updatesDir.mkdirs()
                    // Clear previous APK files to keep app cache lean
                    updatesDir.listFiles()?.forEach { old ->
                        if (old.isFile && old.name.endsWith(".apk")) old.delete()
                    }
                    val destFile = File(updatesDir, safeName)

                    var currentUrl = cleanUrl
                    var hops = 0
                    var opened: HttpURLConnection? = null
                    while (hops < 8) {
                        val next = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                            instanceFollowRedirects = true
                            connectTimeout = 15000
                            readTimeout = 30000
                            setRequestProperty("User-Agent", "CATracker-Android/${BuildConfig.VERSION_NAME}")
                        }
                        next.connect()
                        val code = next.responseCode
                        if (code in 300..399) {
                            val loc = next.getHeaderField("Location")
                            next.disconnect()
                            if (loc.isNullOrBlank() || !loc.startsWith("https://")) {
                                throw IllegalStateException("Redirect failed during APK download.")
                            }
                            currentUrl = loc
                            hops++
                            continue
                        }
                        if (code !in 200..299) {
                            next.disconnect()
                            throw IllegalStateException("Download failed (HTTP $code).")
                        }
                        opened = next
                        break
                    }
                    conn = opened ?: throw IllegalStateException("Too many redirects while downloading APK.")

                    val totalBytes = conn.contentLengthLong
                    var downloaded = 0L
                    var lastEmitMs = 0L
                    var lastPct = -1

                    conn.inputStream.use { input ->
                        FileOutputStream(destFile).use { output ->
                            val buf = ByteArray(16 * 1024)
                            while (true) {
                                val read = input.read(buf)
                                if (read <= 0) break
                                output.write(buf, 0, read)
                                downloaded += read
                                val nowMs = System.currentTimeMillis()
                                val pct = if (totalBytes > 0L) {
                                    ((downloaded * 100L) / totalBytes).toInt().coerceIn(0, 100)
                                } else {
                                    -1
                                }
                                if (pct != lastPct && (nowMs - lastEmitMs >= 120L || pct == 100)) {
                                    lastEmitMs = nowMs
                                    lastPct = pct
                                    emitUpdateEvent(
                                        "catracker-update-progress",
                                        JSONObject()
                                            .put("percent", if (pct >= 0) pct else 0)
                                            .put("downloadedBytes", downloaded)
                                            .put("totalBytes", totalBytes)
                                    )
                                }
                            }
                            output.flush()
                        }
                    }

                    pendingUpdateApkFile = destFile
                    val canInstall = canRequestApkInstall()
                    emitUpdateEvent(
                        "catracker-update-progress",
                        JSONObject()
                            .put("percent", 100)
                            .put("downloadedBytes", downloaded)
                            .put("totalBytes", if (totalBytes > 0L) totalBytes else downloaded)
                    )
                    if (canInstall) {
                        emitUpdateEvent(
                            "catracker-update-ready",
                            JSONObject()
                                .put("fileName", safeName)
                                .put("canInstall", true)
                        )
                        pendingUpdateApkFile = null
                        launchApkInstaller(destFile)
                    } else {
                        emitUpdateEvent(
                            "catracker-update-permission-needed",
                            JSONObject()
                                .put("fileName", safeName)
                                .put("canInstall", false)
                        )
                    }
                } catch (e: Exception) {
                    emitUpdateEvent(
                        "catracker-update-error",
                        JSONObject().put("message", e.message ?: "Failed to download APK update.")
                    )
                } finally {
                    conn?.disconnect()
                }
            }
        }

        @JavascriptInterface
        fun fetchReleaseMetadata(@Suppress("UNUSED_PARAMETER") repoSlug: String) {
            val slug = OFFICIAL_REPO_SLUG

            updateExecutor.execute {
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
                            val changelogArr = json.optJSONArray("changelog") ?: JSONArray()
                            emitUpdateEvent(
                                "catracker-update-check-result",
                                JSONObject()
                                    .put("ok", true)
                                    .put("version", version)
                                    .put("versionCode", versionCode)
                                    .put("apkAsset", apkAsset)
                                    .put("apkUrl", apkUrl)
                                    .put("releaseNotes", json.optString("releaseNotes", ""))
                                    .put("changelog", changelogArr)
                            )
                            return@execute
                        }
                    }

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
    }
}
