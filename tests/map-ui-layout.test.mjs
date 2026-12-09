import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const component = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

test("map has a persistent top search bar and horizontal category tabs", () => {
  assert.match(component, /className="kojachee-map-search kojachee-map-search-overlay" onSubmit=\{searchMap\}/);
  assert.match(component, /className="kojachee-map-top-categories"/);
  assert.match(component, /کجا می‌خوای بری\؟/);
});

test("map has a sliding access sheet and persistent bottom navigation", () => {
  assert.match(component, /className="kojachee-map-sheet-handle"/);
  assert.match(component, /className="kojachee-map-bottom-dock"/);
  assert.match(component, /setMapPanelOpen\(value=>!value\)/);
  assert.match(styles, /kojachee-map-side\.is-closed[\s\S]*?height:98px!important/);
  assert.match(styles, /kojachee-map-side\.is-open[\s\S]*?max-height:min\(64dvh,660px\)!important/);
});

test("consumer map uses a full map canvas while admin layout remains separate", () => {
  assert.match(styles, /kojachee-map-app:not\(\.kojachee-map-admin\)[\s\S]*?height:calc\(100dvh - 118px\)/);
  assert.match(styles, /kojachee-map-canvas-wrap[\s\S]*?height:100%!important/);
});
