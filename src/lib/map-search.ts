const persianDigitMap: Record<string, string> = {
  "۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9",
  "٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9"
};

export function normalizeMapSearchText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .toLocaleLowerCase("fa")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[يى]/g, "ی")
    .replace(/[ك]/g, "ک")
    .replace(/[۰-۹٠-٩]/g, (digit) => persianDigitMap[digit] ?? digit)
    .replace(/[\u200c\s]+/g, " ")
    .replace(/[،؛,:|/\\-]+/g, " ")
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function scoreMapSearchMatch(query: string, fields: unknown[]): number {
  const needle = normalizeMapSearchText(query);
  if (!needle) return 0;
  const normalized = fields.map(normalizeMapSearchText).filter(Boolean);
  if (normalized.length === 0) return 0;
  const [name = "", ...metadata] = normalized;
  if (name === needle) return 100;
  if (name.startsWith(needle)) return 85;
  if (name.split(" ").some((word) => word.startsWith(needle))) return 75;
  if (name.includes(needle)) return 65;
  if (metadata.some((field) => field === needle)) return 55;
  if (normalized.some((field) => field.includes(needle))) return 40;
  const queryWords = needle.split(" ").filter(Boolean);
  if (queryWords.length > 1) {
    const matched = queryWords.filter((word) => normalized.some((field) => field.includes(word)));
    if (matched.length === queryWords.length) return 30;
  }
  return 0;
}
