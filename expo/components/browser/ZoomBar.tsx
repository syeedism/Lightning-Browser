import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { browser, effectiveZoom, type Tab, useBrowser, type ZoomMode } from "@/lib/browser/store";
import { DEFAULT_ZOOM, MAX_ZOOM, MIN_ZOOM, zoomIn, zoomOut } from "@/lib/browser/zoom";
import { tick } from "@/lib/haptics";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

import { Icon, IconButton } from "./Icon";

const PRESETS = [75, 100, 125, 150] as const;

/** Auto or manual zoom for the tab in use. Auto fits the page to its pane; manual steps it by hand. Other tabs keep their own. */
export function ZoomBar({ tab, onDone }: { tab: Tab; onDone: () => void }) {
  const c = useThemeColors();
  const zoom = useBrowser((s) => effectiveZoom(s, tab));
  const auto = tab.zoomMode === "auto";
  const set = (z: number) => {
    tick();
    browser.setZoom(tab.id, z);
  };
  const mode = (m: ZoomMode) => {
    tick();
    browser.setZoomMode(tab.id, m);
  };

  return (
    <View className="gap-stack rounded-control bg-chrome-raised p-stack">
      <View className="flex-row gap-stack">
        {(["auto", "manual"] as const).map((m) => {
          const on = tab.zoomMode === m;
          return (
            <Pressable
              key={m}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={m === "auto" ? "Auto zoom, fits the page to its space" : "Manual zoom"}
              onPress={() => mode(m)}
              className={cn("min-h-[36px] flex-1 items-center justify-center rounded-control active:opacity-70", on ? "bg-primary" : "bg-chrome")}
            >
              <Text className={cn("font-label text-[16px] uppercase tracking-wide", on ? "text-primary-foreground" : "text-chrome-foreground")}>
                {m === "auto" ? "Auto fit" : "Manual"}
              </Text>
            </Pressable>
          );
        })}
        <IconButton label="Close zoom" onPress={onDone} className="min-h-[36px]">
          <Icon name="xmark" size={18} color={c.chromeMuted} />
        </IconButton>
      </View>
      <View className="flex-row items-center gap-stack">
        <IconButton label="Zoom out" disabled={zoom <= MIN_ZOOM} onPress={() => set(zoomOut(zoom))} className="bg-chrome">
          <Icon name="minus.magnifyingglass" android="zoom_out" color={c.chromeForeground} />
        </IconButton>
        <View className="flex-1 items-center" accessible accessibilityLabel={`This tab is at ${zoom} percent${auto ? ", fitted to its space" : ""}`}>
          <Text className="font-display text-[28px] leading-[32px] text-chrome-foreground" style={{ fontVariant: ["tabular-nums"] }}>
            {zoom}%
          </Text>
          <Text className="text-[12px] text-chrome-muted">{auto ? "Fits this tab's space, follows the split" : "Fixed for this tab"}</Text>
        </View>
        <IconButton label="Zoom in" disabled={zoom >= MAX_ZOOM} onPress={() => set(zoomIn(zoom))} className="bg-chrome">
          <Icon name="plus.magnifyingglass" android="zoom_in" color={c.chromeForeground} />
        </IconButton>
      </View>
      {!auto ? (
        <View className="flex-row gap-stack">
          {PRESETS.map((p) => {
            const on = tab.zoom === p;
            return (
              <Pressable
                key={p}
                accessibilityRole="button"
                accessibilityLabel={`Set to ${p} percent`}
                accessibilityState={{ selected: on }}
                onPress={() => set(p)}
                className={cn("min-h-[36px] flex-1 items-center justify-center rounded-control active:opacity-70", on ? "bg-primary" : "bg-chrome")}
              >
                <Text className={cn("font-label text-[16px]", on ? "text-primary-foreground" : "text-chrome-foreground")}>
                  {p === DEFAULT_ZOOM ? "100%" : `${p}%`}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
