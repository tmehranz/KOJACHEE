export type TripActivity = {
  id: string;
  date: string;
  time: string;
  title: string;
  location: string;
  notes: string;
  kind: "visit" | "meal" | "transfer" | "rest" | "other";
  category: string;
  cost: number;
  done: boolean;
  createdAt: string;
  updatedAt: string;
};
export type TripMember = {
  id: string; name: string; gender: "female" | "male" | "unspecified"; ageGroup: "child" | "adult"; createdAt: string; updatedAt: string;
};
export type TripExpense = {
  id: string; title: string; category: string; amountToman: number; note: string; descriptionKey: string;
  paid: boolean; paidByMemberId: string; excludedMemberIds: string[]; splitMode: "equal" | "child_half";
  expenseDate?: string; paymentMethod?: "cash" | "card" | "transfer" | "online" | "other"; vendor?: string; reference?: string;
  createdAt: string; updatedAt: string;
};
export type TripChecklistItem = { id: string; title: string; category: string; checked: boolean; createdAt: string; updatedAt: string };
export type TripTask = { id: string; title: string; category: string; priority: "low" | "normal" | "high" | "urgent"; assignedMemberId: string; dueDate: string; dueTime: string; reminderAt: string; notes: string; done: boolean; createdAt: string; updatedAt: string };
export type TripStay = { id: string; title: string; provider: string; kind: "hotel" | "camp" | "rental" | "other"; location: string; checkIn: string; checkOut: string; amountToman: number; paidAmountToman: number; confirmationCode: string; status: "planned" | "confirmed" | "cancelled" | "completed"; notes: string; createdAt: string; updatedAt: string };
export type TripSettlementPayment = { id: string; fromMemberId: string; toMemberId: string; amountToman: number; paidAt: string; notes: string; createdAt: string };
export type PlannerTrip = {
  id: string;
  title: string;
  destinationId: number | null;
  startDate: string;
  endDate: string;
  notes: string;
  status: "planning" | "completed";
  createdAt: string;
  updatedAt: string;
  tripType: "nature" | "road" | "camping" | "cultural" | "urban";
  transportMode: "car" | "motorcycle" | "public" | "walking";
  travelersCount: number;
  members: TripMember[];
  budgetToman: number | null;
  activities: TripActivity[];
  expenses: TripExpense[];
  checklist: TripChecklistItem[];
  tasks: TripTask[];
  stays: TripStay[];
  settlementPayments: TripSettlementPayment[];
};
export type PlannerPackingItem = { id: string; title: string; category: string; checked: boolean; createdAt: string; updatedAt: string };
export type PlannerDeletion = { id: string; deletedAt: string };
export type UserTripPlannerState = {
  trips: PlannerTrip[];
  packingItems: PlannerPackingItem[];
  savedDestinationIds: number[];
  deletedTrips: PlannerDeletion[];
  deletedPackingItems: PlannerDeletion[];
};

const isValidIsoDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};
const isValidDateRange = (start: unknown, end: unknown): boolean => {
  if (start !== "" && !isValidIsoDate(start)) return false;
  if (end !== "" && !isValidIsoDate(end)) return false;
  return !(typeof start === "string" && typeof end === "string" && start && end && start > end);
};
const safeText = (value: unknown, max: number): string => typeof value === "string" ? value.trim().slice(0, max) : "";
const safeMoney = (value: unknown): number => Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= 1_000_000_000_000 ? Number(value) : 0;
const safeTimestamp = (value: unknown): string => typeof value === "string" && Number.isFinite(Date.parse(value)) ? value.slice(0, 40) : new Date(0).toISOString();
const tripTypes = new Set(["nature", "road", "camping", "cultural", "urban"]);
const transportModes = new Set(["car", "motorcycle", "public", "walking"]);
const activityKinds = new Set(["visit", "meal", "transfer", "rest", "other"]);
const legacyTransport: Record<string, PlannerTrip["transportMode"]> = {
  "خودروی شخصی": "car", "موتورسیکلت": "motorcycle", "اتوبوس و حمل‌ونقل عمومی": "public",
  "قطار": "public", "هواپیما": "public", "پیاده‌روی": "walking", "ترکیبی": "car"
};

