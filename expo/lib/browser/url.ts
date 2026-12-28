export type EngineId = "duckduckgo" | "google" | "bing" | "startpage" | "brave";

export const engines: { id: EngineId; name: string; search: string }[] = [
  { id: "duckduckgo", name: "DuckDuckGo", search: "https://duckduckgo.com/?q=" },
  { id: "google", name: "Google", search: "https://www.google.com/search?q=" },
  { id: "bing", name: "Bing", search: "https://www.bing.com/search?q=" },
  { id: "startpage", name: "Startpage", search: "https://www.startpage.com/do/search?q=" },
  { id: "brave", name: "Brave Search", search: "https://search.brave.com/search?q=" },
];

/** Turns what was typed into an address: a link as it is, a bare site with https, anything else a search. */
export function resolveInput(input: string, engine: EngineId): string {
  const text = input.trim();
  if (!text) return "";
  if (/^https?:\/\//i.test(text)) return text;
  const looksLikeSite = !/\s/.test(text) && (/^localhost(:\d+)?(\/|$)/i.test(text) || /^[^\s/]+\.[a-z0-9-]{2,}(:\d+)?(\/.*)?$/i.test(text));
  if (looksLikeSite) return `https://${text}`;
  const found = engines.find((e) => e.id === engine) ?? engines[0];
  return found.search + encodeURIComponent(text);
}

/** The site name shown for an address, without "www.". */
export function hostOf(url: string): string {
  const match = /^https?:\/\/([^/?#]+)/i.exec(url);
  return match ? match[1].replace(/^www\./i, "") : url;
}

export function originOf(url: string): string | undefined {
  return /^https?:\/\/[^/?#]+/i.exec(url)?.[0];
}
