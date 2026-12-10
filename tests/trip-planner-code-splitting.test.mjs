import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const planner = await readFile(new URL("../src/components/TripPlannerPage.tsx", import.meta.url), "utf8");

test("personal trip planner is lazy-loaded and retains trip and packing workflows", () => {
  assert.ok(app.includes('const TripPlannerPage = lazy(() => import("./components/TripPlannerPage")'));
  assert.ok(app.includes("<Suspense fallback={<section className=\"auth-gate\" role=\"status\">در حال بارگذاری برنامه‌ریز سفر"));
  for (const marker of ["export type TripPlan", "export type PackingItem", "addPackingItem", "togglePackingItem", "createTrip", "changeTripStatus", "exportBackup", "importBackup", "savedContent"]) {
    assert.ok(planner.includes(marker), "missing trip planner contract: " + marker);
  }
  assert.ok(!app.includes('tab === "trips" && <>'));
});