function normalizeChecklistItem(value: unknown, index: number): TripChecklistItem | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  const title = safeText(item.title, 120);
  if (!title) return null;
  const createdAt = safeTimestamp(item.createdAt);
  return { id: safeText(item.id, 120) || "check-" + index, title, category: safeText(item.category, 60) || "ضروری", checked: item.checked === true, createdAt, updatedAt: safeTimestamp(item.updatedAt) === new Date(0).toISOString() ? createdAt : safeTimestamp(item.updatedAt) };
}

function normalizeTask(value: unknown, index: number): TripTask | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>, title = safeText(item.title, 160);
  if (!title) return null;
  const createdAt = safeTimestamp(item.createdAt);
  return { id: safeText(item.id,120) || "task-" + index, title, category: safeText(item.category,60) || "عمومی",
    priority: ["low","normal","high","urgent"].includes(String(item.priority)) ? item.priority as TripTask["priority"] : "normal",
    assignedMemberId: safeText(item.assignedMemberId, 120),
    dueDate: isValidIsoDate(item.dueDate) ? item.dueDate : "", dueTime: typeof item.dueTime === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(item.dueTime) ? item.dueTime : "",
    reminderAt: typeof item.reminderAt === "string" && Number.isFinite(Date.parse(item.reminderAt)) ? item.reminderAt.slice(0,40) : "",
    notes: safeText(item.notes,500), done: item.done === true, createdAt, updatedAt: safeTimestamp(item.updatedAt) === new Date(0).toISOString() ? createdAt : safeTimestamp(item.updatedAt) };
}
function normalizeStay(value: unknown, index: number): TripStay | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>, title = safeText(item.title,160);
  if (!title) return null;
  const createdAt = safeTimestamp(item.createdAt);
  const kind = ["hotel","camp","rental","other"].includes(String(item.kind)) ? item.kind as TripStay["kind"] : "other";
  const status = ["planned","confirmed","cancelled","completed"].includes(String(item.status)) ? item.status as TripStay["status"] : "planned";
  return { id: safeText(item.id,120) || "stay-" + index, title, provider: safeText(item.provider,120), kind,
    location: safeText(item.location,200), checkIn: isValidIsoDate(item.checkIn) ? item.checkIn : "", checkOut: isValidIsoDate(item.checkOut) ? item.checkOut : "",
    amountToman: safeMoney(item.amountToman), paidAmountToman: Math.min(safeMoney(item.amountToman), safeMoney(item.paidAmountToman)), confirmationCode: safeText(item.confirmationCode,100), status, notes: safeText(item.notes,500),
    createdAt, updatedAt: safeTimestamp(item.updatedAt) === new Date(0).toISOString() ? createdAt : safeTimestamp(item.updatedAt) };
}

function normalizeExpense(value: unknown, index: number): TripExpense | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  const category = safeText(item.category, 60);
  const amountToman = safeMoney(item.amountToman);
  if (!category || amountToman <= 0) return null;
  const excludedMemberIds = Array.isArray(item.excludedMemberIds) ? [...new Set(item.excludedMemberIds.filter((id): id is string => typeof id === "string" && id.length <= 120))].slice(0, 500) : [];
  return {
    id: safeText(item.id, 120) || "expense-" + index, title: safeText(item.title, 120) || category, category, amountToman, note: safeText(item.note, 240),
    descriptionKey: safeText(item.descriptionKey, 80) || "other", paid: item.paid === true,
    paidByMemberId: safeText(item.paidByMemberId, 120), excludedMemberIds, splitMode: item.splitMode === "child_half" ? "child_half" : "equal",
    expenseDate: isValidIsoDate(item.expenseDate) ? item.expenseDate : (safeTimestamp(item.createdAt).slice(0, 10)),
    paymentMethod: ["cash","card","transfer","online","other"].includes(String(item.paymentMethod)) ? item.paymentMethod as TripExpense["paymentMethod"] : "other",
    vendor: safeText(item.vendor, 120), reference: safeText(item.reference, 120), createdAt: safeTimestamp(item.createdAt), updatedAt: safeTimestamp(item.updatedAt)
  };
}

