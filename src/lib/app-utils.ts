
const digitMap: Record<string, string> = {
  "۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9",
  "٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9"
};

export function normalizeMapSearchText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.toLocaleLowerCase("fa")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[يى]/g, "ی").replace(/[ك]/g, "ک")
    .replace(/[۰-۹٠-٩]/g, digit => digitMap[digit] ?? digit)
    .replace(/[\u200c\s]+/g, " ")
    .replace(/[،؛,:|/\\-]+/g, " ")
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .replace(/\s+/g, " ").trim();
}

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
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

export type MainAppTab = "home" | "tourism" | "map" | "store" | "trips" | "journal" | "content" | "management";
const mainAppTabs = new Set<MainAppTab>(["home","tourism","map","store","trips","journal","content","management"]);

export function resolveMainAppTab(href: string): MainAppTab {
  try {
    const url = new URL(href);
    if (url.searchParams.get("page")) return "content";
    const requested = url.searchParams.get("tab") as MainAppTab | null;
    return requested && mainAppTabs.has(requested) ? requested : "home";
  } catch {
    return "home";
  }
}

export function buildMainAppTabUrl(href: string, tab: MainAppTab, pageSlug = ""): string {
  const url = new URL(href);
  if (tab === "content" && pageSlug.trim()) url.searchParams.set("page", pageSlug.trim());
  else url.searchParams.delete("page");
  if (tab === "home") url.searchParams.delete("tab");
  else url.searchParams.set("tab", tab);
  return url.pathname + url.search + url.hash;
}
