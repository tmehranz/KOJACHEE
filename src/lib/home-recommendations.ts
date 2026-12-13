import type { Destination } from "../data";

const HISTORY_KEY = "kojachee:recentDestinationViews";
const MAX_HISTORY = 24;

function safeIds(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value.filter((id): id is number => Number.isSafeInteger(id) && id > 0).slice(0, MAX_HISTORY);
}

export function recordDestinationView(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0 || typeof localStorage === "undefined") return;
  try {
    const current = safeIds(JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"));
    localStorage.setItem(HISTORY_KEY, JSON.stringify([id, ...current.filter(item => item !== id)].slice(0, MAX_HISTORY)));
  } catch {
    // Browsing history is an enhancement; storage restrictions must not block destination details.
  }
}

export function recommendDestinations(
  destinations: Destination[],
  savedIds: number[] = [],
  recentIds: number[] = [],
  limit = 6
): Destination[] {
  const saved = new Set(safeIds(savedIds));
  const recent = new Set(safeIds(recentIds));
  const viewed = recentIds.find(id => Number.isSafeInteger(id) && id > 0);
  const viewedDestination = destinations.find(item => item.id === viewed);
  const scored = destinations
    .filter(item => !recent.has(item.id))
    .map((item, index) => {
      let score = 0;
      if (saved.has(item.id)) score += 12;
      if (item.featured) score += 2;
      if (viewedDestination && item.tag === viewedDestination.tag) score += 5;
      if (viewedDestination && item.region === viewedDestination.region) score += 3;
      if (item.verificationStatus === "verified") score += 2;
      return { item, score, index };
    });
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  const safeLimit = Number.isFinite(limit) ? Math.max(0, Math.min(24, Math.floor(limit))) : 6;
  return scored.slice(0, safeLimit).map(entry => entry.item);
}
