import { useEffect, useState, type ReactNode, type FormEvent } from "react";
import { ArrowLeft, Backpack, BookmarkCheck, CalendarDays, CheckCircle2, Download, MapPin, Plus, Route, Trash2, Upload, X, Wallet, Clock3, Users, CarFront, Tent, ChevronDown, ListChecks, BedDouble, PieChart, RotateCcw } from "lucide-react";
import { toman, type Product } from "../data";
import { recommendTripGear } from "../lib/trip-gear-recommendations";
import { calculateTripMemberBalances, calculateTripSettlements, splitTripExpense } from "../lib/planner-sync";
import type { PlannerTrip, PlannerPackingItem, TripActivity, TripExpense, TripChecklistItem, TripTask, TripStay } from "../lib/planner-sync";
import { MotionFeedback } from "./motion/MotionFeedback";
export type { TripActivity } from "../lib/planner-sync";
export type TripPlan = PlannerTrip;
export type PackingItem = PlannerPackingItem;
type Destination = { id: number; name: string; province: string; difficulty?: string; bestSeason?: string };

function localDate(): string {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function makeId(): string { return "activity-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8); }
function parseTomanInput(value: string): number { const normalized = value.replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/[٬,،\s]/g, ""); return normalized ? Number(normalized) : 0; }
function isValidDateRange(start: string, end: string): boolean {
  const valid = (value: string) => {
    if (!value) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + "T00:00:00");
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  };
  return valid(start) && valid(end) && !(start && end && start > end);
}
function escapeCalendarText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}
function calendarDateTime(date: string, time: string, addMinutes = 0): string {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = (time || "09:00").split(":").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day, hour, minute + addMinutes));
  const pad = (part: number) => String(part).padStart(2, "0");
  return value.getUTCFullYear() + pad(value.getUTCMonth() + 1) + pad(value.getUTCDate()) + "T" +
    pad(value.getUTCHours()) + pad(value.getUTCMinutes()) + "00";
}
function exportTripCalendar(trip: TripPlan): void {
  const scheduledTasks = (trip.tasks || []).filter(task => task.dueDate);
  if (!trip.activities.length && !scheduledTasks.length) return;
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//KOJACHEE//Trip Planner//FA",
    "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VTIMEZONE", "TZID:Asia/Tehran", "X-LIC-LOCATION:Asia/Tehran",
    "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:+0330", "TZOFFSETTO:+0330", "TZNAME:IRST", "END:STANDARD", "END:VTIMEZONE"
  ];
  for (const activity of trip.activities) {
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + escapeCalendarText(activity.id) + "@kojachee.app",
      "DTSTAMP:" + stamp,
      "DTSTART;TZID=Asia/Tehran:" + calendarDateTime(activity.date, activity.time),
      "DTEND;TZID=Asia/Tehran:" + calendarDateTime(activity.date, activity.time, 60),
      "SUMMARY:" + escapeCalendarText(trip.title + " · " + activity.title),
      "LOCATION:" + escapeCalendarText(activity.location || ""),
      "DESCRIPTION:" + escapeCalendarText([activityLabels[activity.kind], activity.notes].filter(Boolean).join(" · ")),
      "STATUS:" + (activity.done ? "CONFIRMED" : "TENTATIVE"),
      "END:VEVENT"
    );
  }
  for (const task of scheduledTasks) {
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + escapeCalendarText(task.id) + "@tasks.kojachee.app",
      "DTSTAMP:" + stamp,
      "DTSTART;TZID=Asia/Tehran:" + calendarDateTime(task.dueDate, task.dueTime),
      "DTEND;TZID=Asia/Tehran:" + calendarDateTime(task.dueDate, task.dueTime, 30),
      "SUMMARY:" + escapeCalendarText(trip.title + " · کار: " + task.title),
      "DESCRIPTION:" + escapeCalendarText([task.category, "اولویت: " + task.priority, task.assignedMemberId ? "مسئول: " + (trip.members || []).find(member=>member.id===task.assignedMemberId)?.name : "", task.notes].filter(Boolean).join(" · ")),
      "STATUS:" + (task.done ? "CONFIRMED" : "TENTATIVE"),
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  const blob = new Blob(["\uFEFF" + lines.join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "kojachee-" + trip.id.replace(/[^a-zA-Z0-9_-]/g, "-") + ".ics";
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function PageTitle({ eyebrow, title, desc }: { eyebrow: string; title: string; desc: string }) {
  return <div className="pagetitle"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{desc}</p></div>;
}
const tripTypeLabels: Record<TripPlan["tripType"], string> = { nature: "طبیعت‌گردی", road: "جاده‌گردی", camping: "کمپینگ", cultural: "فرهنگی و تاریخی", urban: "شهری" };
const transportLabels: Record<TripPlan["transportMode"], string> = { car: "خودروی شخصی", motorcycle: "موتورسیکلت", public: "حمل‌ونقل عمومی", walking: "پیاده‌روی" };
const activityLabels: Record<TripActivity["kind"], string> = { visit: "بازدید", meal: "غذا", transfer: "جابه‌جایی", rest: "اقامت و استراحت", other: "سایر" };

function TripWorkspace({ trip, updateTrip, changeStatus, removeTrip, destination, workspaceTab, onWorkspaceTabChange }: {
  trip: TripPlan; updateTrip: (trip: TripPlan) => void; changeStatus: () => void; removeTrip: () => void; destination?: Destination;
  workspaceTab: "overview" | "members" | "deng" | "expenses" | "itinerary" | "route" | "checklist" | "tasks" | "stays" | "reports"; onWorkspaceTabChange: (tab: "overview" | "members" | "deng" | "expenses" | "itinerary" | "route" | "checklist" | "tasks" | "stays" | "reports") => void;
}) {
  const activeWorkspaceTab = workspaceTab;
  const [title, setTitle] = useState("");
  const [activityDate, setActivityDate] = useState(trip.startDate || localDate());
  const [activityTime, setActivityTime] = useState("09:00");
  const [activityKind, setActivityKind] = useState<TripActivity["kind"]>("visit");
  const [activityLocation, setActivityLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [cost, setCost] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("حمل‌ونقل");
  const [expenseTitle, setExpenseTitle] = useState("");
  const [expenseDescription, setExpenseDescription] = useState("shared");
  const [expenseSplitMode, setExpenseSplitMode] = useState<"equal" | "child_half">("equal");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(localDate());
  const [expensePaymentMethod, setExpensePaymentMethod] = useState<NonNullable<TripExpense["paymentMethod"]>>("cash");
  const [expenseVendor, setExpenseVendor] = useState("");
  const [expenseReference, setExpenseReference] = useState("");
  const [expenseNote, setExpenseNote] = useState("");
  const [expensePayer, setExpensePayer] = useState("");
  const [excludedMemberIds, setExcludedMemberIds] = useState<string[]>([]);
  const [memberName, setMemberName] = useState("");
  const [memberGender, setMemberGender] = useState<"female" | "male" | "unspecified">("unspecified");
  const [memberAgeGroup, setMemberAgeGroup] = useState<"child" | "adult">("adult");
  const [editing, setEditing] = useState(false);
  const [editError, setEditError] = useState("");
  const [editTitle, setEditTitle] = useState(trip.title);
  const [editStart, setEditStart] = useState(trip.startDate);
  const [editEnd, setEditEnd] = useState(trip.endDate);
  const [editNotes, setEditNotes] = useState(trip.notes);
  const [editBudget, setEditBudget] = useState(trip.budgetToman === null ? "" : String(trip.budgetToman));
  const [editTravelers, setEditTravelers] = useState(String(trip.travelersCount));
  const [editTripType, setEditTripType] = useState(trip.tripType);
  const [editTransport, setEditTransport] = useState(trip.transportMode);
  const [checklistTitle, setChecklistTitle] = useState("");
  const [checklistCategory, setChecklistCategory] = useState("عمومی");
  const [showChecklistAdd, setShowChecklistAdd] = useState(false);
  const [showActivityAdd, setShowActivityAdd] = useState(false);
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingStayId, setEditingStayId] = useState<string | null>(null);
  const [showTaskAdd, setShowTaskAdd] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskCategory, setTaskCategory] = useState("قبل از حرکت");
  const [taskPriority, setTaskPriority] = useState<TripTask["priority"]>("normal");
  const [taskAssignedMemberId, setTaskAssignedMemberId] = useState("");
  const [taskAssigneeFilter, setTaskAssigneeFilter] = useState("all");
  const [taskFilter, setTaskFilter] = useState<"all" | "open" | "done" | "overdue" | "today">("all");
  const [taskNotificationState, setTaskNotificationState] = useState<NotificationPermission | "unsupported">("default");
  const [taskDate, setTaskDate] = useState(trip.startDate || localDate());
  const [taskTime, setTaskTime] = useState("");
  const [taskReminder, setTaskReminder] = useState("");
  const [taskNotes, setTaskNotes] = useState("");
  const [showStayAdd, setShowStayAdd] = useState(false);
  const [stayTitle, setStayTitle] = useState("");
  const [stayProvider, setStayProvider] = useState("");
  const [stayKind, setStayKind] = useState<TripStay["kind"]>("hotel");
  const [stayLocation, setStayLocation] = useState("");
  const [stayCheckIn, setStayCheckIn] = useState(trip.startDate || "");
  const [stayCheckOut, setStayCheckOut] = useState(trip.endDate || "");
  const [stayAmount, setStayAmount] = useState("");
  const [stayPaidInput, setStayPaidInput] = useState("");
  const [stayCode, setStayCode] = useState("");
  const [stayNotes, setStayNotes] = useState("");
  const [checklistStatusFilter, setChecklistStatusFilter] = useState<"all" | "have" | "missing">("all");
  const [editingChecklistId, setEditingChecklistId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setTaskNotificationState("unsupported");
      return;
    }
    setTaskNotificationState(Notification.permission);
  }, []);
  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window) || Notification.permission !== "granted") return;
    const checkDueReminders = () => {
      const now = Date.now();
      for (const task of trip.tasks || []) {
        if (task.done || !task.reminderAt || !Number.isFinite(Date.parse(task.reminderAt)) || Date.parse(task.reminderAt) > now) continue;
        const key = "kojachee-task-reminder:" + trip.id + ":" + task.id + ":" + task.reminderAt;
        try {
          if (window.localStorage.getItem(key)) continue;
          window.localStorage.setItem(key, "shown");
        } catch { continue; }
        const title = "یادآور سفر کجاچی";
        const options = { body: task.title + (task.dueDate ? " · سررسید " + task.dueDate : ""), tag: key };
        if ("serviceWorker" in navigator) {
          navigator.serviceWorker.ready.then(registration => registration.showNotification(title, options)).catch(() => {
            try { new Notification(title, options); } catch { /* notification blocked */ }
          });
        } else {
          try { new Notification(title, options); } catch { /* notification blocked */ }
        }
      }
    };
    checkDueReminders();
    const timer = window.setInterval(checkDueReminders, 30000);
    return () => window.clearInterval(timer);
  }, [trip.id, trip.tasks]);
  const enableTaskNotifications = async () => {
    if (!("Notification" in window)) { setTaskNotificationState("unsupported"); return; }
    const permission = await Notification.requestPermission();
    setTaskNotificationState(permission);
  };

  const activities = trip.activities || [];
  const members = trip.members || [];
  const checklist = trip.checklist || [];
  const checklistDone = checklist.filter(item => item.checked).length;
  const filteredChecklist = checklist.filter(item => checklistStatusFilter === "all" || (checklistStatusFilter === "have" ? item.checked : !item.checked));
  const checklistCategories = ["عمومی", "مدارک و ارتباطات", "پوشاک", "کمپ و خواب", "آشپزی", "ایمنی و امداد", "خودرو و جاده", "تفریح و عکاسی", "کودکان", "متفرقه"];
  const tasks = trip.tasks || [];
  const todayKey = localDate();
  const filteredTasks = tasks.filter(item => (taskFilter === "all" || (taskFilter === "open" ? !item.done : taskFilter === "done" ? item.done : taskFilter === "today" ? !item.done && item.dueDate === todayKey : !item.done && !!item.dueDate && item.dueDate < todayKey)) && (taskAssigneeFilter === "all" || item.assignedMemberId === taskAssigneeFilter));
  const overdueTaskCount = tasks.filter(item=>!item.done && !!item.dueDate && item.dueDate < todayKey).length;
  const todayTaskCount = tasks.filter(item=>!item.done && item.dueDate === todayKey).length;
  const taskMemberWorkload = members.map(member=>({ ...member, openTasks: tasks.filter(task=>!task.done && task.assignedMemberId===member.id).length })).filter(member=>member.openTasks>0).sort((a,b)=>b.openTasks-a.openTasks);
  const stays = trip.stays || [];
  const expenses = trip.expenses || [];
  const routeStops = [
    ...activities.filter(item=>item.location.trim()).map(item=>({id:item.id,title:item.title,location:item.location,date:item.date,time:item.time,kind:activityLabels[item.kind]})),
    ...stays.filter(item=>item.location.trim() && item.status!=="cancelled").map(item=>({id:item.id,title:item.title,location:item.location,date:item.checkIn,time:"",kind:"اقامت / رزرو"}))
  ].sort((a,b)=>(a.date||"9999").localeCompare(b.date||"9999")||a.time.localeCompare(b.time));
  const routeTravelMode = trip.transportMode === "walking" ? "walking" : trip.transportMode === "public" ? "transit" : "driving";
  const routeMapUrl = routeStops.length > 1
    ? "https://www.google.com/maps/dir/?api=1&origin="+encodeURIComponent(routeStops[0].location)+"&destination="+encodeURIComponent(routeStops[routeStops.length-1].location)+(routeStops.length>2 ? "&waypoints="+encodeURIComponent(routeStops.slice(1,-1).map(stop=>stop.location).join("|")) : "")+"&travelmode="+routeTravelMode
    : routeStops.length === 1 ? "https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(routeStops[0].location) : "";
  const activityCost = activities.reduce((sum, item) => sum + item.cost, 0);
  const expenseCost = expenses.reduce((sum, item) => sum + item.amountToman, 0);
  const activeStays = stays.filter(item => item.status !== "cancelled");
  const stayCost = activeStays.reduce((sum, item) => sum + item.amountToman, 0);
  const stayPaidAmount = activeStays.reduce((sum, item) => sum + item.paidAmountToman, 0);
  const stayRemainingAmount = Math.max(0, stayCost - stayPaidAmount);
  const estimatedCost = activityCost + expenseCost + stayCost;
  const paidCost = expenses.filter(item => item.paid).reduce((sum, item) => sum + item.amountToman, 0);
  const totalPaidCost = paidCost + stayPaidAmount;
  const completed = activities.filter(item => item.done).length;
  const budgetLeft = (trip.budgetToman ?? 0) - estimatedCost;
  const budgetRatio = trip.budgetToman ? Math.min(100, Math.round(estimatedCost / trip.budgetToman * 100)) : 0;
  const days = Array.from(new Set(activities.map(item => item.date))).sort();
  const expenseCategories = ["حمل‌ونقل", "اقامت", "خوراک", "ورودی و تفریح", "تجهیزات", "سوخت", "خرید مشترک", "سایر"];
  const expenseDescriptions = [
    { value: "shared", label: "هزینه مشترک همه افراد" },
    { value: "selected", label: "فقط افراد انتخاب‌شده" },
    { value: "children", label: "هزینه مربوط به کودکان" },
    { value: "adult", label: "هزینه مربوط به بزرگسالان" },
    { value: "optional", label: "اختیاری / تفریحی" },
    { value: "emergency", label: "اضطراری و پیش‌بینی‌نشده" },
    { value: "other", label: "سایر توضیحات" }
  ];
  const eligibleMembers = (expense: TripExpense) => members.filter(member => !expense.excludedMemberIds.includes(member.id));
  const memberBalances = calculateTripMemberBalances(members, expenses, trip.settlementPayments || []);
  const settlements = calculateTripSettlements(members, expenses, trip.settlementPayments || []);
  const costPalette = ["#39745b", "#d39a45", "#6486a5", "#9a79a8", "#c87963", "#7d9b54", "#6f8790", "#b58b63"];
  const categoryTotals = new Map<string, number>();
  for (const expense of expenses) categoryTotals.set(expense.category, (categoryTotals.get(expense.category) || 0) + expense.amountToman);
  for (const activity of activities) if (activity.cost > 0) categoryTotals.set(activity.category || "برآورد فعالیت‌ها", (categoryTotals.get(activity.category || "برآورد فعالیت‌ها") || 0) + activity.cost);
  if (stayCost > 0) categoryTotals.set("اقامت و رزرو", (categoryTotals.get("اقامت و رزرو") || 0) + stayCost);
  const chartEntries = [...categoryTotals.entries()].filter(([, amount]) => amount > 0).sort((a,b) => b[1] - a[1]);
  const chartTotal = chartEntries.reduce((sum, [, amount]) => sum + amount, 0);
  let chartCursor = 0;
  const chartGradient = chartEntries.map(([category, amount], index) => {
    const start = chartCursor; chartCursor += amount / Math.max(1, chartTotal) * 100;
    return `${costPalette[index % costPalette.length]} ${start}% ${chartCursor}%`;
  }).join(", ");
  const addActivity = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    const amount = cost.trim() ? parseTomanInput(cost) : 0;
    if (!cleanTitle || !isValidDateRange(activityDate, activityDate) || !Number.isSafeInteger(amount) || amount < 0 || amount > 1_000_000_000_000) return;
    if (trip.startDate && activityDate < trip.startDate || trip.endDate && activityDate > trip.endDate) return;
    const activity: TripActivity = {
      id: makeId(), date: activityDate, time: activityTime, title: cleanTitle, location: activityLocation.trim().slice(0, 180),
      notes: notes.trim().slice(0, 500), kind: activityKind, category: activityLabels[activityKind], cost: amount, done: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    };
    updateTrip({ ...trip, activities: [...activities, activity].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)) });
    setTitle(""); setActivityLocation(""); setNotes(""); setCost("");
  };
  const addExpense = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const amountToman = parseTomanInput(expenseAmount);
    if (!Number.isSafeInteger(amountToman) || amountToman <= 0 || amountToman > 1_000_000_000_000) return;
    const included = members.filter(member => !excludedMemberIds.includes(member.id));
    if (!included.length) return;
    const expense: TripExpense = {
      id: "expense-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
      title: expenseTitle.trim().slice(0, 120) || expenseCategory, category: expenseCategory, amountToman,
      note: expenseNote.trim().slice(0, 240), descriptionKey: expenseDescription, splitMode: expenseSplitMode, paid: false,
      paidByMemberId: expensePayer, excludedMemberIds: [...excludedMemberIds], expenseDate, paymentMethod: expensePaymentMethod,
      vendor: expenseVendor.trim().slice(0,120), reference: expenseReference.trim().slice(0,120), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    };
    updateTrip({ ...trip, expenses: [...expenses, expense] });
    setExpenseTitle(""); setExpenseAmount(""); setExpenseNote(""); setExpenseVendor(""); setExpenseReference(""); setExpenseDate(localDate()); setExpensePaymentMethod("cash"); setExpensePayer(""); setExcludedMemberIds([]); setExpenseDescription("shared"); setExpenseSplitMode("equal");
  };
  const updateExpense = (id: string, patch: Partial<TripExpense>) => {
    if ((trip.settlementPayments || []).length > 0) {
      window.alert("برای حفظ صحت سوابق تسویه، تا زمانی که همه تسویه‌های ثبت‌شده لغو نشده‌اند، ویرایش هزینه‌ها مجاز نیست.");
      return;
    }
    updateTrip({ ...trip, expenses: expenses.map(item => item.id === id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item) });
  };
  const addMember = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = memberName.trim();
    if (!name || members.length >= 500 || members.some(member => member.name.toLocaleLowerCase("fa") === name.toLocaleLowerCase("fa"))) return;
    const member = { id: "member-" + Date.now() + "-" + Math.random().toString(36).slice(2,7), name: name.slice(0,80), gender: memberGender, ageGroup: memberAgeGroup, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    updateTrip({ ...trip, members: [...members, member], travelersCount: members.length + 1 });
    setMemberName(""); setMemberGender("unspecified"); setMemberAgeGroup("adult");
  };
  const updateMember = (id: string, patch: Partial<TripPlan["members"][number]>) => updateTrip({ ...trip, members: members.map(member => member.id === id ? { ...member, ...patch, updatedAt: new Date().toISOString() } : member) });
  const removeMember = (id: string) => {
    const hasFinancialHistory = expenses.some(expense => expense.paidByMemberId === id || expense.excludedMemberIds.includes(id))
      || (trip.settlementPayments || []).some(payment => payment.fromMemberId === id || payment.toMemberId === id);
    const hasAssignedTasks = (trip.tasks || []).some(task => task.assignedMemberId === id);
    if (hasFinancialHistory || hasAssignedTasks) {
      window.alert("این هم‌سفر در سوابق هزینه، تسویه یا وظایف سفر استفاده شده است. برای جلوگیری از حذف تاریخچه و به‌هم‌ریختن محاسبات، ابتدا ارجاعات او را از بخش مربوط اصلاح کنید؛ سپس حذف امکان‌پذیر است.");
      return;
    }
    const nextMembers = members.filter(member => member.id !== id);
    updateTrip({ ...trip, members: nextMembers, travelersCount: nextMembers.length });
  };
  const recordSettlementPayment = (fromMemberId: string, toMemberId: string, amountToman: number) => {
    if (!fromMemberId || !toMemberId || fromMemberId === toMemberId || !Number.isSafeInteger(amountToman) || amountToman <= 0) return;
    const currentSuggestion = calculateTripSettlements(members, expenses, trip.settlementPayments || [])
      .find(item => item.fromMemberId === fromMemberId && item.toMemberId === toMemberId);
    if (!currentSuggestion || currentSuggestion.amountToman !== amountToman) return;
    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const duplicateWindowKey = [fromMemberId, toMemberId, amountToman, Math.floor(nowMs / 2000)].join("|");
    const paymentHash = Array.from(duplicateWindowKey).reduce((hash, character) => (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0, 2166136261).toString(36);
    const payment = { id: "settlement-" + paymentHash, fromMemberId, toMemberId, amountToman, paidAt: now, notes: "", createdAt: now };
    if ((trip.settlementPayments || []).some(item => item.id === payment.id)) return;
    updateTrip({ ...trip, settlementPayments: [...(trip.settlementPayments || []), payment] });
  };
  const removeExpense = (id: string) => {
    if ((trip.settlementPayments || []).length > 0) {
      window.alert("برای جلوگیری از تغییر مانده‌های مالی پس از تسویه، ابتدا همه تسویه‌های ثبت‌شده را از بخش سوابق پرداخت لغو کنید.");
      return;
    }
    updateTrip({ ...trip, expenses: expenses.filter(item => item.id !== id) });
  };
  const toggleActivity = (id: string) => updateTrip({ ...trip, activities: activities.map(item => item.id === id ? { ...item, done: !item.done, updatedAt: new Date().toISOString() } : item) });
  const updateActivity = (id: string, patch: Partial<TripActivity>) => updateTrip({ ...trip, activities: activities.map(item => item.id === id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item) });
  const removeActivity = (id: string) => updateTrip({ ...trip, activities: activities.filter(item => item.id !== id) });
  const addTask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = taskTitle.trim(); if (!clean) return;
    const now = new Date().toISOString();
    const task: TripTask = { id: makeId(), title: clean.slice(0,160), category: taskCategory, priority: taskPriority, assignedMemberId: taskAssignedMemberId, dueDate: taskDate, dueTime: taskTime,
      reminderAt: taskReminder ? new Date(taskReminder).toISOString() : "", notes: taskNotes.trim().slice(0,500), done: false, createdAt: now, updatedAt: now };
    updateTrip({ ...trip, tasks: [...tasks, task].sort((a,b)=>(a.dueDate||"9999").localeCompare(b.dueDate||"9999") || a.dueTime.localeCompare(b.dueTime)) });
    setTaskTitle(""); setTaskNotes(""); setTaskTime(""); setTaskReminder(""); setTaskPriority("normal"); setTaskAssignedMemberId(""); setShowTaskAdd(false);
  };
  const updateTask = (id: string, patch: Partial<TripTask>) => updateTrip({ ...trip, tasks: tasks.map(item => item.id === id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item) });
  const addStay = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = stayTitle.trim();
    const amount = stayAmount.trim() ? parseTomanInput(stayAmount) : 0;
    if (!clean || !Number.isSafeInteger(amount) || amount < 0 || amount > 1_000_000_000_000 || !isValidDateRange(stayCheckIn, stayCheckOut)) return;
    const now = new Date().toISOString();
    const paidAmountToman = stayPaidInput.trim() ? parseTomanInput(stayPaidInput) : 0;
    if (!Number.isSafeInteger(paidAmountToman) || paidAmountToman < 0 || paidAmountToman > amount) return;
    const stay: TripStay = { id: makeId(), title: clean.slice(0,160), provider: stayProvider.trim().slice(0,120), kind: stayKind,
      location: stayLocation.trim().slice(0,200), checkIn: stayCheckIn, checkOut: stayCheckOut, amountToman: amount, paidAmountToman,
      confirmationCode: stayCode.trim().slice(0,100), status: "planned", notes: stayNotes.trim().slice(0,500), createdAt: now, updatedAt: now };
    updateTrip({ ...trip, stays: [...stays, stay] });
    setStayTitle(""); setStayProvider(""); setStayLocation(""); setStayAmount(""); setStayPaidInput(""); setStayCode(""); setStayNotes(""); setShowStayAdd(false);
  };
  const updateStay = (id: string, patch: Partial<TripStay>) => updateTrip({ ...trip, stays: stays.map(item => item.id === id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item) });
  const exportTripReport = () => {
    const lines = [
      "گزارش سفر کجاچی", "عنوان: " + trip.title, "مقصد: " + (destination ? destination.name + "، " + destination.province : "ثبت نشده"),
      "تاریخ: " + (trip.startDate || "—") + " تا " + (trip.endDate || "—"), "نوع سفر: " + tripTypeLabels[trip.tripType],
      "", "خلاصه", "هم‌سفران: " + members.length, "فعالیت‌ها: " + activities.length + " (انجام‌شده: " + completed + ")",
      "کارها: " + tasks.length + " (انجام‌شده: " + tasks.filter(x=>x.done).length + ")",
      "رزروها: " + stays.length + "، مبلغ کل: " + stayCost + " تومان، پرداخت‌شده: " + stayPaidAmount + " تومان، مانده: " + stayRemainingAmount + " تومان",
      "وسایل: " + checklist.length + " (داریمش: " + checklistDone + "، باید تهیه کنم: " + (checklist.length-checklistDone) + ")",
      "رزروها: " + stays.length, "هزینه ثبت‌شده: " + toman(expenseCost), "هزینه اقامت: " + toman(stayCost), "پرداخت‌شده: " + toman(totalPaidCost),
      "بودجه: " + (trip.budgetToman === null ? "تعیین نشده" : toman(trip.budgetToman)),
      "", "برنامه زمان‌بندی", ...activities.map(x=>x.date+" "+x.time+" | "+x.title+" | "+x.location+" | "+(x.done?"انجام شد":"در انتظار")),
      "", "کارها و یادآورها", ...tasks.map(x=>x.title+" | "+x.category+" | "+x.dueDate+" "+x.dueTime+" | "+(x.done?"انجام شد":"باز")+" | "+x.notes),
      "", "رزروها و اقامت", ...stays.map(x=>x.title+" | "+x.provider+" | "+x.location+" | "+x.checkIn+" تا "+x.checkOut+" | "+toman(x.amountToman)+" | "+x.status+" | کد: "+x.confirmationCode),
      "", "هزینه‌ها", ...expenses.map(x=>(x.expenseDate||"")+" | "+x.title+" | "+x.category+" | "+toman(x.amountToman)+" | "+(x.paid?"پرداخت‌شده":"پرداخت‌نشده")),
      "", "چک‌لیست", ...checklist.map(x=>x.title+" | "+x.category+" | "+(x.checked?"داریمش":"باید تهیه کنم"))
    ];
    const blob = new Blob(["\uFEFF"+lines.join("\n")], {type:"text/plain;charset=utf-8"});
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a");
    anchor.href=url; anchor.download="kojachee-trip-report-"+trip.id+".txt"; document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const addChecklistItem = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const clean = checklistTitle.trim();
    const normalized = (value: string) => value.normalize("NFKC").replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/\\s+/g, " ").trim().toLocaleLowerCase("fa");
    if (!clean || checklist.some(item => normalized(item.title) === normalized(clean))) return;
    const now = new Date().toISOString();
    const item: TripChecklistItem = { id: "trip-pack-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7), title: clean.slice(0, 120), category: checklistCategory, checked: false, createdAt: now, updatedAt: now };
    updateTrip({ ...trip, checklist: [...checklist, item] }); setChecklistTitle(""); setShowChecklistAdd(false);
  };
  const toggleChecklistItem = (id: string) => updateTrip({ ...trip, checklist: checklist.map(item => item.id === id ? { ...item, checked: !item.checked, updatedAt: new Date().toISOString() } : item) });
  const updateChecklistItem = (id: string, patch: Partial<TripChecklistItem>) => updateTrip({ ...trip, checklist: checklist.map(item => item.id === id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item) });
  const deleteChecklistItem = (id: string) => updateTrip({ ...trip, checklist: checklist.filter(item => item.id !== id) });
  const cancelEdit = () => { setEditTitle(trip.title); setEditStart(trip.startDate); setEditEnd(trip.endDate); setEditNotes(trip.notes); setEditBudget(trip.budgetToman === null ? "" : String(trip.budgetToman)); setEditTravelers(String(trip.travelersCount)); setEditTripType(trip.tripType); setEditTransport(trip.transportMode); setEditError(""); setEditing(false); };
  const saveTripDetails = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const budget = editBudget.trim() ? parseTomanInput(editBudget) : null;
    const people = Number(editTravelers);
    if (!editTitle.trim() || editTitle.trim().length > 80) { setEditError("عنوان سفر را کامل و حداکثر ۸۰ نویسه وارد کن."); return; }
    if (!isValidDateRange(editStart, editEnd)) { setEditError("بازه تاریخ سفر معتبر نیست."); return; }
    if (budget !== null && (!Number.isSafeInteger(budget) || budget < 0 || budget > 1_000_000_000_000)) { setEditError("بودجه باید عدد معتبر و به تومان باشد."); return; }
    if (!Number.isSafeInteger(people) || people < 1 || people > 500) { setEditError("تعداد هم‌سفران باید بین ۱ تا ۵۰۰ نفر باشد."); return; }
    if (activities.some(item => editStart && item.date < editStart || editEnd && item.date > editEnd)) { setEditError("تاریخ شروع یا پایان جدید با فعالیت‌های ثبت‌شده تداخل دارد."); return; }
    const now = new Date().toISOString();
    const nextMembers = Array.from({ length: people }, (_, index) => members[index] || ({
      id: "member-" + Date.now() + "-" + index, name: "هم‌سفر " + (index + 1), gender: "unspecified" as const, ageGroup: "adult" as const, createdAt: now, updatedAt: now
    }));
    const retainedIds = new Set(nextMembers.map(member => member.id));
    updateTrip({ ...trip, title: editTitle.trim(), startDate: editStart, endDate: editEnd, notes: editNotes.trim().slice(0, 2000), budgetToman: budget, travelersCount: people, members: nextMembers, expenses: expenses.map(expense => ({ ...expense, excludedMemberIds: expense.excludedMemberIds.filter(id => retainedIds.has(id)), paidByMemberId: retainedIds.has(expense.paidByMemberId) ? expense.paidByMemberId : "" })), tripType: editTripType, transportMode: editTransport });
    setEditError(""); setEditing(false);
  };
  return <article className={"trip-card trip-workspace " + (trip.status === "completed" ? "trip-completed" : "")}>
    <div className="trip-card-icon"><Backpack/></div><div className="trip-card-main">
      <div className="trip-card-title"><h3>{trip.title}</h3><span className={trip.status === "completed" ? "status-done" : "status-planning"}>{trip.status === "completed" ? "انجام‌شده" : "در برنامه"}</span></div>
      <div className="trip-meta-chips"><span><Tent size={13}/>{tripTypeLabels[trip.tripType]}</span><span><CarFront size={13}/>{transportLabels[trip.transportMode]}</span><span><Users size={13}/>{trip.travelersCount} نفر</span></div>
      {destination && <small className="trip-destination"><MapPin size={14}/>{destination.name} · {destination.province}</small>}
      {(trip.startDate || trip.endDate) && <small className="trip-dates"><CalendarDays size={14}/>{trip.startDate || "تاریخ شروع تعیین نشده"}{trip.endDate ? " تا " + trip.endDate : ""}</small>}
      {trip.createdAt && <small className="trip-record-time"><Clock3 size={12}/>ایجاد سفر: {new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(trip.createdAt))}</small>}
      {trip.notes && <details className="trip-note-dropdown"><summary>توضیحات و ملاحظات سفر <ChevronDown size={14}/></summary><p>{trip.notes}</p></details>}
      <div className="trip-card-actions"><button type="button" onClick={() => setEditing(value => !value)}><ListChecks size={15}/>{editing ? "بستن ویرایش" : "ویرایش مشخصات"}</button><button type="button" onClick={changeStatus}><CheckCircle2 size={15}/>{trip.status === "completed" ? "بازگرداندن به برنامه" : "علامت‌گذاری انجام‌شده"}</button><button type="button" className="delete-trip" onClick={removeTrip}><Trash2 size={15}/>حذف</button></div>
      {editing && <form className="trip-edit-form" onSubmit={saveTripDetails}>
        <div className="trip-budget-head"><div><span className="eyebrow">ویرایش پرونده</span><b>مشخصات اصلی سفر</b></div></div>
        <label className="trip-edit-wide"><span>عنوان سفر</span><input value={editTitle} onChange={event => setEditTitle(event.target.value)} maxLength={80} required/></label>
        <label><span>نوع سفر</span><select value={editTripType} onChange={event => setEditTripType(event.target.value as TripPlan["tripType"])}>{Object.entries(tripTypeLabels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label><span>وسیله جابه‌جایی</span><select value={editTransport} onChange={event => setEditTransport(event.target.value as TripPlan["transportMode"])}>{Object.entries(transportLabels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label><span>تعداد هم‌سفران</span><input type="number" min="1" max="500" value={editTravelers} onChange={event => setEditTravelers(event.target.value)}/></label>
        <label><span>بودجه کل (تومان)</span><input inputMode="numeric" value={editBudget} onChange={event => setEditBudget(event.target.value)} placeholder="بدون بودجه مشخص"/></label>
        <label><span>تاریخ شروع</span><input type="date" value={editStart} onChange={event => setEditStart(event.target.value)}/></label>
        <label><span>تاریخ پایان</span><input type="date" value={editEnd} onChange={event => setEditEnd(event.target.value)}/></label>
        <details className="trip-edit-wide trip-note-dropdown"><summary>توضیحات تکمیلی پرونده سفر <ChevronDown size={14}/></summary><textarea rows={2} maxLength={2000} value={editNotes} onChange={event => setEditNotes(event.target.value)}/></details>
        {editError && <p className="trip-edit-error" role="alert">{editError}</p>}
        <div className="trip-edit-actions"><button type="button" className="secondary-action" onClick={cancelEdit}>انصراف</button><button type="submit" className="primary">ذخیره تغییرات</button></div>
      </form>}
      {activeWorkspaceTab === "members" && <section className="trip-members-panel">
        <div className="trip-budget-head"><div><span className="eyebrow">هم‌سفران و محاسبه دنگ</span><b>اعضای این سفر · {members.length} نفر</b></div><Users size={20}/></div>
        <form className="trip-member-form" onSubmit={addMember}>
          <label><span>نام فرد</span><input value={memberName} onChange={event => setMemberName(event.target.value)} maxLength={80} placeholder="نام و نام خانوادگی" required/></label>
          <label><span>جنسیت</span><select value={memberGender} onChange={event => setMemberGender(event.target.value as typeof memberGender)}><option value="unspecified">ثبت نشده</option><option value="female">زن</option><option value="male">مرد</option></select></label>
          <label><span>گروه سنی</span><select value={memberAgeGroup} onChange={event => setMemberAgeGroup(event.target.value as typeof memberAgeGroup)}><option value="adult">بزرگسال</option><option value="child">کودک</option></select></label>
          <button type="submit" className="primary" disabled={members.length >= 100}><Plus size={15}/>افزودن فرد</button>
        </form>
        <div className="trip-member-list">{members.map(member => <div className="trip-member-row" key={member.id}>
          <input aria-label="نام هم‌سفر" value={member.name} maxLength={80} onChange={event => updateMember(member.id, { name: event.target.value })}/>
          <select aria-label="جنسیت هم‌سفر" value={member.gender} onChange={event => updateMember(member.id, { gender: event.target.value as typeof member.gender })}><option value="unspecified">ثبت نشده</option><option value="female">زن</option><option value="male">مرد</option></select>
          <select aria-label="گروه سنی هم‌سفر" value={member.ageGroup} onChange={event => updateMember(member.id, { ageGroup: event.target.value as typeof member.ageGroup })}><option value="adult">بزرگسال</option><option value="child">کودک</option></select>
          <small>{new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" }).format(new Date(member.createdAt))}</small>
          <button type="button" aria-label="حذف هم‌سفر" onClick={() => removeMember(member.id)}><X size={15}/></button>
        </div>)}</div>
      </section>}
      {activeWorkspaceTab === "deng" && <section className="trip-deng-panel">
        <div className="trip-budget-head"><div><span className="eyebrow">دنگ سفر</span><b>سهم هر نفر و تسویه حساب</b></div><Wallet size={20}/></div>
        <div className="trip-member-balances">{memberBalances.map(member => <div key={member.id}><b>{member.name}</b><small>سهم: {toman(member.share)}</small><small>پرداخت کرده: {toman(member.paid)}</small><strong className={member.balance > 0 ? "balance-owes" : member.balance < 0 ? "balance-credit" : ""}>{member.balance > 0 ? "بدهکار " : member.balance < 0 ? "طلبکار " : "تسویه "} {toman(Math.abs(member.balance))}</strong></div>)}</div>
        {(trip.settlementPayments || []).length > 0 && <section className="trip-settlement-panel"><div className="trip-budget-head"><div><span className="eyebrow">سوابق پرداخت</span><b>تسویه‌های ثبت‌شده</b></div></div>{(trip.settlementPayments || []).slice().sort((a,b)=>Date.parse(b.paidAt)-Date.parse(a.paidAt)).map(payment=><div className="trip-settlement-row" key={payment.id}><span>{members.find(member=>member.id===payment.fromMemberId)?.name || "عضو حذف‌شده"} به {members.find(member=>member.id===payment.toMemberId)?.name || "عضو حذف‌شده"} · {new Date(payment.paidAt).toLocaleDateString("fa-IR")}</span><strong>{toman(payment.amountToman)}</strong><button type="button" className="secondary-action" onClick={()=>updateTrip({...trip,settlementPayments:(trip.settlementPayments||[]).filter(item=>item.id!==payment.id)})}>لغو ثبت</button></div>)}</section>}
        {settlements.length > 0 && <section className="trip-settlement-panel"><div className="trip-budget-head"><div><span className="eyebrow">تسویه پیشنهادی</span><b>کمترین تعداد انتقال بین اعضا</b></div><Wallet size={18}/></div>{settlements.map((item,index) => <div className="trip-settlement-row" key={item.fromMemberId + "-" + item.toMemberId + "-" + index}><span><b>{item.fromName}</b> به <b>{item.toName}</b></span><strong>{toman(item.amountToman)}</strong><button type="button" className="secondary-action" onClick={()=>recordSettlementPayment(item.fromMemberId,item.toMemberId,item.amountToman)}>ثبت تسویه کامل</button></div>)}</section>}
        <p className="trip-detail-hint">مبنای محاسبه دنگ، افراد مشمول هر هزینه، مبلغ پرداخت‌شده و روش تقسیم است. برای تغییر ریز هزینه‌ها وارد تب هزینه‌ها شو.</p>
      </section>}
      {activeWorkspaceTab === "route" && <section className="trip-route-panel">
        <div className="trip-budget-head"><div><span className="eyebrow">مسیر و توقف‌ها</span><b>نقاط ثبت‌شده در برنامه سفر</b></div><MapPin size={20}/></div>
        {routeStops.length ? <>
          <div className="trip-route-stops">{routeStops.map((item,index)=><div className="trip-route-stop" key={item.kind+item.id}><span className="trip-route-stop-number">{index+1}</span><div><b>{item.location}</b><small>{item.title} · {item.date} · {item.time}</small></div><span>{item.kind}</span></div>)}</div>
          <a className="secondary-action planner-route-map-link" href={routeMapUrl} target="_blank" rel="noopener noreferrer"><MapPin size={16}/> {routeStops.length > 1 ? "مسیریابی همه توقف‌ها در نقشه" : "نمایش موقعیت در نقشه"} <ArrowLeft size={14}/></a>
        </> : <p className="trip-detail-empty">هنوز توقف یا محل اقامتی ثبت نشده است. مکان فعالیت‌ها و رزروها در این مسیر به هم متصل می‌شوند.</p>}
        <button type="button" className="secondary-action" onClick={()=>onWorkspaceTabChange("itinerary")}><Route size={15}/>افزودن توقف در برنامه</button>
      </section>}
      {activeWorkspaceTab === "tasks" && <section className="trip-tasks-panel">
        <div className="trip-budget-head"><div><span className="eyebrow">کارها و یادآورها</span><b>دفتر مستقل کارهای سفر</b></div><ListChecks size={20}/></div>

        <div className="planner-create-action">
          <button type="button" className="primary" onClick={()=>setShowTaskAdd(v=>!v)}><Plus size={16}/>{showTaskAdd?"بستن فرم کار":"افزودن کار یا یادآور"}</button>
          {taskNotificationState!=="granted" && <button type="button" className="secondary-action" onClick={enableTaskNotifications} disabled={taskNotificationState==="unsupported" || taskNotificationState==="denied"}>{taskNotificationState==="unsupported"?"اعلان در این مرورگر پشتیبانی نمی‌شود":taskNotificationState==="denied"?"اجازه اعلان مسدود شده":"فعال‌سازی اعلان یادآورها"}</button>}
          {taskNotificationState==="granted" && <span className="planner-notification-enabled">اعلان یادآورها فعال است</span>}
        </div>
        {showTaskAdd && <form className="trip-activity-form planner-entity-form" onSubmit={addTask}>
          <label className="trip-activity-title"><span>عنوان کار *</span><input value={taskTitle} onChange={e=>setTaskTitle(e.target.value)} maxLength={160} required placeholder="مثلاً تهیه بیمه مسافرتی"/></label>
          <label><span>دسته‌بندی</span><select value={taskCategory} onChange={e=>setTaskCategory(e.target.value)}>{["قبل از حرکت","حین سفر","بعد از سفر","رزرو و هماهنگی","ایمنی","عمومی"].map(x=><option key={x}>{x}</option>)}</select></label>
          <label><span>اولویت</span><select value={taskPriority} onChange={e=>setTaskPriority(e.target.value as TripTask["priority"])}><option value="low">کم</option><option value="normal">معمولی</option><option value="high">زیاد</option><option value="urgent">فوری</option></select></label>
          <label><span>مسئول انجام</span><select value={taskAssignedMemberId} onChange={e=>setTaskAssignedMemberId(e.target.value)}><option value="">بدون مسئول مشخص</option>{members.map(member=><option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
          <label><span>تاریخ سررسید</span><input type="date" value={taskDate} onChange={e=>setTaskDate(e.target.value)}/></label>
          <label><span>ساعت</span><input type="time" value={taskTime} onChange={e=>setTaskTime(e.target.value)}/></label>
          <label><span>یادآوری</span><input type="datetime-local" value={taskReminder} onChange={e=>setTaskReminder(e.target.value)}/></label>
          <label className="field-wide"><span>توضیحات</span><input value={taskNotes} onChange={e=>setTaskNotes(e.target.value)} maxLength={500}/></label>
          <button type="submit" className="primary"><Plus size={15}/>ثبت کار</button>
        </form>}
        <div className="trip-task-shortcuts"><button type="button" className="secondary-action" onClick={()=>onWorkspaceTabChange("checklist")}><Backpack size={15}/>چک‌لیست وسایل</button><button type="button" className="secondary-action" onClick={()=>onWorkspaceTabChange("itinerary")}><CalendarDays size={15}/>برنامه روزانه</button></div>
        <div className="trip-overview-grid"><div><small>کارهای باز</small><strong>{tasks.filter(x=>!x.done).length}</strong></div><div><small>وسایل باید تهیه کنم</small><strong>{checklist.filter(x=>!x.checked).length}</strong></div><div><small>فعالیت‌های باقی‌مانده</small><strong>{activities.filter(x=>!x.done).length}</strong></div></div>
        <p className="trip-detail-hint">یادآورها در زمان باز بودن برنامه و پس از فعال‌سازی اعلان مرورگر بررسی می‌شوند؛ برای اعلان زمان‌بندی‌شده در حالت بسته بودن برنامه، اتصال سرویس Push سمت سرور لازم است.</p>
        <div className="planner-task-filters" role="group" aria-label="فیلتر کارها">{([{id:"all",label:"همه",count:tasks.length},{id:"open",label:"باز",count:tasks.filter(x=>!x.done).length},{id:"today",label:"امروز",count:todayTaskCount},{id:"overdue",label:"عقب‌افتاده",count:overdueTaskCount},{id:"done",label:"انجام‌شده",count:tasks.filter(x=>x.done).length}] as const).map(item=><button type="button" key={item.id} className={taskFilter===item.id?"is-active":""} onClick={()=>setTaskFilter(item.id)}>{item.label}<b>{item.count}</b></button>)}</div>
        <div className="planner-task-assignee-filter"><label>نمایش کارهای مسئول<select value={taskAssigneeFilter} onChange={e=>setTaskAssigneeFilter(e.target.value)}><option value="all">همه اعضا</option><option value="">بدون مسئول</option>{members.map(member=><option key={member.id} value={member.id}>{member.name}</option>)}</select></label>{taskMemberWorkload.length>0 && <div className="planner-task-workload"><b>تقسیم کار اعضا</b>{taskMemberWorkload.map(member=><span key={member.id}>{member.name}<strong>{member.openTasks} کار باز</strong></span>)}</div>}</div>
        {tasks.length ? <div className="planner-record-list">{filteredTasks.map(item=><article className={"planner-record-card "+(item.done?"is-complete":"")} key={item.id}>
          <label className="planner-record-check"><input type="checkbox" checked={item.done} onChange={()=>updateTask(item.id,{done:!item.done})}/><span><b>{item.title}</b><small>{item.category} · {item.dueDate||"بدون سررسید"} {item.dueTime} · مسئول: {members.find(member=>member.id===item.assignedMemberId)?.name || "تعیین‌نشده"} {item.reminderAt?"· یادآور "+new Date(item.reminderAt).toLocaleString("fa-IR"):""}</small><span className={"planner-priority planner-priority-"+item.priority}>{({low:"اولویت کم",normal:"معمولی",high:"اولویت زیاد",urgent:"فوری"} as const)[item.priority]}</span>{!item.done && item.dueDate && item.dueDate < todayKey && <span className="planner-overdue-label">عقب‌افتاده</span>}</span></label>
          <button type="button" className="secondary-action" onClick={()=>setEditingTaskId(editingTaskId===item.id?null:item.id)}>{editingTaskId===item.id?"بستن ویرایش":"ویرایش"}</button>
          <button type="button" className="secondary-action" onClick={()=>updateTrip({...trip,tasks:tasks.filter(x=>x.id!==item.id)})}><X size={14}/>حذف</button>
          {editingTaskId===item.id && <div className="planner-inline-editor">
            <label>عنوان<input value={item.title} onChange={e=>updateTask(item.id,{title:e.target.value})}/></label>
            <label>دسته<select value={item.category} onChange={e=>updateTask(item.id,{category:e.target.value})}>{["قبل از حرکت","حین سفر","بعد از سفر","رزرو و هماهنگی","ایمنی","عمومی"].map(x=><option key={x}>{x}</option>)}</select></label>
            <label>اولویت<select value={item.priority} onChange={e=>updateTask(item.id,{priority:e.target.value as TripTask["priority"]})}><option value="low">کم</option><option value="normal">معمولی</option><option value="high">زیاد</option><option value="urgent">فوری</option></select></label>
            <label>مسئول انجام<select value={item.assignedMemberId} onChange={e=>updateTask(item.id,{assignedMemberId:e.target.value})}><option value="">بدون مسئول</option>{members.map(member=><option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
            <label>تاریخ<input type="date" value={item.dueDate} onChange={e=>updateTask(item.id,{dueDate:e.target.value})}/></label>
            <label>ساعت<input type="time" value={item.dueTime} onChange={e=>updateTask(item.id,{dueTime:e.target.value})}/></label>
            <label>یادآوری<input type="datetime-local" value={item.reminderAt?new Date(item.reminderAt).toISOString().slice(0,16):""} onChange={e=>updateTask(item.id,{reminderAt:e.target.value?new Date(e.target.value).toISOString():""})}/></label>
            <label>توضیحات<input value={item.notes} onChange={e=>updateTask(item.id,{notes:e.target.value})}/></label>
          </div>}
        </article>)}</div> : <p className="trip-detail-empty">هنوز کاری ثبت نشده است؛ اولین کار و یادآور را خودت بساز.</p>}
      </section>}
      {activeWorkspaceTab === "stays" && <section className="trip-stays-panel">
        <div className="trip-budget-head"><div><span className="eyebrow">رزروها و اقامت</span><b>دفتر مستقل رزرو و اقامت</b></div><BedDouble size={20}/></div>
        <div className="planner-create-action"><button type="button" className="primary" onClick={()=>setShowStayAdd(v=>!v)}><Plus size={16}/>{showStayAdd?"بستن فرم رزرو":"ثبت رزرو یا اقامت"}</button></div>
        {showStayAdd && <form className="trip-activity-form planner-entity-form" onSubmit={addStay}>
          <label className="trip-activity-title"><span>عنوان اقامت / رزرو *</span><input value={stayTitle} onChange={e=>setStayTitle(e.target.value)} maxLength={160} required placeholder="مثلاً اقامتگاه بوم‌گردی"/></label>
          <label><span>نوع</span><select value={stayKind} onChange={e=>setStayKind(e.target.value as TripStay["kind"])}><option value="hotel">هتل / اقامتگاه</option><option value="camp">کمپ / محل چادر</option><option value="rental">اجاره ویلا / سوئیت</option><option value="other">سایر رزروها</option></select></label>
          <label><span>ارائه‌دهنده</span><input value={stayProvider} onChange={e=>setStayProvider(e.target.value)} maxLength={120} placeholder="نام میزبان یا مجموعه"/></label>
          <label><span>مکان / نشانی</span><input value={stayLocation} onChange={e=>setStayLocation(e.target.value)} maxLength={200}/></label>
          <label><span>ورود</span><input type="date" value={stayCheckIn} onChange={e=>setStayCheckIn(e.target.value)}/></label>
          <label><span>خروج</span><input type="date" value={stayCheckOut} onChange={e=>setStayCheckOut(e.target.value)}/></label>
          <label><span>مبلغ کل (تومان)</span><input inputMode="numeric" value={stayAmount} onChange={e=>setStayAmount(e.target.value)}/></label>
          <label><span>مبلغ پرداخت‌شده (تومان)</span><input inputMode="numeric" value={stayPaidInput} onChange={e=>setStayPaidInput(e.target.value)} placeholder="بیعانه یا تسویه‌شده"/></label>
          <label><span>کد رزرو</span><input value={stayCode} onChange={e=>setStayCode(e.target.value)} maxLength={100}/></label>
          <label className="field-wide"><span>توضیحات</span><input value={stayNotes} onChange={e=>setStayNotes(e.target.value)} maxLength={500}/></label>
          <button type="submit" className="primary"><Plus size={15}/>ذخیره رزرو</button>
        </form>}
        {stays.length ? <div className="planner-record-list">{stays.map(item=><article className="planner-record-card" key={item.id}>
          <div><b>{item.title}</b><small>{item.provider||"ارائه‌دهنده ثبت نشده"} · {item.location||"مکان ثبت نشده"} · {item.checkIn||"—"} تا {item.checkOut||"—"}</small></div>
          <div className="planner-stay-payment"><strong>{toman(item.amountToman)}</strong><small>پرداخت: {toman(item.paidAmountToman)} · مانده: {toman(Math.max(0,item.amountToman-item.paidAmountToman))}</small></div>
          <label><span>وضعیت</span><select value={item.status} onChange={e=>updateStay(item.id,{status:e.target.value as TripStay["status"]})}><option value="planned">در انتظار</option><option value="confirmed">تأییدشده</option><option value="cancelled">لغوشده</option><option value="completed">انجام‌شده</option></select></label>
          <button type="button" className="secondary-action" onClick={()=>setEditingStayId(editingStayId===item.id?null:item.id)}>{editingStayId===item.id?"بستن ویرایش":"ویرایش"}</button>
          <button type="button" className="secondary-action" onClick={()=>updateTrip({...trip,stays:stays.filter(x=>x.id!==item.id)})}><X size={14}/>حذف</button>
          {editingStayId===item.id && <div className="planner-inline-editor">
            <label>عنوان<input value={item.title} onChange={e=>updateStay(item.id,{title:e.target.value})}/></label>
            <label>ارائه‌دهنده<input value={item.provider} onChange={e=>updateStay(item.id,{provider:e.target.value})}/></label>
            <label>نوع<select value={item.kind} onChange={e=>updateStay(item.id,{kind:e.target.value as TripStay["kind"]})}><option value="hotel">هتل / اقامتگاه</option><option value="camp">کمپ</option><option value="rental">اجاره</option><option value="other">سایر</option></select></label>
            <label>مکان<input value={item.location} onChange={e=>updateStay(item.id,{location:e.target.value})}/></label>
            <label>ورود<input type="date" value={item.checkIn} onChange={e=>updateStay(item.id,{checkIn:e.target.value})}/></label>
            <label>خروج<input type="date" value={item.checkOut} onChange={e=>updateStay(item.id,{checkOut:e.target.value})}/></label>
            <label>مبلغ کل<input inputMode="numeric" value={String(item.amountToman)} onChange={e=>updateStay(item.id,{amountToman:parseTomanInput(e.target.value),paidAmountToman:Math.min(item.paidAmountToman,parseTomanInput(e.target.value))})}/></label>
            <label>پرداخت‌شده<input inputMode="numeric" value={String(item.paidAmountToman)} onChange={e=>updateStay(item.id,{paidAmountToman:Math.min(item.amountToman,Math.max(0,parseTomanInput(e.target.value)))})}/></label>
            <label>کد رزرو<input value={item.confirmationCode} onChange={e=>updateStay(item.id,{confirmationCode:e.target.value})}/></label>
            <label className="field-wide">توضیحات<input value={item.notes} onChange={e=>updateStay(item.id,{notes:e.target.value})}/></label>
          </div>}
        </article>)}</div> : <p className="trip-detail-empty">هنوز رزروی ثبت نشده است؛ اطلاعات اقامت و رزروها را اینجا مستقل مدیریت کن.</p>}
      </section>}
      {activeWorkspaceTab === "reports" && <section className="trip-reports-panel">
        <div className="trip-budget-head"><div><span className="eyebrow">گزارش سفر</span><b>داشبورد تحلیلی سفر</b></div><PieChart size={20}/></div>
        <div className="planner-create-action"><button type="button" className="primary" onClick={exportTripReport}><Download size={16}/>دریافت نسخه نوشتاری گزارش (TXT)</button></div>
        <div className="trip-overview-grid"><div><small>بودجه مصوب</small><strong>{trip.budgetToman!==null?toman(trip.budgetToman):"تعیین نشده"}</strong></div><div><small>هزینه ثبت‌شده</small><strong>{toman(expenseCost)}</strong></div><div><small>پرداخت‌شده</small><strong>{toman(totalPaidCost)}</strong></div><div><small>مانده پرداخت رزروها</small><strong>{toman(stayRemainingAmount)}</strong></div><div><small>مانده بودجه</small><strong>{trip.budgetToman!==null?toman(budgetLeft):"—"}</strong></div><div><small>اعضا</small><strong>{members.length} نفر</strong></div><div><small>پیشرفت برنامه</small><strong>{activities.length?Math.round(completed/activities.length*100):0}٪</strong></div></div>
        <div className="planner-report-charts">
          <section className="planner-report-chart"><h4>ترکیب هزینه‌ها</h4>{chartEntries.length ? chartEntries.map(([name,value])=><div className="planner-bar-row" key={name}><span>{name}</span><i><b style={{width:(value/Math.max(1,chartTotal)*100)+"%"}}/></i><strong>{toman(value)}</strong></div>) : <small>پس از ثبت هزینه، نمودار ساخته می‌شود.</small>}</section>
          <section className="planner-report-chart"><h4>پیشرفت برنامه</h4>{[["انجام‌شده",completed],["باقی‌مانده",activities.length-completed]].map(([name,value])=><div className="planner-bar-row" key={name}><span>{name}</span><i><b style={{width:(Number(value)/Math.max(1,activities.length)*100)+"%"}}/></i><strong>{value}</strong></div>)}</section>
          <section className="planner-report-chart"><h4>وضعیت چک‌لیست وسایل</h4>{[["داریمش",checklistDone],["باید تهیه کنم",checklist.length-checklistDone]].map(([name,value])=><div className="planner-bar-row" key={name}><span>{name}</span><i><b style={{width:(Number(value)/Math.max(1,checklist.length)*100)+"%"}}/></i><strong>{value}</strong></div>)}</section>
          <section className="planner-report-chart"><h4>کارها و یادآورها</h4>{[["انجام‌شده",tasks.filter(x=>x.done).length],["باز",tasks.filter(x=>!x.done).length]].map(([name,value])=><div className="planner-bar-row" key={name}><span>{name}</span><i><b style={{width:(Number(value)/Math.max(1,tasks.length)*100)+"%"}}/></i><strong>{value}</strong></div>)}</section>
          <section className="planner-report-chart"><h4>وضعیت رزروها</h4>{(["planned","confirmed","cancelled","completed"] as const).map(status=>{const labels={planned:"در انتظار",confirmed:"تأییدشده",cancelled:"لغوشده",completed:"انجام‌شده"};const value=stays.filter(x=>x.status===status).length;return <div className="planner-bar-row" key={status}><span>{labels[status]}</span><i><b style={{width:(value/Math.max(1,stays.length)*100)+"%"}}/></i><strong>{value}</strong></div>})}</section>
          <section className="planner-report-chart"><h4>پرداخت هر هم‌سفر</h4>{members.length ? members.map(member=>{const paid=expenses.filter(x=>x.paidByMemberId===member.id).reduce((sum,x)=>sum+x.amountToman,0);const maxPaid=Math.max(1,...members.map(m=>expenses.filter(x=>x.paidByMemberId===m.id).reduce((sum,x)=>sum+x.amountToman,0)));return <div className="planner-bar-row" key={member.id}><span>{member.name}</span><i><b style={{width:(paid/maxPaid*100)+"%"}}/></i><strong>{toman(paid)}</strong></div>}) : <small>برای نمایش مشارکت، هم‌سفر اضافه کن.</small>}</section>
        </div>
        <p className="trip-detail-hint">گزارش‌ها از اطلاعات واقعی همین پرونده محاسبه می‌شوند؛ با هر ثبت، ویرایش یا حذف، شاخص‌ها به‌روز می‌شوند.</p>
        <button type="button" className="secondary-action" onClick={()=>onWorkspaceTabChange("expenses")}><Wallet size={15}/>جزئیات دفتر مالی</button>
      </section>}
      {activeWorkspaceTab === "checklist" && <section className="trip-checklist-panel">
            <div className="trip-budget-head"><div><span className="eyebrow">آماده‌سازی اختصاصی همین سفر</span><b>چک‌لیست وسایل و کارها</b></div><Backpack size={20}/></div>
            <div className="trip-checklist-progress"><span>{checklistDone} از {checklist.length} مورد آماده شده</span><div><i style={{width:(checklist.length ? checklistDone / checklist.length * 100 : 0) + "%"}}/></div></div>
            {checklist.length > 0 && checklistDone === checklist.length && <MotionFeedback variant="success" label="همه وسایل آماده‌اند" detail="چک‌لیست این سفر کامل شده است."/>}
            <div className="planner-create-action"><button type="button" className="primary" onClick={()=>setShowChecklistAdd(v=>!v)}><Plus size={16}/>{showChecklistAdd?"بستن فرم افزودن":"افزودن وسیله یا محصول"}</button></div>
            {showChecklistAdd && <form className="trip-checklist-form" onSubmit={addChecklistItem}>
              <input aria-label="مورد جدید برای این سفر" value={checklistTitle} onChange={event => setChecklistTitle(event.target.value)} maxLength={120} placeholder="مثلاً کپسول گاز، نقشه آفلاین یا دارو..." required/>
              <select aria-label="دسته چک‌لیست سفر" value={checklistCategory} onChange={event => setChecklistCategory(event.target.value)}>{checklistCategories.map(item => <option key={item}>{item}</option>)}</select>
              <button type="submit" className="primary"><Plus size={15}/>افزودن</button>
            </form>}
            {checklist.length ? <><div className="trip-checklist-filters" role="group" aria-label="فیلتر وضعیت وسایل">
              <button type="button" className={checklistStatusFilter === "all" ? "is-active" : ""} aria-pressed={checklistStatusFilter === "all"} onClick={() => setChecklistStatusFilter("all")}>همه ({checklist.length})</button>
              <button type="button" className={checklistStatusFilter === "have" ? "is-active" : ""} aria-pressed={checklistStatusFilter === "have"} onClick={() => setChecklistStatusFilter("have")}>داریمش ({checklistDone})</button>
              <button type="button" className={checklistStatusFilter === "missing" ? "is-active" : ""} aria-pressed={checklistStatusFilter === "missing"} onClick={() => setChecklistStatusFilter("missing")}>نداریمش ({checklist.length - checklistDone})</button>
            </div>
            {filteredChecklist.length ? <div className="trip-checklist-items">{filteredChecklist.map(item => <div className={"trip-checklist-item " + (item.checked ? "is-checked" : "")} key={item.id}>
              <label><input type="checkbox" checked={item.checked} onChange={() => toggleChecklistItem(item.id)}/><span><b>{item.title}</b><small className={"trip-checklist-category trip-checklist-category-" + Math.max(0, checklistCategories.indexOf(item.category))}>{item.category}</small><small className="trip-checklist-status">{item.checked ? "داریمش" : "باید تهیه کنم"}</small><small>آخرین تغییر: {new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" }).format(new Date(item.updatedAt))}</small></span></label>
              <button type="button" className="secondary-action" onClick={()=>setEditingChecklistId(editingChecklistId===item.id?null:item.id)}>{editingChecklistId===item.id?"بستن ویرایش":"ویرایش"}</button>
              <button type="button" aria-label="حذف مورد چک‌لیست" onClick={() => deleteChecklistItem(item.id)}><X size={14}/></button>
              {editingChecklistId===item.id && <div className="planner-inline-editor"><label>نام وسیله / محصول<input value={item.title} onChange={e=>updateChecklistItem(item.id,{title:e.target.value})}/></label><label>دسته‌بندی<select value={item.category} onChange={e=>updateChecklistItem(item.id,{category:e.target.value})}>{checklistCategories.map(category=><option key={category}>{category}</option>)}</select></label></div>}
            </div>)}</div> : <p className="trip-detail-empty">{checklistStatusFilter === "have" ? "هنوز موردی در وضعیت داریمش نیست." : "همه موارد این فیلتر وضعیت ندارند."}</p>}</> : <p className="trip-detail-empty">چک‌لیست اختصاصی این سفر خالی است؛ وسایل و کارهای موردنیاز را اضافه کن.</p>}
      </section>}
      {activeWorkspaceTab === "overview" && <section className="trip-overview-panel">
        <div className="trip-budget-head"><div><span className="eyebrow">خلاصه سفر</span><b>وضعیت کلی این سفر</b></div><Backpack size={20}/></div>
        <div className="trip-overview-grid">
          <div><small>هم‌سفران</small><strong>{members.length} نفر</strong></div><div><small>هزینه‌های ثبت‌شده</small><strong>{toman(expenseCost)}</strong></div><div><small>فعالیت‌های برنامه</small><strong>{activities.length} مورد</strong></div><div><small>وسایل آماده</small><strong>{checklistDone} از {checklist.length}</strong></div>
        </div>
        <p>هر بخش از سفر من مستقل است؛ اطلاعات هم‌سفران، دفتر هزینه و دنگ، برنامه روزانه و چک‌لیست را از زبانه مربوط به خودش مدیریت کن.</p>
        <div className="trip-overview-actions"><button type="button" onClick={()=>onWorkspaceTabChange("members")}><Users size={15}/>مدیریت هم‌سفران و دنگ</button><button type="button" onClick={()=>onWorkspaceTabChange("expenses")}><Wallet size={15}/>ثبت و بررسی هزینه‌ها</button><button type="button" onClick={()=>onWorkspaceTabChange("itinerary")}><Route size={15}/>تنظیم برنامه روزانه</button><button type="button" onClick={()=>onWorkspaceTabChange("checklist")}><ListChecks size={15}/>آماده‌سازی وسایل</button></div>
      </section>}
      {activeWorkspaceTab === "expenses" && <section className="trip-budget-panel">
            <div className="trip-budget-head"><div><span className="eyebrow">مدیریت مالی سفر</span><b>برآورد هزینه‌ها</b></div><Wallet size={20}/></div>
            <div className="trip-budget-metrics">
              <div><small>بودجه هدف</small><strong>{trip.budgetToman !== null ? toman(trip.budgetToman) : "تعیین نشده"}</strong></div>
              <div><small>هزینه کل ثبت‌شده</small><strong>{toman(estimatedCost)}</strong></div>
              <div><small>هزینه‌های پرداخت‌شده</small><strong>{toman(totalPaidCost)}</strong></div>
              <div><small>بودجه باقی‌مانده</small><strong className={trip.budgetToman !== null && budgetLeft < 0 ? "over-budget" : ""}>{trip.budgetToman !== null ? toman(budgetLeft) : "—"}</strong></div>
              <div><small>پیشرفت اجرا</small><strong>{activities.length ? Math.round(completed / activities.length * 100) + "٪" : "۰٪"}</strong></div>
            </div>
            {trip.budgetToman !== null && <div className="trip-budget-progress"><span className={budgetRatio >= 100 ? "over" : ""} style={{ width: budgetRatio + "%" }}/></div>}
            {trip.budgetToman !== null && budgetLeft < 0 && <MotionFeedback variant="attention" label="بودجه سفر رد شده است" detail="هزینه‌های برنامه‌ریزی‌شده از بودجه هدف بیشتر شده؛ بودجه یا برنامه را بازبینی کن."/>}
            {trip.budgetToman !== null && <small className="trip-budget-per-person">سهم بودجه هر نفر: {toman(Math.round(trip.budgetToman / Math.max(1, trip.travelersCount)))}</small>}
            <form className="trip-expense-form trip-expense-form-advanced" onSubmit={addExpense}>
              <label><span>نام هزینه *</span><input value={expenseTitle} onChange={event => setExpenseTitle(event.target.value)} maxLength={120} placeholder="مثلاً خرید مواد غذایی" required/></label>
              <label><span>دسته هزینه</span><select value={expenseCategory} onChange={event => setExpenseCategory(event.target.value)}>{expenseCategories.map(item => <option key={item}>{item}</option>)}</select></label>
              <label><span>مبلغ کل (تومان)</span><input inputMode="numeric" value={expenseAmount} onChange={event => setExpenseAmount(event.target.value)} placeholder="مثلاً ۲۵۰۰۰۰" required/></label>
              <label><span>تاریخ وقوع هزینه</span><input type="date" value={expenseDate} onChange={event => setExpenseDate(event.target.value)} required/></label>
              <label><span>روش پرداخت</span><select value={expensePaymentMethod} onChange={event => setExpensePaymentMethod(event.target.value as NonNullable<TripExpense["paymentMethod"]>)}><option value="cash">نقدی</option><option value="card">کارت‌خوان / کارت‌به‌کارت</option><option value="transfer">انتقال بانکی</option><option value="online">پرداخت اینترنتی</option><option value="other">سایر</option></select></label>
              <label><span>فروشگاه / ارائه‌دهنده</span><input value={expenseVendor} onChange={event => setExpenseVendor(event.target.value)} maxLength={120} placeholder="مثلاً پمپ‌بنزین یا اقامتگاه"/></label>
              <label><span>شماره رسید / پیگیری</span><input value={expenseReference} onChange={event => setExpenseReference(event.target.value)} maxLength={120} placeholder="اختیاری"/></label>
              <label><span>توضیح هزینه</span><select value={expenseDescription} onChange={event => { const value = event.target.value; setExpenseDescription(value); if (value === "children") setExcludedMemberIds(members.filter(member => member.ageGroup !== "child").map(member => member.id)); else if (value === "adult") setExcludedMemberIds(members.filter(member => member.ageGroup !== "adult").map(member => member.id)); else if (value === "shared") setExcludedMemberIds([]); }}>{expenseDescriptions.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
              <label><span>پرداخت‌کننده</span><select value={expensePayer} onChange={event => setExpensePayer(event.target.value)}><option value="">هنوز مشخص نیست</option>{members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
              <label><span>روش تقسیم سهم</span><select value={expenseSplitMode} onChange={event => setExpenseSplitMode(event.target.value as typeof expenseSplitMode)}><option value="equal">تقسیم مساوی بین افراد مشمول</option><option value="child_half">بزرگسال دو سهم، کودک یک سهم</option></select></label>
              <details className="trip-expense-included"><summary>افراد مشمول این هزینه ({members.length - excludedMemberIds.length} نفر از {members.length}) <ChevronDown size={14}/></summary><div>{members.map(member => <label key={member.id}><input type="checkbox" checked={!excludedMemberIds.includes(member.id)} onChange={event => setExcludedMemberIds(current => event.target.checked ? current.filter(id => id !== member.id) : [...current, member.id])}/>{member.name} <small>{member.ageGroup === "child" ? "کودک" : "بزرگسال"}</small></label>)}</div></details>
              <details className="trip-expense-extra"><summary>توضیحات تکمیلی هزینه <ChevronDown size={14}/></summary><textarea value={expenseNote} onChange={event => setExpenseNote(event.target.value)} maxLength={240} rows={2} placeholder="رسید، فروشگاه، جزئیات خرید یا توضیح دیگر..."/></details>
              <button type="submit" className="primary" disabled={!members.length || members.every(member => excludedMemberIds.includes(member.id))}><Plus size={15}/>ثبت و تقسیم دنگ</button>
            </form>
            {expenses.length > 0 ? <div className="trip-expense-list">{expenses.map(item => <div className="trip-expense-row" key={item.id}>
              <label className="trip-expense-paid"><input type="checkbox" checked={item.paid} onChange={event => updateExpense(item.id, { paid: event.target.checked })}/><span><b>{item.title}</b><small className={"trip-expense-category trip-expense-category-" + Math.max(0, expenseCategories.indexOf(item.category))}>{item.category}</small><small>{expenseDescriptions.find(option => option.value === item.descriptionKey)?.label || "سایر توضیحات"}</small><small>تاریخ: {item.expenseDate || item.createdAt.slice(0,10)} · {({cash:"نقدی",card:"کارت / کارت‌به‌کارت",transfer:"انتقال بانکی",online:"اینترنتی",other:"سایر"} as const)[item.paymentMethod || "other"]}</small><small>{item.vendor ? "فروشنده: " + item.vendor : "فروشنده ثبت نشده"}</small><small>{item.reference ? "رسید / پیگیری: " + item.reference : "شماره رسید ثبت نشده"}</small><small>{item.note || "بدون توضیح تکمیلی"}</small></span></label>
              <div className="trip-expense-amount"><strong>{toman(item.amountToman)}</strong><small>{item.splitMode === "child_half" ? "تقسیم وزنی: بزرگسال ۲ سهم، کودک ۱ سهم" : "تقسیم مساوی"}</small><small>{eligibleMembers(item).length} نفر · سهم هر نفر حدود {toman(Math.ceil(item.amountToman / Math.max(1, eligibleMembers(item).length)))}</small><small>{item.paidByMemberId ? "پرداخت‌کننده: " + (members.find(member => member.id === item.paidByMemberId)?.name || "نامشخص") : "پرداخت‌کننده مشخص نشده"}</small><small>{new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" }).format(new Date(item.createdAt))}</small><details className="trip-expense-share-details"><summary>سهم دقیق افراد</summary><div>{splitTripExpense(item, members).map(part => <span key={part.memberId}><b>{members.find(member => member.id === part.memberId)?.name || "هم‌سفر"}</b><strong>{toman(part.amountToman)}</strong></span>)}</div></details></div>
              <button type="button" aria-label="حذف هزینه" onClick={() => removeExpense(item.id)}><X size={15}/></button>
            </div>)}</div> : <p className="trip-detail-empty">هنوز هزینه مستقلی ثبت نشده است؛ می‌توانی هزینه‌ها را جدا از فعالیت‌ها ثبت کنی.</p>}

            <section className="trip-cost-chart">
              <div className="trip-budget-head"><div><span className="eyebrow">تحلیل مالی</span><b>ترکیب هزینه‌ها بر اساس دسته</b></div><PieChart size={20}/></div>
              {chartEntries.length ? <div className="trip-cost-chart-body"><div className="trip-donut" style={{ background: `conic-gradient(${chartGradient})` }}><div><small>جمع کل</small><strong>{toman(chartTotal)}</strong></div></div><div className="trip-cost-legend">{chartEntries.map(([category, amount], index) => <div key={category}><i style={{ background: costPalette[index % costPalette.length] }}/><span>{category}</span><b>{Math.round(amount / chartTotal * 100)}٪</b><small>{toman(amount)}</small></div>)}</div></div> : <MotionFeedback variant="empty" label="نمودار هزینه هنوز آماده نیست" detail="با ثبت هزینه یا برآورد فعالیت‌ها، ترکیب هزینه‌ها به‌صورت زنده نمایش داده می‌شود."/>}
            </section>
            <small className="trip-budget-note">هزینه‌های ثبت‌شده و برآورد فعالیت‌ها در نمودار تفکیک می‌شوند. هزینه واقعی را برای جلوگیری از دوباره‌شماری فقط یک بار در دفتر هزینه ثبت کن.</small>
          </section>
      }
      {activeWorkspaceTab === "itinerary" && <section className="trip-itinerary-panel">
            <div className="trip-budget-head"><div><span className="eyebrow">زمان‌بندی روزانه</span><b>فعالیت‌ها و توقف‌های سفر</b></div><button type="button" className="secondary-action trip-calendar-export" disabled={!activities.length && !tasks.some(task=>task.dueDate)} onClick={() => exportTripCalendar(trip)} title={activities.length || tasks.some(task=>task.dueDate) ? "دریافت فعالیت‌ها و کارهای سررسیددار برای تقویم گوشی" : "ابتدا فعالیت یا کار سررسیددار ثبت کن"}><Download size={15}/>دانلود تقویم</button></div>
            <div className="planner-create-action"><button type="button" className="primary" onClick={()=>setShowActivityAdd(v=>!v)}><Plus size={16}/>{showActivityAdd?"بستن فرم فعالیت":"افزودن فعالیت جدید"}</button></div>
            {showActivityAdd && <form className="trip-activity-form" onSubmit={addActivity}>
              <label className="trip-activity-title"><span>عنوان فعالیت *</span><input value={title} onChange={event => setTitle(event.target.value)} maxLength={120} placeholder="مثلاً حرکت به سمت آبشار" required/></label>
              <label><span>تاریخ</span><input type="date" value={activityDate} min={trip.startDate || undefined} max={trip.endDate || undefined} onChange={event => setActivityDate(event.target.value)} required/></label>
              <label><span>ساعت</span><input type="time" value={activityTime} onChange={event => setActivityTime(event.target.value)}/></label>
              <label><span>نوع فعالیت</span><select value={activityKind} onChange={event => setActivityKind(event.target.value as TripActivity["kind"])}>{Object.entries(activityLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
              <label><span>هزینه برآوردی (تومان)</span><input inputMode="numeric" value={cost} onChange={event => setCost(event.target.value)} placeholder="۰ اگر رایگان است"/></label>
              <label className="trip-activity-location"><span>مکان / توقف</span><input value={activityLocation} onChange={event => setActivityLocation(event.target.value)} maxLength={180} placeholder="نام محل یا نشانی"/></label>
              <details className="trip-activity-notes trip-note-dropdown"><summary>توضیحات اجرایی (اختیاری) <ChevronDown size={14}/></summary><input value={notes} onChange={event => setNotes(event.target.value)} maxLength={500} placeholder="رزرو، شماره تماس یا وسیله لازم"/></details>
              <button type="submit" className="primary"><Plus size={15}/>افزودن فعالیت</button>
            </form>}
            {days.length ? <div className="trip-agenda">{days.map(day => <section key={day} className="trip-agenda-day">
              <h4><CalendarDays size={15}/>{new Intl.DateTimeFormat("fa-IR", { dateStyle: "full" }).format(new Date(day + "T12:00:00"))}</h4>
              {activities.filter(item => item.date === day).map(item => <div className={"trip-agenda-item " + (item.done ? "is-done" : "")} key={item.id}>
                <label className="trip-agenda-check"><input type="checkbox" checked={item.done} onChange={() => toggleActivity(item.id)}/></label>
                <time>{item.time || "—"}</time><div><b>{item.title}</b><small className={"trip-activity-kind trip-activity-kind-" + Object.keys(activityLabels).indexOf(item.kind)}>{activityLabels[item.kind]}{item.location ? " · " + item.location : ""}</small><small className="trip-record-audit">ثبت: {new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" }).format(new Date(item.createdAt))}</small>{item.notes && <p>{item.notes}</p>}</div>
                {item.cost > 0 && <strong>{toman(item.cost)}</strong>}
                <button type="button" className="secondary-action" onClick={()=>setEditingActivityId(editingActivityId===item.id?null:item.id)}>{editingActivityId===item.id?"بستن ویرایش":"ویرایش"}</button>
                <button type="button" aria-label="حذف فعالیت" onClick={() => removeActivity(item.id)}><X size={15}/></button>
                {editingActivityId===item.id && <div className="planner-inline-editor">
                  <label>عنوان<input value={item.title} onChange={e=>updateActivity(item.id,{title:e.target.value})}/></label>
                  <label>تاریخ<input type="date" value={item.date} onChange={e=>updateActivity(item.id,{date:e.target.value})}/></label>
                  <label>ساعت<input type="time" value={item.time} onChange={e=>updateActivity(item.id,{time:e.target.value})}/></label>
                  <label>نوع<select value={item.kind} onChange={e=>updateActivity(item.id,{kind:e.target.value as TripActivity["kind"]})}>{Object.entries(activityLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
                  <label>مکان<input value={item.location} onChange={e=>updateActivity(item.id,{location:e.target.value})}/></label>
                  <label>هزینه تخمینی<input inputMode="numeric" value={String(item.cost)} onChange={e=>updateActivity(item.id,{cost:parseTomanInput(e.target.value)})}/></label>
                  <label className="field-wide">توضیحات<input value={item.notes} onChange={e=>updateActivity(item.id,{notes:e.target.value})}/></label>
                </div>}
              </div>)}
            </section>)}</div> : <p className="trip-detail-empty">هنوز فعالیتی ثبت نشده؛ با افزودن توقف‌ها، برنامه روزانه و برآورد هزینه سفر شکل می‌گیرد.</p>}
      </section>}
    </div>
  </article>;
}

function PackingCategoryGroup({ category, items, onToggle, onDelete, onAdd }: {
  category: string; items: PackingItem[]; onToggle: (id: string) => void; onDelete: (id: string) => void; onAdd: (title: string, category: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [adding, setAdding] = useState(false);
  const completed = items.filter(item => item.checked).length;
  return <section className={"packing-group packing-group-" + (items.length ? "has-items" : "empty")}>
    <header className="packing-group-head"><h3>{category}<span>{completed}/{items.length}</span></h3>
      <button type="button" className="packing-category-add-toggle" onClick={() => setAdding(value => !value)}><Plus size={14}/>{adding ? "بستن" : "افزودن به این دسته"}</button>
    </header>
    {adding && <form className="packing-category-add-form" onSubmit={event => { event.preventDefault(); if (!title.trim()) return; onAdd(title, category); setTitle(""); setAdding(false); }}>
      <input value={title} onChange={event => setTitle(event.target.value)} maxLength={80} placeholder={"مورد جدید در " + category} required/>
      <button type="submit" className="primary"><Plus size={14}/>ثبت</button>
    </form>}
    <div>{items.map(item => <div className={"packing-item " + (item.checked ? "packing-checked" : "")} key={item.id}>
      <label><input type="checkbox" checked={item.checked} onChange={() => onToggle(item.id)}/><span>{item.title}<small>{item.checked ? "داریمش" : "باید تهیه کنم"} · آخرین تغییر: {new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" }).format(new Date(item.updatedAt))}</small></span></label>
      <button type="button" aria-label={"حذف " + item.title} onClick={() => onDelete(item.id)}><X size={15}/></button>
    </div>)}
    {!items.length && !adding && <small className="packing-category-empty">هنوز موردی در این دسته نیست؛ از دکمه افزودن استفاده کن.</small>}</div>
  </section>;
}

export function TripPlannerPage(props: {
  publicProducts: Array<Product & { isDemo?: boolean }>;
  plannerCloudUserId: string | null; plannerCloudReady: boolean; plannerSyncBusy: boolean; plannerSyncNotice: string;
  openAccount: () => void; retrySync: () => void; exportBackup: () => void; importBackup: () => void;
  plannerHistory: Array<{version:number;createdAt:string;state:{trips:TripPlan[];packingItems:PackingItem[]}}>;
  plannerHistoryLoading: boolean; restoreHistory: (version:number) => void;
  packingItems: PackingItem[]; packingCategories: string[]; packingTitle: string; setPackingTitle: (value: string) => void;
  packingCategory: string; setPackingCategory: (value: string) => void;
  addPackingItem: (event: FormEvent<HTMLFormElement>) => void; addPackingItemToCategory: (title: string, category: string) => void; togglePackingItem: (id: string) => void;
  deletePackingItem: (id: string) => void; resetPackingChecks: () => void;
  trips: TripPlan[]; tripTitle: string; setTripTitle: (value: string) => void;
  tripDestination: string; setTripDestination: (value: string) => void;
  tripStart: string; setTripStart: (value: string) => void; tripEnd: string; setTripEnd: (value: string) => void;
  tripNotes: string; setTripNotes: (value: string) => void;
  tripType: TripPlan["tripType"]; setTripType: (value: TripPlan["tripType"]) => void;
  transportMode: TripPlan["transportMode"]; setTransportMode: (value: TripPlan["transportMode"]) => void;
  travelersCount: string; setTravelersCount: (value: string) => void;
  budgetToman: string; setBudgetToman: (value: string) => void;
  publicDestinations: Destination[]; createTrip: (event: FormEvent<HTMLFormElement>) => void;
  updateTrip: (trip: TripPlan) => void; changeTripStatus: (id: string) => void; deleteTrip: (id: string) => void;
  savedCount: number; savedContent: ReactNode; goTourism: () => void;
}) {
  const p = props;
  const selectedGearDestination = p.publicDestinations.find(destination => String(destination.id) === gearDestinationId) || p.publicDestinations[0] || null;
  const gearRecommendations = recommendTripGear(p.publicProducts, {
    tripType: p.tripType,
    difficulty: selectedGearDestination?.difficulty,
    season: selectedGearDestination?.bestSeason
  }, 8);
  const [activePlannerTab, setActivePlannerTab] = useState<"home" | "trips" | "members" | "finance" | "schedule" | "route" | "equipment" | "tasks" | "stays" | "reports" | "backup">("home");
  const [financeView, setFinanceView] = useState<"deng" | "expenses">("deng");
  const [showTripCreate, setShowTripCreate] = useState(false);
  const [showPackingAdd, setShowPackingAdd] = useState(false);
  const [gearDestinationId, setGearDestinationId] = useState("");
  const moduleTitles: Record<typeof activePlannerTab, string> = {home:"سفر من",trips:"پرونده‌ها",members:"اعضا و گروه‌ها",finance:"دفتر مالی",schedule:"برنامه و زمان‌بندی",route:"مسیر و توقف‌ها",equipment:"وسایل و تجهیزات",tasks:"کارها و یادآورها",stays:"رزروها و اقامت",reports:"گزارش‌ها",backup:"ذخیره و پشتیبان"};
  const workspaceTab = activePlannerTab === "finance" ? financeView : ({trips:"overview",members:"members",schedule:"itinerary",route:"route",equipment:"checklist",tasks:"tasks",stays:"stays",reports:"reports"} as const)[activePlannerTab as Exclude<typeof activePlannerTab,"finance"|"backup"|"home">] || "overview";
  const handleWorkspaceTabChange = (tab: "overview" | "members" | "deng" | "expenses" | "itinerary" | "route" | "checklist" | "tasks" | "stays" | "reports") => {
    const target: Record<typeof tab, "trips" | "members" | "finance" | "schedule" | "route" | "equipment" | "tasks" | "stays" | "reports"> = {
      overview: "trips", members: "members", deng: "finance", expenses: "finance", itinerary: "schedule",
      route: "route", checklist: "equipment", tasks: "tasks", stays: "stays", reports: "reports"
    };
    setActivePlannerTab(target[tab]);
  };
  const checkedCount = p.packingItems.filter(item => item.checked).length;
  const progress = p.packingItems.length ? Math.round(checkedCount / p.packingItems.length * 100) : 0;
  return <>
    <PageTitle eyebrow="برنامه‌ریز تخصصی سفر" title="سفر من" desc="از آماده‌سازی وسایل تا زمان‌بندی روزانه، مدیریت توقف‌ها و کنترل بودجه؛ پرونده اجرایی هر سفر را یک‌جا بساز."/>
    <div className="planner-sync-status" role="status"><span className={p.plannerCloudUserId && p.plannerCloudReady ? "connected" : ""}>{p.plannerSyncBusy ? "در حال همگام‌سازی…" : p.plannerSyncNotice}</span>{!p.plannerCloudUserId && <button type="button" className="textbtn" onClick={p.openAccount}>ورود برای همگام‌سازی <ArrowLeft size={14}/></button>}{p.plannerCloudUserId && !p.plannerCloudReady && <button type="button" className="textbtn" onClick={p.retrySync}>تلاش مجدد <ArrowLeft size={14}/></button>}</div>
    {activePlannerTab !== "home" && <div className="planner-module-toolbar"><button type="button" className="planner-back-button" onClick={()=>setActivePlannerTab("home")}><ArrowLeft size={16}/>بازگشت به منوی سفر من</button><span>بخش انتخاب‌شده: <b>{moduleTitles[activePlannerTab]}</b></span></div>}
    {activePlannerTab === "finance" && <div className="planner-finance-actions" aria-label="دسترسی‌های دفتر مالی"><button type="button" className={financeView==="deng"?"active":""} aria-pressed={financeView==="deng"} onClick={()=>setFinanceView("deng")}><Users size={16}/>دنگ و تسویه</button><button type="button" className={financeView==="expenses"?"active":""} aria-pressed={financeView==="expenses"} onClick={()=>setFinanceView("expenses")}><Wallet size={16}/>هزینه‌ها</button></div>}
    {activePlannerTab === "home" && <section className="planner-home-menu"><div className="planner-home-heading"><span className="eyebrow">مرکز مدیریت سفر</span><h2>از کجا شروع کنیم؟</h2><p>هیچ فرم یا بخشی از ابتدا باز نیست. برای ورود به هر قسمت، دکمه مربوط به آن را انتخاب کن.</p></div><div className="planner-home-grid">
      {([
        ["trips","پرونده‌ها",Backpack,p.trips.length,"ساخت و مدیریت سفرها"],
        ["members","اعضا و گروه‌ها",Users,p.trips.reduce((n,t)=>n+(t.members?.length||0),0),"مدیریت هم‌سفران هر سفر"],
        ["finance","دفتر مالی",Wallet,p.trips.reduce((n,t)=>n+(t.expenses?.length||0),0),"دنگ، هزینه‌ها و تسویه"],
        ["schedule","برنامه و زمان‌بندی",CalendarDays,p.trips.reduce((n,t)=>n+(t.activities?.length||0),0),"برنامه روزانه و فعالیت‌ها"],
        ["route","مسیر و توقف‌ها",MapPin,null,"مدیریت مسیر و نقاط توقف"],
        ["equipment","وسایل و تجهیزات",Tent,p.packingItems.length,"چک‌لیست داریمش و نداریمش"],
        ["tasks","کارها و یادآورها",ListChecks,p.trips.reduce((n,t)=>n+(t.tasks?.length||0),0),"پیگیری کارها و یادآورها"],
        ["stays","رزروها و اقامت",BedDouble,p.trips.reduce((n,t)=>n+(t.stays?.length||0),0),"مدیریت رزروها و اقامت"],
        ["reports","گزارش‌ها",PieChart,null,"گزارش پیشرفت و هزینه‌ها"],
        ["backup","ذخیره و پشتیبان",RotateCcw,p.plannerHistory.length,"خروجی، بازیابی و تاریخچه نسخه‌ها"]
      ] as const).map(([id,label,Icon,count,description])=><button type="button" className="planner-home-card" key={id} onClick={()=>{setActivePlannerTab(id);setShowTripCreate(false);}}><span className="planner-home-card-icon"><Icon size={21}/></span><span className="planner-home-card-copy"><b>{label}</b><small>{description}</small></span>{count!==null&&<span className="planner-home-card-count">{count}</span>}<ArrowLeft size={16} className="planner-home-card-arrow"/></button>)}
    </div></section>}
    {activePlannerTab === "backup" && <div className="planner-tab-panel">    <section className="backup-tools" aria-label="پشتیبان اطلاعات سفر"><div><b>پشتیبان اطلاعات شخصی</b><small>پرونده‌ها، اعضا، هزینه‌ها، برنامه، مسیر، کارها، رزروها و چک‌لیست را یک‌جا ذخیره و بین دستگاه‌ها منتقل کن.</small></div>
      <div className="backup-actions"><button type="button" className="secondary-action" onClick={p.exportBackup}><Download size={16}/>دانلود پشتیبان کامل</button><button type="button" className="secondary-action" onClick={p.importBackup}><Upload size={16}/>بازیابی پشتیبان</button></div>
    </section>
    <section className="planner-backup-stats">
      <div><small>پرونده‌های سفر</small><b>{p.trips.length}</b></div>
      <div><small>فعالیت‌های زمان‌بندی</small><b>{p.trips.reduce((n,t)=>n+(t.activities?.length||0),0)}</b></div>
      <div><small>کارها و یادآورها</small><b>{p.trips.reduce((n,t)=>n+(t.tasks?.length||0),0)}</b></div>
      <div><small>رزروها و اقامت</small><b>{p.trips.reduce((n,t)=>n+(t.stays?.length||0),0)}</b></div>
      <div><small>هزینه‌ها</small><b>{p.trips.reduce((n,t)=>n+(t.expenses?.length||0),0)}</b></div>
      <div><small>وسایل و محصولات</small><b>{p.packingItems.length+p.trips.reduce((n,t)=>n+(t.checklist?.length||0),0)}</b></div>
    </section>
    <details className="planner-history">
      <summary><span><b>تاریخچه و بازیابی نسخه‌ها</b><small>تا ۲۰ نسخه قبلی اطلاعات سفر و چک‌لیست نگهداری می‌شود.</small></span><span className="count-pill">{p.plannerHistory.length}</span></summary>
      <div className="planner-history-list">
        {p.plannerHistoryLoading && <small>در حال بارگذاری تاریخچه…</small>}
        {!p.plannerHistoryLoading && !p.plannerHistory.length && <small>پس از اولین تغییر ابری، نسخه‌های قبلی اینجا ثبت می‌شوند.</small>}
        {p.plannerHistory.map(entry => <div className="planner-history-item" key={entry.version}>
          <div><b>نسخه {entry.version}</b><small>{new Date(entry.createdAt).toLocaleString("fa-IR")} · {entry.state.trips.length} سفر · {entry.state.packingItems.length} مورد چک‌لیست</small></div>
          <button type="button" className="secondary-action" disabled={!p.plannerCloudReady || p.plannerHistoryLoading} onClick={() => p.restoreHistory(entry.version)}><RotateCcw size={15}/>بازیابی</button>
        </div>)}
      </div>
    </details>
</div>}
    {activePlannerTab === "equipment" && <div className="planner-tab-panel">    <section className="packing-panel" aria-label="وسایل و تجهیزات سفر">
      <div className="packing-header"><div><span className="eyebrow">قبل از حرکت</span><h2>چک‌لیست سفر</h2><p>وسایل و کارهای مهم را علامت بزن و موردهای مخصوص سفر خودت را اضافه کن.</p></div>
        <div className="packing-progress"><b>{checkedCount} / {p.packingItems.length}</b><small>{p.packingItems.length ? progress + "٪ آماده سفر" : "هنوز موردی ثبت نشده"}</small><div className="progress-track" role="progressbar" aria-label="پیشرفت آماده‌سازی سفر" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: progress + "%" }}/></div></div>
      </div>
      <div className="planner-create-action"><button type="button" className="primary" onClick={()=>setShowPackingAdd(v=>!v)}><Plus size={16}/>{showPackingAdd?"بستن فرم افزودن":"افزودن وسیله / محصول"}</button></div>
      {showPackingAdd && <form className="packing-add" onSubmit={event=>{p.addPackingItem(event);setShowPackingAdd(false);}}><input aria-label="مورد جدید چک‌لیست" value={p.packingTitle} onChange={event => p.setPackingTitle(event.target.value)} maxLength={80} placeholder="نام دقیق وسیله یا محصول را خودت وارد کن..." required/><select aria-label="دسته‌بندی چک‌لیست" value={p.packingCategory} onChange={event => p.setPackingCategory(event.target.value)}>{p.packingCategories.map(category => <option key={category}>{category}</option>)}</select><button type="submit" className="primary"><Plus size={16}/>افزودن</button></form>}
      <div className="packing-groups">{Array.from(new Set(p.packingItems.map(item=>item.category))).map(category => <PackingCategoryGroup key={category} category={category} items={p.packingItems.filter(item => item.category === category)} onToggle={p.togglePackingItem} onDelete={p.deletePackingItem} onAdd={p.addPackingItemToCategory}/> )}</div>
      <div className="packing-footer"><small>این فهرست در همین مرورگر ذخیره می‌شود و در فایل پشتیبان سفر هم قرار می‌گیرد.</small><button type="button" onClick={p.resetPackingChecks}>پاک‌کردن همه تیک‌ها</button></div>
    </section>
    <section className="trip-gear-advisor" aria-label="پیشنهاد تجهیزات بر اساس مقصد سفر">
      <div className="trip-gear-heading"><div><span className="eyebrow">پیشنهاد هوشمند کجاچی</span><h2>تجهیزات مناسب مقصدت</h2><p>پیشنهادها بر اساس نوع سفر، فصل و دشواری مقصد مرتب می‌شوند. کالاهای آزمایشی یا ناموجود قابل خرید نیستند.</p></div><Backpack size={25}/></div>
      <label className="trip-gear-destination"><span>مقصد مبنای پیشنهاد</span><select value={selectedGearDestination ? String(selectedGearDestination.id) : ""} onChange={event => setGearDestinationId(event.target.value)}><option value="">انتخاب مقصد</option>{p.publicDestinations.map(destination => <option key={destination.id} value={destination.id}>{destination.name} · {destination.province}</option>)}</select></label>
      {gearRecommendations.length ? <div className="trip-gear-grid">{gearRecommendations.map(({ product, reason, purchasable }) => <article className="trip-gear-card" key={product.id}>
        {product.image ? <img src={product.image} alt={product.name} loading="lazy" decoding="async"/> : <div className="trip-gear-image-placeholder"><Backpack/></div>}
        <div className="trip-gear-card-copy"><b>{product.name}</b><small>{product.category}</small><p>{reason}</p><span className={purchasable ? "trip-gear-availability available" : "trip-gear-availability unavailable"}>{product.isDemo ? "آزمایشی · غیرقابل سفارش" : purchasable ? "موجود در کاتالوگ" : "فعلاً ناموجود"}</span>
        <button type="button" onClick={() => p.addPackingItemToCategory(product.name, product.category || "تجهیزات پیشنهادی")}>افزودن به چک‌لیست <Plus size={14}/></button></div>
      </article>)}</div> : <div className="empty"><Backpack/><b>هنوز پیشنهاد دقیقی در کاتالوگ نداریم</b><span>با تکمیل دسته‌بندی و مشخصات محصولات، پیشنهادهای مقصد دقیق‌تر می‌شوند.</span></div>}
    </section>
</div>}
    {activePlannerTab === "trips" && <><div className="planner-create-action"><button type="button" className="primary" onClick={()=>setShowTripCreate(value=>!value)} aria-expanded={showTripCreate}><Plus size={17}/>{showTripCreate ? "بستن فرم ساخت سفر" : "ساخت سفر جدید"}</button></div>{showTripCreate && <form className="tripform tripform-advanced" onSubmit={event=>{p.createTrip(event);setShowTripCreate(false);}}>
      <div className="tripform-heading"><Route/><div><b>ساخت سفر</b><small>نوع سفر، وسیله جابه‌جایی، تعداد هم‌سفران و بودجه اولیه را ثبت کن.</small></div></div>
      <label className="field-wide"><span>عنوان سفر *</span><input required maxLength={80} value={p.tripTitle} onChange={event => p.setTripTitle(event.target.value)} placeholder="مثلاً سفر سه‌روزه به جنگل‌های شمال"/></label>
      <label><span>مقصد</span><select value={p.tripDestination} onChange={event => p.setTripDestination(event.target.value)}><option value="">هنوز انتخاب نکرده‌ام</option>{p.publicDestinations.map(destination => <option key={destination.id} value={destination.id}>{destination.name} · {destination.province}</option>)}</select></label>
      <label><span>نوع سفر</span><select value={p.tripType} onChange={event => p.setTripType(event.target.value as TripPlan["tripType"])}>{Object.entries(tripTypeLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label><span>وسیله جابه‌جایی</span><select value={p.transportMode} onChange={event => p.setTransportMode(event.target.value as TripPlan["transportMode"])}>{Object.entries(transportLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label><span>تعداد هم‌سفران</span><input type="number" min="1" max="500" step="1" value={p.travelersCount} onChange={event => p.setTravelersCount(event.target.value)} required/></label>
      <label><span>تاریخ شروع</span><input type="date" min={localDate()} value={p.tripStart} onChange={event => p.setTripStart(event.target.value)}/></label>
      <label><span>تاریخ پایان</span><input type="date" min={p.tripStart || localDate()} value={p.tripEnd} onChange={event => p.setTripEnd(event.target.value)}/></label>
      <label><span>بودجه کل (تومان)</span><input inputMode="numeric" value={p.budgetToman} onChange={event => p.setBudgetToman(event.target.value)} placeholder="مثلاً ۱۵۰۰۰۰۰۰"/></label>
      <details className="field-wide trip-note-dropdown"><summary>توضیحات تکمیلی، رزروها و نکات ایمنی (اختیاری) <ChevronDown size={14}/></summary><textarea rows={3} maxLength={2000} value={p.tripNotes} onChange={event => p.setTripNotes(event.target.value)} placeholder="شرایط مسیر، محدودیت‌ها، رزروها، نکات آب‌وهوا و موارد مهم..."/></details>
      <div className="tripform-actions"><small>اطلاعات در دستگاه ذخیره و در صورت ورود به حساب همگام‌سازی می‌شود.</small><button className="primary" type="submit">ساخت سفر <Plus size={17}/></button></div>
    </form>}</>}
    {activePlannerTab !== "backup" && activePlannerTab !== "equipment" && activePlannerTab !== "home" && <><div className="sectionhead trips-head"><div><span className="eyebrow">سفرهای فعال و گذشته</span><h2>{activePlannerTab === "trips" ? "فهرست سفرها" : "اطلاعات سفرها"} <span className="count-pill">{p.trips.length}</span></h2></div></div>{p.trips.length ? <div className="triplist">{p.trips.map(trip => <TripWorkspace key={trip.id} trip={trip} updateTrip={p.updateTrip} changeStatus={() => p.changeTripStatus(trip.id)} removeTrip={() => p.deleteTrip(trip.id)} destination={p.publicDestinations.find(item => item.id === trip.destinationId)} workspaceTab={workspaceTab} onWorkspaceTabChange={handleWorkspaceTabChange}/>)}</div> : <div className="empty"><Backpack/><b>هنوز برنامه سفری نداری</b><span>از تب پرونده‌ها اولین سفر را بساز.</span></div>}</>}
    {activePlannerTab === "trips" && <div className="sectionhead saved-head"><div><span className="eyebrow">برای بعداً نگه داشته‌ای</span><h2>مقصدهای ذخیره‌شده <span className="count-pill">{p.savedCount}</span></h2></div><button className="textbtn" onClick={p.goTourism}>کشف مقصدها <ArrowLeft size={16}/></button></div>}
    {activePlannerTab === "trips" && (p.savedCount > 0 ? p.savedContent : <div className="saved-empty"><BookmarkCheck/><span>هنوز مقصدی ذخیره نکرده‌ای.</span><button className="textbtn" onClick={p.goTourism}>دیدن مقصدها</button></div>)}
  </>;
}
