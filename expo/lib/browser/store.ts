import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

import { openProxyWindow, proxyAvailable, setBrowserProxy } from "@/modules/browser-proxy";

import { paneOf } from "./panes";
import { type ProxyServer, type ProxyStatus, proxyRule } from "./proxy";
import { loadProxyPasswords, proxyPassword, saveProxyPassword } from "./proxy-secrets";
import { type Automation, buildAutomationScript, builtinScripts, type PageScript, type RunResult, type Step } from "./scripts";
import { addPane, MAX_PANES, removePane, showTab } from "./split";
import { type EngineId, hostOf, resolveInput } from "./url";
import { clampZoom, DEFAULT_ZOOM } from "./zoom";

export type Tab = {
  id: string;
  /** The address asked for; empty on a fresh tab. */
  url: string;
  /** The address the page is on now, after its own links. */
  current: string;
  title: string;
  private: boolean;
  desktop: boolean;
  /** Manual page zoom in percent, kept for this tab alone. 100 is the page as the site made it. */
  zoom: number;
  /** Auto fits the page to the size of its pane; manual keeps `zoom`. */
  zoomMode: ZoomMode;
  canBack: boolean;
  canForward: boolean;
  loading: boolean;
};

export type Place = { id: string; title: string; url: string };
export type Visit = Place & { at: number };
export type SidebarMode = "hidden" | "rail" | "full";
export type ZoomMode = "auto" | "manual";

export type BrowserState = {
  ready: boolean;
  tabs: Tab[];
  activeId: string;
  /** The tabs on screen now, at most four; the active one is among them. */
  panes: string[];
  bookmarks: Place[];
  history: Visit[];
  engine: EngineId;
  sidebar: SidebarMode;
  scripts: PageScript[];
  automations: Automation[];
  /** True while the saved places and recent pages are the examples the app came with. */
  sample: boolean;
  /** The zoom a new tab starts at, in percent, and whether it fits itself to its pane. */
  defaultZoom: number;
  defaultZoomMode: ZoomMode;
  /** What auto zoom worked out for each tab on screen, from its pane's size. Not saved. */
  fits: Record<string, number>;
  /** Proxy servers the person entered; passwords are kept apart, in secure storage. */
  proxies: ProxyServer[];
  /** The server every tab in the main window goes through, or null for a direct connection. */
  proxyId: string | null;
  /** Not saved: where that connection stands right now. */
  proxyStatus: ProxyStatus;
  /** The window slot the next "own window" tab uses, 1 to 4. */
  nextWindow: number;
};

let counter = 0;
export const newId = () => `${Date.now().toString(36)}${(counter++).toString(36)}`;

const HOUR = 3600_000;
const blankTab = (isPrivate = false, zoom = DEFAULT_ZOOM, zoomMode: ZoomMode = "auto"): Tab => ({
  id: newId(),
  url: "",
  current: "",
  title: "",
  private: isPrivate,
  desktop: false,
  zoom,
  zoomMode,
  canBack: false,
  canForward: false,
  loading: false,
});

