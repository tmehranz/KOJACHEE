import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("dark hero and editorial headings keep readable foreground colors", async () => {
  const styles = await read("../src/styles-visual-qa.css");
  assert.match(styles, /\.hero-copy h1,[\s\S]*?\.hero-copy p\s*\{\s*color:\s*inherit\s*!important/);
  assert.match(styles, /\.pagetitle h1\s*\{\s*color:\s*#fffaf0\s*!important/);
  assert.match(styles, /\.pagetitle p\s*\{\s*color:\s*rgba\(250,247,237,\.9\)\s*!important/);
});

test("adaptive motion tiers reduce expensive effects on touch and constrained devices", async () => {
  const entry = await read("../src/main.tsx");
  const scroll = await read("../src/components/motion/ScrollMotion.tsx");
  const styles = await read("../src/styles-visual-qa.css");
  assert.match(entry, /deviceMemory/);
  assert.match(entry, /hardwareConcurrency/);
  assert.match(entry, /dataset\.motionTier/);
  assert.match(scroll, /motionTier === "lite"/);
  assert.match(scroll, /motionTier === "balanced"/);
  assert.match(styles, /data-motion-tier="lite"[\s\S]*?backdrop-filter:\s*none/);
  assert.match(styles, /data-motion-tier="balanced"[\s\S]*?filter:\s*none/);
  assert.match(styles, /content-visibility:\s*auto/);
});

test("map loading cannot remain indefinitely blank and exposes a retry action", async () => {
  const map = await read("../src/components/MapExplorer.tsx");
  const styles = await read("../src/styles-visual-qa.css");
  assert.match(map, /mapLoadTimeout=window\.setTimeout/);
  assert.match(map, /setMapRetryCount\(count=>count\+1\)/);
  assert.match(map, /className="kojachee-map-retry"/);
  assert.match(styles, /\.kojachee-map-retry:focus-visible/);
});

test("mobile visual controls remain touch-friendly and modal blur is capped", async () => {
  const styles = await read("../src/styles-visual-qa.css");
  assert.match(styles, /\.product-detail-btn\s*\{\s*min-height:\s*40px/);
  assert.match(styles, /\.admin-operations-tabs button\s*\{\s*min-height:\s*40px/);
  assert.match(styles, /\.app \.modalback\s*\{\s*backdrop-filter:\s*blur\(8px\)/);
  assert.match(styles, /data-motion-tier="lite"[^\n]*backdrop-filter:\s*none/);
});