function normalizeActivity(value: unknown, index: number): TripActivity | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  const title = safeText(item.title, 120);
  const date = isValidIsoDate(item.date) ? item.date : "";
  const time = typeof item.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time) ? item.time : "";
  if (!title || !date) return null;
  const kind = typeof item.kind === "string" && activityKinds.has(item.kind) ? item.kind as TripActivity["kind"] : "other";
  return {
    id: safeText(item.id, 120) || "activity-" + index, date, time, title, createdAt: safeTimestamp(item.createdAt), updatedAt: safeTimestamp(item.updatedAt),
    location: safeText(item.location, 180), notes: safeText(item.notes, 500), kind,
    category: safeText(item.category, 60) || "سایر", cost: safeMoney(item.cost), done: item.done === true
  };
}

export function normalizeUserTripPlannerState(value: unknown): UserTripPlannerState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { trips: [], packingItems: [], savedDestinationIds: [], deletedTrips: [], deletedPackingItems: [] };
  const input = value as Record<string, unknown>;
  const trips = Array.isArray(input.trips) ? input.trips.slice(0, 200).flatMap((raw): PlannerTrip[] => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
    const item = raw as Record<string, unknown>;
    const id = safeText(item.id, 120), title = safeText(item.title, 160);
    const startDate = item.startDate == null || item.startDate === "" ? "" : isValidIsoDate(item.startDate) ? item.startDate : "__invalid__";
    const endDate = item.endDate == null || item.endDate === "" ? "" : isValidIsoDate(item.endDate) ? item.endDate : "__invalid__";
    if (!id || !title || !isValidDateRange(startDate, endDate)) return [];
    const destinationId = Number.isSafeInteger(item.destinationId) && Number(item.destinationId) > 0 ? Number(item.destinationId) : null;
    const createdAt = typeof item.createdAt === "string" && Number.isFinite(Date.parse(item.createdAt)) ? item.createdAt.slice(0, 40) : new Date(0).toISOString();
    const rawTransport = safeText(item.transport, 80);
    const transportMode = typeof item.transportMode === "string" && transportModes.has(item.transportMode)
      ? item.transportMode as PlannerTrip["transportMode"] : legacyTransport[rawTransport] || "car";
    const tripType = typeof item.tripType === "string" && tripTypes.has(item.tripType) ? item.tripType as PlannerTrip["tripType"] : "nature";
    const travelersCount = Number.isSafeInteger(item.travelersCount) && Number(item.travelersCount) >= 1 && Number(item.travelersCount) <= 500 ? Number(item.travelersCount) : 1;
    const rawBudget = item.budgetToman ?? item.estimatedBudget;
    const budgetToman = rawBudget == null || rawBudget === "" ? null : safeMoney(rawBudget);
    const rawActivities = Array.isArray(item.activities) ? item.activities : Array.isArray(item.itinerary) ? item.itinerary : [];
    const activities = rawActivities.slice(0, 300).flatMap((entry, index) => {
      const activity = normalizeActivity(entry, index);
      return activity && (!startDate || activity.date >= startDate) && (!endDate || activity.date <= endDate) ? [activity] : [];
    }).sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
    const expenses = Array.isArray(item.expenses) ? item.expenses.slice(0, 500).flatMap((entry, index) => {
      const expense = normalizeExpense(entry, index);
      return expense ? [expense] : [];
    }) : [];
    const rawMembers = Array.isArray(item.members) ? item.members.slice(0, 500) : [];
    const seenMemberIds = new Set<string>();
    const members: TripMember[] = rawMembers.flatMap((entry, index) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
      const member = entry as Record<string, unknown>;
      const name = safeText(member.name, 80);
      if (!name) return [];
      const memberId = safeText(member.id, 120) || "member-" + index;
      if (seenMemberIds.has(memberId)) return [];
      seenMemberIds.add(memberId);
      const gender = member.gender === "female" || member.gender === "male" ? member.gender : "unspecified";
      const ageGroup = member.ageGroup === "child" ? "child" : "adult";
      const memberCreatedAt = safeTimestamp(member.createdAt);
      return [{ id: memberId, name, gender, ageGroup, createdAt: memberCreatedAt, updatedAt: safeTimestamp(member.updatedAt) === new Date(0).toISOString() ? memberCreatedAt : safeTimestamp(member.updatedAt) }];
    });
    const normalizedMembers: TripMember[] = members.length ? members : Array.from({ length: Math.min(travelersCount, 500) }, (_, index) => ({
      id: id + "-member-" + (index + 1), name: "هم‌سفر " + (index + 1), gender: "unspecified" as const, ageGroup: "adult" as const, createdAt, updatedAt: createdAt
    }));
    const validMemberIds = new Set(normalizedMembers.map(member => member.id));
    const seenExpenseIds = new Set<string>();
    const normalizedExpenses = expenses.flatMap(expense => {
      if (seenExpenseIds.has(expense.id)) return [];
      seenExpenseIds.add(expense.id);
      const paidByMemberId = validMemberIds.has(expense.paidByMemberId) ? expense.paidByMemberId : "";
      return [{
        ...expense,
        paidByMemberId,
        paid: expense.paid && Boolean(paidByMemberId),
        excludedMemberIds: expense.excludedMemberIds.filter(memberId => validMemberIds.has(memberId))
      }];
    });
    const checklist = Array.isArray(item.checklist) ? item.checklist.slice(0, 300).flatMap((entry, index) => {
      const checklistItem = normalizeChecklistItem(entry, index);
      return checklistItem && !/^(nature|road|camping|cultural|urban)-starter-\\d+$/.test(checklistItem.id) ? [checklistItem] : [];
    }) : [];
    const tasks = Array.isArray(item.tasks) ? item.tasks.slice(0,500).flatMap((entry,index) => { const task = normalizeTask(entry,index); return task ? [{ ...task, assignedMemberId: normalizedMembers.some(member => member.id === task.assignedMemberId) ? task.assignedMemberId : "" }] : []; }) : [];
    const stays = Array.isArray(item.stays) ? item.stays.slice(0,300).flatMap((entry,index) => { const stay = normalizeStay(entry,index); return stay ? [stay] : []; }) : [];
    const seenSettlementIds = new Set<string>();
    const settlementPayments: TripSettlementPayment[] = Array.isArray(item.settlementPayments) ? item.settlementPayments.slice(0,1000).flatMap((entry,index) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
      const payment = entry as Record<string, unknown>;
      const paymentId = safeText(payment.id,120) || "settlement-"+index;
      const fromMemberId = safeText(payment.fromMemberId,120), toMemberId = safeText(payment.toMemberId,120), amountToman = safeMoney(payment.amountToman);
      if (seenSettlementIds.has(paymentId) || !fromMemberId || !toMemberId || fromMemberId === toMemberId || amountToman <= 0 || !validMemberIds.has(fromMemberId) || !validMemberIds.has(toMemberId)) return [];
      seenSettlementIds.add(paymentId);
      return [{ id:paymentId, fromMemberId, toMemberId, amountToman, paidAt:safeTimestamp(payment.paidAt), notes:safeText(payment.notes,300), createdAt:safeTimestamp(payment.createdAt) }];
    }) : [];
    return [{
      id, title, destinationId, startDate, endDate, notes: safeText(item.notes, 2000),
      status: item.status === "completed" ? "completed" : "planning", createdAt, updatedAt: safeTimestamp(item.updatedAt) === new Date(0).toISOString() ? createdAt : safeTimestamp(item.updatedAt),
      tripType, transportMode, travelersCount: normalizedMembers.length, members: normalizedMembers, budgetToman, activities, expenses: normalizedExpenses, checklist, tasks, stays, settlementPayments
    }];
  }) : [];
  const packingItems = Array.isArray(input.packingItems) ? input.packingItems.slice(0, 500).flatMap((raw): PlannerPackingItem[] => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
    const item = raw as Record<string, unknown>;
    const id = safeText(item.id, 120), title = safeText(item.title, 160);
    if (!id || !title || id.startsWith("pack-")) return [];
    const createdAt = safeTimestamp(item.createdAt);
    return [{ id, title, category: safeText(item.category, 60) || "عمومی", checked: item.checked === true, createdAt, updatedAt: safeTimestamp(item.updatedAt) === new Date(0).toISOString() ? createdAt : safeTimestamp(item.updatedAt) }];
  }) : [];
  const savedDestinationIds = Array.isArray(input.savedDestinationIds)
    ? [...new Set(input.savedDestinationIds.filter((id): id is number => Number.isSafeInteger(id) && id > 0))].slice(0, 1000)
    : [];
  const normalizeDeletions = (raw: unknown): PlannerDeletion[] => {
    if (!Array.isArray(raw)) return [];
    const byId = new Map<string, PlannerDeletion>();
    for (const entry of raw.slice(0, 2000)) {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
      const item = entry as Record<string, unknown>;
      const id = safeText(item.id, 120);
      if (!id) continue;
      const deletion = { id, deletedAt: safeTimestamp(item.deletedAt) };
      const current = byId.get(id);
      if (!current || Date.parse(deletion.deletedAt) > Date.parse(current.deletedAt)) byId.set(id, deletion);
    }
    return [...byId.values()];
  };
  return { trips, packingItems, savedDestinationIds, deletedTrips: normalizeDeletions(input.deletedTrips), deletedPackingItems: normalizeDeletions(input.deletedPackingItems) };
}

