import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("the HTML shell does not block first paint on third-party map CSS", async () => {
  const html = await read("../index.html");
  assert.doesNotMatch(html, /unpkg\.com\/maplibre-gl/);
});

test("global styles do not import remote Google Fonts synchronously", async () => {
  const css = await read("../src/styles.css");
  assert.doesNotMatch(css, /@import\s+url\([^)]*fonts\.googleapis\.com/i);
});

test("installed app navigation serves cached shell before waiting for network", async () => {
  const sw = await read("../public/sw.js");
  assert.match(sw, /const cached = await cache\.match\(scope\)/);
  assert.match(sw, /if \(cached\)\s*\{\s*event\.waitUntil\(refresh/);
});

test("public catalog data is restored from local cache before remote refresh", async () => {
  const app = await read("../src/App.tsx");
  assert.match(app, /readStore\("publicCatalogProducts", products\)/);
  assert.match(app, /readStore\("publicCatalogDestinations", destinations\)/);
  assert.match(app, /persist\("publicCatalogProducts", liveProducts\)/);
  assert.match(app, /persist\("publicCatalogDestinations", liveDestinations\)/);
});

test("service worker installation does not precache every lazy route chunk", async () => {
  const sw = await read("../public/sw.js");
  assert.doesNotMatch(sw, /\.vite\/manifest\.json/);
  assert.match(sw, /Install only the minimal shell/);
  assert.match(sw, /CACHE_NAME = "kojachee-shell-v\d+"/);
});

test("public images are cached with a bounded cache size", async () => {
  const sw = await read("../public/sw.js");
  assert.match(sw, /IMAGE_CACHE_NAME = "kojachee-public-images-v1"/);
  assert.match(sw, /IMAGE_CACHE_LIMIT = 250/);
  assert.match(sw, /url\.hostname === "images\.unsplash\.com"/);
  assert.match(sw, /url\.pathname\.startsWith\("\/storage\/v1\/object\/public\/"\)/);
  assert.match(sw, /event\.waitUntil\(refresh/);
});
