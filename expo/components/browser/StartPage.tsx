import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { browser, type Place, type Tab, useBrowser } from "@/lib/browser/store";
import { hostOf } from "@/lib/browser/url";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";

function Tile({ place, onOpen }: { place: Place; onOpen: () => void }) {
  // Site icons come from a direct request, outside the proxy, so they stay off while one is in use.
  const proxied = useBrowser((s) => s.proxyId !== null);
  const [failed, setFailed] = useState(false);
  const host = hostOf(place.url);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${place.title}`} onPress={onOpen} className="w-[72px] items-center gap-inline active:opacity-70">
      <View className="h-[52px] w-[52px] items-center justify-center rounded-control bg-card">
        {failed || proxied ? (
          <Text className="font-display text-[22px] uppercase">{place.title.slice(0, 1)}</Text>
        ) : (
          <Image source={{ uri: `https://icons.duckduckgo.com/ip3/${host}.ico` }} style={{ width: 28, height: 28, borderRadius: 6 }} contentFit="contain" onError={() => setFailed(true)} />
        )}
      </View>
      <Text numberOfLines={1} className="text-center text-[13px] text-muted-foreground">
        {place.title}
      </Text>
    </Pressable>
  );
}

/** What a fresh tab shows: saved places and the last pages, one tap away. */
export function StartPage({ tab, compact }: { tab: Tab; compact: boolean }) {
  const bookmarks = useBrowser((s) => s.bookmarks);
  const history = useBrowser((s) => s.history);
  const sample = useBrowser((s) => s.sample);
  const open = (url: string) => {
    browser.select(tab.id);
    browser.open(url);
  };

  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={{ ...readable, padding: compact ? space.item : space.margin, paddingBottom: space.group }}>
      <Text className={compact ? "font-display text-[22px] leading-[28px] tracking-wide" : "font-display text-[34px] leading-[42px] tracking-wide"}>
        {tab.private ? "PRIVATE TAB" : "LIGHTNING"}
      </Text>
      <Text className="text-[15px] text-muted-foreground">
        {tab.private ? "Pages opened here stay out of your history." : "Type an address below, or pick a place."}
      </Text>

      <Text className="mb-item mt-group font-label text-[15px] uppercase tracking-widest text-muted-foreground">Saved</Text>
      {bookmarks.length ? (
        <View className="flex-row flex-wrap gap-item">
          {bookmarks.map((b) => (
            <Tile key={b.id} place={b} onOpen={() => open(b.url)} />
          ))}
        </View>
      ) : (
        <Text className="text-[15px] text-muted-foreground">Pages you star show up here.</Text>
      )}

      {!tab.private && history.length ? (
        <>
          <Text className="mb-inline mt-group font-label text-[15px] uppercase tracking-widest text-muted-foreground">Recent</Text>
          {history.slice(0, compact ? 3 : 5).map((h, i) => (
            <Pressable
              key={h.id}
              accessibilityRole="button"
              accessibilityLabel={`Open ${h.title}`}
              onPress={() => open(h.url)}
              className={i ? "min-h-[52px] justify-center border-t-hairline border-border active:opacity-70" : "min-h-[52px] justify-center active:opacity-70"}
            >
              <Text numberOfLines={1} className="text-[17px]">
                {h.title}
              </Text>
              <Text numberOfLines={1} className="text-[13px] text-muted-foreground">
                {hostOf(h.url)}
              </Text>
            </Pressable>
          ))}
        </>
      ) : null}

      {sample ? (
        <View className="mt-group flex-row items-center gap-item">
          <Text className="flex-1 text-[13px] text-muted-foreground">These places are examples.</Text>
          <Pressable accessibilityRole="button" onPress={() => browser.clearExamples()} className="min-h-[44px] justify-center rounded-control bg-secondary px-inset active:opacity-70">
            <Text className="text-[15px] font-semibold">Clear examples</Text>
          </Pressable>
        </View>
      ) : null}
    </ScrollView>
  );
}
