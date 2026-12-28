import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";
import { MAX_PANES } from "@/lib/browser/split";
import { browser, type Tab, useBrowser } from "@/lib/browser/store";
import { hostOf } from "@/lib/browser/url";
import { tick } from "@/lib/haptics";
import { useThemeColors } from "@/lib/theme";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";

import { Icon, IconButton } from "./Icon";
import { tabName } from "./PaneGrid";

export const SIDEBAR_WIDTH = { hidden: 0, rail: 60, full: 272 } as const;

function Badge({ tab, active, onScreen }: { tab: Tab; active: boolean; onScreen: boolean }) {
  const c = useThemeColors();
  return (
    <View className={cn("h-[32px] w-[32px] items-center justify-center rounded-[8px] border-2", active ? "border-primary bg-primary" : onScreen ? "border-primary bg-chrome-raised" : "border-chrome-raised bg-chrome-raised")}>
      {tab.private ? (
        <Icon name="eye.slash" size={16} color={active ? c.primaryForeground : c.chromeForeground} />
      ) : (
        <Text className={cn("font-display text-[17px] uppercase leading-[22px]", active ? "text-primary-foreground" : "text-chrome-foreground")}>{tabName(tab).slice(0, 1)}</Text>
      )}
    </View>
  );
}

/** The open tabs, down the side: full with names and controls, or a slim rail of marks. */
export function Sidebar({ mode }: { mode: "rail" | "full" }) {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const tabs = useBrowser((s) => s.tabs);
  const panes = useBrowser((s) => s.panes);
  const activeId = useBrowser((s) => s.activeId);
  const full = mode === "full";

  const toggleOnScreen = (tab: Tab, onScreen: boolean) => {
    if (onScreen) {
      if (panes.length > 1) browser.unsplit(tab.id);
      else toast.show({ message: "The only page on screen stays" });
      return;
    }
    if (browser.split(tab.id)) tick();
    else toast.show({ message: `${MAX_PANES} pages is the most that fit on screen` });
  };

  return (
    <View
      className="flex-1 bg-chrome"
      style={{ width: SIDEBAR_WIDTH[mode], paddingTop: insets.top, paddingBottom: insets.bottom + 8, paddingLeft: insets.left }}
    >
      {full ? (
        <View className="flex-row items-baseline justify-between px-inset pb-stack pt-stack">
          <Text className="font-display text-[22px] leading-[28px] tracking-wide text-chrome-foreground">TABS</Text>
          <Text className="text-[13px] text-chrome-muted">
            {panes.length} of {MAX_PANES} on screen
          </Text>
        </View>
      ) : null}
      <FlatList
        data={tabs}
        keyExtractor={(t) => t.id}
        className="flex-1"
        renderItem={({ item: tab }) => {
          const active = tab.id === activeId;
          const onScreen = panes.includes(tab.id);
          const name = tabName(tab);
          if (!full) {
            return (
              <IconButton label={`${name}${active ? ", in use" : ""}`} onPress={() => browser.select(tab.id)} className="min-h-[52px] self-center">
                <Badge tab={tab} active={active} onScreen={onScreen} />
              </IconButton>
            );
          }
          return (
            <View className={cn("flex-row items-center pl-item", active && "bg-chrome-raised")}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${name}${active ? ", in use" : ""}`}
                accessibilityState={{ selected: active }}
                onPress={() => browser.select(tab.id)}
                className="min-h-[56px] flex-1 flex-row items-center gap-item active:opacity-70"
              >
                <Badge tab={tab} active={active} onScreen={onScreen} />
                <View className="flex-1">
                  <Text numberOfLines={1} className="text-[15px] font-semibold text-chrome-foreground">
                    {name}
                  </Text>
                  <Text numberOfLines={1} className="text-[13px] text-chrome-muted">
                    {tab.url ? hostOf(tab.current || tab.url) : "Start page"}
                    {tab.zoomMode === "manual" && tab.zoom !== 100 ? ` · ${tab.zoom}%` : ""}
                  </Text>
                </View>
              </Pressable>
              <IconButton label={onScreen ? `Take ${name} off screen` : `Show ${name} on screen too`} onPress={() => toggleOnScreen(tab, onScreen)}>
                <Icon name="rectangle.split.2x1" android="vertical_split" size={20} color={onScreen ? c.primary : c.chromeMuted} />
              </IconButton>
              <IconButton label={`Close ${name}`} onPress={() => browser.closeTab(tab.id)}>
                <Icon name="xmark" size={16} color={c.chromeMuted} />
              </IconButton>
            </View>
          );
        }}
      />
      <View className={cn("gap-inline pt-stack", full ? "px-stack" : "items-center")}>
        <IconButton label="New tab" onPress={() => browser.newTab()} className={full ? "justify-start gap-item px-stack" : undefined}>
          <Icon name="plus" color={c.chromeForeground} />
          {full ? <Text className="text-[15px] font-semibold text-chrome-foreground">New tab</Text> : null}
        </IconButton>
        <IconButton label="New private tab" onPress={() => browser.newTab(true)} className={full ? "justify-start gap-item px-stack" : undefined}>
          <Icon name="eye.slash" color={c.chromeForeground} />
          {full ? <Text className="text-[15px] font-semibold text-chrome-foreground">Private tab</Text> : null}
        </IconButton>
        <IconButton
          label={full ? "Collapse sidebar" : "Expand sidebar"}
          onPress={() => browser.setSidebar(full ? "rail" : "full")}
          className={full ? "justify-start gap-item px-stack" : undefined}
        >
          <Icon name={full ? "chevron.left" : "chevron.right"} color={c.chromeMuted} />
          {full ? <Text className="text-[15px] text-chrome-muted">Collapse</Text> : null}
        </IconButton>
      </View>
    </View>
  );
}
