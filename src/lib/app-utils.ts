import { normalizeMapSearchText } from "./map-search";

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function isValidDateRange(start: unknown, end: unknown): boolean {
  if (start !== "" && !isValidIsoDate(start)) return false;
  if (end !== "" && !isValidIsoDate(end)) return false;
  if (typeof start === "string" && typeof end === "string" && start && end) return start <= end;
  return true;
}

export function normalizePackingTitle(value: unknown): string {
  return normalizeMapSearchText(value);
}

export function matchesSearch(query: unknown, fields: unknown[]): boolean {
  const needle = normalizeMapSearchText(query);
  if (!needle) return true;
  const haystack = normalizeMapSearchText(fields.filter((field) => typeof field === "string").join(" "));
  return needle.split(" ").filter(Boolean).every((word) => haystack.includes(word));
}
