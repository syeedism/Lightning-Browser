export type ProxyType = "http" | "socks5";
export type ProxyServer = { id: string; name: string; type: ProxyType; host: string; port: number; username: string };
/** Where the main window's connection stands. "applying" and "failed" hold every page back, so nothing leaks around the proxy. */
export type ProxyStatus = "direct" | "applying" | "on" | "failed";

export const PROXY_TYPES: { type: ProxyType; name: string; detail: string }[] = [
  { type: "http", name: "HTTP", detail: "Login optional" },
  { type: "socks5", name: "SOCKS5", detail: "No login: Android's web view can't send one" },
];

/** The rule Android's web view takes for a server, such as "socks5://10.0.0.2:1080". */
export function proxyRule(p: Pick<ProxyServer, "type" | "host" | "port">): string {
  const host = p.host.trim().includes(":") && !p.host.trim().startsWith("[") ? `[${p.host.trim()}]` : p.host.trim();
  return `${p.type}://${host}:${p.port}`;
}

/** Why the server details won't work, or undefined when they look right. */
export function checkProxy(p: { host: string; port: string | number }): string | undefined {
  const host = p.host.trim();
  if (!host) return "Enter the server's address.";
  if (/\s|\/|^[a-z]+:\/\//i.test(host)) return "Enter just the address, without http:// or a path.";
  const port = Number(p.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return "The port is a number from 1 to 65535.";
  return undefined;
}

/** Run before every page while a proxy is on: WebRTC can reach out over UDP, around the proxy, and show the real address. */
export const NO_WEBRTC = `try{['RTCPeerConnection','webkitRTCPeerConnection','RTCDataChannel'].forEach(function(k){try{Object.defineProperty(window,k,{value:undefined,configurable:false});}catch(e){}});}catch(e){}true;`;
