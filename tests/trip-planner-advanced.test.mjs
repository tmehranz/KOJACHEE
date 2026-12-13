import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const planner = await readFile(new URL("../src/components/TripPlannerPage.tsx", import.meta.url), "utf8");
const adminData = await readFile(new URL("../src/lib/adminData.ts", import.meta.url), "utf8");
const sync = await readFile(new URL("../src/lib/planner-sync.ts", import.meta.url), "utf8");

test("trip workspace captures trip type, transport, party size and target budget", () => {
  for (const marker of ["tripType", "transportMode", "travelersCount", "budgetToman", "نوع سفر", "وسیله جابه‌جایی", "تعداد هم‌سفران", "بودجه کل"]) {
    assert.ok(planner.includes(marker), "missing trip setup field: " + marker);
  }
  for (const marker of ["tripType, transportMode, travelersCount", "budgetToman: budget", "activities: [], expenses: []"]) {
    assert.ok(app.includes(marker), "missing trip creation data: " + marker);
  }
});

test("each trip supports a day-by-day agenda and place-specific activity details", () => {
  for (const marker of ["trip-itinerary-panel", "زمان‌بندی روزانه", "activityDate, setActivityDate", "activityLocation, setActivityLocation", "activityKind, setActivityKind", "trip-agenda-day", "removeActivity"]) {
    assert.ok(planner.includes(marker), "missing itinerary capability: " + marker);
  }
  assert.ok(planner.includes("updateTrip({ ...trip, activities:"));
  assert.ok(planner.includes("item.done ? \"is-done\""));
  assert.ok(planner.includes("function isValidDateRange(start: string, end: string)"));
  assert.ok(planner.includes("/^\\d{4}-\\d{2}-\\d{2}$/.test(value)"));
});

test("trip itinerary exports a standards-based calendar file for phone calendar apps", () => {
  for (const marker of ["function exportTripCalendar(trip: TripPlan)", "BEGIN:VCALENDAR", "BEGIN:VEVENT", "TZID=Asia/Tehran", "DTSTART;TZID=Asia/Tehran:", "text/calendar;charset=utf-8", "دانلود تقویم"]) {
    assert.ok(planner.includes(marker), "missing calendar export contract: " + marker);
  }
  assert.ok(planner.includes("escapeCalendarText"));
});

test("trip expense ledger tracks categories, paid state, budget and per-person allocation", () => {
  for (const marker of ["TripExpense", "expenseCategories", "amountToman", "paidCost", "مدیریت مالی سفر", "بودجه باقی‌مانده", "سهم بودجه هر نفر", "trip-expense-list"]) {
    assert.ok(planner.includes(marker), "missing expense feature: " + marker);
  }
  assert.ok(planner.includes("updateTrip({ ...trip, expenses:"));
  assert.ok(sync.includes("expenses: TripExpense[]"));
  assert.ok(sync.includes("normalizeExpense"));
});

test("trip profile can be edited without invalidating scheduled activities", () => {
  for (const marker of ["ویرایش مشخصات", "saveTripDetails", "trip-edit-form", "editStart", "editEnd", "با فعالیت‌های ثبت‌شده تداخل دارد"]) {
    assert.ok(planner.includes(marker), "missing trip profile editor capability: " + marker);
  }
});

test("each trip has its own equipment and task checklist", () => {
  for (const marker of ["چک‌لیست وسایل و کارها", "addChecklistItem", "toggleChecklistItem", "deleteChecklistItem", "trip-checklist-panel", "checklistDone"]) {
    assert.ok(planner.includes(marker), "missing trip-specific checklist feature: " + marker);
  }
  assert.ok(sync.includes("checklist: TripChecklistItem[]"));
  assert.ok(sync.includes("normalizeChecklistItem"));
});

test("new trips start with a blank user-owned checklist and independent task/stay collections", () => {
  assert.ok(app.includes("checklist: [], tasks: [], stays: []"));
  assert.ok(app.includes("const defaultPackingItems: PackingItem[] = [];"));
  assert.ok(sync.includes("tasks: TripTask[]"));
  assert.ok(sync.includes("stays: TripStay[]"));
});

test("trip däng supports named travelers, gender, age group, payer and per-expense exclusions", () => {
  for (const marker of ["trip-members-panel", "memberGender", "memberAgeGroup", "paidByMemberId", "excludedMemberIds", "افراد مشمول این هزینه", "calculateTripMemberBalances", "calculateTripSettlements", "trip-settlement-panel", "child_half", "ثبت و تقسیم دنگ"]) {
    assert.ok(planner.includes(marker), "missing trip däng capability: " + marker);
  }
  assert.ok(sync.includes("export function splitTripExpense"));
  assert.ok(sync.includes("export function calculateTripMemberBalances"));
  assert.ok(sync.includes("members: TripMember[]"));
});