export function splitTripExpense(expense: Pick<TripExpense, "amountToman" | "excludedMemberIds" | "splitMode">, members: TripMember[]): Array<{ memberId: string; amountToman: number }> {
  const eligible = members.filter(member => !expense.excludedMemberIds.includes(member.id));
  if (!eligible.length || expense.amountToman <= 0) return [];
  const weights = eligible.map(member => expense.splitMode === "child_half" && member.ageGroup === "child" ? 1 : expense.splitMode === "child_half" ? 2 : 1);
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const exact = weights.map(weight => expense.amountToman * weight / totalWeight);
  const amounts = exact.map(Math.floor);
  let remainder = expense.amountToman - amounts.reduce((sum, amount) => sum + amount, 0);
  const order = exact.map((amount, index) => ({ index, fraction: amount - amounts[index] })).sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (let index = 0; index < order.length && remainder > 0; index++, remainder--) amounts[order[index].index] += 1;
  return eligible.map((member, index) => ({ memberId: member.id, amountToman: amounts[index] }));
}

export function calculateTripMemberBalances(members: TripMember[], expenses: TripExpense[], settlementPayments: TripSettlementPayment[] = []) {
  return members.map(member => {
    const share = expenses.reduce((sum, expense) => sum + (splitTripExpense(expense, members).find(part => part.memberId === member.id)?.amountToman || 0), 0);
    const paid = expenses.filter(expense => expense.paid && expense.paidByMemberId === member.id).reduce((sum, expense) => sum + expense.amountToman, 0);
    const settlementPaid = settlementPayments.filter(payment => payment.fromMemberId === member.id).reduce((sum,payment)=>sum+payment.amountToman,0);
    const settlementReceived = settlementPayments.filter(payment => payment.toMemberId === member.id).reduce((sum,payment)=>sum+payment.amountToman,0);
    return { ...member, share, paid, settlementPaid, settlementReceived, balance: share - paid - settlementPaid + settlementReceived };
  });
}

