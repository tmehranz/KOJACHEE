import test from "node:test";
import assert from "node:assert/strict";
import { mergeUserTripPlannerState, normalizeUserTripPlannerState } from "../src/lib/planner-sync.ts";

test("planner cloud snapshot validates and bounds trip, packing and saved destination data", () => {
  const state = normalizeUserTripPlannerState({
    trips: [
      { id:"a", title:"سفر", destinationId:4, startDate:"2026-12-10", endDate:"2026-12-11", notes:"یادداشت", status:"planning", createdAt:"2026-12-09T10:00:00Z" },
      { id:"bad", title:"تاریخ اشتباه", startDate:"2026-02-30", endDate:"", notes:"", createdAt:"2026-12-09" },
      { id:"reverse", title:"بازه معکوس", startDate:"2026-12-12", endDate:"2026-12-11", notes:"", createdAt:"2026-12-09" }
    ],
    packingItems:[{id:"x",title:"چراغ",category:"کمپ",checked:true},{id:"",title:"نامعتبر"}],
    savedDestinationIds:[1,1,-2,3,"4"]
  });
  assert.equal(state.trips.length,1);
  assert.equal(state.packingItems.length,1);
  assert.deepEqual(state.savedDestinationIds,[1,3]);
});

test("planner merge preserves local and cloud entries and prefers cloud on ID conflicts", () => {
  const local = normalizeUserTripPlannerState({
    trips:[{id:"same",title:"محلی",createdAt:"2026-12-09T10:00:00Z"},{id:"local",title:"محلی دیگر",createdAt:"2026-12-08T10:00:00Z"}],
    packingItems:[{id:"same",title:"چراغ محلی"},{id:"local",title:"آب"}],
    savedDestinationIds:[1,2]
  });
  const remote = normalizeUserTripPlannerState({
    trips:[{id:"same",title:"ابری",createdAt:"2026-12-09T11:00:00Z"},{id:"remote",title:"ابری دیگر",createdAt:"2026-12-07T10:00:00Z"}],
    packingItems:[{id:"same",title:"چراغ ابری"},{id:"remote",title:"چادر"}],
    savedDestinationIds:[2,3]
  });
  const merged = mergeUserTripPlannerState(local,remote);
  assert.equal(merged.trips.length,3);
  assert.equal(merged.trips.find(item=>item.id==="same")?.title,"ابری");
  assert.equal(merged.packingItems.length,3);
  assert.deepEqual(merged.savedDestinationIds,[1,2,3]);
});

test("planner snapshots preserve safe itinerary, budget and trip logistics", () => {
  const state = normalizeUserTripPlannerState({
    trips: [{
      id: "itinerary-1", title: "سفر برنامه‌ریزی‌شده", startDate: "2026-12-20", endDate: "2026-12-22",
      estimatedBudget: 25000000, transport: "خودروی شخصی", accommodation: "اقامتگاه بوم‌گردی",
      itinerary: [
        { id: "a1", title: "بازدید آبشار", date: "2026-12-20", time: "09:30", cost: 450000, category: "بازدید", notes: "بلیط ورودی", done: false },
        { id: "bad", title: "تاریخ نامعتبر", date: "2026-02-30", time: "99:90", cost: -4, done: true },
        { id: "a2", title: "شام", date: "2026-12-21", time: "20:00", cost: 900000, category: "غذا", notes: "", done: true }
      ]
    }]
  });
  assert.equal(state.trips[0].estimatedBudget, 25000000);
  assert.equal(state.trips[0].transport, "خودروی شخصی");
  assert.equal(state.trips[0].accommodation, "اقامتگاه بوم‌گردی");
  assert.equal(state.trips[0].itinerary.length, 2);
  assert.equal(state.trips[0].itinerary[0].time, "09:30");
  assert.equal(state.trips[0].itinerary[1].done, true);
});

test("legacy planner snapshots remain compatible with advanced trip fields", () => {
  const state = normalizeUserTripPlannerState({
    trips: [{ id: "legacy", title: "سفر قدیمی", createdAt: "2026-12-09T10:00:00Z" }]
  });
  assert.equal(state.trips[0].estimatedBudget, 0);
  assert.equal(state.trips[0].transport, "خودروی شخصی");
  assert.deepEqual(state.trips[0].itinerary, []);
});