test("trip finances show total expense composition with category percentages and a donut chart", () => {
  for (const marker of ["trip-cost-chart", "trip-donut", "trip-cost-legend", "chartGradient", "chartTotal", "ترکیب هزینه‌ها بر اساس دسته"]) {
    assert.ok(planner.includes(marker), "missing expense analytics: " + marker);
  }
});

test("trip notes and optional details are collapsible across setup, activities and expenses", () => {
  for (const marker of ["trip-note-dropdown", "توضیحات تکمیلی، رزروها و نکات ایمنی", "توضیحات اجرایی (اختیاری)", "trip-expense-extra", "توضیحات تکمیلی هزینه"]) {
    assert.ok(planner.includes(marker), "missing expandable notes: " + marker);
  }
});

test("equipment categories appear only in the add workflow and products are user-created", () => {
  for (const marker of ["PackingCategoryGroup", "showPackingAdd && <form", "p.packingCategories.map(category", "Array.from(new Set(p.packingItems.map(item=>item.category)))"]) {
    assert.ok(planner.includes(marker), "missing user-created equipment workflow: " + marker);
  }
  assert.ok(app.includes("const defaultPackingItems: PackingItem[] = [];"));
  assert.ok(!app.includes('id: "pack-tent"'));
});

test("trip, participant, expense, activity and checklist records retain audit timestamps", () => {
  for (const marker of ["createdAt: new Date().toISOString()", "updatedAt: new Date().toISOString()", "trip-record-time", "trip-record-audit"]) {
    assert.ok(planner.includes(marker) || app.includes(marker), "missing audit timestamp: " + marker);
  }
  for (const marker of ["createdAt: string", "updatedAt: string", "safeTimestamp"]) {
    assert.ok(sync.includes(marker), "missing normalized timestamp field: " + marker);
  }
});

test("local and cloud persistence normalize older trip records and keep advanced fields", () => {
  assert.ok(app.includes("normalizeUserTripPlannerState({ trips: modern }).trips"));
  assert.ok(app.includes("saveUserTripPlannerState({trips,packingItems,savedDestinationIds:saved,deletedTrips,deletedPackingItems})"));
  assert.ok(app.includes("updateTrip={updateTrip}"));
  assert.ok(app.includes("const updateTrip = (updated: TripPlan)"));
});

test("personal backup import restores activities and expenses through the same safe schema", () => {
  assert.ok(app.includes("const normalizedBackup = normalizeUserTripPlannerState({"));
  assert.ok(app.includes("const importedTrips: TripPlan[] = normalizedBackup.trips.map"));
  assert.ok(sync.includes("const expenses = Array.isArray(item.expenses)"));
});


test("cloud planner writes reconcile against the latest remote snapshot before upsert", () => {
  assert.ok(adminData.includes('select("state,version").eq("user_id", user.id).maybeSingle()'));
  assert.ok(adminData.includes('db.rpc("save_user_trip_planner_state"'));
  assert.ok(adminData.includes("p_expected_version: current?.version ?? 0"));
  assert.ok(adminData.includes("for (let attempt = 0; attempt < 5; attempt++)"));
  assert.ok(adminData.includes("mergeUserTripPlannerState(candidate, current.state)"));
});


test("planner history can be listed and restored with an atomic version check", () => {
  assert.ok(adminData.includes('from("user_trip_planner_history")'));
  assert.ok(adminData.includes("listUserTripPlannerHistory"));
  assert.ok(adminData.includes("restoreUserTripPlannerHistory"));
  assert.ok(adminData.includes("p_expected_version: Number(current.version)"));
  assert.ok(app.includes("restorePlannerHistory"));
  assert.ok(planner.includes("planner-history-list"));
  assert.ok(planner.includes("تا ۲۰ نسخه قبلی"));
});

test("trip workspace panels are controlled by the page-level independent tabs", () => {
  for (const marker of ['workspaceTab: "overview" | "members" | "deng" | "expenses" | "itinerary" | "route"', 'activeWorkspaceTab === "members"', 'activeWorkspaceTab === "expenses"', 'activeWorkspaceTab === "itinerary"', 'activeWorkspaceTab === "checklist"', 'activeWorkspaceTab === "overview"', '["members","اعضا و گروه‌ها"', 'financeView', 'onWorkspaceTabChange', 'دنگ و تسویه', 'activeWorkspaceTab === "deng"']) {
    assert.ok(planner.includes(marker), "missing page-level workspace integration: " + marker);
  }
});

