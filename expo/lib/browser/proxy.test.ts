import { expect, test } from "bun:test";

import { checkProxy, proxyRule } from "./proxy";

test("rules name the scheme, host and port", () => {
  expect(proxyRule({ type: "socks5", host: "10.0.0.2", port: 1080 })).toBe("socks5://10.0.0.2:1080");
  expect(proxyRule({ type: "http", host: " proxy.example.com ", port: 8080 })).toBe("http://proxy.example.com:8080");
  expect(proxyRule({ type: "http", host: "::1", port: 3128 })).toBe("http://[::1]:3128");
});

test("bad details are caught", () => {
  expect(checkProxy({ host: "", port: 80 })).toBeDefined();
  expect(checkProxy({ host: "http://x.com", port: 80 })).toBeDefined();
  expect(checkProxy({ host: "x.com", port: "99999" })).toBeDefined();
  expect(checkProxy({ host: "x.com", port: "8080" })).toBeUndefined();
});