function sampleState(): BrowserState {
  const now = Date.now();
  const place = (title: string, url: string): Place => ({ id: newId(), title, url });
  const visit = (title: string, url: string, hoursAgo: number): Visit => ({ id: newId(), title, url, at: now - hoursAgo * HOUR });
  const first = blankTab();
  return {
    ready: false,
    tabs: [first],
    activeId: first.id,
    panes: [first.id],
    bookmarks: [
      place("Wikipedia", "https://en.wikipedia.org"),
      place("Hacker News", "https://news.ycombinator.com"),
      place("OpenStreetMap", "https://www.openstreetmap.org"),
      place("MDN", "https://developer.mozilla.org"),
      place("Gutenberg", "https://www.gutenberg.org"),
      place("Internet Archive", "https://archive.org"),
      place("BBC News", "https://www.bbc.com/news"),
      place("GitHub", "https://github.com"),
    ],
    history: [
      visit("Lightning - Wikipedia", "https://en.wikipedia.org/wiki/Lightning", 2),
      visit("Hacker News", "https://news.ycombinator.com", 5),
      visit("Dhaka - OpenStreetMap", "https://www.openstreetmap.org/#map=11/23.78/90.40", 21),
      visit("Using Fetch - MDN", "https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch", 27),
      visit("Frankenstein by Mary Shelley", "https://www.gutenberg.org/ebooks/84", 50),
      visit("Ball lightning - Wikipedia", "https://en.wikipedia.org/wiki/Ball_lightning", 74),
      visit("BBC News", "https://www.bbc.com/news", 98),
    ],
    engine: "duckduckgo",
    sidebar: "hidden",
    scripts: builtinScripts,
    automations: [
      {
        id: newId(),
        title: "Read to the bottom",
        repeat: 3,
        steps: [
          { id: newId(), type: "scroll", target: "", value: "600" },
          { id: newId(), type: "wait", target: "", value: "800" },
        ],
      },
    ],
    sample: true,
    defaultZoom: DEFAULT_ZOOM,
    defaultZoomMode: "auto",
    fits: {},
    proxies: [],
    proxyId: null,
    proxyStatus: "direct",
    nextWindow: 1,
  };
}

let state = sampleState();
const listeners = new Set<() => void>();
const KEY = "lightning.browser.v1";
let saveTimer: ReturnType<typeof setTimeout> | undefined;

function set(patch: Partial<BrowserState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
  if (!state.ready) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const { ready: _ready, fits: _fits, proxyStatus: _status, tabs, ...rest } = state;
    // Private tabs leave nothing behind; the others come back on the page they were on, at their own zoom.
    const kept = tabs.filter((t) => !t.private).map((t) => ({ ...t, url: t.current || t.url, loading: false, canBack: false, canForward: false }));
    AsyncStorage.setItem(KEY, JSON.stringify({ ...rest, tabs: kept })).catch(() => {});
  }, 300);
}

/** Tabs saved before zoom existed come back at 100%. */
const withDefaults = (t: Tab): Tab => ({
  ...t,
  zoom: clampZoom(t.zoom ?? DEFAULT_ZOOM),
  zoomMode: t.zoomMode === "manual" ? "manual" : "auto",
  desktop: !!t.desktop,
});

let loading: Promise<void> | undefined;
export function loadBrowser() {
  loading ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      const saved = raw ? (JSON.parse(raw) as Partial<BrowserState>) : undefined;
      if (!saved) return set({ ready: true });
      const tabs = (saved.tabs?.length ? saved.tabs : state.tabs).map(withDefaults);
      const activeId = tabs.some((t) => t.id === saved.activeId) ? (saved.activeId as string) : tabs[0].id;
      const shown = (saved.panes ?? []).filter((id) => tabs.some((t) => t.id === id)).slice(0, MAX_PANES);
      const panes = shown.includes(activeId) ? shown : [activeId];
      // Built-in scripts keep their saved on/off state but take the latest code.
      const savedScripts = saved.scripts ?? [];
      const scripts = [
        ...builtinScripts.map((b) => ({ ...b, enabled: savedScripts.find((s) => s.id === b.id)?.enabled ?? b.enabled })),
        ...savedScripts.filter((s) => !s.builtin),
      ];
      const proxies = saved.proxies ?? [];
      const proxyId = proxies.some((p) => p.id === saved.proxyId) ? (saved.proxyId as string) : null;
      // Pages wait until the saved proxy is back in place, so none opens on the real connection first.
      set({
        ...saved,
        tabs,
        activeId,
        panes,
        scripts,
        defaultZoom: clampZoom(saved.defaultZoom ?? DEFAULT_ZOOM),
        defaultZoomMode: saved.defaultZoomMode === "manual" ? "manual" : "auto",
        fits: {},
        proxies,
        proxyId,
        proxyStatus: proxyId ? "applying" : "direct",
        ready: true,
      });
      return loadProxyPasswords(proxies.map((p) => p.id)).then(() => {
        if (proxyId) return applyProxy();
      });
    })
    .catch(() => set({ ready: true }));
  return loading;
}

