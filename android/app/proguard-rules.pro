# Keep JavaScript bridge methods intact
-keepclassmembers class com.catracker.app.MainActivity$NativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}
