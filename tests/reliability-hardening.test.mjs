import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("password recovery and sign-out always release the busy state after network failures", async () => {
  const account = await read("../src/components/CustomerAccountModal.tsx");
  const reset = account.slice(account.indexOf("const resetPassword="), account.indexOf("const logout="));
  const logout = account.slice(account.indexOf("const logout="), account.indexOf("const cancelOrder="));
  assert.match(reset, /try\s*\{/);
  assert.match(reset, /catch\(error\)/);
  assert.match(reset, /finally\s*\{setBusy\(false\);\}/);
  assert.match(logout, /try\s*\{/);
  assert.match(logout, /catch\(error\)/);
  assert.match(logout, /finally\s*\{setBusy\(false\);\}/);
});

test("customer account dialog supports Escape, focus containment and focus restoration", async () => {
  const account = await read("../src/components/CustomerAccountModal.tsx");
  assert.match(account, /event\.key==="Escape"/);
  assert.match(account, /event\.shiftKey&&document\.activeElement===first/);
  assert.match(account, /document\.addEventListener\("keydown",onKeyDown\)/);
  assert.match(account, /previous\?\.focus\(\)/);
  assert.match(account, /aria-labelledby="kojachee-account-title"/);
});

test("map runtime fallback CDNs are included in the offline runtime cache allowlist", async () => {
  const sw = await read("../public/sw.js");
  assert.match(sw, /url\.hostname === "cdn\.jsdelivr\.net"/);
  assert.match(sw, /url\.hostname === "esm\.sh"/);
  assert.match(sw, /url\.pathname\.includes\("\/maplibre-gl@6\.21\.0\/"\)/);
});

test("dark luxury theme is consistent across browser chrome and installed PWA metadata", async () => {
  const html = await read("../index.html");
  const manifest = await read("../public/manifest.webmanifest");
  assert.match(html, /name="color-scheme" content="dark"/);
  assert.match(html, /name="theme-color" content="#080d0c"/);
  assert.match(manifest, /"background_color": "#080d0c"/);
  assert.match(manifest, /"theme_color": "#080d0c"/);
});

test("external Persian font stylesheet cannot block initial page rendering", async () => {
  const html = await read("../index.html");
  assert.match(html, /rel="stylesheet" media="print" onload="this\.media='all'"/);
  assert.match(html, /<noscript>/);
});
