import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const component = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");

test("map exposes search, Iran/world switch and core map tools", () => {
  assert.ok(component.includes('className="kojachee-map-search'));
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
  assert.match(app, /<MapExplorer onExit=\{goBack\}\/>/);
  assert.match(styles, /grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
});

test("map consumer styling remains isolated from admin map styling", () => {
  assert.match(styles, /kojachee-map-app:not\(\.kojachee-map-admin\)/);
  assert.match(styles, /kojachee-map-app:not\(\.kojachee-map-admin\) \.kojachee-map-bottom-dock/);
});


test("map search is placed in the upper toolbar below the map header, not duplicated over the canvas", () => {
  const toolbar = component.slice(component.indexOf('className="kojachee-map-toolbar"'), component.indexOf('className="kojachee-map-freshness"'));
  const floating = component.slice(component.indexOf('className="kojachee-map-float-ui"'), component.indexOf('className="kojachee-map-right-tools"'));
  assert.match(toolbar, /kojachee-map-search/);
  assert.doesNotMatch(floating, /kojachee-map-search-overlay/);
  assert.match(styles, /Stage 36 — map controls, right workspace and search hierarchy/);
});

test("map exposes explicit north reset and visible plus/minus zoom controls", () => {
  assert.match(component, /aria-label="بازگشت به حالت شمالی"/);
  assert.match(component, /map\.easeTo\(\{bearing:0,pitch:0,duration:450\}\)/);
  assert.match(component, /aria-label="بزرگ‌نمایی"/);
  assert.match(component, /aria-label="کوچک‌نمایی"/);
  assert.match(styles, /kojachee-map-zoom button/);
});

test("map side workspace expands on desktop and remains responsive on mobile", () => {
  assert.match(styles, /width:min\(410px,40vw\)!important/);
  assert.match(styles, /@media\(max-width:600px\)/);
});


test("mobile map clears the sticky site header and aligns to the page viewport", () => {
  assert.match(styles, /top:69px!important;bottom:calc\(96px \+ env\(safe-area-inset-bottom,0px\)\)!important/);
  assert.match(styles, /left:-14px!important;right:auto!important;width:calc\(100% \+ 28px\)!important/);
  assert.match(styles, /\.kojachee-map-app:not\(\.kojachee-map-admin\) \.kojachee-map-toolbar\{\s*top:56px!important/);
});


test("mobile map height is viewport-based rather than constrained by the animated page-stage parent", () => {
  assert.match(styles, /top:69px!important;bottom:auto!important;\s*height:calc\(100dvh - 69px - 96px - env\(safe-area-inset-bottom,0px\)\)!important/);
});


test("public map keeps its default surface cream, with dark background only in night mode", () => {
  assert.match(component, /data-map-layer=\{mapVisualLayer\}/);
  assert.match(styles, /kojachee-map-canvas-wrap\{\s*background:#fffdf8!important/);
  assert.match(styles, /kojachee-map-canvas-wrap\[data-map-layer="dark"\]\{\s*background:#111b18!important/);
});

test("zoom plus/minus are integrated into the right-side map control stack", () => {
  assert.match(component, /className="kojachee-map-right-tools"/);
  assert.match(component, /className="kojachee-map-zoom-inline"/);
  assert.match(component, /onClick=\{\(\)=>mapRef\.current\?\.zoomIn\(\)\}/);
  assert.match(component, /onClick=\{\(\)=>mapRef\.current\?\.zoomOut\(\)\}/);
  assert.match(styles, /kojachee-map-right-tools\{[\s\S]*?right:9px!important/);
  assert.match(styles, /kojachee-map-zoom-inline\{\s*display:grid!important/);
});

test("north reset restores both bearing and pitch", () => {
  assert.match(component, /map\.easeTo\(\{bearing:0,pitch:0,duration:450\}\)/);
});
