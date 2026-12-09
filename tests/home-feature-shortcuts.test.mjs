import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

test("homepage inspiration shortcut opens tourism and clears stale filters", () => {
  assert.match(app, /className="feature-card" onClick=\{\(\) => \{ setQuery\(""); setRegionFilter\(""); setProvinceFilter\("همه استان‌ها"\); setTagFilter\("همه موضوع‌ها"\); go\("tourism"\); \}\}/);
});

test("regional discovery shortcut opens the interactive Iran map only when enabled", () => {
  assert.match(app, /siteSettings\.enableMap && <button type="button" className="feature-card" onClick=\{\(\) => go\("map"\)\}/);
});

test("travel preparation shortcut opens the store only when enabled", () => {
  assert.match(app, /siteSettings\.enableStore && <button type="button" className="feature-card" onClick=\{\(\) => go\("store"\)\}/);
});

test("feature shortcuts have keyboard focus and clear interactive affordance", () => {
  assert.match(styles, /\.feature-strip>\.feature-card:focus-visible/);
  assert.match(styles, /\.feature-card-action/);
});
