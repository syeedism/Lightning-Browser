package expo.modules.browserproxy

import android.content.Intent
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class BrowserProxyModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("BrowserProxy")

    Function("isSupported") {
      ProxySetup.supported()
    }

    /** The proxy for every tab in the main window, or null for a direct connection. Resolves once it is in place. */
    AsyncFunction("setProxy") { rule: String?, promise: Promise ->
      ProxySetup.apply(rule) { ok -> promise.resolve(ok) }
    }

    /** Opens a page in a window of its own, in its own process, with its own proxy. */
    Function("openWindow") { options: Map<String, Any?> ->
      val slot = ((options["slot"] as? Number)?.toInt() ?: 1).coerceIn(1, 4)
      val target = when (slot) {
        1 -> IsolatedTab1::class.java
        2 -> IsolatedTab2::class.java
        3 -> IsolatedTab3::class.java
        else -> IsolatedTab4::class.java
      }
      val intent = Intent(context, target).apply {
        putExtra(IsolatedTabActivity.EXTRA_URL, options["url"] as? String ?: "")
        putExtra(IsolatedTabActivity.EXTRA_RULE, options["rule"] as? String)
        putExtra(IsolatedTabActivity.EXTRA_SERVER, options["server"] as? String)
        putExtra(IsolatedTabActivity.EXTRA_USERNAME, options["username"] as? String)
        putExtra(IsolatedTabActivity.EXTRA_PASSWORD, options["password"] as? String)
        putExtra(IsolatedTabActivity.EXTRA_DESKTOP, options["desktop"] as? Boolean ?: false)
        putExtra(IsolatedTabActivity.EXTRA_ZOOM, (options["zoom"] as? Number)?.toInt() ?: 100)
        putExtra(IsolatedTabActivity.EXTRA_SLOT, slot)
        // Beside the main window when the phone is in split screen, on its own otherwise.
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_LAUNCH_ADJACENT)
      }
      context.startActivity(intent)
      true
    }
  }
}
