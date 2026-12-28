package expo.modules.browserproxy

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.os.Build
import android.os.Bundle
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.webkit.CookieManager
import android.webkit.HttpAuthHandler
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.net.URLEncoder

/**
 * A page in a window of its own. Each of the four window slots runs in its own process (see the manifest), so the
 * proxy set here reaches this window's page and nothing else.
 */
open class IsolatedTabActivity : Activity() {
  companion object {
    const val EXTRA_URL = "url"
    const val EXTRA_RULE = "rule"
    const val EXTRA_SERVER = "server"
    const val EXTRA_USERNAME = "username"
    const val EXTRA_PASSWORD = "password"
    const val EXTRA_DESKTOP = "desktop"
    const val EXTRA_ZOOM = "zoom"
    const val EXTRA_SLOT = "slot"

    private const val INK = 0xFF16171A.toInt()
    private const val RAISED = 0xFF2C2E34.toInt()
    private const val YELLOW = 0xFFFFD60A.toInt()
    private const val MUTED = 0xFFAAACB4.toInt()
    private const val DESKTOP_AGENT =
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

    // Off while a proxy is on: WebRTC can reach out over UDP, around the proxy, and show the real address.
    private const val NO_WEBRTC =
      "try{['RTCPeerConnection','webkitRTCPeerConnection','RTCDataChannel'].forEach(function(k){try{Object.defineProperty(window,k,{value:undefined,configurable:false});}catch(e){}});}catch(e){}"

    private var suffixSet = false
  }

  private lateinit var web: WebView
  private lateinit var address: EditText
  private lateinit var plate: TextView
  private var proxyHost: String? = null
  private var username: String? = null
  private var password: String? = null
  private var authTries = 0
  private var zoom = 100
  private var proxied = false

  private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

  @SuppressLint("SetJavaScriptEnabled")
  override fun onCreate(savedInstanceState: Bundle?) {
    // A web view in a second process needs its own data folder, set before the first one is made.
    if (!suffixSet && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      try {
        WebView.setDataDirectorySuffix("tab${intent.getIntExtra(EXTRA_SLOT, 1)}")
      } catch (_: IllegalStateException) {
      }
      suffixSet = true
    }
    super.onCreate(savedInstanceState)
    window.statusBarColor = INK
    window.navigationBarColor = INK

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setBackgroundColor(INK)
      fitsSystemWindows = true
    }

