export type GeolocationFailure = { code?: number; message?: string };
export type GpsCoordinates = { latitude: number; longitude: number; accuracy: number };

export function isValidGpsCoordinates(value: unknown): value is GpsCoordinates {
  if (!value || typeof value !== "object") return false;
  const coords = value as Record<string, unknown>;
  return typeof coords.latitude === "number" && Number.isFinite(coords.latitude)
    && coords.latitude >= -90 && coords.latitude <= 90
    && typeof coords.longitude === "number" && Number.isFinite(coords.longitude)
    && coords.longitude >= -180 && coords.longitude <= 180
    && typeof coords.accuracy === "number" && Number.isFinite(coords.accuracy) && coords.accuracy >= 0;
}

export function geolocationFailureMessage(error: GeolocationFailure): string {
  switch (Number(error.code)) {
    case 1: return "مجوز مکان‌یابی مسدود است. در تنظیمات مرورگر، Location برای سایت KOJACHEE را روی Allow بگذار و مکان‌یابی دستگاه را روشن کن.";
    case 2: return "موقعیت از دستگاه دریافت نشد. سرویس Location گوشی، GPS و حالت صرفه‌جویی باتری را بررسی کن؛ سپس دوباره تلاش کن.";
    case 3: return "دریافت موقعیت بیش از حد طول کشید. کنار پنجره یا فضای باز دوباره امتحان کن؛ اینترنت و Wi‑Fi را هم روشن نگه دار.";
    default: return error.message || "مکان‌یابی ناموفق بود. تنظیمات مکان دستگاه و مجوز مرورگر را بررسی کن.";
  }
}

export function isFreshCachedGps(value: unknown, now = Date.now(), maxAgeMs = 86_400_000): value is { lat: number; lon: number; accuracy?: number; savedAt: number } {
  if (!value || typeof value !== "object") return false;
  const cached = value as Record<string, unknown>;
  return typeof cached.lat === "number" && Number.isFinite(cached.lat) && cached.lat >= -90 && cached.lat <= 90
    && typeof cached.lon === "number" && Number.isFinite(cached.lon) && cached.lon >= -180 && cached.lon <= 180
    && typeof cached.savedAt === "number" && Number.isFinite(cached.savedAt)
    && cached.savedAt <= now && now - cached.savedAt <= maxAgeMs;
}