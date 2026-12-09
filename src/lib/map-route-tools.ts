const escapeXml = (value: string): string => value.replace(/[&<>"']/g, char => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;" }[char] || char));

export type RoutePoint = readonly [number, number];

export function swapRouteEndpoints<T>(start: T | null, end: T | null): { start: T | null; end: T | null } {
  return { start: end, end: start };
}

export function buildRouteGpx(name: string, coordinates: RoutePoint[], createdAt = new Date()): string {
  if (!Array.isArray(coordinates) || coordinates.length < 2 || coordinates.length > 100000) {
    throw new Error("برای خروجی GPX حداقل دو نقطه معتبر مسیر لازم است.");
  }
  const valid = coordinates.every(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat) && lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90);
  if (!valid) throw new Error("مختصات مسیر برای ساخت GPX معتبر نیست.");
  const timestamp = Number.isFinite(createdAt.getTime()) ? createdAt.toISOString() : new Date().toISOString();
  const points = coordinates.map(([lon, lat]) => `      <trkpt lat="${lat.toFixed(7)}" lon="${lon.toFixed(7)}"></trkpt>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="KOJACHEE" xmlns="http://www.topografix.com/GPX/1/1">\n  <metadata><name>${escapeXml(name.slice(0, 120))}</name><time>${timestamp}</time></metadata>\n  <trk><name>${escapeXml(name.slice(0, 120))}</name><trkseg>\n${points}\n  </trkseg></trk>\n</gpx>`;
}

export function normalizeRecentSearches(value: unknown, limit = 6): string[] {
  if (!Array.isArray(value)) return [];
  const output: string[] = [];
  for (const raw of value) {
    if (typeof raw !== "string") continue;
    const item = raw.trim().replace(/\s+/g, " ").slice(0, 120);
    if (!item || output.some(existing => existing.toLocaleLowerCase("fa") === item.toLocaleLowerCase("fa"))) continue;
    output.push(item);
    if (output.length >= Math.max(1, Math.min(20, limit))) break;
  }
  return output;
}

export function addRecentSearch(value: unknown, history: unknown, limit = 6): string[] {
  if (typeof value !== "string" || !value.trim()) return normalizeRecentSearches(history, limit);
  return normalizeRecentSearches([value.trim(), ...(Array.isArray(history) ? history : [])], limit);
}
