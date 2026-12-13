import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [app, modals, adminConsole, catalog, operations, adminData, anonGrants, productGrants, demoReadPolicy, mapExplorer, mapMigration, mapPublicPolicy, storeCart] = await Promise.all([
  read("../src/App.tsx"),
  read("../src/components/PublicModals.tsx"),
  read("../src/components/AdminConsole.tsx"),
  read("../src/components/AdminServerCatalog.tsx"),
  read("../src/components/AdminOperations.tsx"),
  read("../src/lib/adminData.ts"),
  read("../supabase/migrations/20261208150100_restrict_anonymous_table_mutations.sql"),
  read("../supabase/migrations/20261208150200_restore_product_catalog_grants_and_finish_fk_indexes.sql"),
  read("../supabase/migrations/20261208160000_exclude_demo_catalog_from_public_reads.sql"),
  read("../src/components/MapExplorer.tsx"),
  read("../supabase/migrations/20261208165336_create_kojachee_map_places.sql"),
  read("../supabase/migrations/20261208170122_require_verified_map_places_for_public.sql"),
  read("../src/lib/store-cart.ts")
]);

test("checkout calculates shipping from each product and extra quantities", () => {
  assert.match(storeCart, /product\.shippingFeeToman/);
  assert.match(storeCart, /product\.shippingAdditionalUnitToman/);
  assert.match(storeCart, /summarizeStoreCart/);
  assert.match(app, /shippingTotal/);
  assert.match(app, /shipping_fee_toman/);
  assert.match(app, /shipping_additional_unit_toman/);
  assert.doesNotMatch(app, /siteSettings\.shippingFeeToman === null/);
});

