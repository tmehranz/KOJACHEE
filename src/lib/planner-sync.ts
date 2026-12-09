
export type PlannerTrip = {
  id: string; title: string; destinationId: number | null; startDate: string; endDate: string;
  notes: string; status: "planning" | "completed"; createdAt: string;
};
export type PlannerPackingItem = { id: string; title: string; category: string; checked: boolean };
export type UserTripPlannerState = {
  trips: PlannerTrip[];
  packingItems: PlannerPackingItem[];
  savedDestinationIds: number[];
};

const isValidIsoDate = (value: unknown): value is string => { if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const [year,month,day]=value.split("-").map(Number);const date=new Date(Date.UTC(year,month-1,day));return date.getUTCFullYear()===year&&date.getUTCMonth()===month-1&&date.getUTCDate()===day; };
const isValidDateRange = (start: unknown,end: unknown): boolean => { if(start!==""&&!isValidIsoDate(start))return false;if(end!==""&&!isValidIsoDate(end))return false;return !(typeof start==="string"&&typeof end==="string"&&start&&end&&start>end); };

const safeText = (value: unknown, max: number): string =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

export function normalizeUserTripPlannerState(value: unknown): UserTripPlannerState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { trips: [], packingItems: [], savedDestinationIds: [] };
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
    return [{ id, title, destinationId, startDate, endDate, notes: safeText(item.notes, 2000), status: item.status === "completed" ? "completed" : "planning", createdAt }];
  }) : [];
  const packingItems = Array.isArray(input.packingItems) ? input.packingItems.slice(0, 500).flatMap((raw): PlannerPackingItem[] => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
    const item = raw as Record<string, unknown>;
    const id = safeText(item.id, 120), title = safeText(item.title, 160);
    if (!id || !title) return [];
    return [{ id, title, category: safeText(item.category, 60) || "ضروری", checked: item.checked === true }];
  }) : [];
  const savedDestinationIds = Array.isArray(input.savedDestinationIds)
    ? [...new Set(input.savedDestinationIds.filter((id): id is number => Number.isSafeInteger(id) && id > 0))].slice(0, 1000)
    : [];
  return { trips, packingItems, savedDestinationIds };
}

export function mergeUserTripPlannerState(local: UserTripPlannerState, remote: UserTripPlannerState): UserTripPlannerState {
  const trips = new Map<string, PlannerTrip>();
  for (const item of [...local.trips, ...remote.trips]) trips.set(item.id, item);
  const packing = new Map<string, PlannerPackingItem>();
  for (const item of [...local.packingItems, ...remote.packingItems]) {
    const key = item.id || item.title.toLocaleLowerCase("fa");
    packing.set(key, item);
  }
  return {
    trips: [...trips.values()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 200),
    packingItems: [...packing.values()].slice(0, 500),
    savedDestinationIds: [...new Set([...local.savedDestinationIds, ...remote.savedDestinationIds])].slice(0, 1000),
  };
}
