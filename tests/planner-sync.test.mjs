import test from "node:test";
import assert from "node:assert/strict";
import { mergeUserTripPlannerState, normalizeUserTripPlannerState } from "../src/lib/planner-sync.ts";

test("planner cloud snapshot validates and bounds trip, activity, packing and saved destination data", () => {
  const state = normalizeUserTripPlannerState({
    trips: [
      { id:"a", title:"سفر", destinationId:4, startDate:"2026-12-10", endDate:"2026-12-11", notes:"یادداشت", status:"planning", createdAt:"2026-12-09T10:00:00Z", tripType:"camping", transportMode:"car", travelersCount:3, budgetToman:25000000, checklist:[{id:"gear-1",title:"چراغ پیشانی",category:"کمپ و خواب",checked:true},{id:"bad-gear",title:""}], activities:[
        {id:"act-1",title:"بازدید آبشار",date:"2026-12-10",time:"09:30",location:"آبشار",notes:"کفش مناسب",kind:"visit",category:"بازدید",cost:450000,done:false},
        {id:"bad",title:"تاریخ اشتباه",date:"2026-02-30",time:"99:90",cost:-4,done:true}
      ], checklist:[{id:"pack-1",title:"چراغ پیشانی",category:"کمپ و خواب",checked:true},{id:"bad-pack",title:""}], expenses:[{id:"fuel",category:"سوخت",amountToman:900000,note:"مسیر رفت",paid:true},{id:"bad-expense",category:"",amountToman:-5}]},
      { id:"bad", title:"تاریخ اشتباه", startDate:"2026-02-30", endDate:"", notes:"", createdAt:"2026-12-09" },
      { id:"reverse", title:"بازه معکوس", startDate:"2026-12-12", endDate:"2026-12-11", notes:"", createdAt:"2026-12-09" }
    ],
    packingItems:[{id:"x",title:"چراغ",category:"کمپ",checked:true},{id:"",title:"نامعتبر"}],
    savedDestinationIds:[1,1,-2,3,"4"]
  });
  assert.equal(state.trips.length,1);
  assert.equal(state.trips[0].tripType,"camping");
  assert.equal(state.trips[0].travelersCount,3);
  assert.equal(state.trips[0].budgetToman,25000000);
  assert.equal(state.trips[0].activities.length,1);
  assert.equal(state.trips[0].activities[0].cost,450000);
  assert.equal(state.trips[0].checklist.length,1);
  assert.equal(state.trips[0].checklist[0].checked,true);
  assert.equal(state.trips[0].expenses.length,1);
  assert.equal(state.trips[0].expenses[0].paid,true);
  assert.equal(state.trips[0].checklist.length,1);
  assert.equal(state.trips[0].checklist[0].checked,true);
  assert.equal(state.trips[0].checklist.length,1);
  assert.equal(state.trips[0].checklist[0].checked,true);
  assert.equal(state.packingItems.length,1);
  assert.deepEqual(state.savedDestinationIds,[1,3]);
});

test("planner merge preserves local and cloud entries and prefers cloud on ID conflicts", () => {
  const local = normalizeUserTripPlannerState({
    trips:[{id:"same",title:"محلی",createdAt:"2026-12-09T10:00:00Z"},{id:"local",title:"محلی دیگر",createdAt:"2026-12-08T10:00:00Z"}],
    packingItems:[{id:"same",title:"چراغ محلی"},{id:"local",title:"آب"}], savedDestinationIds:[1,2]
  });
  const remote = normalizeUserTripPlannerState({
    trips:[{id:"same",title:"ابری",createdAt:"2026-12-09T11:00:00Z"},{id:"remote",title:"ابری دیگر",createdAt:"2026-12-07T10:00:00Z"}],
    packingItems:[{id:"same",title:"چراغ ابری"},{id:"remote",title:"چادر"}], savedDestinationIds:[2,3]
  });
  const merged = mergeUserTripPlannerState(local,remote);
  assert.equal(merged.trips.length,3);
  assert.equal(merged.trips.find(item=>item.id==="same")?.title,"ابری");
  assert.equal(merged.packingItems.length,3);
  assert.deepEqual(merged.savedDestinationIds,[1,2,3]);
});

test("legacy trip backups migrate estimated budget and itinerary without dropping activities", () => {
  const state = normalizeUserTripPlannerState({
    trips:[{id:"legacy",title:"سفر قدیمی",createdAt:"2026-12-09T10:00:00Z",estimatedBudget:25000000,transport:"خودروی شخصی",accommodation:"اقامتگاه",itinerary:[
      {id:"old-1",title:"بازدید",date:"2026-12-20",time:"10:00",cost:400000,category:"بازدید",notes:"رزرو بلیت",done:true}
    ]}]
  });
  assert.equal(state.trips[0].budgetToman,25000000);
  assert.equal(state.trips[0].transportMode,"car");
  assert.equal(state.trips[0].activities[0].done,true);
  assert.equal(state.trips[0].activities[0].cost,400000);
});