export function calculateTripSettlements(members: TripMember[], expenses: TripExpense[], settlementPayments: TripSettlementPayment[] = []) {
  const balances = calculateTripMemberBalances(members, expenses, settlementPayments);
  const debtors = balances.filter(item => item.balance > 0).map(item => ({ id: item.id, name: item.name, remaining: item.balance }));
  const creditors = balances.filter(item => item.balance < 0).map(item => ({ id: item.id, name: item.name, remaining: -item.balance }));
  const settlements: Array<{ fromMemberId: string; fromName: string; toMemberId: string; toName: string; amountToman: number }> = [];
  let debtorIndex = 0, creditorIndex = 0;
  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex], creditor = creditors[creditorIndex];
    const amountToman = Math.min(debtor.remaining, creditor.remaining);
    if (amountToman > 0) settlements.push({ fromMemberId: debtor.id, fromName: debtor.name, toMemberId: creditor.id, toName: creditor.name, amountToman });
    debtor.remaining -= amountToman; creditor.remaining -= amountToman;
    if (debtor.remaining === 0) debtorIndex++;
    if (creditor.remaining === 0) creditorIndex++;
  }
  return settlements;
}

export function mergeUserTripPlannerState(local: UserTripPlannerState, remote: UserTripPlannerState): UserTripPlannerState {
  const isNewer = (candidate: { updatedAt: string; createdAt: string }, current: { updatedAt: string; createdAt: string }) =>
    Date.parse(candidate.updatedAt || candidate.createdAt) >= Date.parse(current.updatedAt || current.createdAt);
  const mergeDeletions = (left: PlannerDeletion[], right: PlannerDeletion[]) => {
    const merged = new Map<string, PlannerDeletion>();
    for (const item of [...left, ...right]) {
      const current = merged.get(item.id);
      if (!current || Date.parse(item.deletedAt) > Date.parse(current.deletedAt)) merged.set(item.id, item);
    }
    return [...merged.values()].sort((a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt)).slice(0, 2000);
  };
  const deletedTrips = mergeDeletions(local.deletedTrips || [], remote.deletedTrips || []);
  const deletedPackingItems = mergeDeletions(local.deletedPackingItems || [], remote.deletedPackingItems || []);
  const trips = new Map<string, PlannerTrip>();
  for (const item of [...local.trips, ...remote.trips]) {
    const current = trips.get(item.id);
    if (!current || isNewer(item, current)) trips.set(item.id, item);
  }
  const packing = new Map<string, PlannerPackingItem>();
  for (const item of [...local.packingItems, ...remote.packingItems]) {
    const key = item.id || item.title.toLocaleLowerCase("fa");
    const current = packing.get(key);
    if (!current || isNewer(item, current)) packing.set(key, item);
  }
  const tripDeletions = new Map(deletedTrips.map(item => [item.id, Date.parse(item.deletedAt)]));
  const packingDeletions = new Map(deletedPackingItems.map(item => [item.id, Date.parse(item.deletedAt)]));
  const visibleTrips = [...trips.values()].filter(item => (tripDeletions.get(item.id) ?? -1) < Date.parse(item.updatedAt || item.createdAt));
  const visiblePacking = [...packing.values()].filter(item => (packingDeletions.get(item.id) ?? -1) < Date.parse(item.updatedAt || item.createdAt));
  return {
    trips: visibleTrips.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 200),
    packingItems: visiblePacking.slice(0, 500),
    savedDestinationIds: [...new Set([...local.savedDestinationIds, ...remote.savedDestinationIds])].slice(0, 1000),
    deletedTrips, deletedPackingItems
  };
}
