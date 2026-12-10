import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const planner = await readFile(new URL("../src/components/TripPlannerPage.tsx", import.meta.url), "utf8");

test("cancelled accommodation bookings do not inflate trip costs or paid amounts", () => {
  assert.match(planner, /const activeStays = stays\.filter\(item => item\.status !== "cancelled"\)/);
  assert.match(planner, /const stayCost = activeStays\.reduce/);
  assert.match(planner, /const stayPaidAmount = activeStays\.reduce/);
  assert.match(planner, /const stayRemainingAmount = Math\.max\(0, stayCost - stayPaidAmount\)/);
});

test("paid accommodation is included consistently in total paid trip costs", () => {
  assert.match(planner, /const totalPaidCost = paidCost \+ stayPaidAmount/);
  assert.match(planner, /toman\(totalPaidCost\)/);
  assert.doesNotMatch(planner, /پرداخت‌شده: " \+ toman\(paidCost\)/);
});

test("activity and accommodation dates are checked as real calendar dates", () => {
  assert.match(planner, /isValidDateRange\(activityDate, activityDate\)/);
  assert.match(planner, /!isValidDateRange\(stayCheckIn, stayCheckOut\)/);
});
