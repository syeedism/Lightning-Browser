import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { TextInput, type TextInputInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";
import { useToast, useToastClearance } from "@/components/ui/Toast";
import { MAX_PANES } from "@/lib/browser/split";
import { activeTab, browser, effectiveZoom, useBrowser } from "@/lib/browser/store";
import { hostOf } from "@/lib/browser/url";
import { DEFAULT_ZOOM } from "@/lib/browser/zoom";
import { tick } from "@/lib/haptics";
import { useThemeColors } from "@/lib/theme";

import { Icon, IconButton } from "./Icon";
import { ProxyBar } from "./ProxyBar";
import { ZoomBar } from "./ZoomBar";

/** Address and controls for the page in use, within thumb reach. */
export function BottomBar() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const tab = useBrowser(activeTab);
  const tabCount = useBrowser((s) => s.tabs.length);
  const paneCount = useBrowser((s) => s.panes.length);
  const sidebar = useBrowser((s) => s.sidebar);
  const address = tab.current || tab.url;
  const saved = useBrowser((s) => !!address && s.bookmarks.some((b) => b.url === address));
  const input = useRef<TextInputInstance>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [panel, setPanel] = useState<"zoom" | "vpn" | null>(null);
  const zooming = panel === "zoom";
  const setZooming = (next: boolean | ((z: boolean) => boolean)) =>
    setPanel((p) => ((typeof next === "function" ? next(p === "zoom") : next) ? "zoom" : null));
  const proxyStatus = useBrowser((s) => s.proxyStatus);
  const zoom = useBrowser((s) => effectiveZoom(s, activeTab(s)));
  const zoomed = tab.zoomMode === "manual" && zoom !== DEFAULT_ZOOM;
  useToastClearance(panel ? 250 : 108);

  const go = () => {
    if (draft?.trim()) browser.open(draft);
    input.current?.blur();
  };

  return (
    <View className="gap-inline bg-chrome px-stack pt-stack" style={{ paddingBottom: insets.bottom + 8 }}>
      {panel === "zoom" ? <ZoomBar tab={tab} onDone={() => setPanel(null)} /> : null}
      {panel === "vpn" ? <ProxyBar tab={tab} onDone={() => setPanel(null)} /> : null}
      <View className="flex-row items-center gap-stack">
        <IconButton label={sidebar === "hidden" ? `Show tabs, ${tabCount} open` : "Hide tabs"} onPress={() => browser.setSidebar(sidebar === "hidden" ? "full" : "hidden")} className="gap-inline px-stack">
          <Icon name="sidebar.left" android="side_navigation" color={sidebar === "hidden" ? c.chromeForeground : c.primary} />
          <Text className="font-label text-[17px] text-chrome-foreground" style={{ fontVariant: ["tabular-nums"] }}>
            {tabCount}
          </Text>
        </IconButton>
        <View className="min-h-[44px] flex-1 flex-row items-center gap-stack rounded-control bg-chrome-raised">
          <IconButton
            label={
              proxyStatus === "on" ? "VPN on, change it" : proxyStatus === "failed" ? "VPN couldn't connect, change it" : proxyStatus === "applying" ? "VPN connecting" : "VPN off, turn it on"
            }
            onPress={() => setPanel((p) => (p === "vpn" ? null : "vpn"))}
            className="min-w-[40px]"
          >
            <Icon
              name={proxyStatus === "direct" ? "shield" : "shield.fill"}
              size={18}
              color={proxyStatus === "on" ? c.primary : proxyStatus === "failed" ? c.destructive : proxyStatus === "applying" ? c.chromeForeground : c.chromeMuted}
            />
          </IconButton>
          <Icon
            name={tab.private ? "eye.slash" : tab.desktop ? "desktopcomputer" : address.startsWith("https://") ? "lock" : "magnifyingglass"}
            android={tab.desktop && !tab.private ? "desktop_windows" : undefined}
            size={16}
            color={c.chromeMuted}
          />
          <TextInput
            ref={input}
            accessibilityLabel="Address"
            value={draft ?? (address ? hostOf(address) : "")}
            onChangeText={setDraft}
            onFocus={() => setDraft(address)}
            onBlur={() => setDraft(null)}
            onSubmitEditing={go}
            placeholder="Search or type an address"
            placeholderTextColor={c.chromeMuted}
            selectTextOnFocus
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="web-search"
            returnKeyType="go"
            className="min-h-[44px] flex-1 py-0 text-[17px] text-chrome-foreground"
          />
          {zoomed && !zooming ? (
            <IconButton label={`Zoom ${zoom} percent, change it`} onPress={() => setZooming(true)} className="px-stack">
              <Text className="font-label text-[15px] text-primary" style={{ fontVariant: ["tabular-nums"] }}>
                {zoom}%
              </Text>
            </IconButton>
          ) : null}
          <IconButton label="Reload page" disabled={!tab.url} onPress={() => browser.reload()}>
            <Icon name="arrow.clockwise" size={18} color={c.chromeForeground} />
          </IconButton>
        </View>
      </View>
      <View className="flex-row items-center justify-between">
        <IconButton label="Back" disabled={!tab.url} onPress={() => browser.back()}>
          <Icon name="chevron.left" color={c.chromeForeground} />
        </IconButton>
        <IconButton label="Forward" disabled={!tab.canForward} onPress={() => browser.forward()}>
          <Icon name="chevron.right" color={c.chromeForeground} />
        </IconButton>
        <IconButton
          label={`Add a page beside this one, ${paneCount} of ${MAX_PANES} on screen`}
          onPress={() => {
            if (browser.split()) tick();
            else toast.show({ message: `${MAX_PANES} pages is the most that fit on screen` });
          }}
          className="gap-inline px-inline"
        >
          <Icon name="rectangle.split.2x1" android="vertical_split" color={paneCount > 1 ? c.primary : c.chromeForeground} />
          <Text className="font-label text-[17px] text-chrome-foreground" style={{ fontVariant: ["tabular-nums"] }}>
            {paneCount}/{MAX_PANES}
          </Text>
        </IconButton>
        <IconButton label={zooming ? "Close zoom" : `Zoom this tab, now ${zoom} percent${tab.zoomMode === "auto" ? ", auto fit" : ""}`} onPress={() => setZooming((z) => !z)}>
          <Icon name="plus.magnifyingglass" android="zoom_in" color={zooming || zoomed ? c.primary : c.chromeForeground} />
        </IconButton>
        <IconButton
          label={saved ? "Remove from saved" : "Save this page"}
          disabled={!address}
          onPress={() => {
            const added = browser.toggleBookmark(address, tab.title);
            tick();
            toast.show({ message: added ? "Page saved" : "Removed from saved" });
          }}
        >
          <Icon name={saved ? "star.fill" : "star"} color={saved ? c.primary : c.chromeForeground} />
        </IconButton>
        <IconButton label="Saved and history" onPress={() => router.push("/library")}>
          <Icon name="book" color={c.chromeForeground} />
        </IconButton>
        <IconButton label="Tools" onPress={() => router.push("/tools")}>
          <Icon name="slider.horizontal.3" color={c.chromeForeground} />
        </IconButton>
      </View>
    </View>
  );
}
