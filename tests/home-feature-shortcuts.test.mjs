import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

test("homepage inspiration shortcut opens tourism and clears stale filters", () => {
  assert.ok(app.includes('setQuery(""); setRegionFilter(""); setProvinceFilter("همه استان‌ها"); setTagFilter("همه موضوع‌ها"); go("tourism");'));
});

test("regional discovery shortcut opens the interactive Iran map only when enabled", () => {
  assert.ok(app.includes('siteSettings.enableMap && <button type="button" className="feature-card" onClick={() => go("map")}'));
});

test("travel preparation shortcut opens the store only when enabled", () => {
  assert.ok(app.includes('siteSettings.enableStore && <button type="button" className="feature-card" onClick={() => go("store")}'));
});

test("feature shortcuts have keyboard focus and clear interactive affordance", () => {
  assert.ok(styles.includes(".feature-strip>.feature-card:focus-visible"));
  assert.ok(styles.includes(".feature-card-action"));
});
