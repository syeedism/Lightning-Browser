import { useRouter } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { browser, proxyOf, type Tab, useBrowser } from "@/lib/browser/store";
import { tick } from "@/lib/haptics";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

import { Icon, IconButton } from "./Icon";

function Chip({ label, on, onPress, hint }: { label: string; on?: boolean; onPress: () => void; hint?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      accessibilityHint={hint}
      onPress={onPress}
      className={cn("min-h-[36px] justify-center rounded-control px-item active:opacity-70", on ? "bg-primary" : "bg-chrome")}
    >
      <Text numberOfLines={1} className={cn("font-label text-[16px]", on ? "text-primary-foreground" : "text-chrome-foreground")}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * The shield panel: which server the main window's tabs go through, and opening this tab in a window of its own with
 * another. Tabs that share the screen share one connection, because Android's web view takes one proxy per process.
 */
export function ProxyBar({ tab, onDone }: { tab: Tab; onDone: () => void }) {
  const c = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const proxies = useBrowser((s) => s.proxies);
  const proxyId = useBrowser((s) => s.proxyId);
  const status = useBrowser((s) => s.proxyStatus);
  const current = useBrowser(proxyOf);
  const supported = browser.proxySupported();

  const statusLine =
    status === "on"
      ? `All tabs here go through ${current?.name}.`
      : status === "applying"
        ? `Connecting through ${current?.name}…`
        : status === "failed"
          ? `Couldn't use ${current?.name}. Pages stay closed until you pick another or turn it off.`
          : "All tabs here use your own connection.";

  const own = (serverId: string | null) => {
    if (!tab.url) {
      toast.show({ message: "Open a page first, then give it its own window." });
      return;
    }
    tick();
    if (!browser.openInWindow(tab.id, serverId)) toast.show({ message: "Own windows open in the phone app." });
  };

  return (
    <View className="gap-stack rounded-control bg-chrome-raised p-stack">
      <View className="flex-row items-center gap-stack">
        <Text className="flex-1 font-label text-[16px] uppercase tracking-wide text-chrome-foreground">VPN for this window</Text>
        <IconButton label="Close VPN panel" onPress={onDone} className="min-h-[36px]">
          <Icon name="xmark" size={18} color={c.chromeMuted} />
        </IconButton>
      </View>
      {!supported ? (
        <Text className="text-[13px] text-chrome-muted">Proxies work in the phone app. This preview opens pages directly.</Text>
      ) : !proxies.length ? (
        <View className="flex-row items-center gap-stack">
          <Text className="flex-1 text-[13px] text-chrome-muted">No servers yet. Add your own proxy server details in Tools.</Text>
          <Chip
            label="Add a server"
            onPress={() => {
              onDone();
              router.push("/tools");
            }}
          />
        </View>
      ) : (
        <>
          <Text className={cn("text-[13px]", status === "failed" ? "text-destructive" : "text-chrome-muted")}>{statusLine}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <Chip label="Off" on={proxyId === null} onPress={() => browser.useProxy(null)} />
            {proxies.map((p) => (
              <Chip key={p.id} label={p.name} on={proxyId === p.id} onPress={() => browser.useProxy(p.id)} />
            ))}
          </ScrollView>
          <Text className="pt-inline font-label text-[14px] uppercase tracking-wide text-chrome-muted">Open this tab in its own window, through</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {proxies.map((p) => (
              <Chip key={p.id} label={p.name} onPress={() => own(p.id)} hint="Opens the page in a separate window with this server" />
            ))}
            <Chip label="No VPN" onPress={() => own(null)} hint="Opens the page in a separate window on your own connection" />
          </ScrollView>
          <Text className="text-[12px] text-chrome-muted">
            Pages sharing this screen share one connection. A tab in its own window gets its own; in split screen it sits beside this one.
          </Text>
        </>
      )}
    </View>
  );
}
