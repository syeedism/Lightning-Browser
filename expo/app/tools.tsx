import { type ReactNode, useState } from "react";
import { Pressable, ScrollView, Switch, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon, IconButton } from "@/components/browser/Icon";
import { tabName } from "@/components/browser/PaneGrid";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { type Automation, describeStep, type StepType } from "@/lib/browser/scripts";
import { checkProxy, PROXY_TYPES, type ProxyServer, type ProxyType } from "@/lib/browser/proxy";
import { activeTab, browser, effectiveZoom, useBrowser, type ZoomMode } from "@/lib/browser/store";
import { engines } from "@/lib/browser/url";
import { DEFAULT_ZOOM, MAX_ZOOM, MIN_ZOOM, zoomIn, zoomOut } from "@/lib/browser/zoom";
import { success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { keyboardScrollProps } from "@/lib/motion";
import { space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <View className="mt-group">
      <Text className="px-inset pb-inline font-label text-[15px] uppercase tracking-widest text-muted-foreground">{title}</Text>
      {note ? <Text className="px-inset pb-stack text-[13px] text-muted-foreground">{note}</Text> : null}
      <View className="overflow-hidden rounded-card bg-card">{children}</View>
    </View>
  );
}

function Line({ children, last, className }: { children: ReactNode; last?: boolean; className?: string }) {
  return <View className={cn("min-h-[56px] flex-row items-center gap-item px-inset py-stack", !last && "border-b-hairline border-border", className)}>{children}</View>;
}

function Field(props: React.ComponentProps<typeof TextInput>) {
  const c = useThemeColors();
  return (
    <TextInput
      placeholderTextColor={c.mutedForeground}
      autoCapitalize="none"
      autoCorrect={false}
      {...props}
      className={cn("min-h-[44px] rounded-control bg-input px-item py-stack text-[16px] text-foreground", props.className)}
    />
  );
}

function SmallButton({ label, onPress, tone = "plain", disabled }: { label: string; onPress: () => void; tone?: "plain" | "primary" | "danger"; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      className={cn(
        "min-h-[44px] items-center justify-center rounded-control px-inset active:opacity-70",
        tone === "primary" ? "bg-primary" : "bg-secondary",
        disabled && "opacity-40",
      )}
    >
      <Text className={cn("text-[15px] font-semibold", tone === "primary" && "text-primary-foreground", tone === "danger" && "text-destructive")}>{label}</Text>
    </Pressable>
  );
}