test("expense ledger captures occurrence date, payment channel, merchant and receipt reference", () => {
  for (const marker of ["expenseDate", "expensePaymentMethod", "expenseVendor", "expenseReference", "تاریخ وقوع هزینه", "روش پرداخت", "فروشگاه / ارائه‌دهنده", "شماره رسید / پیگیری"]) {
    assert.ok(planner.includes(marker), "missing expense detail UI field: " + marker);
  }
  for (const marker of ["expenseDate?: string", "paymentMethod?:", "vendor?: string", "reference?: string", "isValidIsoDate(item.expenseDate)"]) {
    assert.ok(sync.includes(marker), "missing normalized expense field: " + marker);
  }
});


test("سفر من exposes independent top-level workspaces for every requested domain", () => {
  for (const label of ["پرونده‌ها","اعضا و گروه‌ها","دفتر مالی","برنامه و زمان‌بندی","مسیر و توقف‌ها","وسایل و تجهیزات","کارها و یادآورها","رزروها و اقامت","گزارش‌ها","ذخیره و پشتیبان"]) {
    assert.ok(planner.includes(label), "missing top-level workspace: " + label);
  }
  assert.ok(planner.includes('activePlannerTab === "backup"'));
  assert.ok(planner.includes('activePlannerTab === "equipment"'));
  assert.ok(planner.includes('workspaceTab={workspaceTab}'));
  assert.ok(planner.includes('item.checked ? "داریمش" : "باید تهیه کنم"'));
});


test("trip equipment checklist can be filtered by available and missing status without changing item records", () => {
  for (const marker of ["checklistStatusFilter", "filteredChecklist", "فیلتر وضعیت وسایل", "داریمش (", "نداریمش (", 'setChecklistStatusFilter("have")', 'setChecklistStatusFilter("missing")', 'aria-pressed={checklistStatusFilter === "have"}']) {
    assert.ok(planner.includes(marker), "missing equipment status filter capability: " + marker);
  }
});


test("سفر من opens as a button-based launcher with no module tabs or forms expanded by default", () => {
  assert.ok(planner.includes('useState<"home" | "trips"'), "planner must open on the home launcher");
  assert.ok(planner.includes('activePlannerTab === "home" && <section className="planner-home-menu"'), "home launcher must be present");
  assert.ok(planner.includes("planner-home-card"), "each module must be opened by a button");
  assert.ok(planner.includes("بازگشت به منوی سفر من"), "modules need a clear button-based return path");
  assert.ok(planner.includes("showTripCreate && <form"), "trip creation fields must stay collapsed until requested");
  assert.ok(!planner.includes('className="planner-main-tabs"'), "tab strip must be removed");
});

test("trip tasks and accommodation bookings have separate normalized data and UI", () => {
  for (const marker of ["TripTask", "TripStay", "normalizeTask", "normalizeStay", "tasks: TripTask[]", "stays: TripStay[]"]) assert.ok(sync.includes(marker), "missing normalized entity: "+marker);
  for (const marker of ["addTask", "updateTask", "addStay", "updateStay", "ثبت رزرو یا اقامت", "افزودن کار یا یادآور"]) assert.ok(planner.includes(marker), "missing independent workflow: "+marker);
});

test("trip reports include operational charts and downloadable text output", () => {
  for (const marker of ["planner-report-charts", "ترکیب هزینه‌ها", "وضعیت چک‌لیست وسایل", "کارها و یادآورها", "وضعیت رزروها", "exportTripReport", "text/plain;charset=utf-8", "دریافت نسخه نوشتاری گزارش"]) assert.ok(planner.includes(marker), "missing report feature: "+marker);
});


test("schedule, tasks, bookings and route share editable source records", () => {
  for (const marker of ["updateActivity", "editingActivityId", "updateTask", "editingTaskId", "updateStay", "editingStayId", "stayCost", "اقامت / رزرو"]) assert.ok(planner.includes(marker), "missing cross-module edit/sync: "+marker);
});


test("checklist items can be edited and backup summarizes every persisted module", () => {
  for (const marker of ["updateChecklistItem", "editingChecklistId", "نام وسیله / محصول", "planner-backup-stats", "کارها و یادآورها", "رزروها و اقامت", "دانلود پشتیبان کامل"]) assert.ok(planner.includes(marker), "missing checklist/backup feature: "+marker);
});


test("trip tasks persist priority and expose actionable overdue/open/done filters", () => {
  assert.ok(sync.includes('priority: "low" | "normal" | "high" | "urgent"'));
  assert.ok(sync.includes('item.priority as TripTask["priority"] : "normal"'));
  for (const marker of ["taskPriority", "filteredTasks", "overdueTaskCount", "عقب‌افتاده", "اولویت زیاد", "editingTaskId"]) assert.ok(planner.includes(marker), "missing task-management capability: "+marker);
});