let applying = 0;
/** Puts the chosen server in place for the main window and reloads the pages on screen once it is. */
async function applyProxy() {
  const run = ++applying;
  const server = state.proxies.find((p) => p.id === state.proxyId);
  set({ proxyStatus: server ? "applying" : "direct" });
  const ok = await setBrowserProxy(server ? proxyRule(server) : null);
  if (run !== applying) return;
  if (server) set({ proxyStatus: ok ? "on" : "failed" });
  else set({ proxyStatus: "direct" });
  if (ok) state.panes.forEach((id) => paneOf(id)?.reload());
}

export const proxyOf = (s: BrowserState) => s.proxies.find((p) => p.id === s.proxyId);
/**
 * The login a page answers its proxy with, when the server has one. Written "host\nuser" so the web view gives it
 * to the proxy alone and never to a site that asks for a login (see patches/react-native-webview).
 */
export function proxyLogin(s: BrowserState): { username: string; password: string } | undefined {
  const server = proxyOf(s);
  if (!server?.username || s.proxyStatus !== "on") return undefined;
  return { username: `${server.host.trim().replace(/^\[|\]$/g, "")}\n${server.username}`, password: proxyPassword(server.id) };
}

export function useBrowser<T>(select: (s: BrowserState) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => select(state),
    () => select(state),
  );
}

export const getBrowser = () => state;
export const activeTab = (s: BrowserState) => s.tabs.find((t) => t.id === s.activeId) ?? s.tabs[0];

/** The zoom a tab's page is drawn at now: its pane's fit in auto, its own setting in manual. */
export const effectiveZoom = (s: BrowserState, tab: Tab) => (tab.zoomMode === "auto" ? (s.fits[tab.id] ?? DEFAULT_ZOOM) : tab.zoom);

const patchTab = (id: string, patch: Partial<Tab>) => set({ tabs: state.tabs.map((t) => (t.id === id ? { ...t, ...patch } : t)) });

function remember(tab: Tab, url: string, title: string) {
  if (tab.private || !url) return;
  const last = state.history[0];
  if (last && last.url === url) {
    if (title && last.title !== title) set({ history: [{ ...last, title }, ...state.history.slice(1)] });
    return;
  }
  set({ history: [{ id: newId(), title: title || hostOf(url), url, at: Date.now() }, ...state.history].slice(0, 300) });
}