test("COD checkout sends the original database product UUID", () => {
  assert.match(modals, /product_id:product\.dbId/);
  assert.match(modals, /supabase\.rpc\("create_cod_order_with_coupon"/);
});

test("catalog media picker uses the database file_name column", () => {
  assert.match(catalog, /asset\.file_name/);
  assert.doesNotMatch(catalog, /asset\.filename/);
});

test("admin operations keeps independent panels available after a query fails", () => {
  assert.match(operations, /Promise\.allSettled/);
  assert.match(operations, /بخش‌های سالم همچنان در دسترس‌اند/);
});

test("anonymous users cannot mutate public tables", () => {
  assert.match(anonGrants, /REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER[\s\S]*FROM anon/);
});

test("product catalog grants public reads and authenticated editor writes", () => {
  assert.match(productGrants, /GRANT SELECT ON TABLE public\.products TO anon, authenticated/);
  assert.match(productGrants, /GRANT INSERT, UPDATE, DELETE ON TABLE public\.products TO authenticated/);
});

test("published demo products and destinations remain private", () => {
  assert.match(demoReadPolicy, /status = 'published' AND is_demo = false/);
  assert.match(demoReadPolicy, /CREATE POLICY "destination media public read"/);
  assert.match(demoReadPolicy, /CREATE POLICY "media public read"/);
});
test("editing a product preserves its saved server category", () => {
  assert.match(catalog, /categories\(name\)/);
  assert.match(catalog, /category:item\.categories\?\.name\s*\|\|\s*"تجهیزات سفر"/);
});

test("catalog loading and archiving recover from thrown network errors", () => {
  assert.match(catalog, /catch \(error\) \{\s*setNotice\("دریافت اطلاعات ناموفق بود:/);
  assert.match(catalog, /finally \{\s*setLoading\(false\);/);
  assert.match(catalog, /بایگانی انجام نشد:/);
  assert.match(catalog, /finally \{\s*setSaving\(false\);/);
});

test("database calculates shipping from locked server-side product rates and snapshots each order line", async () => {
  const migration = await read("../supabase/migrations/20261208162244_product_level_shipping.sql");
  assert.match(migration, /shipping_fee_toman bigint NOT NULL DEFAULT 0/);
  assert.match(migration, /shipping_additional_unit_toman bigint NOT NULL DEFAULT 0/);
  assert.match(migration, /v_shipping := v_shipping \+ v_line_shipping/);
  assert.match(migration, /shipping_toman\)/);
  assert.match(migration, /for update/i);
  assert.doesNotMatch(migration, /shippingFeeToman.*site_settings/);
});

test("admin can override shipping on an order only before shipment", async () => {
  assert.match(adminData, /export async function updateOrderShipping/);
  assert.match(adminData, /rpc\("set_order_shipping"/);
  assert.match(adminData, /p_shipping_toman: shippingToman/);
  const migration = await read("../supabase/migrations/20261208164000_atomic_order_shipping_update.sql");
  assert.match(migration, /private\.can_manage_orders\(\)/);
  assert.match(migration, /for update/i);
  assert.match(migration, /v_status not in \(\x27pending\x27, \x27confirmed\x27, \x27processing\x27\)/);
  assert.match(migration, /revoke all on function private\.set_order_shipping/);
  assert.match(operations, /ذخیره هزینه این سفارش/);
});



test("travel map provides Iran/world tabs, geolocation, route modes and map editing", () => {
  assert.match(app, /<MapExplorer onExit=\{goBack\}\/>/);
  assert.match(adminConsole, /<MapExplorer adminMode\/>/);
  assert.match(adminConsole, /\["map", "نقشه و مکان‌ها"\]/);
  assert.match(mapExplorer, /نقشه ایران/);
  assert.match(mapExplorer, /نقشه جهان/);
  assert.match(mapExplorer, /navigator\.geolocation\.getCurrentPosition/);
  assert.match(mapExplorer, /costing:mode\?\.costing/);
  assert.match(mapExplorer, /truck/);
  assert.match(mapExplorer, /pedestrian/);
  assert.match(mapExplorer, /routeMode==="marine"/);
  assert.match(mapExplorer, /map_places/);
  assert.match(mapExplorer, /private|status/);
});

test("map places are protected by row-level security and content-editor policies", () => {
  assert.match(mapMigration, /create table if not exists public\.map_places/);
  assert.match(mapMigration, /enable row level security/i);
  assert.match(mapMigration, /private\.can_edit_content\(\)/);
  assert.match(mapMigration, /status='published' and is_demo=false/);
  assert.match(mapMigration, /grant select on public\.map_places to anon,authenticated/);
  assert.match(mapPublicPolicy, /verification_status = 'verified'/);
});


test("map supports switchable basemaps, multi-leg routes and truck restrictions", () => {
  assert.match(mapExplorer, /tiles\.openfreemap\.org\/styles\/"\+baseStyle/);
  assert.match(mapExplorer, /routeStops/);
  assert.match(mapExplorer, /decodedLegs\.flatMap\(\(leg,index\)=>/);
  assert.match(mapExplorer, /costing:"truck"/);
  assert.match(mapExplorer, /truckHeight/);
  assert.match(mapExplorer, /use_tolls:0/);
  assert.match(mapExplorer, /use_highways:0/);
});

test("map customization is persisted and protected for content editors", async () => {
  const settingsMigration = await read("../supabase/migrations/20261208171337_create_map_customization_settings.sql");
  assert.match(settingsMigration, /create table if not exists public\.map_settings/);
  assert.match(settingsMigration, /enable row level security/i);
  assert.match(settingsMigration, /private\.can_edit_content\(\)/);
  assert.match(mapExplorer, /saveMapSettings/);
  assert.match(mapExplorer, /mapSettings\.markerSize/);
  assert.match(mapExplorer, /mapSettings\.routeColor/);
  assert.match(mapExplorer, /customCategories/);
  assert.match(mapExplorer, /kojachee-map-settings-panel/);
});


test("KOJACHEE map has proprietary cartography, data refresh, and moderated community reports", async () => {
  const reportsMigration = await read("../supabase/migrations/20261208174000_create_community_map_reports.sql");
  assert.match(reportsMigration, /create table if not exists public\.map_reports/);
  assert.match(reportsMigration, /status = 'pending'/);
  assert.match(reportsMigration, /private\.can_edit_content\(\)/);
  assert.match(mapExplorer, /applyKojacheeCartography/);
  assert.match(mapExplorer, /mapPalette/);
  assert.match(mapExplorer, /refreshMapData/);
  assert.match(mapExplorer, /setInterval\(\(\)=>\{if\(document\.visibilityState==="visible"\)/);
  assert.match(mapExplorer, /گزارش مسیر \/ اصلاح نقشه/);
  assert.match(mapExplorer, /reviewMapReport/);
  assert.match(mapExplorer, /expires_at/);
});

test("KOJACHEE map uses resilient GPS fallback and actionable permission diagnostics", async () => {
  assert.match(mapExplorer, /localStorage.getItem\("kojachee-map-last-position"\)/);
  assert.match(mapExplorer, /enableHighAccuracy:false,timeout:2600,maximumAge:300000/);
  assert.match(mapExplorer, /enableHighAccuracy:true,timeout:6500,maximumAge:60000/);
  assert.match(mapExplorer, /firstError\?\.code===1/);
  assert.match(mapExplorer, /gpsStatus/);
  assert.match(mapExplorer, /gpsAccuracy/);
  assert.match(mapExplorer, /تلاش مجدد مکان‌یابی/);
  const gpsHelpers = await read("../src/lib/map-geolocation.ts");
  assert.match(gpsHelpers, /سرویس Location گوشی/);
  assert.match(mapExplorer, /isValidGpsCoordinates\(update\.coords\)/);
  assert.match(mapExplorer, /isFreshCachedGps\(cached\)/);
});

test("KOJACHEE map search combines local curated places with two geocoding providers", () => {
  assert.match(mapExplorer, /photon\.komoot\.io\/api/);
  assert.match(mapExplorer, /nominatim\.openstreetmap\.org\/search/);
  assert.match(mapExplorer, /localMatches/);
  assert.match(mapExplorer, /setSearchResults\(combined\)/);
  assert.doesNotMatch(mapExplorer, /params\.set\("bounded","1"\)/);
});

test("public KOJACHEE map uses an immersive canvas with a bottom category dock", async () => {
  const styles = await read("../src/styles.css");
  assert.match(mapExplorer, /kojachee-map-bottom-dock/);
  assert.match(styles, /height:calc\(100dvh - 92px\)/);
  assert.match(styles, /kojachee-map-bottom-dock/);
  assert.match(styles, /position:absolute;inset:0;width:100%;height:100%/);
});

test("KOJACHEE map tracks live GPS and renders an emerald-gold presence marker", () => {
  assert.match(mapExplorer, /navigator\.geolocation\.watchPosition/);
  assert.match(mapExplorer, /navigator\.geolocation\.clearWatch/);
  assert.match(mapExplorer, /kojachee-live-location-ring/);
  assert.match(mapExplorer, /موقعیت زنده فعال/);
  assert.match(mapExplorer, /setGpsPoint\(livePoint\)/);
});

test("KOJACHEE live location marker has a green center and animated gold pulse", async () => {
  const styles = await read("../src/styles.css");
  assert.match(styles, /kojachee-live-location-core/);
  assert.match(styles, /background:#187b49/);
  assert.match(styles, /border:4px solid #d5ad45/);
  assert.match(styles, /kojachee-live-pulse/);
});


test("public navigation map uses persistent search, category chips and a sliding access sheet", async () => {
  const styles = await read("../src/styles.css");
  assert.match(mapExplorer, /kojachee-map-float-ui/);
  assert.match(mapExplorer, /kojachee-map-search-overlay/);
  assert.match(mapExplorer, /kojachee-map-layer-chips/);
  assert.match(mapExplorer, /kojachee-map-layer-drawer/);
  assert.match(mapExplorer, /ابزارهای اصلی نقشه/);
  assert.match(mapExplorer, /setMapPanelOpen/);
  assert.match(mapExplorer, /kojachee-map-sheet-handle/);
  assert.match(mapExplorer, /className="kojachee-map-bottom-dock"/);
  assert.match(styles, /height:calc\(100dvh - 118px\)/);
  assert.match(styles, /is-closed/);
  assert.match(styles, /is-open/);
  assert.match(styles, /kojachee-map-side\.is-closed[\s\S]*?height:98px!important/);
});


test("Neshan-inspired map adds Persian voice search and turn-by-turn voice guidance", () => {
  assert.match(mapExplorer, /SpeechRecognition/);
  assert.match(mapExplorer, /recognition\.lang="fa-IR"/);
  assert.match(mapExplorer, /SpeechSynthesisUtterance/);
  assert.match(mapExplorer, /navigationManeuversRef/);
  assert.match(mapExplorer, /startVoiceNavigation/);
  assert.match(mapExplorer, /stopVoiceNavigation/);
  assert.match(mapExplorer, /setFollowLocation\(true\)/);
  assert.match(mapExplorer, /distanceMeters\(livePoint,next\)/);
  assert.match(mapExplorer, /شروع راهنمای زنده مسیر/);
});

test("map places can be favorited, filtered and shared", () => {
  assert.match(mapExplorer, /kojachee-map-favorites-v1/);
  assert.match(mapExplorer, /toggleFavorite/);
  assert.match(mapExplorer, /favoritesOnly/);
  assert.match(mapExplorer, /navigator\.share/);
  assert.match(mapExplorer, /اشتراک‌گذاری/);
  assert.match(mapExplorer, /ذخیره‌ها/);
});

test("map air quality panel uses live CAMS model output rather than invented station values", () => {
  assert.match(mapExplorer, /air-quality-api\.open-meteo\.com\/v1\/air-quality/);
  assert.match(mapExplorer, /current:"us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide"/);
  assert.match(mapExplorer, /برآورد مدل CAMS\/Open-Meteo/);
  assert.match(mapExplorer, /نه اندازه‌گیری مستقیم ایستگاه/);
});

test("map supports additional nearby amenities, motorcycle routing and Tehran public transit", () => {
  assert.match(mapExplorer, /costing:"motorcycle"/);
  assert.match(mapExplorer, /\["atm","خودپرداز"/);
  assert.match(mapExplorer, /\["bank","بانک"/);
  assert.match(mapExplorer, /\["ev_charging","شارژ خودروی برقی"/);
  assert.match(mapExplorer, /planTehranTransitRoute/);
  assert.match(mapExplorer, /routeMode==="transit"/);
  assert.match(mapExplorer, /mode.id==="marine"/);
});

test("map tile cache is bounded and does not cache live traffic, search or routing APIs", async () => {
  const serviceWorker = await read("../public/sw.js");
  assert.match(serviceWorker, /MAP_CACHE_NAME = "kojachee-map-runtime-v1"/);
  assert.match(serviceWorker, /tiles\.openfreemap\.org/);
  assert.match(serviceWorker, /maplibre-gl@6\.21\.0/);
  assert.match(serviceWorker, /neshan-maps-platform\/maplibre-sdk@6\.16\.0/);
  assert.match(serviceWorker, /MAP_CACHE_LIMIT = 12000/);
  assert.match(serviceWorker, /OFFLINE_TILE_CACHE_NAME = "kojachee-offline-map-tiles-v1"/);
  assert.match(serviceWorker, /offlineCache\.match\(request\)/);
  assert.match(serviceWorker, /live APIs remain network-only/);
});


test("map requests and displays alternate routes for supported two-point journeys", () => {
  assert.match(mapExplorer, /alternates:routeStops\.length===0\?2:0/);
  assert.match(mapExplorer, /result\.alternates/);
  assert.match(mapExplorer, /parseValhallaTrip/);
  assert.match(mapExplorer, /selectRouteAlternative/);
  assert.match(mapExplorer, /مسیرهای پیشنهادی/);
  assert.match(mapExplorer, /kojachee-map-route-alternatives/);
});

test("global map category selection automatically discovers nearby public places", () => {
  assert.match(mapExplorer, /const findNearbyOSM=async\(selectedCategoriesOverride:string\[\]=categoryFilter\)/);
  assert.match(mapExplorer, /void findNearbyOSM\(next\)/);
  assert.match(mapExplorer, /bus_stop:\[\["highway","bus_stop"\]/);
  assert.match(mapExplorer, /metro:\[\["railway","subway_entrance"\]/);
  assert.match(mapExplorer, /post_office:\[\["amenity","post_office"\]/);
  assert.doesNotMatch(mapExplorer, /جست‌وجوی نقاط این فاز برای ایران فعال است/);
});


test("official Neshan MapLibre SDK can be enabled by an admin without exposing a service key", () => {
  assert.ok(mapExplorer.includes("@neshan-maps-platform/maplibre-sdk@6.16.0/dist/neshan-maplibre-sdk.umd.js"));
  assert.match(mapExplorer, /neshan-maplibre-sdk\.css/);
  assert.match(mapExplorer, /apiKey:appliedNeshanWebKey/);
  assert.match(mapExplorer, /mapSettings\.mapProvider==="neshan"/);
  assert.match(mapExplorer, /setAppliedNeshanWebKey\(String\(config\.neshanWebKey/);
  assert.match(mapExplorer, /کلید Service خصوصی را اینجا وارد نکن/);
  assert.match(mapExplorer, /tmehranz\.github\.io/);
  assert.match(mapExplorer, /monochrome_light/);
  assert.match(mapExplorer, /activeMapStyle/);
  assert.match(mapExplorer, /applyNeshanLiveLayers/);
  assert.match(mapExplorer, /traffic:true,poi:true/);
  assert.match(mapExplorer, /ترافیک زنده/);
  assert.match(mapExplorer, /مکان‌های مهم/);
});

test("Neshan proxy exposes validated advanced routing and spatial APIs without leaking the service key", async () => {
  const edge = await read("../supabase/functions/kojachee-neshan-services/index.ts");
  assert.match(edge, /action === "direction_historical"/);
  assert.ok(edge.includes("https://api.neshan.org/v1/direction/historical"));
  assert.match(edge, /action === "optimize_stops"/);
  assert.ok(edge.includes("https://api.neshan.org/v3/trip"));
  assert.match(edge, /action === "distance_matrix"/);
  assert.ok(edge.includes("https://api.neshan.org/v1/distance-matrix"));
  assert.match(edge, /action === "isochrone"/);
  assert.ok(edge.includes("https://api.neshan.org/v1/isochrone"));
  assert.match(edge, /action === "map_matching"/);
  assert.ok(edge.includes("https://api.neshan.org/v3/map-matching"));
  assert.match(edge, /upstreamMethod/);
  assert.match(edge, /NESHAN_SERVICE_KEY/);
  assert.match(edge, /consume_map_neshan_quota/);
  assert.ok(edge.includes("points.length > 1000"));
  assert.ok(edge.includes("points.length > 12"));
});

test("KOJACHEE route planner can optimize multi-stop order with Neshan TSP", () => {
  assert.match(mapExplorer, /optimizeRouteStops/);
  assert.match(mapExplorer, /action:"optimize_stops"/);
  assert.match(mapExplorer, /roundTrip:false,sourceIsAnyPoint:false,lastIsAnyPoint:false/);
  assert.match(mapExplorer, /بهینه‌سازی ترتیب با نشان/);
  assert.match(mapExplorer, /ترتیب توقفگاه‌ها با الگوریتم بهینه‌سازی نشان مرتب شد/);
});

test("map admin can safely diagnose Neshan service-key configuration without exposing credentials", () => {
  assert.match(mapExplorer, /testNeshanServiceConnection/);
  assert.match(mapExplorer, /action:"reverse"/);
  assert.match(mapExplorer, /NESHAN_SERVICE_KEY/);
  assert.match(mapExplorer, /کلید Service خصوصی را اینجا وارد نکن/);
  assert.match(mapExplorer, /آزمایش اتصال سرویس‌های نشان/);
});

test("Neshan and OpenStreetMap nearby discovery covers expanded tourism, health and transit categories", () => {
  for (const id of ["cafe","historical","hotel","park","entertainment","garden","health_complex","shopping_mall","water_park","lodging","bus_station","metro_entrance","train_station","helal_ahmar"]) {
    assert.ok(mapExplorer.includes('"'+id+'"') || mapExplorer.includes(id+':'), "missing map category "+id);
  }
  assert.match(mapExplorer, /categories:categories\.map/);
  assert.match(mapExplorer, /neshanLayerByCategory/);
});

test("Neshan predictive traffic routing supports scheduled departure and arrival times", () => {
  assert.match(mapExplorer, /calculateScheduledRoute/);
  assert.match(mapExplorer, /action:"direction_historical"/);
  assert.match(mapExplorer, /routeScheduleType/);
  assert.match(mapExplorer, /routeScheduleDateTime/);
  assert.match(mapExplorer, /محاسبه با ترافیک پیش‌بینی‌شده/);
  assert.match(mapExplorer, /routeScheduleType==="DepartAt"/);
});

test("Neshan isochrone API renders a real GeoJSON reachability area on the map", () => {
  assert.match(mapExplorer, /calculateIsochrone/);
  assert.match(mapExplorer, /action:"isochrone"/);
  assert.match(mapExplorer, /ensureIsochroneLayers/);
  assert.match(mapExplorer, /kojachee-isochrone-fill/);
  assert.match(mapExplorer, /محدوده دسترسی روی نقشه/);
  assert.match(mapExplorer, /setIsochroneData\(geojson\)/);
});

test("Neshan proxy supports live, no-traffic, typical and pedestrian directions", async () => {
  const edge = await read("../supabase/functions/kojachee-neshan-services/index.ts");
  for (const action of ["direction_no_traffic","direction_typical","pedestrian_directions"]) assert.ok(edge.includes('action === "'+action+'"'));
  assert.ok(edge.includes("https://api.neshan.org/v4/direction/no-traffic"));
  assert.ok(edge.includes("https://api.neshan.org/v1/direction/typical"));
  assert.ok(edge.includes("https://api.neshan.org/v1/direction"));
  assert.match(mapExplorer, /routeTrafficStrategy/);
  assert.match(mapExplorer, /pedestrian_directions/);
  assert.match(mapExplorer, /ترافیک زنده نشان/);
  assert.match(mapExplorer, /الگوی معمول ترافیک/);
});

test("Neshan setup panel links to the official platform and private Supabase secret settings", () => {
  assert.match(mapExplorer, /platform\.neshan\.org/);
  assert.match(mapExplorer, /functions\/secrets/);
  assert.match(mapExplorer, /NESHAN_SERVICE_KEY/);
  assert.match(mapExplorer, /کلید Web برای نمایش نقشه/);
});

test("Neshan distance matrix ranks nearby map places by traffic-aware travel time", () => {
  assert.match(mapExplorer, /compareNearbyTravelTimes/);
  assert.match(mapExplorer, /action:"distance_matrix"/);
  assert.match(mapExplorer, /travelMatrixResults/);
  assert.match(mapExplorer, /sort\(\(a,b\)=>a\.duration-b\.duration\)/);
  assert.match(mapExplorer, /مقایسه زمان دسترسی به مکان‌های اطراف/);
  assert.match(mapExplorer, /بر اساس مسیر جاده‌ای و ترافیک نشان/);
});

test("voice navigation announces only verified, unexpired nearby community safety reports", () => {
  assert.match(mapExplorer, /mapReportsRef\.current/);
  assert.match(mapExplorer, /report\.status==="verified"/);
  assert.match(mapExplorer, /speed_camera/);
  assert.match(mapExplorer, /speed_bump/);
  assert.match(mapExplorer, /alertedMapReportIdsRef/);
  assert.match(mapExplorer, /هشدار مسیر/);
  assert.match(mapExplorer, /speakPersian\(message\)/);
});

test("GPS track recording can be snapped to Neshan road geometry", () => {
  assert.match(mapExplorer, /toggleTrackRecording/);
  assert.match(mapExplorer, /recordedTrackPoints/);
  assert.match(mapExplorer, /action:"map_matching"/);
  assert.match(mapExplorer, /decodePolyline5\(geometry\)/);
  assert.match(mapExplorer, /تطبیق با جاده‌های نشان/);
  assert.match(mapExplorer, /previous\.slice\(-999\)/);
});

test("map place editor supports secure photo uploads and persisted image URLs", () => {
  assert.match(mapExplorer, /map-place-photos/);
  assert.match(mapExplorer, /uploadPlacePhoto/);
  assert.match(mapExplorer, /image_url:draft\.image_url/);
  assert.ok(mapExplorer.includes("image/jpeg,image/png,image/webp"));
  assert.match(mapExplorer, /حداکثر ۵ مگابایت/);
  assert.match(mapExplorer, /kojachee-map-photo-preview/);
});

test("Neshan predictive route parser handles its distinct geometry and minute-based duration response", () => {
  assert.match(mapExplorer, /parseNeshanHistoricalRoute/);
  assert.match(mapExplorer, /decodePolyline5\(String\(route\?\.geometry/);
  assert.match(mapExplorer, /durationMinutes\*60/);
  assert.match(mapExplorer, /route\?\.distance\|\|0/);
  assert.match(mapExplorer, /فعلاً تهران، مشهد و کرج/);
});

test("Tehran public transit uses attributed ODbL bus and metro networks with offline data caching", async () => {
  const [transitSource,busText,metroText,attribution,license,serviceWorker] = await Promise.all([
    read("../src/lib/tehran-transit.ts"),
    read("../public/data/transit/tehran-bus-stations.json"),
    read("../public/data/transit/tehran-metro-stations.json"),
    read("../public/data/transit/README.md"),
    read("../public/data/transit/ODbL-1.0.txt"),
    read("../public/sw.js")
  ]);
  const bus = JSON.parse(busText), metro = JSON.parse(metroText);
  assert.ok(Object.keys(bus).length > 4500);
  assert.ok(Object.keys(metro).length > 100);
  const queue = [["Tajrish", ["Tajrish"]]], seen = new Set(["Tajrish"]);
  let metroPath = null;
  while (queue.length) {
    const [station, path] = queue.shift();
    if (station === "Meydan-e Azadi") { metroPath = path; break; }
    for (const next of (metro[station]?.relations || [])) {
      if (metro[next] && !seen.has(next)) { seen.add(next); queue.push([next, [...path, next]]); }
    }
  }
  assert.ok(metroPath, "Tajrish to Azadi should be connected in the metro graph");
  assert.match(transitSource, /planTehranTransitRoute/);
  assert.match(attribution, /OpenStreetMap/);
  assert.match(transitSource, /transfer/);
  assert.match(mapExplorer, /planTehranTransitRoute/);
  assert.match(mapExplorer, /kojachee-transit-stop-marker/);
  assert.match(mapExplorer, /mosayeb-a\/tehran-bus-data/);
  assert.match(mapExplorer, /mostafa-kheibary\/tehran-metro-data/);
  assert.match(mapExplorer, /transit\.stops\.forEach/);
  assert.match(mapExplorer, /routeMode==="transit"/);
  assert.match(attribution, /ODbL 1\.0/);
  assert.match(license, /ODC Open Database License/);
  assert.match(serviceWorker, /data\/transit/);
});


test("runtime diagnostics redact bearer tokens and credential query parameters", async () => {
  const monitor = await read("../src/lib/runtime-monitor.ts");
  assert.match(monitor, /Bearer\\s\+/);
  assert.match(monitor, /\[\^\\s\]\+/);
  assert.match(monitor, /access_token\|refresh_token\|apikey\|password/);
});

test("bulk catalog metadata supports category reassignment and preserves empty fields", async () => {
  const catalog = await read("../src/components/AdminServerCatalog.tsx");
  assert.match(catalog, /bulkCategory/);
  assert.match(catalog, /patch\.category_id = category\.id/);
  assert.match(catalog, /bulkSpecifications/);
  assert.match(catalog, /patch\.published_at = bulkStatus === "published"/);
  assert.match(catalog, /onConflict: "product_id,label"/);
});
