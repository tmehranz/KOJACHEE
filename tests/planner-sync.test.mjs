import test from "node:test";
import assert from "node:assert/strict";
import { calculateTripMemberBalances, calculateTripSettlements, mergeUserTripPlannerState, normalizeUserTripPlannerState, splitTripExpense } from "../src/lib/planner-sync.ts";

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
  assert.equal(state.trips[0].expenses[0].paid,false);
  assert.equal(state.trips[0].expenses[0].paidByMemberId,"");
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

test("planner merge keeps the newest local or cloud edit instead of always preferring cloud", () => {
  const local = normalizeUserTripPlannerState({
    trips:[{id:"trip-conflict",title:"ویرایش تازه محلی",createdAt:"2026-12-10T12:00:00Z",updatedAt:"2026-12-10T12:30:00Z"}],
    packingItems:[{id:"item-conflict",title:"چراغ جدید محلی",createdAt:"2026-12-10T12:00:00Z",updatedAt:"2026-12-10T12:30:00Z"}],
    savedDestinationIds:[7]
  });
  const remote = normalizeUserTripPlannerState({
    trips:[{id:"trip-conflict",title:"نسخه قدیمی ابری",createdAt:"2026-12-10T11:00:00Z",updatedAt:"2026-12-10T11:15:00Z"}],
    packingItems:[{id:"item-conflict",title:"چراغ قدیمی ابری",createdAt:"2026-12-10T11:00:00Z",updatedAt:"2026-12-10T11:15:00Z"}],
    savedDestinationIds:[8]
  });
  const merged = mergeUserTripPlannerState(local, remote);
  assert.equal(merged.trips.find(item => item.id === "trip-conflict")?.title, "ویرایش تازه محلی");
  assert.equal(merged.packingItems.find(item => item.id === "item-conflict")?.title, "چراغ جدید محلی");
  assert.deepEqual(merged.savedDestinationIds, [7, 8]);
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

test("expense splitting excludes selected travelers and distributes every toman without rounding loss", () => {
  const members = [
    {id:"m1",name:"سارا",gender:"female",ageGroup:"adult",createdAt:"2026-12-10T10:00:00Z",updatedAt:"2026-12-10T10:00:00Z"},
    {id:"m2",name:"علی",gender:"male",ageGroup:"adult",createdAt:"2026-12-10T10:00:00Z",updatedAt:"2026-12-10T10:00:00Z"},
    {id:"m3",name:"آوا",gender:"female",ageGroup:"child",createdAt:"2026-12-10T10:00:00Z",updatedAt:"2026-12-10T10:00:00Z"}
  ];
  const expense = {id:"e1",title:"ناهار",category:"خوراک",amountToman:1001,note:"",descriptionKey:"children",paid:true,paidByMemberId:"m1",excludedMemberIds:["m2"],createdAt:"2026-12-10T11:00:00Z",updatedAt:"2026-12-10T11:00:00Z"};
  const shares = splitTripExpense(expense,members);
  assert.deepEqual(shares,[{memberId:"m1",amountToman:501},{memberId:"m3",amountToman:500}]);
  assert.equal(shares.reduce((sum,item)=>sum+item.amountToman,0),expense.amountToman);
  const balances = calculateTripMemberBalances(members,[expense]);
  assert.equal(balances.find(item=>item.id==="m1")?.balance,-500);
  assert.equal(balances.find(item=>item.id==="m2")?.share,0);
  assert.equal(balances.find(item=>item.id==="m3")?.balance,500);
});

test("planner normalization preserves participant gender, age group, expense exclusions and audit times", () => {
  const state = normalizeUserTripPlannerState({trips:[{
    id:"family",title:"سفر خانوادگی",createdAt:"2026-12-10T08:00:00Z",updatedAt:"2026-12-10T09:00:00Z",travelersCount:2,
    members:[
      {id:"adult",name:"مینا",gender:"female",ageGroup:"adult",createdAt:"2026-12-10T08:01:00Z",updatedAt:"2026-12-10T08:02:00Z"},
      {id:"child",name:"آراد",gender:"male",ageGroup:"child",createdAt:"2026-12-10T08:03:00Z",updatedAt:"2026-12-10T08:04:00Z"}
    ],
    expenses:[{id:"meal",title:"ناهار",category:"خوراک",amountToman:500000,note:"",descriptionKey:"children",paid:true,paidByMemberId:"adult",excludedMemberIds:["adult"],createdAt:"2026-12-10T10:00:00Z",updatedAt:"2026-12-10T10:30:00Z"}]
  }]});
  const trip = state.trips[0];
  assert.equal(trip.members[0].gender,"female");
  assert.equal(trip.members[1].ageGroup,"child");
  assert.equal(trip.expenses[0].title,"ناهار");
  assert.deepEqual(trip.expenses[0].excludedMemberIds,["adult"]);
  assert.equal(trip.expenses[0].updatedAt,"2026-12-10T10:30:00Z");
  assert.equal(trip.updatedAt,"2026-12-10T09:00:00Z");
});

test("optional child half-share mode uses age groups and still allocates the exact total", () => {
  const members = [
    {id:"a1",name:"بزرگسال اول",gender:"female",ageGroup:"adult",createdAt:"2026-12-10",updatedAt:"2026-12-10"},
    {id:"a2",name:"بزرگسال دوم",gender:"male",ageGroup:"adult",createdAt:"2026-12-10",updatedAt:"2026-12-10"},
    {id:"c1",name:"کودک",gender:"unspecified",ageGroup:"child",createdAt:"2026-12-10",updatedAt:"2026-12-10"}
  ];
  const expense = {amountToman:1001,excludedMemberIds:[],splitMode:"child_half"};
  const shares = splitTripExpense(expense,members);
  assert.deepEqual(shares,[{memberId:"a1",amountToman:401},{memberId:"a2",amountToman:400},{memberId:"c1",amountToman:200}]);
  assert.equal(shares.reduce((sum,item)=>sum+item.amountToman,0),1001);
});

test("settlement suggestions minimize transfers between debtors and creditors", () => {
  const members = [
    {id:"a",name:"آوا",gender:"female",ageGroup:"adult",createdAt:"2026-12-10",updatedAt:"2026-12-10"},
    {id:"b",name:"بهرام",gender:"male",ageGroup:"adult",createdAt:"2026-12-10",updatedAt:"2026-12-10"},
    {id:"c",name:"سارا",gender:"female",ageGroup:"adult",createdAt:"2026-12-10",updatedAt:"2026-12-10"}
  ];
  const expenses = [{amountToman:900,excludedMemberIds:[],splitMode:"equal",paid:true,paidByMemberId:"a"}];
  const result = calculateTripSettlements(members,expenses);
  assert.deepEqual(result.map(item=>[item.fromMemberId,item.toMemberId,item.amountToman]),[["b","a",300],["c","a",300]]);
});

test("planner supports large group rosters up to the documented safety limit", () => {
  const state = normalizeUserTripPlannerState({trips:[{id:"large",title:"تور گروهی",travelersCount:500,createdAt:"2026-12-10T10:00:00Z"}]});
  assert.equal(state.trips[0].members.length,500);
  assert.equal(state.trips[0].travelersCount,500);
});

test("planner tombstones prevent deleted trips and packing items from being resurrected by stale cloud snapshots", () => {
  const local = normalizeUserTripPlannerState({
    trips: [], packingItems: [], savedDestinationIds: [],
    deletedTrips: [{ id: "trip-gone", deletedAt: "2026-12-10T12:00:00Z" }],
    deletedPackingItems: [{ id: "item-gone", deletedAt: "2026-12-10T12:05:00Z" }]
  });
  const staleRemote = normalizeUserTripPlannerState({
    trips: [{ id: "trip-gone", title: "نسخه قدیمی", createdAt: "2026-12-10T10:00:00Z", updatedAt: "2026-12-10T11:00:00Z" }],
    packingItems: [{ id: "item-gone", title: "چراغ قدیمی", createdAt: "2026-12-10T10:00:00Z", updatedAt: "2026-12-10T11:30:00Z" }],
    savedDestinationIds: []
  });
  const merged = mergeUserTripPlannerState(local, staleRemote);
  assert.equal(merged.trips.length, 0);
  assert.equal(merged.packingItems.length, 0);
  assert.equal(merged.deletedTrips[0].id, "trip-gone");
  assert.equal(merged.deletedPackingItems[0].id, "item-gone");
});

test("planner merge permits an intentional newer restore while retaining deletion history", () => {
  const deleted = normalizeUserTripPlannerState({
    trips: [], packingItems: [], savedDestinationIds: [],
    deletedTrips: [{ id: "trip-restore", deletedAt: "2026-12-10T10:00:00Z" }]
  });
  const restored = normalizeUserTripPlannerState({
    trips: [{ id: "trip-restore", title: "نسخه بازیابی‌شده", createdAt: "2026-12-10T10:00:00Z", updatedAt: "2026-12-10T11:00:00Z" }],
    packingItems: [], savedDestinationIds: []
  });
  const merged = mergeUserTripPlannerState(deleted, restored);
  assert.equal(merged.trips.length, 1);
  assert.equal(merged.trips[0].title, "نسخه بازیابی‌شده");
  assert.equal(merged.deletedTrips.length, 1);
});


test("trip tasks can be assigned to members, filter today's work, and clear orphaned assignees safely", () => {
  const state = normalizeUserTripPlannerState({ trips: [{
    id: "assigned-trip", title: "سفر گروهی", createdAt: "2026-12-10T08:00:00Z",
    members: [{ id: "m-1", name: "سارا", gender: "female", ageGroup: "adult", createdAt: "2026-12-10T08:00:00Z", updatedAt: "2026-12-10T08:00:00Z" }],
    tasks: [
      { id: "task-assigned", title: "رزرو اقامتگاه", assignedMemberId: "m-1", priority: "high", dueDate: "2026-12-11", createdAt: "2026-12-10T08:00:00Z" },
      { id: "task-orphan", title: "خرید آب", assignedMemberId: "missing-member", createdAt: "2026-12-10T08:00:00Z" },
      { id: "task-legacy", title: "بررسی خودرو", createdAt: "2026-12-10T08:00:00Z" }
    ]
  }]});
  const tasks = state.trips[0].tasks;
  assert.equal(tasks.find(task => task.id === "task-assigned")?.assignedMemberId, "m-1");
  assert.equal(tasks.find(task => task.id === "task-orphan")?.assignedMemberId, "");
  assert.equal(tasks.find(task => task.id === "task-legacy")?.assignedMemberId, "");
  assert.equal(tasks.find(task => task.id === "task-assigned")?.priority, "high");
});

test("task assignment and workload filters are exposed in the trip task workspace", async () => {
  const { readFile } = await import("node:fs/promises");
  const planner = await readFile(new URL("../src/components/TripPlannerPage.tsx", import.meta.url), "utf8");
  for (const marker of ["taskAssignedMemberId", "assignedMemberId: taskAssignedMemberId", "taskAssigneeFilter", "todayTaskCount", "taskMemberWorkload", "مسئول انجام", "تقسیم کار اعضا"]) {
    assert.ok(planner.includes(marker), "missing task ownership feature: " + marker);
  }
});


test("stay payment tracking clamps paid amounts and remains backward compatible", () => {
  const state = normalizeUserTripPlannerState({ trips: [{
    id: "stay-payment", title: "سفر", createdAt: "2026-12-10T08:00:00Z",
    stays: [
      { id: "deposit", title: "اقامتگاه", amountToman: 12000000, paidAmountToman: 3500000, createdAt: "2026-12-10T08:00:00Z" },
      { id: "legacy-stay", title: "کمپ", amountToman: 2000000, createdAt: "2026-12-10T08:00:00Z" },
      { id: "overpaid", title: "ویلا", amountToman: 1000000, paidAmountToman: 5000000, createdAt: "2026-12-10T08:00:00Z" }
    ]
  }]});
  const stays = state.trips[0].stays;
  assert.equal(stays.find(stay=>stay.id==="deposit")?.paidAmountToman,3500000);
  assert.equal(stays.find(stay=>stay.id==="legacy-stay")?.paidAmountToman,0);
  assert.equal(stays.find(stay=>stay.id==="overpaid")?.paidAmountToman,1000000);
});


test("recorded member-to-member settlements reduce outstanding balances and can be reversed", () => {
  const members = [
    {id:"payer",name:"پرداخت‌کننده",gender:"unspecified",ageGroup:"adult",createdAt:"2026-12-10T08:00:00Z",updatedAt:"2026-12-10T08:00:00Z"},
    {id:"debtor",name:"بدهکار",gender:"unspecified",ageGroup:"adult",createdAt:"2026-12-10T08:00:00Z",updatedAt:"2026-12-10T08:00:00Z"},
    {id:"other",name:"عضو سوم",gender:"unspecified",ageGroup:"adult",createdAt:"2026-12-10T08:00:00Z",updatedAt:"2026-12-10T08:00:00Z"}
  ];
  const expenses = [{id:"meal",title:"ناهار",category:"خوراک",amountToman:900,paid:true,paidByMemberId:"payer",excludedMemberIds:[],splitMode:"equal",createdAt:"2026-12-10T08:00:00Z",updatedAt:"2026-12-10T08:00:00Z"}];
  const payment = {id:"settle-1",fromMemberId:"debtor",toMemberId:"payer",amountToman:200,paidAt:"2026-12-10T12:00:00Z",notes:"",createdAt:"2026-12-10T12:00:00Z"};
  const balances = calculateTripMemberBalances(members,expenses,[payment]);
  assert.equal(balances.find(member=>member.id==="debtor")?.balance,100);
  assert.equal(balances.find(member=>member.id==="payer")?.balance,-400);
  const remaining = calculateTripSettlements(members,expenses,[payment]);
  assert.equal(remaining.reduce((sum,item)=>sum+item.amountToman,0),400);
});

test("settlement payment records normalize only valid members and preserve old trip backups", () => {
  const state = normalizeUserTripPlannerState({trips:[{
    id:"settlement-trip",title:"سفر",createdAt:"2026-12-10T08:00:00Z",
    members:[
      {id:"a",name:"آ",createdAt:"2026-12-10T08:00:00Z"},
      {id:"b",name:"ب",createdAt:"2026-12-10T08:00:00Z"}
    ],
    settlementPayments:[
      {id:"valid",fromMemberId:"a",toMemberId:"b",amountToman:500,paidAt:"2026-12-10T12:00:00Z"},
      {id:"orphan",fromMemberId:"missing",toMemberId:"b",amountToman:200,paidAt:"2026-12-10T12:00:00Z"},
      {id:"bad",fromMemberId:"a",toMemberId:"a",amountToman:100,paidAt:"2026-12-10T12:00:00Z"}
    ]
  }]});
  assert.equal(state.trips[0].settlementPayments.length,1);
  assert.equal(state.trips[0].settlementPayments[0].id,"valid");
});


test("legacy generated trip members remain valid task assignees and settlement participants", () => {
  const state = normalizeUserTripPlannerState({ trips: [{
    id: "legacy-generated-members", title: "سفر قدیمی", travelersCount: 2,
    createdAt: "2026-12-10T08:00:00Z",
    tasks: [{
      id: "legacy-task", title: "رزرو اقامت", assignedMemberId: "legacy-generated-members-member-1",
      createdAt: "2026-12-10T08:10:00Z"
    }],
    settlementPayments: [{
      id: "legacy-settlement", fromMemberId: "legacy-generated-members-member-1",
      toMemberId: "legacy-generated-members-member-2", amountToman: 500,
      paidAt: "2026-12-10T12:00:00Z", createdAt: "2026-12-10T12:00:00Z"
    }]
  }]});
  const trip = state.trips[0];
  assert.equal(trip.members.length, 2);
  assert.equal(trip.tasks[0].assignedMemberId, trip.members[0].id);
  assert.equal(trip.settlementPayments.length, 1);
  assert.equal(trip.settlementPayments[0].fromMemberId, trip.members[0].id);
  assert.equal(trip.settlementPayments[0].toMemberId, trip.members[1].id);
});


test("planner normalization removes duplicate participant IDs and sanitizes expense references", () => {
  const state = normalizeUserTripPlannerState({ trips: [{
    id: "finance-refs", title: "سفر", travelersCount: 2, createdAt: "2026-12-10T08:00:00Z",
    members: [
      { id: "member-a", name: "عضو اول", createdAt: "2026-12-10T08:00:00Z" },
      { id: "member-a", name: "عضو تکراری", createdAt: "2026-12-10T08:01:00Z" },
      { id: "member-b", name: "عضو دوم", createdAt: "2026-12-10T08:02:00Z" }
    ],
    expenses: [
      { id: "valid", category: "خوراک", amountToman: 900, paid: true, paidByMemberId: "member-a", excludedMemberIds: ["member-b", "missing", "member-b"], createdAt: "2026-12-10T09:00:00Z" },
      { id: "valid", category: "خوراک تکراری", amountToman: 5000, paid: true, paidByMemberId: "member-b", excludedMemberIds: [], createdAt: "2026-12-10T09:05:00Z" },
      { id: "orphan-payer", category: "سوخت", amountToman: 600, paid: true, paidByMemberId: "missing", excludedMemberIds: ["member-a"], createdAt: "2026-12-10T09:10:00Z" }
    ]
  }]});
  const trip = state.trips[0];
  assert.deepEqual(trip.members.map(member => member.id), ["member-a", "member-b"]);
  assert.equal(trip.travelersCount, 2);
  assert.equal(trip.expenses.length, 2);
  assert.equal(trip.expenses[0].amountToman, 900);
  assert.equal(trip.expenses[0].paidByMemberId, "member-a");
  assert.deepEqual(trip.expenses[0].excludedMemberIds, ["member-b"]);
  assert.equal(trip.expenses[1].paidByMemberId, "");
  assert.equal(trip.expenses[1].paid, false);
  assert.deepEqual(trip.expenses[1].excludedMemberIds, ["member-a"]);
  const balances = calculateTripMemberBalances(trip.members, trip.expenses);
  assert.equal(balances.find(member => member.id === "member-a")?.paid, 900);
});


test("duplicate settlement payment IDs are applied only once to member balances", () => {
  const state = normalizeUserTripPlannerState({ trips: [{
    id: "duplicate-settlements", title: "سفر", createdAt: "2026-12-10T08:00:00Z",
    members: [
      { id: "a", name: "عضو الف", createdAt: "2026-12-10T08:00:00Z" },
      { id: "b", name: "عضو ب", createdAt: "2026-12-10T08:00:00Z" }
    ],
    settlementPayments: [
      { id: "same-payment", fromMemberId: "a", toMemberId: "b", amountToman: 700, paidAt: "2026-12-10T12:00:00Z" },
      { id: "same-payment", fromMemberId: "a", toMemberId: "b", amountToman: 700, paidAt: "2026-12-10T12:00:00Z" }
    ]
  }]});
  assert.equal(state.trips[0].settlementPayments.length, 1);
  assert.equal(state.trips[0].settlementPayments[0].amountToman, 700);
});