    plate = TextView(this).apply {
      setTextColor(INK)
      setBackgroundColor(YELLOW)
      typeface = Typeface.DEFAULT_BOLD
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
      setPadding(dp(12), dp(6), dp(12), dp(6))
      isAllCaps = true
    }
    root.addView(plate, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))

    web = WebView(this)
    root.addView(web, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))

    val bar = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      setPadding(dp(6), dp(6), dp(6), dp(6))
      setBackgroundColor(INK)
    }
    bar.addView(button("‹", "Back") { if (web.canGoBack()) web.goBack() })
    bar.addView(button("›", "Forward") { if (web.canGoForward()) web.goForward() })
    address = EditText(this).apply {
      setTextColor(Color.WHITE)
      setHintTextColor(MUTED)
      hint = "Search or type an address"
      setSingleLine(true)
      inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
      imeOptions = EditorInfo.IME_ACTION_GO
      setSelectAllOnFocus(true)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      setPadding(dp(12), dp(8), dp(12), dp(8))
      background = android.graphics.drawable.GradientDrawable().apply {
        setColor(RAISED)
        cornerRadius = dp(8).toFloat()
      }
      setOnEditorActionListener { _, action, event ->
        if (action == EditorInfo.IME_ACTION_GO || event?.keyCode == KeyEvent.KEYCODE_ENTER) {
          go(text.toString())
          true
        } else false
      }
    }
    bar.addView(address, LinearLayout.LayoutParams(0, dp(44), 1f).apply { marginStart = dp(4); marginEnd = dp(4) })
    bar.addView(button("↻", "Reload") { web.reload() })
    bar.addView(button("✕", "Close window") { finishAndRemoveTask() })
    root.addView(bar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))

    setContentView(root)

    web.settings.apply {
      javaScriptEnabled = true
      domStorageEnabled = true
      builtInZoomControls = true
      displayZoomControls = false
      useWideViewPort = true
      loadWithOverviewMode = true
      setSupportMultipleWindows(false)
    }
    CookieManager.getInstance().setAcceptCookie(true)
    web.webChromeClient = WebChromeClient()
    web.webViewClient = object : WebViewClient() {
      override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
        val scheme = request.url.scheme ?: return true
        // Only web pages open here; app links and the like are refused rather than sent to other apps.
        return scheme != "http" && scheme != "https"
      }

      override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
        authTries = 0
        if (!address.hasFocus()) address.setText(url)
      }

      override fun onPageFinished(view: WebView, url: String) {
        if (!address.hasFocus()) address.setText(url)
        applyZoom()
        if (proxied) view.evaluateJavascript(NO_WEBRTC, null)
      }

      override fun onReceivedHttpAuthRequest(view: WebView, handler: HttpAuthHandler, host: String, realm: String?) {
        // The proxy's login goes to the proxy alone, never to a site that asks; a wrong one stops instead of asking forever.
        val user = username
        val asked = host.replace(Regex(":\\d+$"), "").trim('[', ']')
        if (user != null && asked.equals(proxyHost, ignoreCase = true) && authTries++ < 2) handler.proceed(user, password ?: "")
        else handler.cancel()
      }
    }

    load(intent)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    load(intent)
  }

  private fun load(intent: Intent) {
    val rule = intent.getStringExtra(EXTRA_RULE)
    val server = intent.getStringExtra(EXTRA_SERVER)
    val url = intent.getStringExtra(EXTRA_URL) ?: ""
    username = intent.getStringExtra(EXTRA_USERNAME)?.takeIf { it.isNotEmpty() }
    proxyHost = rule?.substringAfter("://")?.substringBeforeLast(":")?.trim('[', ']')
    password = intent.getStringExtra(EXTRA_PASSWORD)
    zoom = intent.getIntExtra(EXTRA_ZOOM, 100).coerceIn(30, 300)
    proxied = !rule.isNullOrBlank()
    web.settings.userAgentString = if (intent.getBooleanExtra(EXTRA_DESKTOP, false)) DESKTOP_AGENT else null
    val slot = intent.getIntExtra(EXTRA_SLOT, 1)
    plate.text = if (proxied) "Window $slot · via ${server ?: "proxy"}" else "Window $slot · direct connection"

    if (proxied && WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
      try {
        WebViewCompat.addDocumentStartJavaScript(web, NO_WEBRTC, setOf("*"))
      } catch (_: Exception) {
      }
    }

    web.loadUrl("about:blank")
    ProxySetup.apply(rule) { ok ->
      runOnUiThread {
        if (proxied && !ok) {
          // Without the proxy in place, nothing is loaded: the page would go out on the real connection.
          plate.text = "Window $slot · this phone's web view can't use a proxy"
          plate.setBackgroundColor(0xFFC81E1E.toInt())
          plate.setTextColor(Color.WHITE)
          return@runOnUiThread
        }
        if (url.isNotBlank()) web.loadUrl(url)
      }
    }
  }

  private fun go(input: String) {
    val text = input.trim()
    if (text.isEmpty()) return
    val url = when {
      Regex("^https?://", RegexOption.IGNORE_CASE).containsMatchIn(text) -> text
      !text.contains(' ') && Regex("^[^\\s/]+\\.[a-z0-9-]{2,}(:\\d+)?(/.*)?$", RegexOption.IGNORE_CASE).matches(text) -> "https://$text"
      else -> "https://duckduckgo.com/?q=" + URLEncoder.encode(text, "UTF-8")
    }
    address.clearFocus()
    (getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager).hideSoftInputFromWindow(address.windowToken, 0)
    web.loadUrl(url)
  }

  private fun applyZoom() {
    val z = zoom / 100.0
    web.evaluateJavascript(
      "(function(){try{var s=document.getElementById('__lightning_zoom');if(!s){s=document.createElement('style');s.id='__lightning_zoom';(document.head||document.documentElement).appendChild(s);}s.textContent=${if (zoom == 100) "''" else "'html{zoom:$z !important}'"};}catch(e){}})();",
      null,
    )
  }

  private fun button(label: String, description: String, onClick: () -> Unit): View =
    TextView(this).apply {
      text = label
      contentDescription = description
      setTextColor(Color.WHITE)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
      gravity = Gravity.CENTER
      minWidth = dp(44)
      minHeight = dp(44)
      isClickable = true
      isFocusable = true
      setOnClickListener { onClick() }
    }

  @Deprecated("Back goes back through the page first")
  override fun onBackPressed() {
    if (web.canGoBack()) web.goBack() else super.onBackPressed()
  }

  override fun onDestroy() {
    web.destroy()
    super.onDestroy()
  }
}

class IsolatedTab1 : IsolatedTabActivity()
class IsolatedTab2 : IsolatedTabActivity()
class IsolatedTab3 : IsolatedTabActivity()
class IsolatedTab4 : IsolatedTabActivity()
