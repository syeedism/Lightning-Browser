import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, SectionList, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon, IconButton } from "@/components/browser/Icon";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { browser, type Place, useBrowser, type Visit } from "@/lib/browser/store";
import { hostOf } from "@/lib/browser/url";
import { tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { keyboardScrollProps } from "@/lib/motion";
import { space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

type View_ = "saved" | "history";

const DAY = 86_400_000;

function dayLabel(at: number, now: number): string {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const today = start.getTime();
  if (at >= today) return "Today";
  if (at >= today - DAY) return "Yesterday";
  return new Date(at).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
}

function timeLabel(at: number): string {
  return new Date(at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function Row({ title, url, note, onOpen, onNewTab, onRemove, removeLabel }: {
  title: string;
  url: string;
  note?: string;
  onOpen: () => void;
  onNewTab: () => void;
  onRemove: () => void;
  removeLabel: string;
}) {
  const c = useThemeColors();
  return (
    <View className="flex-row items-center border-b-hairline border-border bg-card pl-inset">
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${title}`} onPress={onOpen} className="min-h-[60px] flex-1 justify-center py-stack active:opacity-70">
        <Text numberOfLines={1} className="text-[17px]">
          {title}
        </Text>
        <Text numberOfLines={1} className="text-[13px] text-muted-foreground">
          {note ? `${note} · ` : ""}
          {hostOf(url)}
        </Text>
      </Pressable>
      <IconButton label={`Open ${title} in a new tab`} onPress={onNewTab} className="active:bg-muted">
        <Icon name="plus.square.on.square" android="add_to_photos" size={20} color={c.mutedForeground} />
      </IconButton>
      <IconButton label={removeLabel} onPress={onRemove} className="mr-stack active:bg-muted">
        <Icon name="trash" size={20} color={c.mutedForeground} />
      </IconButton>
    </View>
  );
}

/** Saved places and the pages visited, searchable, each one tap from opening. */
export default function LibraryScreen() {
  const router = useRouter();
  const toast = useToast();
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const bookmarks = useBrowser((s) => s.bookmarks);
  const history = useBrowser((s) => s.history);
  const [show, setShow] = useState<View_>("saved");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const matches = (p: Place) => !q || p.title.toLowerCase().includes(q) || p.url.toLowerCase().includes(q);

  const open = (url: string) => {
    browser.open(url);
    router.back();
  };
  const openNew = (url: string) => {
    browser.openInNewTab(url);
    router.back();
  };

  const sections = useMemo(() => {
    if (show === "saved") {
      const items = bookmarks.filter(matches);
      return items.length ? [{ title: "", data: items as (Place | Visit)[] }] : [];
    }
    const now = Date.now();
    const groups: { title: string; data: (Place | Visit)[] }[] = [];
    for (const v of history.filter(matches)) {
      const label = dayLabel(v.at, now);
      const last = groups[groups.length - 1];
      if (last?.title === label) last.data.push(v);
      else groups.push({ title: label, data: [v] });
    }
    return groups;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, bookmarks, history, q]);

  const empty =
    show === "saved"
      ? q
        ? "No saved page matches that."
        : "Nothing saved yet. Tap the star under a page to keep it here."
      : q
        ? "No visited page matches that."
        : "No history yet. Pages you open show up here; private tabs leave nothing.";

  return (
    <View className="flex-1 bg-background">
      <View className="gap-stack bg-chrome px-inset pb-item">
        <View className="flex-row gap-stack">
          {(["saved", "history"] as const).map((v) => {
            const on = show === v;
            const count = v === "saved" ? bookmarks.length : history.length;
            return (
              <Pressable
                key={v}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  tick();
                  setShow(v);
                }}
                className={cn("min-h-[40px] flex-1 flex-row items-center justify-center gap-stack rounded-control", on ? "bg-primary" : "bg-chrome-raised")}
              >
                <Text className={cn("font-label text-[17px] uppercase tracking-wide", on ? "text-primary-foreground" : "text-chrome-foreground")}>
                  {v === "saved" ? "Saved" : "History"}
                </Text>
                <Text className={cn("font-label text-[15px]", on ? "text-primary-foreground" : "text-chrome-muted")} style={{ fontVariant: ["tabular-nums"] }}>
                  {count}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View className="min-h-[40px] flex-row items-center gap-stack rounded-control bg-chrome-raised px-item">
          <Icon name="magnifyingglass" size={16} color={c.chromeMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            accessibilityLabel={show === "saved" ? "Search saved pages" : "Search history"}
            placeholder={show === "saved" ? "Search saved pages" : "Search history"}
            placeholderTextColor={c.chromeMuted}
            autoCapitalize="none"
            autoCorrect={false}
            className="min-h-[40px] flex-1 py-0 text-[16px] text-chrome-foreground"
          />
          {query ? (
            <IconButton label="Clear search" onPress={() => setQuery("")} className="min-h-[36px] min-w-[36px]">
              <Icon name="xmark" size={14} color={c.chromeMuted} />
            </IconButton>
          ) : null}
        </View>
      </View>

      <SectionList
        {...keyboardScrollProps}
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ ...readable, paddingBottom: insets.bottom + space.group }}
        renderSectionHeader={({ section }) =>
          section.title ? (
            <Text className="px-inset pb-stack pt-group font-label text-[15px] uppercase tracking-widest text-muted-foreground">{section.title}</Text>
          ) : (
            <View className="h-item" />
          )
        }
        renderItem={({ item }) => {
          const visit = "at" in item ? (item as Visit) : undefined;
          return (
            <Row
              title={item.title || hostOf(item.url)}
              url={item.url}
              note={visit ? timeLabel(visit.at) : undefined}
              onOpen={() => open(item.url)}
              onNewTab={() => openNew(item.url)}
              removeLabel={visit ? `Remove ${item.title} from history` : `Remove ${item.title} from saved`}
              onRemove={() => {
                const undo = visit ? browser.removeVisit(item.id) : browser.removeBookmark(item.id);
                toast.show({ message: visit ? "Removed from history" : "Removed from saved", action: { label: "Undo", onPress: undo } });
              }}
            />
          );
        }}
        ListEmptyComponent={
          <View className="items-center px-margin pt-pause">
            <Icon name={show === "saved" ? "star" : "clock"} size={36} color={c.mutedForeground} />
            <Text className="mt-item text-center text-[15px] text-muted-foreground">{empty}</Text>
          </View>
        }
        ListFooterComponent={
          show === "history" && history.length && !q ? (
            <View className="items-center pt-group">
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  const undo = browser.clearHistory();
                  toast.show({ message: "History cleared", action: { label: "Undo", onPress: undo } });
                }}
                className="min-h-[44px] justify-center rounded-control bg-secondary px-inset active:opacity-70"
              >
                <Text className="text-[15px] font-semibold text-destructive">Clear all history</Text>
              </Pressable>
            </View>
          ) : undefined
        }
      />
    </View>
  );
}
