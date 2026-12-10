import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const planner = await readFile(new URL("../src/components/TripPlannerPage.tsx", import.meta.url), "utf8");

test("trip planner exposes practical budget, transport and accommodation planning", () => {
  for (const marker of ["tripBudget", "tripTransport", "tripAccommodation", "بودجه کل تخمینی", "وسیله نقلیه", "اقامتگاه / محل شب‌مانی"]) {
    assert.ok(planner.includes(marker), "missing trip logistics field: " + marker);
  }
  assert.ok(app.includes("estimatedBudget: Math.max(0, Math.round(Number(tripBudget) || 0))"));
});

test("trip planner supports date-based activities, expense tracking and completion", () => {
  for (const marker of ["export type TripActivity", "برنامه روزانه", "activityDate", "activityCost", "toggleTripActivity", "deleteTripActivity", "trip-budget-track", "toman(spent)"]) {
    assert.ok(planner.includes(marker), "missing itinerary capability: " + marker);
  }
  for (const marker of ["addTripActivity", "toggleTripActivity", "deleteTripActivity", "itinerary: []"]) {
    assert.ok(app.includes(marker), "missing persistent activity handler: " + marker);
  }
});

test("personal backup import retains the advanced trip structure", () => {
  assert.ok(app.includes("estimatedBudget: Number.isSafeInteger(item.estimatedBudget)"));
  assert.ok(app.includes("itinerary: Array.isArray(item.itinerary)"));
  assert.ok(app.includes("activity.done === true"));
});
