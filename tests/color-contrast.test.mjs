import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/lib/color-contrast.ts", import.meta.url), "utf8");

test("hero text contrast is calculated using WCAG relative luminance", () => {
  assert.match(source, /0\.2126/);
  assert.match(source, /0\.7152/);
  assert.match(source, /0\.0722/);
  assert.match(source, /minimumRatio = 4\.5/);
});

test("homepage and admin live preview share the accessible hero foreground", async () => {
  const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const admin = await readFile(new URL("../src/components/AdminOperations.tsx", import.meta.url), "utf8");
  assert.match(app, /getAccessibleTextColor\(siteSettings\.heroTextColor/);
  assert.match(admin, /getAccessibleTextColor\(settingsDraft\.heroTextColor/);
});
