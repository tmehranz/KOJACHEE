import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("visual editor supports per-field history, reusable palettes, custom fonts and responsive device overrides", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const app = await read("../src/App.tsx");
  const data = await read("../src/lib/adminData.ts");
  assert.match(admin, /visualFieldHistory/);
  assert.match(admin, /restoreVisualField/);
  assert.match(admin, /visualFieldActions\("fontSize"/);
  assert.match(admin, /visualFieldActions\("padding"/);
  assert.match(admin, /visualFieldActions\("imagePosition"/);
  assert.match(admin, /visualFieldActions\("linkUrl"/);
  assert.match(admin, /پیوند باید با https/);
  assert.match(admin, /visualBrandPalettes/);
  assert.match(admin, /ساخت پالت از رنگ‌های برند/);
  assert.match(admin, /uploadVisualFont/);
  assert.match(admin, /visualCustomFonts/);
  assert.match(admin, /responsive:\{\.\.\./);
  assert.match(app, /applyVisualCustomFonts/);
  assert.match(app, /patch.linkUrl!==undefined/);
  assert.match(app, /@media\(max-width:640px\)/);
  assert.match(app, /@media\(min-width:641px\) and \(max-width:1024px\)/);
  assert.match(app, /@media\(min-width:1025px\)/);
  assert.match(data, /VisualBrandPalette/);
  assert.match(data, /VisualCustomFont/);
  assert.match(data, /responsive\?: Partial<Record<VisualDevice, VisualStylePatch>>/);
});
