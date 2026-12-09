import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const component = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");

test("map exposes search, Iran/world switch and core map tools", () => {
  assert.match(component, /className="kojachee-map-search"/);
  assert.match(component, /نقشه ایران/);
  assert.match(component, /نقشه جهان/);
  assert.match(component, /به‌روزرسانی داده‌ها/);
});

test("map has a draggable access sheet and persistent bottom navigation", () => {
  assert.match(component, /className="kojachee-map-sheet-handle"/);
  assert.match(component, /onPointerDown=\{event=>\{/);
  assert.match(component, /className="kojachee-map-bottom-dock"/);
  assert.match(styles, /kojachee-map-bottom-dock/);
});

test("map has a dedicated working tab to return to the main site", () => {
  assert.match(component, /className="kojachee-map-return-site"/);
  assert.match(component, /بازگشت به سایت اصلی کجاچی/);
  assert.match(app, /<MapExplorer onExit=\{\(\) => go\("home"\)\}\/>/);
  assert.match(styles, /grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
});

test("map consumer styling remains isolated from admin map styling", () => {
  assert.match(styles, /kojachee-map-app:not\(\.kojachee-map-admin\)/);
  assert.match(styles, /kojachee-map-app:not\(\.kojachee-map-admin\) \.kojachee-map-bottom-dock/);
});
