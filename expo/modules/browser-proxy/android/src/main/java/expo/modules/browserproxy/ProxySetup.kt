package expo.modules.browserproxy

import androidx.webkit.ProxyConfig
import androidx.webkit.ProxyController
import androidx.webkit.WebViewFeature
import java.util.concurrent.Executor

/** Sets the proxy every web view in this process uses. Android's web view takes one per process, not one per page. */
object ProxySetup {
  private val direct = Executor { it.run() }

  fun supported(): Boolean = WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE)

  /**
   * `rule` is "http://host:port" or "socks5://host:port"; null goes back to a direct connection.
   * No bypass and no direct fallback: when the proxy can't be reached, pages fail instead of leaking around it.
   */
  fun apply(rule: String?, done: (Boolean) -> Unit) {
    if (!supported()) {
      done(false)
      return
    }
    try {
      val controller = ProxyController.getInstance()
      if (rule.isNullOrBlank()) {
        controller.clearProxyOverride(direct) { done(true) }
      } else {
        val config = ProxyConfig.Builder().addProxyRule(rule).build()
        controller.setProxyOverride(config, direct) { done(true) }
      }
    } catch (e: Exception) {
      done(false)
    }
  }
}
