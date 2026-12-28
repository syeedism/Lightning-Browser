import { Pressable, useWindowDimensions, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { paneRows } from "@/lib/browser/split";
import { browser, effectiveZoom, type Tab, useBrowser } from "@/lib/browser/store";
import { hostOf } from "@/lib/browser/url";
import { fitZoom } from "@/lib/browser/zoom";
import { tick } from "@/lib/haptics";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

import { Icon } from "./Icon";
import { PageView } from "./PageView";
import { StartPage } from "./StartPage";

export const tabName = (tab: Tab) => tab.title || (tab.url ? hostOf(tab.current || tab.url) : tab.private ? "Private tab" : "New tab");

function Pane({ tab, active, shared }: { tab: Tab; active: boolean; shared: boolean }) {
  const c = useThemeColors();
  const name = tabName(tab);
  const { width: screen } = useWindowDimensions();
  const zoom = useBrowser((s) => effectiveZoom(s, tab));
  return (
    <View
      className={cn("flex-1 overflow-hidden bg-background", shared && "rounded-control border-2", shared && (active ? "border-primary" : "border-chrome-raised"))}
      // Auto zoom follows the pane: a 2, 3 or 4 way split, the sidebar opening, or the phone turning re-fits it.
      onLayout={(e) => browser.setFit(tab.id, fitZoom(e.nativeEvent.layout.width, screen, tab.desktop))}
      onTouchStart={() => {
        if (!active) browser.select(tab.id);
      }}
    >
      {shared ? (
        // The plate: yellow marks the pane the bar below is steering.
        <View className={cn("flex-row items-center", active ? "bg-primary" : "bg-chrome-raised")}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={active ? `${name}, in use` : `Use ${name}`}
            accessibilityState={{ selected: active }}
            onPress={() => {
              tick();
              browser.select(tab.id);
            }}
            hitSlop={{ top: 4, bottom: 4 }}
            className="min-h-[36px] flex-1 justify-center pl-item"
          >
            <Text numberOfLines={1} className={cn("font-label text-[15px] uppercase tracking-wide", active ? "text-primary-foreground" : "text-chrome-foreground")}>
              {name}
            </Text>
          </Pressable>
          {zoom !== 100 || tab.zoomMode === "manual" ? (
            <Text className={cn("font-label text-[14px]", active ? "text-primary-foreground" : "text-chrome-muted")} style={{ fontVariant: ["tabular-nums"] }}>
              {tab.zoomMode === "auto" ? "FIT " : ""}
              {zoom}%
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Take ${name} off screen`}
            onPress={() => browser.unsplit(tab.id)}
            hitSlop={{ top: 4, bottom: 4 }}
            className="min-h-[36px] min-w-[44px] items-center justify-center active:opacity-60"
          >
            <Icon name="xmark" size={16} color={active ? c.primaryForeground : c.chromeForeground} />
          </Pressable>
        </View>
      ) : null}
      {tab.loading ? <View className="h-[2px] bg-primary" /> : null}
      {tab.url ? <PageView tab={tab} zoom={zoom} /> : <StartPage tab={tab} compact={shared} />}
    </View>
  );
}

/** The pages on screen: one, or up to four sharing it. */
export function PaneGrid() {
  const tabs = useBrowser((s) => s.tabs);
  const panes = useBrowser((s) => s.panes);
  const activeId = useBrowser((s) => s.activeId);
  const { width, height } = useWindowDimensions();
  const shown = panes.map((id) => tabs.find((t) => t.id === id)).filter((t): t is Tab => !!t);
  const shared = shown.length > 1;
  let next = 0;
  const rows = paneRows(shown.length, width > height).map((n) => shown.slice(next, (next += n)));

  return (
    <View className={cn("flex-1 bg-chrome", shared && "gap-inline px-inline")}>
      {rows.map((row) => (
        <View key={row.map((t) => t.id).join("-")} className={cn("flex-1 flex-row", shared && "gap-inline")}>
          {row.map((tab) => (
            <Pane key={tab.id} tab={tab} active={tab.id === activeId} shared={shared} />
          ))}
        </View>
      ))}
    </View>
  );
}
