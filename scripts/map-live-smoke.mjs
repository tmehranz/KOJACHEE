const SUPABASE_URL = "https://istrgsypaozpyudpdkeg.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Xk-kFY_E5SAj3MxRHLYc5Q_Fl_OrZIu";
const results = [];

function record(name, status, detail) {
  results.push({ name, status, detail });
  process.stdout.write("[" + status.toUpperCase() + "] " + name + ": " + detail + "\n");
}

async function probeUrl(name, url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(18000) });
  if (!response.ok) throw new Error("HTTP " + response.status);
  await response.body?.cancel();
  return response;
}

async function probeMapStyle() {
  const styles = ["liberty", "bright", "positron", "fiord", "dark"];
  for (const name of styles) {
    const response = await fetch("https://tiles.openfreemap.org/styles/" + name, { signal: AbortSignal.timeout(18000) });
    if (!response.ok) throw new Error("OpenFreeMap " + name + " style HTTP " + response.status);
    const style = await response.json();
    if (style.version !== 8 || !style.sources?.openmaptiles?.url || !Array.isArray(style.layers)) {
      throw new Error("OpenFreeMap " + name + " style is missing required MapLibre v8 sources/layers.");
    }
    const background = style.layers.find(layer => layer.id === "background")?.paint?.["background-color"] || "unspecified";
    record("OpenFreeMap " + name + " style", "pass", "MapLibre v8 vector style available; background=" + background);
  }
}

async function probeCdnGroup(name, urls) {
  const checks = await Promise.allSettled(urls.map(url => probeUrl(name, url)));
  const passed = checks.findIndex(result => result.status === "fulfilled");
  if (passed < 0) throw new Error(name + " failed on all configured CDNs.");
  record(name, "pass", "available from " + new URL(urls[passed]).host);
}

async function probeRouting() {
  const locations = [
    { lat: 35.6892, lon: 51.3890, type: "break" },
    { lat: 35.7200, lon: 51.4200, type: "break" }
  ];
  try {
    const response = await fetch("https://valhalla1.openstreetmap.de/route", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locations,
        costing: "auto",
        units: "kilometers",
        shape_format: "polyline6",
        directions_options: { units: "kilometers", language: "fa-IR" }
      }),
      signal: AbortSignal.timeout(22000)
    });
    if (!response.ok) throw new Error("Valhalla HTTP " + response.status);
    const payload = await response.json();
    if (payload.trip?.status !== 0 || !payload.trip?.legs?.length || !(Number(payload.trip?.summary?.length) > 0)) {
      throw new Error("Valhalla returned no valid route geometry.");
    }
    record("Valhalla route engine", "pass", "Tehran driving route returned " + Number(payload.trip.summary.length).toFixed(1) + " km.");
    return;
  } catch (valhallaError) {
    const url = "https://router.project-osrm.org/route/v1/driving/51.3890,35.6892;51.4200,35.7200?overview=false&steps=true";
    const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(18000) });
    if (!response.ok) throw new Error("Valhalla failed (" + valhallaError.message + ") and OSRM HTTP " + response.status);
    const payload = await response.json();
    if (payload.code !== "Ok" || !(Number(payload.routes?.[0]?.distance) > 0)) {
      throw new Error("Valhalla and OSRM returned no valid route.");
    }
    record("Routing fallback", "pass", "Valhalla unavailable; OSRM returned " + (payload.routes[0].distance / 1000).toFixed(1) + " km.");
  }
}

async function probePhoton() {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", "Tehran");
  url.searchParams.set("limit", "1");
  const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error("Photon HTTP " + response.status);
  const payload = await response.json();
  if (!Array.isArray(payload.features) || payload.features.length === 0) throw new Error("Photon returned no search result.");
  record("Photon search fallback", "pass", "Tehran search returned a feature.");
}

async function probeNeshan() {
  try {
    const response = await fetch(SUPABASE_URL + "/functions/v1/kojachee-neshan-services", {
      method: "POST",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: "Bearer " + SUPABASE_PUBLISHABLE_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ action: "reverse", point: { lat: 35.6892, lon: 51.3890 } }),
      signal: AbortSignal.timeout(20000)
    });
    const payload = await response.json().catch(() => ({}));
    if (payload.ok === true && payload.data) {
      record("Neshan server proxy", "pass", "Reverse geocoding returned a valid response.");
    } else if (payload.code === "NESHAN_SERVICE_KEY_MISSING") {
      record("Neshan server proxy", "warning", "NESHAN_SERVICE_KEY is not configured; OpenFreeMap, Photon and Valhalla fallbacks remain available.");
    } else if (payload.code === "RATE_LIMITED") {
      record("Neshan server proxy", "warning", "Public Neshan quota is currently rate-limited; fallback providers are used.");
    } else {
      record("Neshan server proxy", "warning", "Neshan returned HTTP " + response.status + " (" + (payload.code || payload.error || "unknown response") + ").");
    }
  } catch (error) {
    record("Neshan server proxy", "warning", "Neshan check unavailable; fallback providers are tested separately (" + error.message + ").");
  }
}

const required = [
  ["OpenFreeMap base style", probeMapStyle],
  ["MapLibre ESM CDN", () => probeCdnGroup("MapLibre ESM CDN", [
    "https://esm.sh/maplibre-gl@6.21.0",
    "https://cdn.jsdelivr.net/npm/maplibre-gl@6.21.0/+esm",
    "https://unpkg.com/maplibre-gl@6.21.0/dist/maplibre-gl.mjs"
  ])],
  ["MapLibre UMD CDN", () => probeCdnGroup("MapLibre UMD CDN", [
    "https://unpkg.com/maplibre-gl@5.16.0/dist/maplibre-gl.js",
    "https://cdn.jsdelivr.net/npm/maplibre-gl@5.16.0/dist/maplibre-gl.js",
    "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js",
    "https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.js"
  ])],
  ["MapLibre CSS CDN", () => probeCdnGroup("MapLibre CSS CDN", [
    "https://cdn.jsdelivr.net/npm/maplibre-gl@6.21.0/dist/maplibre-gl.css",
    "https://unpkg.com/maplibre-gl@6.21.0/dist/maplibre-gl.css"
  ])],
  ["Routing engine", probeRouting],
  ["Search fallback", probePhoton]
];

for (const [name, run] of required) {
  try { await run(); }
  catch (error) { record(name, "fail", error instanceof Error ? error.message : String(error)); }
}
await probeNeshan();

const failed = results.filter(result => result.status === "fail");
const warnings = results.filter(result => result.status === "warning");
const summary = [
  "# KOJACHEE map live smoke test",
  "",
  "| Check | Status | Detail |",
  "|---|---|---|",
  ...results.map(result => "| " + result.name + " | " + result.status + " | " + result.detail.replace(/\|/g, "\\|") + " |"),
  "",
  "Required failures: " + failed.length,
  "Warnings: " + warnings.length
].join("\n");
if (process.env.GITHUB_STEP_SUMMARY) {
  const { appendFile } = await import("node:fs/promises");
  await appendFile(process.env.GITHUB_STEP_SUMMARY, summary + "\n");
}
if (failed.length) process.exitCode = 1;
