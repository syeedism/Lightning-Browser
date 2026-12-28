import { useEffect, useRef, useState } from "react";
import { TurboModuleRegistry, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { registerPane } from "@/lib/browser/panes";
import { buildPageScript } from "@/lib/browser/scripts";
import { NO_WEBRTC } from "@/lib/browser/proxy";
import { browser, proxyLogin, proxyOf, type Tab, useBrowser } from "@/lib/browser/store";
import { buildZoomScript } from "@/lib/browser/zoom";

// The page viewer is a native part: until the installed app includes it, say so instead of crashing.
const WebView = TurboModuleRegistry.get("RNCWebViewModule")
  ? (require("react-native-webview") as typeof import("react-native-webview")).WebView
  : null;

const DESKTOP_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

/** The live page of one tab. */
export function PageView({ tab, zoom: drawnAt }: { tab: Tab; zoom: number }) {
  const scripts = useBrowser((s) => s.scripts);
  const proxyStatus = useBrowser((s) => s.proxyStatus);
  const serverName = useBrowser((s) => proxyOf(s)?.name);
  const login = useBrowser(proxyLogin);
  const ref = useRef<InstanceType<NonNullable<typeof WebView>> | null>(null);
  // Start where the tab was; after that only a typed address moves the page, its own links don't reload it.
  const [uri, setUri] = useState(tab.current || tab.url);
  const asked = useRef(tab.url);
  const desktop = useRef(tab.desktop);
  const zoom = useRef(drawnAt);
  zoom.current = drawnAt;

  useEffect(() => {
    if (asked.current === tab.url) return;
    asked.current = tab.url;
    setUri(tab.url);
  }, [tab.url]);

  // The new user agent is in place once this render lands, so the reload asks for the other layout.
  useEffect(() => {
    if (desktop.current === tab.desktop) return;
    desktop.current = tab.desktop;
    ref.current?.reload();
  }, [tab.desktop]);

  // Zoom changes apply to the page as it is, without a reload.
  useEffect(() => {
    ref.current?.injectJavaScript(buildZoomScript(drawnAt));
  }, [drawnAt]);

  useEffect(
    () =>
      registerPane(tab.id, {
        back: () => ref.current?.goBack(),
        forward: () => ref.current?.goForward(),
        reload: () => ref.current?.reload(),
        load: (url) => ref.current?.injectJavaScript(`location.href=${JSON.stringify(url)};true;`),
        inject: (code) => ref.current?.injectJavaScript(code),
      }),
    [tab.id],
  );

  if (!WebView) {
    return (
      <View className="flex-1 items-center justify-center bg-background p-margin">
        <Text className="text-center text-[17px] font-semibold">Pages can't open yet</Text>
        <Text className="mt-stack text-center text-[15px] text-muted-foreground">
          This copy of the app is missing its page viewer. Close the app and open it again once it has updated.
        </Text>
      </View>
    );
  }

  // While the proxy is being set, or couldn't be, the page stays shut: it would go out on the real connection.
  if (proxyStatus === "applying" || proxyStatus === "failed") {
    return (
      <View className="flex-1 items-center justify-center bg-background p-margin">
        <Text className="text-center text-[17px] font-semibold">
          {proxyStatus === "applying" ? `Connecting through ${serverName ?? "your proxy"}` : `Couldn't use ${serverName ?? "your proxy"}`}
        </Text>
        <Text className="mt-stack text-center text-[15px] text-muted-foreground">
          {proxyStatus === "applying"
            ? "The page opens once it's in place."
            : "This phone's web view didn't take the proxy, so pages stay closed rather than open without it. Pick another server or turn the proxy off with the shield below."}
        </Text>
      </View>
    );
  }

  return (
    <WebView
      ref={ref}
      basicAuthCredential={login}
      injectedJavaScriptBeforeContentLoaded={proxyStatus === "on" ? NO_WEBRTC : undefined}
      source={{ uri }}
      style={{ flex: 1 }}
      incognito={tab.private}
      userAgent={tab.desktop ? DESKTOP_AGENT : undefined}
      injectedJavaScript={`${buildZoomScript(zoom.current)}\n${buildPageScript(scripts)}`}
      setSupportMultipleWindows={false}
      allowsBackForwardNavigationGestures
      allowsInlineMediaPlayback
      setBuiltInZoomControls
      setDisplayZoomControls={false}
      onLoadEnd={() => ref.current?.injectJavaScript(buildZoomScript(zoom.current))}
      onNavigationStateChange={(n) => {
        if (!/^https?:/i.test(n.url)) return;
        browser.pageChanged(tab.id, { current: n.url, title: n.title, canBack: n.canGoBack, canForward: n.canGoForward, loading: n.loading });
      }}
      onError={() => browser.pageChanged(tab.id, { loading: false })}
      onMessage={(e) => {
        try {
          const data = JSON.parse(e.nativeEvent.data) as { kind?: string; id?: string; ok?: boolean; message?: string };
          if (data.kind === "automation" && data.id) browser.automationReported(data.id, { ok: !!data.ok, message: data.message ?? "" });
        } catch {
          // Pages post their own messages too; only ours are read.
        }
      }}
    />
  );
}
