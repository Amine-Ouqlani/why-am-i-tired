package fr.ouqlani.whyamitired

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject

/**
 * The app = the web app (copied into the APK at build time) shown in a WebView,
 * plus a small JavaScript bridge `window.AndroidAlarm` for the native smart alarm.
 * The web app's data stays in this WebView's localStorage, on the phone.
 */
class MainActivity : AppCompatActivity() {
    private lateinit var web: WebView

    // Files are served from https://appassets.androidplatform.net/assets/web/… so JavaScript modules work.
    private val origin = "https://appassets.androidplatform.net"

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? =
                    loader.shouldInterceptRequest(r.url)
                override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                    val u = r.url
                    if (u.host == Uri.parse(origin).host) return false
                    // tel: links (help numbers) and outside links open in the right app.
                    try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (_: Exception) {}
                    return true
                }
            }
            // Without a WebChromeClient, confirm() and alert() silently return false in a WebView.
            webChromeClient = android.webkit.WebChromeClient()
            addJavascriptInterface(Bridge(), "AndroidAlarm")
            addJavascriptInterface(AppBridge(), "AndroidApp")
        }
        setContentView(web)
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() { if (web.canGoBack()) web.goBack() else finish() }
        })
        web.loadUrl("$origin/assets/web/index.html" + (intent.getStringExtra("route") ?: ""))
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        intent.getStringExtra("route")?.let { web.evaluateJavascript("location.hash='${it.removePrefix("#")}'", null) }
    }

    override fun onResume() {
        super.onResume()
        // Tell the page something may have changed (night finished, permission granted…).
        if (::web.isInitialized) web.evaluateJavascript("window.onAndroidResume && window.onAndroidResume()", null)
    }

    /** Methods the web page can call. All answers are JSON strings. */
    inner class Bridge {
        @JavascriptInterface
        fun start(from: String, to: String): String = Night.start(this@MainActivity, from, to).toString()

        @JavascriptInterface
        fun cancel() = Night.cancel(this@MainActivity)

        @JavascriptInterface
        fun status(): String = JSONObject()
            .put("active", Night.isActive(this@MainActivity))
            .put("fromMs", Night.fromMs(this@MainActivity))
            .put("toMs", Night.toMs(this@MainActivity))
            .put("problems", Night.problems(this@MainActivity))
            .toString()

        @JavascriptInterface
        fun lastNight(): String? = Night.lastNight(this@MainActivity)

        @JavascriptInterface
        fun clearLastNight() = Night.clearLastNight(this@MainActivity)

        /** Ask for the next missing permission (one at a time, Android shows its own dialog or page). */
        @JavascriptInterface
        fun fixProblem(name: String) = runOnUiThread {
            when (name) {
                "notifications" -> if (Build.VERSION.SDK_INT >= 33)
                    requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 1)
                "activity" -> if (Build.VERSION.SDK_INT >= 29)
                    requestPermissions(arrayOf(android.Manifest.permission.ACTIVITY_RECOGNITION), 2)
                "fullscreen" -> if (Build.VERSION.SDK_INT >= 34) openSettings(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT)
                "exact" -> if (Build.VERSION.SDK_INT >= 31) openSettings(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM)
                "volume" -> { Night.fixVolume(this@MainActivity); web.evaluateJavascript("window.onAndroidResume && window.onAndroidResume()", null) }
            }
        }
    }

    /** What a browser does but a WebView cannot: share, save files, print, notifications. */
    inner class AppBridge {
        @JavascriptInterface
        fun shareText(title: String, text: String) = runOnUiThread {
            startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain")
                .putExtra(Intent.EXTRA_SUBJECT, title).putExtra(Intent.EXTRA_TEXT, text), getString(R.string.share)))
        }

        /** CSV export: the share menu lets you save it (Drive, Files…) or send it. */
        @JavascriptInterface
        fun shareFile(name: String, mime: String, text: String) =
            shareBytes(name, mime, text.toByteArray(Charsets.UTF_8))

        /** Semester image, sent as base64 PNG. */
        @JavascriptInterface
        fun shareImage(name: String, base64: String) =
            shareBytes(name, "image/png", android.util.Base64.decode(base64, android.util.Base64.DEFAULT))

        /** Monthly report: Android's print screen, which also offers "Save as PDF". */
        @JavascriptInterface
        fun print(title: String) = runOnUiThread {
            val pm = getSystemService(android.print.PrintManager::class.java)
            pm.print(title, web.createPrintDocumentAdapter(title), null)
        }

        @JavascriptInterface
        fun notify(id: String, title: String, body: String, route: String) =
            Reminders.show(this@MainActivity, id, title, body, route)

        @JavascriptInterface
        fun scheduleReminders(json: String) = Reminders.schedule(this@MainActivity, org.json.JSONArray(json))

        @JavascriptInterface
        fun notificationsAllowed(): Boolean = Build.VERSION.SDK_INT < 33 ||
            checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == android.content.pm.PackageManager.PERMISSION_GRANTED
    }

    private fun shareBytes(name: String, mime: String, bytes: ByteArray) = runOnUiThread {
        val dir = java.io.File(cacheDir, "shared").apply { mkdirs() }
        val f = java.io.File(dir, name.replace(Regex("[^A-Za-z0-9._-]"), "_")).apply { writeBytes(bytes) }
        val uri = androidx.core.content.FileProvider.getUriForFile(this, "$packageName.files", f)
        startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType(mime)
            .putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), getString(R.string.share)))
    }

    private fun openSettings(action: String) {
        try { startActivity(Intent(action, Uri.parse("package:$packageName"))) }
        catch (_: Exception) { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) }
    }

    @Deprecated("Deprecated in Java")
    override fun onRequestPermissionsResult(code: Int, perms: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(code, perms, results)
        web.evaluateJavascript("window.onAndroidResume && window.onAndroidResume()", null)
    }
}
