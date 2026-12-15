import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { getContrastRatio } from "../src/lib/color-contrast.ts";

const css = await readFile(new URL("../src/styles-contrast.css", import.meta.url), "utf8");
const entry = await readFile(new URL("../src/main.tsx", import.meta.url), "utf8");

test("global contrast stylesheet loads after all legacy theme and visual QA styles", () => {
  const imports = [...entry.matchAll(/import "\.\/([^"]+\.css)";/g)].map(match => match[1]);
  assert.ok(imports.indexOf("styles-contrast.css") > imports.indexOf("styles-visual-qa.css"));
  assert.ok(imports.indexOf("styles-contrast.css") > imports.indexOf("styles-accessibility.css"));
});

test("global light-surface text tokens meet WCAG AA for normal text", () => {
  const lightSurface = "#fffdf7";
  for (const foreground of ["#26392d", "#536257", "#68776c"]) {
    assert.ok(
      getContrastRatio(foreground, lightSurface) >= 4.5,
      `${foreground} must reach WCAG AA on ${lightSurface}`
    );
  }
});

test("page titles, helper text, placeholders and admin copy have explicit readable colors", () => {
  assert.match(css, /\.app \.pagetitle h1 \{ color: #203b2c !important;/);
  assert.match(css, /\.app \.pagetitle p \{ color: #536257 !important;/);
  assert.match(css, /::placeholder\s*\{\s*color: #68776c !important;/);
  assert.match(css, /\.app :where\(\[class\*="admin"\]\)/);
  assert.match(css, /Preserve intentional light-on-dark typography/);
});
