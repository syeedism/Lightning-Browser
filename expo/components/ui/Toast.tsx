import type { SFSymbol } from "expo-symbols";
import { useEffect, useSyncExternalStore } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tick } from "@/lib/haptics";
import { radius, space, useThemeColors } from "@/lib/theme";
import { useClaimedToastClearance } from "@/lib/toast-clearance";

export { useToastClearance } from "@/lib/toast-clearance";

export type ToastAction = { label: string; onPress: () => void };

export type ToastOptions = {
  /** One short line, past tense: "Page saved". */
  message: string;
  /** SF Symbol before the message (not drawn in this simple toast). */
  symbol?: SFSymbol;
  /** A way back, such as Undo. */
  action?: ToastAction;
  /** Milliseconds on screen: 4000 by default, 6000 with an action. */
  duration?: number;
};

type Item = ToastOptions & { id: number; duration: number };
type Snapshot = { item: Item | null };

let snapshot: Snapshot = { item: null };
const queue: Item[] = [];
const listeners = new Set<() => void>();
let nextId = 1;

function publish(next: Snapshot) {
  snapshot = next;
  for (const notify of listeners) notify();
}
function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}
const read = () => snapshot;

function show(options: ToastOptions): number {
  const item: Item = { ...options, id: nextId++, duration: options.duration ?? (options.action ? 6000 : 4000) };
  if (snapshot.item) queue.push(item);
  else publish({ item });
  return item.id;
}

/** Dismisses the toast on screen, or the one with `id` wherever it is in the queue. */
function dismiss(id?: number) {
  if (snapshot.item && (id === undefined || snapshot.item.id === id)) {
    publish({ item: queue.shift() ?? null });
    return;
  }
  const at = queue.findIndex((q) => q.id === id);
  if (at >= 0) queue.splice(at, 1);
}

const toast = { show, dismiss };

/** `show()` a confirmation, with an optional Undo; one shows at a time and later ones wait their turn. */
export function useToast() {
  return toast;
}

/** Mounted once, last in the root layout. On iOS and the web preview this is a plain capsule. */
export function ToastHost({ bottomOffset = space.stack }: { bottomOffset?: number }) {
  const { item } = useSyncExternalStore(subscribe, read, read);
  const lifted = useClaimedToastClearance() + bottomOffset;
  const insets = useSafeAreaInsets();
  const c = useThemeColors();

  useEffect(() => {
    if (!item) return;
    AccessibilityInfo.announceForAccessibility(item.message);
    const timer = setTimeout(() => dismiss(item.id), queue.length ? 1200 : item.duration);
    return () => clearTimeout(timer);
  }, [item]);

  if (!item) return null;
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <View pointerEvents="box-none" style={styles.stage}>
        <Animated.View
          key={item.id}
          entering={FadeInDown}
          exiting={FadeOutDown}
          style={[styles.capsule, { marginBottom: insets.bottom + lifted, backgroundColor: c.foreground }]}
        >
          <Text style={[styles.message, { color: c.background }]} numberOfLines={2}>
            {item.message}
          </Text>
          {item.action ? (
            <Pressable
              onPress={() => {
                tick();
                item.action?.onPress();
                dismiss(item.id);
              }}
              hitSlop={8}
              style={styles.action}
            >
              <Text style={[styles.actionLabel, { color: c.primary }]}>{item.action.label}</Text>
            </Pressable>
          ) : null}
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, justifyContent: "flex-end", paddingHorizontal: space.margin },
  capsule: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    minHeight: 52,
    borderRadius: radius.hero,
    flexDirection: "row",
    alignItems: "center",
    gap: space.item,
    paddingLeft: space.inset,
    paddingRight: space.inline,
  },
  message: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: "500", paddingVertical: space.stack },
  action: { minHeight: 44, justifyContent: "center", paddingHorizontal: space.item },
  actionLabel: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
});
