const ALL_SEASONS = "همه فصل‌ها";

export function matchesDestinationSeason(bestSeason: string | null | undefined, selectedSeason: string): boolean {
  const selected = selectedSeason.trim();
  if (!selected || selected === ALL_SEASONS || !bestSeason?.trim()) return true;
  const normalized = bestSeason.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/\s+/g, " ").trim();
  return normalized.includes(selected.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/\s+/g, " ").trim());
}
