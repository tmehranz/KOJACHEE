export type MapFavoriteSnapshot = {
  id: string;
  name: string;
  category: string;
  latitude: number;
  longitude: number;
  province: string | null;
  city: string | null;
  address: string | null;
  description: string | null;
  phone: string | null;
  website: string | null;
  opening_hours: string | null;
  travel_modes: string[];
  tags: string[];
  access_notes: string | null;
  safety_notes: string | null;
  official_source_url: string | null;
  verification_status: string;
  status: string;
  created_at: string;
  image_url: string | null;
  source_kind: "saved" | "destination" | "osm" | "neshan";
};

const text = (value: unknown, max = 500): string | null =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;

/** Validate and whitelist a saved-place snapshot before it is rendered from cloud data. */
export function normalizeMapFavoriteSnapshot(value: unknown): MapFavoriteSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  const id = text(item.id, 200);
  const name = text(item.name, 180);
  const category = text(item.category, 60);
  const latitude = Number(item.latitude);
  const longitude = Number(item.longitude);
  if (!id || !name || !category || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  const stringArray = (candidate: unknown, maxItems: number, maxLength: number): string[] =>
    Array.isArray(candidate)
      ? candidate.filter((entry): entry is string => typeof entry === "string").slice(0, maxItems).map(entry => entry.slice(0, maxLength))
      : [];
  const source = item.source_kind;
  return {
    id, name, category, latitude, longitude,
    province: text(item.province, 100),
    city: text(item.city, 100),
    address: text(item.address, 300),
    description: text(item.description, 1000),
    phone: text(item.phone, 80),
    website: text(item.website, 500),
    opening_hours: text(item.opening_hours, 200),
    travel_modes: stringArray(item.travel_modes, 8, 30),
    tags: stringArray(item.tags, 40, 100),
    access_notes: text(item.access_notes, 500),
    safety_notes: text(item.safety_notes, 500),
    official_source_url: text(item.official_source_url, 500),
    verification_status: text(item.verification_status, 40) || "unverified",
    status: text(item.status, 40) || "saved",
    created_at: text(item.created_at, 60) || "",
    image_url: text(item.image_url, 1000),
    source_kind: source === "destination" || source === "osm" || source === "neshan" ? source : "saved",
  };
}

export function mergeMapFavoriteIds(localIds: string[], cloudIds: string[]): string[] {
  return [...new Set([...localIds, ...cloudIds].filter(id => typeof id === "string" && id.length > 0))].slice(0, 1000);
}
