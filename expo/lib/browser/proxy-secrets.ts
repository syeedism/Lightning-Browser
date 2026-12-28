import * as SecureStore from "expo-secure-store";

// Proxy passwords stay in the phone's secure storage, never in the browser's saved state.
const passwords = new Map<string, string>();
const keyOf = (id: string) => `lightning.proxy.${id.replace(/[^A-Za-z0-9._-]/g, "_")}`;

export function proxyPassword(id: string): string {
  return passwords.get(id) ?? "";
}

export async function loadProxyPasswords(ids: string[]): Promise<void> {
  await Promise.all(
    ids.map(async (id) => {
      try {
        const value = await SecureStore.getItemAsync(keyOf(id));
        if (value) passwords.set(id, value);
      } catch {
        // No secure storage here (the web preview): the password lasts until the app closes.
      }
    }),
  );
}

export async function saveProxyPassword(id: string, password: string): Promise<void> {
  if (password) passwords.set(id, password);
  else passwords.delete(id);
  try {
    if (password) await SecureStore.setItemAsync(keyOf(id), password);
    else await SecureStore.deleteItemAsync(keyOf(id));
  } catch {
    // As above.
  }
}