test("trip reminder notifications are permission-gated, deduplicated and disclose active-app limitation", () => {
  for (const marker of ["Notification.requestPermission()", "Notification.permission !== \"granted\"", "kojachee-task-reminder:", "window.setInterval(checkDueReminders, 30000)", "در زمان باز بودن برنامه", "serviceWorker.ready"]) assert.ok(planner.includes(marker), "missing reminder capability: "+marker);
});


test("route module generates map directions from itinerary and accommodation stops", () => {
  for (const marker of ["const routeStops", "const routeMapUrl", "routeStops.slice(1,-1)", "travelmode=", "planner-route-map-link", "مسیریابی همه توقف‌ها در نقشه"]) assert.ok(planner.includes(marker), "missing route map integration: "+marker);
});


test("trip calendar exports scheduled tasks with assignee details and supports task-only calendars", () => {
  for (const marker of ["const scheduledTasks = (trip.tasks || []).filter(task => task.dueDate)", "tasks.kojachee.app", "کار: ", "مسئول: ", "calendarDateTime(task.dueDate, task.dueTime)", "tasks.some(task=>task.dueDate)"]) {
    assert.ok(planner.includes(marker), "missing task calendar export: " + marker);
  }
});

test("reservation records track deposits and outstanding balance without breaking legacy backups", () => {
  for (const marker of ["paidAmountToman: number", "safeMoney(item.paidAmountToman)", "stayPaidAmount", "stayRemainingAmount", "مبلغ پرداخت‌شده (تومان)", "مانده: "]) {
    assert.ok(sync.includes(marker) || planner.includes(marker), "missing reservation payment tracking: " + marker);
  }
});


test("group däng supports recording and reversing a settlement without deleting expense history", () => {
  for (const marker of ["settlementPayments", "recordSettlementPayment", "ثبت تسویه کامل", "سوابق پرداخت", "لغو ثبت"]) {
    assert.ok(planner.includes(marker), "missing recorded settlement workflow: " + marker);
  }
  assert.ok(sync.includes("export function calculateTripMemberBalances"));
  assert.ok(sync.includes("export function calculateTripSettlements"));
  assert.ok(sync.includes("settlementPayments: TripSettlementPayment[] = []"));
});


test("settlement recording revalidates the live suggestion and deduplicates rapid repeat clicks", () => {
  const start = planner.indexOf("const recordSettlementPayment =");
  const end = planner.indexOf("const removeExpense", start);
  const handler = planner.slice(start, end);
  assert.ok(handler.includes("calculateTripSettlements(members, expenses, trip.settlementPayments || [])"));
  assert.ok(handler.includes("currentSuggestion.amountToman !== amountToman"));
  assert.ok(handler.includes("Math.floor(nowMs / 2000)"));
  assert.ok(handler.includes("item.id === payment.id"));
});


test("removing a traveler with financial or task references is blocked to preserve trip history", () => {
  const start = planner.indexOf("const removeMember =");
  const end = planner.indexOf("const recordSettlementPayment", start);
  const handler = planner.slice(start, end);
  assert.ok(handler.includes("hasFinancialHistory"));
  assert.ok(handler.includes("hasAssignedTasks"));
  assert.ok(handler.includes("window.alert"));
  assert.ok(handler.includes("return;"));
  assert.ok(handler.includes("members: nextMembers"));
  assert.ok(!handler.includes("settlementPayments: (trip.settlementPayments || []).filter"));
  assert.ok(!handler.includes("paidByMemberId: expense.paidByMemberId === id ?"));
});


test("expense edits and deletion are blocked while settlement history exists", () => {
  const updateStart = planner.indexOf("const updateExpense =");
  const updateEnd = planner.indexOf("const removeActivity", updateStart);
  const expenseUpdate = planner.slice(updateStart, updateEnd);
  assert.ok(expenseUpdate.includes("(trip.settlementPayments || []).length > 0"));
  assert.ok(expenseUpdate.includes("برای حفظ صحت سوابق تسویه"));
  const removeStart = planner.indexOf("const removeExpense =");
  const removeEnd = planner.indexOf("const toggleActivity", removeStart);
  const expenseRemove = planner.slice(removeStart, removeEnd);
  assert.ok(expenseRemove.includes("(trip.settlementPayments || []).length > 0"));
  assert.ok(expenseRemove.includes("ابتدا همه تسویه‌های ثبت‌شده"));
  assert.ok(expenseRemove.includes("expenses.filter"));
});