export const browser = {
  open(input: string) {
    const tab = activeTab(state);
    const url = resolveInput(input, state.engine);
    if (!url) return;
    if (url === tab.url) paneOf(tab.id)?.load(url);
    patchTab(tab.id, { url, current: url, title: hostOf(url), loading: true });
  },
  /** Opens an address in a new tab and shows it in place of the active one. */
  openInNewTab(url: string, isPrivate = false) {
    const tab = { ...blankTab(isPrivate, state.defaultZoom, state.defaultZoomMode), url, current: url, title: hostOf(url), loading: true };
    set({ tabs: [...state.tabs, tab], panes: showTab(state.panes, state.activeId, tab.id), activeId: tab.id });
  },
  /** What the page itself reports as it moves between links. */
  pageChanged(id: string, patch: Partial<Pick<Tab, "current" | "title" | "canBack" | "canForward" | "loading">>) {
    const tab = state.tabs.find((t) => t.id === id);
    if (!tab) return;
    patchTab(id, patch);
    const next = { ...tab, ...patch };
    if (!next.loading) remember(next, next.current, next.title);
  },
  back() {
    const tab = activeTab(state);
    if (tab.canBack) paneOf(tab.id)?.back();
    else patchTab(tab.id, { url: "", current: "", title: "", loading: false, canBack: false, canForward: false });
  },
  forward() {
    paneOf(state.activeId)?.forward();
  },
  reload() {
    paneOf(state.activeId)?.reload();
  },
  newTab(isPrivate = false) {
    const tab = blankTab(isPrivate, state.defaultZoom, state.defaultZoomMode);
    set({ tabs: [...state.tabs, tab], panes: showTab(state.panes, state.activeId, tab.id), activeId: tab.id });
  },
  select(id: string) {
    set({ panes: showTab(state.panes, state.activeId, id), activeId: id });
  },
  /** Puts a tab on screen beside the others, a new one when none is named. False when four are already there. */
  split(id?: string): boolean {
    if (state.panes.length >= MAX_PANES) return false;
    if (id) {
      set({ panes: addPane(state.panes, id), activeId: id });
      return true;
    }
    const tab = blankTab(false, state.defaultZoom, state.defaultZoomMode);
    set({ tabs: [...state.tabs, tab], panes: addPane(state.panes, tab.id), activeId: tab.id });
    return true;
  },
  /** Takes a tab off screen and keeps it open. The last one on screen stays. */
  unsplit(id: string) {
    if (state.panes.length <= 1) return;
    const panes = removePane(state.panes, id);
    set({ panes, activeId: panes.includes(state.activeId) ? state.activeId : panes[0] });
  },
  closeTab(id: string) {
    const index = state.tabs.findIndex((t) => t.id === id);
    if (index < 0) return;
    let tabs = state.tabs.filter((t) => t.id !== id);
    if (!tabs.length) tabs = [blankTab(false, state.defaultZoom, state.defaultZoomMode)];
    let panes = removePane(state.panes, id);
    if (!panes.length) panes = [tabs[Math.min(index, tabs.length - 1)].id];
    set({ tabs, panes, activeId: panes.includes(state.activeId) ? state.activeId : panes[0] });
  },
  /** Asks sites for their desktop layout in this tab. The page reloads once the new identity is in place. */
  setDesktop(id: string, desktop: boolean) {
    patchTab(id, { desktop });
  },
  /** Sets one tab's page zoom, in percent, and turns its auto fit off; the other tabs keep theirs. */
  setZoom(id: string, zoom: number) {
    patchTab(id, { zoom: clampZoom(zoom), zoomMode: "manual" });
  },
  /** Auto fits the page to its pane; manual starts from the zoom the page is drawn at now. */
  setZoomMode(id: string, zoomMode: ZoomMode) {
    const tab = state.tabs.find((t) => t.id === id);
    if (!tab || tab.zoomMode === zoomMode) return;
    patchTab(id, zoomMode === "manual" ? { zoomMode, zoom: effectiveZoom(state, tab) } : { zoomMode });
  },
  /** What auto zoom works out from a pane's size; only redraws when it really changes. */
  setFit(id: string, fit: number) {
    if (state.fits[id] === fit) return;
    state = { ...state, fits: { ...state.fits, [id]: fit } };
    listeners.forEach((l) => l());
  },
  setDefaultZoom(zoom: number) {
    set({ defaultZoom: clampZoom(zoom), defaultZoomMode: "manual" });
  },
  setDefaultZoomMode(defaultZoomMode: ZoomMode) {
    set({ defaultZoomMode });
  },
  /** Whether this copy of the app can route pages through a proxy at all. */
  proxySupported: () => proxyAvailable(),
  async addProxy(p: Omit<ProxyServer, "id">, password: string) {
    const server = { ...p, id: newId() };
    await saveProxyPassword(server.id, password);
    set({ proxies: [...state.proxies, server] });
    return server.id;
  },
  async updateProxy(id: string, p: Omit<ProxyServer, "id">, password: string | undefined) {
    if (password !== undefined) await saveProxyPassword(id, password);
    set({ proxies: state.proxies.map((x) => (x.id === id ? { ...p, id } : x)) });
    if (state.proxyId === id) await applyProxy();
  },
  async removeProxy(id: string) {
    await saveProxyPassword(id, "");
    const wasOn = state.proxyId === id;
    set({ proxies: state.proxies.filter((x) => x.id !== id), proxyId: wasOn ? null : state.proxyId });
    if (wasOn) await applyProxy();
  },
  /** Sends every tab in the main window through a server, or back to a direct connection with null. */
  async useProxy(id: string | null) {
    set({ proxyId: id && state.proxies.some((p) => p.id === id) ? id : null });
    await applyProxy();
  },
  retryProxy: () => applyProxy(),
  /**
   * Opens a tab's page in a window of its own, with its own server (or none). Four windows take turns.
   * False where windows aren't available (the web preview).
   */
  openInWindow(tabId: string, serverId: string | null): boolean {
    const tab = state.tabs.find((t) => t.id === tabId);
    if (!tab) return false;
    const server = state.proxies.find((p) => p.id === serverId);
    const slot = state.nextWindow;
    const ok = openProxyWindow({
      url: tab.current || tab.url,
      slot,
      rule: server ? proxyRule(server) : null,
      server: server?.name ?? null,
      username: server?.username || null,
      password: server ? proxyPassword(server.id) || null : null,
      desktop: tab.desktop,
      zoom: effectiveZoom(state, tab),
    });
    if (ok) set({ nextWindow: (slot % 4) + 1 });
    return ok;
  },
  setSidebar(sidebar: SidebarMode) {
    set({ sidebar });
  },
  setEngine(engine: EngineId) {
    set({ engine });
  },
  toggleBookmark(url: string, title: string) {
    const existing = state.bookmarks.find((b) => b.url === url);
    if (existing) set({ bookmarks: state.bookmarks.filter((b) => b !== existing) });
    else set({ bookmarks: [...state.bookmarks, { id: newId(), title: title || hostOf(url), url }] });
    return !existing;
  },
  removeBookmark(id: string) {
    const before = state.bookmarks;
    set({ bookmarks: before.filter((b) => b.id !== id) });
    return () => set({ bookmarks: before });
  },
  removeVisit(id: string) {
    const before = state.history;
    set({ history: before.filter((h) => h.id !== id) });
    return () => set({ history: before });
  },
  clearHistory() {
    const before = state.history;
    set({ history: [] });
    return () => set({ history: before });
  },
  clearExamples() {
    set({ bookmarks: [], history: [], sample: false });
  },
  setScript(id: string, patch: Partial<PageScript>) {
    set({ scripts: state.scripts.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  },
  addScript(name: string, code: string) {
    set({ scripts: [...state.scripts, { id: newId(), name, detail: "Your script", code, enabled: true, builtin: false }] });
  },
  removeScript(id: string) {
    const before = state.scripts;
    set({ scripts: before.filter((s) => s.id !== id) });
    return () => set({ scripts: before });
  },
  /** Reloads every page on screen, so changed scripts take effect. */
  reloadAll() {
    state.panes.forEach((id) => paneOf(id)?.reload());
  },
  addAutomation() {
    const a: Automation = { id: newId(), title: "New automation", steps: [], repeat: 1 };
    set({ automations: [...state.automations, a] });
    return a.id;
  },
  setAutomation(id: string, patch: Partial<Automation>) {
    set({ automations: state.automations.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
  },
  addStep(id: string, step: Omit<Step, "id">) {
    const a = state.automations.find((x) => x.id === id);
    if (a) browser.setAutomation(id, { steps: [...a.steps, { ...step, id: newId() }] });
  },
  removeStep(id: string, stepId: string) {
    const a = state.automations.find((x) => x.id === id);
    if (a) browser.setAutomation(id, { steps: a.steps.filter((s) => s.id !== stepId) });
  },
  removeAutomation(id: string) {
    const before = state.automations;
    set({ automations: before.filter((a) => a.id !== id) });
    return () => set({ automations: before });
  },
  /** Starts the steps on the open page. Returns why it could not start, if it could not. */
  runAutomation(id: string): string | undefined {
    const a = state.automations.find((x) => x.id === id);
    const tab = activeTab(state);
    if (!a || !a.steps.length) return "Add a step first.";
    if (!tab.url) return "Open a page first.";
    const inject = paneOf(tab.id)?.inject;
    if (!inject) return "Automations run on pages in the phone app.";
    browser.setAutomation(id, { result: undefined });
    inject(buildAutomationScript(a));
    return undefined;
  },
  automationReported(id: string, result: Omit<RunResult, "at">) {
    browser.setAutomation(id, { result: { ...result, at: Date.now() } });
  },
};