function ModeSwitch({ value, onChange, label }: { value: ZoomMode; onChange: (m: ZoomMode) => void; label: string }) {
  return (
    <View className="flex-row gap-stack">
      {(["auto", "manual"] as const).map((m) => {
        const on = value === m;
        return (
          <Pressable
            key={m}
            accessibilityRole="radio"
            accessibilityLabel={`${label}: ${m === "auto" ? "auto fit" : "manual"}`}
            accessibilityState={{ checked: on }}
            onPress={() => {
              tick();
              onChange(m);
            }}
            className={cn("min-h-[36px] flex-1 items-center justify-center rounded-control active:opacity-70", on ? "bg-primary" : "bg-secondary")}
          >
            <Text className={cn("font-label text-[16px] uppercase tracking-wide", on && "text-primary-foreground")}>{m === "auto" ? "Auto fit" : "Manual"}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function ZoomStepper({ value, onChange, label }: { value: number; onChange: (z: number) => void; label: string }) {
  const c = useThemeColors();
  const set = (z: number) => {
    tick();
    onChange(z);
  };
  return (
    <View className="flex-row items-center gap-stack">
      <IconButton label={`${label}: zoom out`} disabled={value <= MIN_ZOOM} onPress={() => set(zoomOut(value))} className="bg-secondary active:bg-muted">
        <Icon name="minus" size={18} color={c.foreground} />
      </IconButton>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} is ${value} percent. Reset to 100 percent`}
        onPress={() => set(DEFAULT_ZOOM)}
        className="min-w-[64px] items-center"
      >
        <Text className="font-display text-[22px] leading-[28px]" style={{ fontVariant: ["tabular-nums"] }}>
          {value}%
        </Text>
        {value !== DEFAULT_ZOOM ? <Text className="text-[11px] text-muted-foreground">tap to reset</Text> : null}
      </Pressable>
      <IconButton label={`${label}: zoom in`} disabled={value >= MAX_ZOOM} onPress={() => set(zoomIn(value))} className="bg-secondary active:bg-muted">
        <Icon name="plus" size={18} color={c.foreground} />
      </IconButton>
    </View>
  );
}

function ServerForm({ server, onDone }: { server?: ProxyServer; onDone: () => void }) {
  const [name, setName] = useState(server?.name ?? "");
  const [type, setType] = useState<ProxyType>(server?.type ?? "http");
  const [host, setHost] = useState(server?.host ?? "");
  const [port, setPort] = useState(server ? String(server.port) : "");
  const [username, setUsername] = useState(server?.username ?? "");
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<string>();
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const why = checkProxy({ host, port });
    if (why) {
      setProblem(why);
      return;
    }
    setSaving(true);
    const details = {
      name: name.trim() || host.trim(),
      type,
      host: host.trim(),
      port: Number(port),
      username: type === "http" ? username.trim() : "",
    };
    const pass = type === "http" ? password : "";
    if (server) await browser.updateProxy(server.id, details, pass || type !== "http" ? pass : undefined);
    else await browser.addProxy(details, pass);
    success();
    onDone();
  };

  return (
    <View className="gap-item p-inset">
      <Field value={name} onChangeText={setName} placeholder="Name, e.g. Home server" accessibilityLabel="Server name" autoCapitalize="sentences" />
      <View className="flex-row gap-stack">
        {PROXY_TYPES.map((t) => (
          <Pressable
            key={t.type}
            accessibilityRole="radio"
            accessibilityState={{ checked: type === t.type }}
            onPress={() => setType(t.type)}
            className={cn("min-h-[44px] flex-1 items-center justify-center rounded-control px-stack", type === t.type ? "bg-primary" : "bg-secondary")}
          >
            <Text className={cn("font-label text-[16px]", type === t.type && "text-primary-foreground")}>{t.name}</Text>
            <Text className={cn("text-center text-[11px]", type === t.type ? "text-primary-foreground" : "text-muted-foreground")}>{t.detail}</Text>
          </Pressable>
        ))}
      </View>
      <View className="flex-row gap-stack">
        <View className="flex-[3]">
          <Field value={host} onChangeText={setHost} placeholder="Address, e.g. 203.0.113.5" accessibilityLabel="Server address" keyboardType="url" />
        </View>
        <View className="flex-1">
          <Field value={port} onChangeText={setPort} placeholder="Port" accessibilityLabel="Port" keyboardType="number-pad" />
        </View>
      </View>
      {type === "http" ? (
        <>
          <Field value={username} onChangeText={setUsername} placeholder="User name, if it has one" accessibilityLabel="User name" />
          <Field
            value={password}
            onChangeText={setPassword}
            placeholder={server?.username ? "Password (leave empty to keep it)" : "Password, if it has one"}
            accessibilityLabel="Password"
            secureTextEntry
          />
        </>
      ) : null}
      {problem ? <Text className="text-[13px] text-destructive">{problem}</Text> : null}
      <View className="flex-row gap-stack">
        <View className="flex-1">
          <SmallButton label={server ? "Save server" : "Add server"} tone="primary" disabled={saving} onPress={save} />
        </View>
        <SmallButton label="Cancel" onPress={onDone} />
      </View>
    </View>
  );
}

const STEP_TYPES: { type: StepType; label: string; target?: string; value?: string }[] = [
  { type: "click", label: "Tap", target: "What to tap, e.g. button.submit" },
  { type: "type", label: "Type", target: "Which field, e.g. input[name=q]", value: "Text to type" },
  { type: "wait", label: "Wait", value: "Milliseconds, e.g. 1000" },
  { type: "scroll", label: "Scroll", value: "Pixels, e.g. 600 (minus goes up)" },
];

function AutomationCard({ a, last }: { a: Automation; last: boolean }) {
  const c = useThemeColors();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<StepType>("click");
  const [target, setTarget] = useState("");
  const [value, setValue] = useState("");
  const kind = STEP_TYPES.find((s) => s.type === type)!;
  const ready = (!kind.target || target.trim()) && (!kind.value || value.trim());

  return (
    <View className={cn(!last && "border-b-hairline border-border")}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((o) => !o)} className="min-h-[60px] flex-row items-center gap-item px-inset py-stack active:opacity-70">
        <View className="flex-1">
          <Text numberOfLines={1} className="text-[17px] font-semibold">
            {a.title}
          </Text>
          <Text numberOfLines={1} className={cn("text-[13px]", a.result ? (a.result.ok ? "text-muted-foreground" : "text-destructive") : "text-muted-foreground")}>
            {a.result ? a.result.message : `${a.steps.length} step${a.steps.length === 1 ? "" : "s"}${a.repeat > 1 ? `, ${a.repeat} times` : ""}`}
          </Text>
        </View>
        <IconButton
          label={`Run ${a.title} on the page in use`}
          onPress={() => {
            const why = browser.runAutomation(a.id);
            if (why) toast.show({ message: why });
            else {
              success();
              toast.show({ message: `Running ${a.title}` });
            }
          }}
          className="bg-primary active:opacity-70"
        >
          <Icon name="play.fill" android="play_arrow" size={18} color={c.primaryForeground} />
        </IconButton>
        <Icon name={open ? "chevron.up" : "chevron.down"} size={18} color={c.mutedForeground} />
      </Pressable>

      {open ? (
        <View className="gap-item px-inset pb-inset">
          <Field value={a.title} onChangeText={(title) => browser.setAutomation(a.id, { title })} accessibilityLabel="Automation name" placeholder="Name" />
          <View className="flex-row items-center justify-between">
            <Text className="text-[15px]">Repeat</Text>
            <View className="flex-row items-center gap-stack">
              <IconButton label="Repeat fewer times" disabled={a.repeat <= 1} onPress={() => browser.setAutomation(a.id, { repeat: Math.max(1, a.repeat - 1) })} className="bg-secondary">
                <Icon name="minus" size={16} color={c.foreground} />
              </IconButton>
              <Text className="min-w-[48px] text-center font-display text-[20px]" style={{ fontVariant: ["tabular-nums"] }}>
                {a.repeat}×
              </Text>
              <IconButton label="Repeat more times" disabled={a.repeat >= 50} onPress={() => browser.setAutomation(a.id, { repeat: Math.min(50, a.repeat + 1) })} className="bg-secondary">
                <Icon name="plus" size={16} color={c.foreground} />
              </IconButton>
            </View>
          </View>

          {a.steps.length ? (
            <View className="rounded-control bg-muted">
              {a.steps.map((s, i) => (
                <View key={s.id} className={cn("min-h-[44px] flex-row items-center gap-stack pl-item", i > 0 && "border-t-hairline border-border")}>
                  <Text className="w-[20px] font-label text-[15px] text-muted-foreground">{i + 1}</Text>
                  <Text numberOfLines={2} className="flex-1 text-[15px]">
                    {describeStep(s)}
                  </Text>
                  <IconButton label={`Remove step ${i + 1}`} onPress={() => browser.removeStep(a.id, s.id)}>
                    <Icon name="xmark" size={14} color={c.mutedForeground} />
                  </IconButton>
                </View>
              ))}
            </View>
          ) : (
            <Text className="text-[13px] text-muted-foreground">No steps yet. Add the first one below.</Text>
          )}

          <Text className="font-label text-[14px] uppercase tracking-widest text-muted-foreground">Add a step</Text>
          <View className="flex-row gap-stack">
            {STEP_TYPES.map((s) => (
              <Pressable
                key={s.type}
                accessibilityRole="button"
                accessibilityState={{ selected: s.type === type }}
                onPress={() => setType(s.type)}
                className={cn("min-h-[36px] flex-1 items-center justify-center rounded-control", s.type === type ? "bg-primary" : "bg-secondary")}
              >
                <Text className={cn("font-label text-[16px]", s.type === type && "text-primary-foreground")}>{s.label}</Text>
              </Pressable>
            ))}
          </View>
          {kind.target ? <Field value={target} onChangeText={setTarget} placeholder={kind.target} accessibilityLabel="Page element" /> : null}
          {kind.value ? (
            <Field
              value={value}
              onChangeText={setValue}
              placeholder={kind.value}
              accessibilityLabel="Step value"
              keyboardType={type === "wait" || type === "scroll" ? "numbers-and-punctuation" : "default"}
            />
          ) : null}
          <View className="flex-row gap-stack">
            <View className="flex-1">
              <SmallButton
                label="Add step"
                tone="primary"
                disabled={!ready}
                onPress={() => {
                  browser.addStep(a.id, { type, target: kind.target ? target.trim() : "", value: kind.value ? value.trim() : "" });
                  setTarget("");
                  setValue("");
                  tick();
                }}
              />
            </View>
            <SmallButton
              label="Delete"
              tone="danger"
              onPress={() => {
                const undo = browser.removeAutomation(a.id);
                toast.show({ message: `Deleted ${a.title}`, action: { label: "Undo", onPress: undo } });
              }}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** Settings for the tab in use and the tools that act on pages: zoom, desktop site, search, scripts, automations. */
export default function ToolsScreen() {
  const c = useThemeColors();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const tab = useBrowser(activeTab);
  const defaultZoom = useBrowser((s) => s.defaultZoom);
  const defaultZoomMode = useBrowser((s) => s.defaultZoomMode);
  const zoom = useBrowser((s) => effectiveZoom(s, activeTab(s)));
  const engine = useBrowser((s) => s.engine);
  const scripts = useBrowser((s) => s.scripts);
  const automations = useBrowser((s) => s.automations);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [scriptsChanged, setScriptsChanged] = useState(false);
  const proxies = useBrowser((s) => s.proxies);
  const proxyId = useBrowser((s) => s.proxyId);
  const proxyStatus = useBrowser((s) => s.proxyStatus);
  const [editing, setEditing] = useState<string | "new" | null>(null);

  return (
    <ScrollView {...keyboardScrollProps} className="flex-1 bg-background" contentContainerStyle={{ ...readable, padding: space.inset, paddingTop: 0, paddingBottom: insets.bottom + space.pause }}>
      <Section title="This tab" note={`${tabName(tab)}${tab.private ? ", a private tab" : ""}. Other tabs keep their own settings.`}>
        <View className="gap-item border-b-hairline border-border px-inset py-item">
          <View className="flex-row items-center gap-item">
            <View className="flex-1">
              <Text className="text-[17px]">Zoom</Text>
              <Text className="text-[13px] text-muted-foreground">
                {tab.zoomMode === "auto" ? "Auto fit sizes the page to this tab's space, and follows it as the split changes." : "Scales text and layout on this tab's pages."}
              </Text>
            </View>
            <ZoomStepper label="This tab's zoom" value={zoom} onChange={(z) => browser.setZoom(tab.id, z)} />
          </View>
          <ModeSwitch label="This tab's zoom" value={tab.zoomMode} onChange={(m) => browser.setZoomMode(tab.id, m)} />
        </View>
        <Line last>
          <Icon name="desktopcomputer" android="desktop_windows" size={22} color={c.mutedForeground} />
          <View className="flex-1">
            <Text className="text-[17px]">Desktop site</Text>
            <Text className="text-[13px] text-muted-foreground">Asks sites for the layout they show on computers. The page reloads.</Text>
          </View>
          <Switch
            accessibilityLabel="Desktop site"
            value={tab.desktop}
            onValueChange={(v) => {
              tick();
              browser.setDesktop(tab.id, v);
            }}
            trackColor={{ true: c.primary, false: c.muted }}
            thumbColor={tab.desktop ? c.primaryForeground : undefined}
          />
        </Line>
      </Section>

      <Section title="New tabs">
        <View className="gap-item px-inset py-item">
          <View className="flex-row items-center gap-item">
            <View className="flex-1">
              <Text className="text-[17px]">Start at zoom</Text>
              <Text className="text-[13px] text-muted-foreground">Tabs you open from now on.</Text>
            </View>
            {defaultZoomMode === "manual" ? <ZoomStepper label="New tab zoom" value={defaultZoom} onChange={browser.setDefaultZoom} /> : null}
          </View>
          <ModeSwitch label="New tab zoom" value={defaultZoomMode} onChange={browser.setDefaultZoomMode} />
        </View>
      </Section>

      <Section
        title="VPN and proxy servers"
        note="Your own proxy servers, from a provider you use or one you run. The shield in the address bar picks one for this window, or opens a tab in its own window through another. Pages sharing the screen share one connection."
      >
        {!browser.proxySupported() ? (
          <Line last>
            <Text className="flex-1 text-[15px] text-muted-foreground">Proxies work in the phone app with an up-to-date Android System WebView.</Text>
          </Line>
        ) : null}
        {proxies.map((p) =>
          editing === p.id ? (
            <ServerForm key={p.id} server={p} onDone={() => setEditing(null)} />
          ) : (
            <Line key={p.id}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${p.name}`} onPress={() => setEditing(p.id)} className="flex-1 active:opacity-70">
                <Text className="text-[17px]">{p.name}</Text>
                <Text className="text-[13px] text-muted-foreground">
                  {p.type === "http" ? "HTTP" : "SOCKS5"} · {p.host}:{p.port}
                  {p.username ? " · with login" : ""}
                  {proxyId === p.id ? (proxyStatus === "on" ? " · in use" : proxyStatus === "failed" ? " · couldn't connect" : " · connecting") : ""}
                </Text>
              </Pressable>
              <IconButton
                label={`Delete ${p.name}`}
                onPress={() => {
                  browser.removeProxy(p.id);
                  toast.show({ message: `Deleted ${p.name}` });
                }}
              >
                <Icon name="trash" size={20} color={c.mutedForeground} />
              </IconButton>
            </Line>
          ),
        )}
        {editing === "new" ? (
          <ServerForm onDone={() => setEditing(null)} />
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setEditing("new")} className="min-h-[52px] flex-row items-center gap-item px-inset active:opacity-70">
            <Icon name="plus" size={20} color={c.foreground} />
            <Text className="text-[17px] font-semibold">Add a server</Text>
          </Pressable>
        )}
      </Section>

      <Section title="Search with">
        {engines.map((e, i) => {
          const on = e.id === engine;
          return (
            <Pressable
              key={e.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => {
                tick();
                browser.setEngine(e.id);
              }}
              className={cn("min-h-[52px] flex-row items-center px-inset active:opacity-70", i < engines.length - 1 && "border-b-hairline border-border")}
            >
              <Text className="flex-1 text-[17px]">{e.name}</Text>
              {on ? <Icon name="checkmark" size={20} color={c.foreground} /> : null}
            </Pressable>
          );
        })}
      </Section>

      <Section title="Page scripts" note="Run on every page as it opens, in every tab. Changes show on the next page load.">
        {scripts.map((s) => (
          <Line key={s.id}>
            <View className="flex-1">
              <Text className="text-[17px]">{s.name}</Text>
              <Text className="text-[13px] text-muted-foreground">{s.detail}</Text>
            </View>
            {!s.builtin ? (
              <IconButton
                label={`Delete ${s.name}`}
                onPress={() => {
                  const undo = browser.removeScript(s.id);
                  setScriptsChanged(true);
                  toast.show({ message: `Deleted ${s.name}`, action: { label: "Undo", onPress: undo } });
                }}
              >
                <Icon name="trash" size={20} color={c.mutedForeground} />
              </IconButton>
            ) : null}
            <Switch
              accessibilityLabel={s.name}
              value={s.enabled}
              onValueChange={(enabled) => {
                tick();
                browser.setScript(s.id, { enabled });
                setScriptsChanged(true);
              }}
              trackColor={{ true: c.primary, false: c.muted }}
              thumbColor={s.enabled ? c.primaryForeground : undefined}
            />
          </Line>
        ))}
        {adding ? (
          <View className="gap-item p-inset">
            <Field value={name} onChangeText={setName} placeholder="Name, e.g. Bigger text" accessibilityLabel="Script name" autoCapitalize="sentences" />
            <Field
              value={code}
              onChangeText={setCode}
              placeholder="JavaScript, e.g. document.body.style.fontSize = '120%'"
              accessibilityLabel="Script code"
              multiline
              textAlignVertical="top"
              className="min-h-[120px] font-mono text-[14px]"
            />
            <View className="flex-row gap-stack">
              <View className="flex-1">
                <SmallButton
                  label="Add script"
                  tone="primary"
                  disabled={!name.trim() || !code.trim()}
                  onPress={() => {
                    browser.addScript(name.trim(), code);
                    setName("");
                    setCode("");
                    setAdding(false);
                    setScriptsChanged(true);
                    success();
                  }}
                />
              </View>
              <SmallButton label="Cancel" onPress={() => setAdding(false)} />
            </View>
          </View>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setAdding(true)} className="min-h-[52px] flex-row items-center gap-item px-inset active:opacity-70">
            <Icon name="plus" size={20} color={c.foreground} />
            <Text className="text-[17px] font-semibold">Add your own script</Text>
          </Pressable>
        )}
      </Section>
      {scriptsChanged ? (
        <View className="mt-item">
          <SmallButton
            label="Reload pages on screen now"
            onPress={() => {
              browser.reloadAll();
              setScriptsChanged(false);
              toast.show({ message: "Pages reloaded" });
            }}
          />
        </View>
      ) : null}

      <Section title="Automations" note="Steps that tap, type, wait and scroll on the page in use. A step that finds nothing stops the run.">
        {automations.map((a, i) => (
          <AutomationCard key={a.id} a={a} last={i === automations.length - 1} />
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            browser.addAutomation();
            tick();
          }}
          className={cn("min-h-[52px] flex-row items-center gap-item px-inset active:opacity-70", automations.length > 0 && "border-t-hairline border-border")}
        >
          <Icon name="plus" size={20} color={c.foreground} />
          <Text className="text-[17px] font-semibold">New automation</Text>
        </Pressable>
      </Section>
    </ScrollView>
  );
}
