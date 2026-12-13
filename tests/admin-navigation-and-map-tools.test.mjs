import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const planner = await readFile(new URL("../src/components/TripPlannerPage.tsx", import.meta.url), "utf8");
const admin = await readFile(new URL("../src/components/AdminConsole.tsx", import.meta.url), "utf8");
const operations = await readFile(new URL("../src/components/AdminOperations.tsx", import.meta.url), "utf8");
const map = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");

test("all primary admin control sections are reachable from visible navigation", () => {
  for (const section of ["overview","brand","appearance","home","server","map","operations","seo","backup"]) {
    assert.ok(admin.includes('["' + section + '"'), "missing visible admin tab: " + section);
  }
  assert.match(admin, /section === "map".*MapExplorer adminMode/s);
  assert.match(admin, /section === "server".*AdminServerCatalog/s);
  assert.match(admin, /section === "operations".*AdminOperations/s);
});

test("admin settings can be persisted centrally rather than only in local storage", () => {
  assert.match(admin, /savePublicSiteSettings\(settings\)/);
  assert.match(admin, /ذخیره تنظیمات مرکزی/);
  assert.match(admin, /تنظیمات مرکزی سایت با موفقیت در Supabase ذخیره شد/);
});

test("admin operations tabs persist and restore through URL state", () => {
  assert.match(operations, /adminOperationsTab/);
  assert.match(operations, /searchParams\.set\("adminTab",tab\)/);
  assert.match(operations, /addEventListener\("popstate",onPopState\)/);
});

test("admin distinguishes failed data requests from truly empty datasets", () => {
  assert.match(operations, /setLoadFailures\(failedSections\)/);
  assert.match(operations, /داده خالی به معنی نبود رکورد نیست/);
  assert.match(operations, /admin-load-warning/);
});


test("custom navigation supports one-level nested links on desktop and mobile menus", async () => {
  const data = await readFile(new URL("../src/lib/adminData.ts", import.meta.url), "utf8");
  const operations = await readFile(new URL("../src/components/AdminOperations.tsx", import.meta.url), "utf8");
  assert.match(data, /parentId\?: string/);
  assert.match(operations, /زیرمنوی کدام پیوند اصلی/);
  assert.match(app, /customNavChildren/);
  assert.match(app, /custom-nav-parent/);
  assert.match(app, /custom-nav-subgroup/);
});

test("map offers route swapping, clearing, GPX export and share actions", () => {
  assert.match(map, /const swapRoute=/);
  assert.match(map, /const clearRoute=/);
  assert.match(map, /buildRouteGpx\(/);
  assert.match(map, /navigator\.share/);
  assert.match(map, /جابه‌جایی مبدأ و مقصد/);
  assert.match(map, /دریافت فایل GPX/);
  assert.match(map, /اشتراک‌گذاری مسیر/);
});

test("map persists recent searches and provides selectable recent chips", () => {
  assert.match(map, /kojachee-map-recent-searches-v1/);
  assert.match(map, /addRecentSearch\(queryText/);
  assert.match(map, /جست‌وجوهای اخیر/);
});

test("trip planner sync is account-scoped and the UI explains local/cloud state", async () => {
  assert.match(app, /getUserTripPlannerState/);
  assert.match(app, /saveUserTripPlannerState/);
  assert.match(app, /plannerCloudUserId/);
  assert.match(planner, /planner-sync-status/);
  const adminData = await readFile(new URL("../src/lib/adminData.ts", import.meta.url), "utf8");
  assert.match(adminData, /user_trip_planner_state/);
  assert.match(adminData, /auth\.getUser\(\)/);
  assert.match(adminData, /TextEncoder/);
});

test("trip planner cloud table is owner-only and size-bounded", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261209160000_user_trip_planner_cloud_sync.sql", import.meta.url), "utf8");
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /\(select auth\.uid\(\)\) = user_id/);
  assert.match(migration, /pg_column_size\(state\) <= 262144/);
  assert.doesNotMatch(migration, /to anon/i);
});
