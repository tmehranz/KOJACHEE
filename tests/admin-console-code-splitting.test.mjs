import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const admin = await readFile(new URL("../src/components/AdminConsole.tsx", import.meta.url), "utf8");

test("management console is code-split from the public app entry", () => {
  assert.match(app, /const AdminConsole = lazy\(\(\) => import\("\.\/components\/AdminConsole"\)\)/);
  assert.match(app, /<Suspense fallback=\{<MotionLoading label="در حال آماده‌سازی مرکز مدیریت کجاچی/);
  assert.match(app, /<AdminConsole[\s\S]*?defaultSettings=\{defaultSiteSettings\}/);
  assert.doesNotMatch(app, /function AdminConsole\(/);
});

test("management console owns its heavy admin-only modules", () => {
  assert.match(admin, /lazy\(\(\) => import\("\.\/AdminServerCatalog"\)\)/);
  assert.match(admin, /lazy\(\(\) => import\("\.\/AdminOperations"\)\)/);
  assert.match(admin, /savePublicSiteSettings/);
  assert.match(admin, /defaultSettings/);
});
