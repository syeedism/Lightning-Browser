import { requireOptionalNativeModule } from "expo";

type WindowOptions = {
  url: string;
  slot: number;
  rule: string | null;
  server: string | null;
  username: string | null;
  password: string | null;
  desktop: boolean;
  zoom: number;
};

type Native = {
  isSupported(): boolean;
  setProxy(rule: string | null): Promise<boolean>;
  openWindow(options: WindowOptions): boolean;
};

// Only the Android app has it; the web preview and iOS go without.
const native = requireOptionalNativeModule<Native>("BrowserProxy");

export const proxyAvailable = (): boolean => {
  try {
    return !!native?.isSupported();
  } catch {
    return false;
  }
};

/** Sets the proxy for every tab in the main window; null for a direct connection. False if it couldn't be set. */
export async function setBrowserProxy(rule: string | null): Promise<boolean> {
  if (!native) return rule === null;
  try {
    return await native.setProxy(rule);
  } catch {
    return false;
  }
}

/** Opens a page in a window of its own with its own proxy. False where windows aren't available. */
export function openProxyWindow(options: WindowOptions): boolean {
  if (!native) return false;
  try {
    return native.openWindow(options);
  } catch {
    return false;
  }
}
