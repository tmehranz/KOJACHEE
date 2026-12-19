import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const map = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");
const css = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
const routing = await readFile(new URL("../src/lib/map-routing.ts", import.meta.url), "utf8");

test("terrain layer uses elevation tiles, hillshade and MapLibre terrain extrusion", () => {
  assert.ok(map.includes('type:"raster-dem"'));
  assert.ok(map.includes('type:"hillshade"'));
  assert.ok(map.includes('map.setTerrain({source:"kojachee-dem",exaggeration:1.25})'));
  assert.ok(map.includes('setMapVisualLayer("terrain")'));
});

test("street layer emphasizes major and minor roads with different widths and colors", () => {
  assert.ok(map.includes('const streetMode=layer==="streets"'));
  assert.ok(map.includes('map.setPaintProperty(item.id,"line-width"'));
  assert.ok(map.includes('streetMode?(major?"#d97732":"#f4b65d")'));
});

test("vegetation layer paints actual mapped vegetation polygons green", () => {
  assert.ok(map.includes('way["natural"="wood"]'));
  assert.ok(map.includes('way["landuse"="forest"]'));
  assert.ok(map.includes('id:"kojachee-vegetation-fill"'));
  assert.ok(map.includes('"fill-opacity":0.9'));
  assert.ok(!map.includes('way["natural"~"^(wood|scrub|heath|grassland|wetland)$"]'));
  assert.ok(!map.includes('way["landuse"~"^(forest|grass|meadow|orchard|vineyard|recreation_ground)$"]'));
  assert.ok(!map.includes('way["leisure"~"^(park|garden|nature_reserve)$"]'));
});

test("metro view loads mapped subway lines and entrance points as a focused layer", () => {
  assert.ok(map.includes('way["railway"="subway"]'));
  assert.ok(map.includes('id:"kojachee-metro-line"'));
  assert.ok(map.includes('setCategoryFilter(["metro_entrance"])'));
  assert.ok(map.includes('metro_entrance:[["railway","subway_entrance"],["station","subway"]]'));
  assert.ok(map.includes("line_colour="));
  assert.ok(map.includes("line_name="));
  assert.ok(css.includes(".kojachee-map-marker.kojachee-map-metro-marker"));
  assert.ok(css.includes(".kojachee-map-transit-info"));
});

test("location button immediately recenters to cached fix before requesting a fresh fix", () => {
  assert.ok(map.includes('localStorage.getItem("kojachee-map-last-position")'));
  assert.ok(map.includes('maximumAge:300000'));
  assert.ok(map.includes('timeout:2600'));
  assert.ok(map.includes('maximumAge:60000'));
});

test("day and night controls select distinct light and dark base styles", () => {
  assert.ok(map.includes('setBaseStyle("positron")'));
  assert.ok(map.includes('setBaseStyle("dark")'));
  assert.ok(map.includes('const resolvedBaseStyle=baseStyle;'));
  assert.ok(map.includes('const mapPalette=mapVisualLayer==="dark"?darkMapPalette:{...defaultMapPalette,...(mapSettings.palette||{})};'));
  assert.ok(map.includes('const darkMapPalette={background:"#111b18"'));
  assert.ok(map.includes('layer==="dark"?(major?"#b18b5d":"#53665c")'));
  assert.ok(map.includes('if(data.config.defaultStyle)setBaseStyle(data.config.defaultStyle);'));
});

test("each map category uses a distinct semantic marker color", () => {
  assert.ok(map.includes("const mapCategoryColors"));
  for (const category of ["tourism", "nature", "camping", "accommodation", "metro_entrance", "historical", "restaurant", "fuel"]) {
    assert.ok(map.includes(category + ":\"#"), "missing color for " + category);
  }
});

test("vegetation and metro overlays are cached to avoid repeated external requests", () => {
  assert.ok(map.includes("const thematicGeojsonCache=new Map"));
  assert.ok(map.includes("const THEMATIC_CACHE_TTL=5*60*1000"));
  assert.ok(map.includes('const cacheKey="vegetation:"+bbox'));
  assert.ok(map.includes('const cacheKey="metro:"+bbox'));
});

test("thematic overlays are hidden outside their selected layer and restored on selection", () => {
  assert.ok(map.includes('setVisible("kojachee-vegetation-fill",layer==="vegetation")'));
  assert.ok(map.includes('setVisible("kojachee-vegetation-outline",layer==="vegetation")'));
  assert.ok(map.includes('setVisible("kojachee-metro-line",layer==="metro")'));
  assert.ok(map.includes('setVisible("kojachee-metro-line-casing",layer==="metro")'));
  assert.ok(map.includes('map.__kojacheeVisualLayer==="vegetation"?"visible":"none"'));
});

test("stale nearby searches are aborted and cannot overwrite the currently selected layer", () => {
  assert.ok(map.includes("let nearbySearchSequence=0"));
  assert.ok(map.includes("activeNearbySearchController?.abort()"));
  assert.ok(map.includes("if(requestId!==nearbySearchSequence)return"));
  assert.ok(map.includes("setExternalPlaces(merged)"));
  assert.ok(map.includes("setSearching(false)"));
});

test("satellite and topographic raster layers are independently switchable with attribution", () => {
  assert.ok(map.includes('ensureRaster("kojachee-satellite"'));
  assert.ok(map.includes('World_Imagery/MapServer/tile/{z}/{y}/{x}'));
  assert.ok(map.includes('ensureRaster("kojachee-topographic"'));
  assert.ok(map.includes('tile.opentopomap.org/{z}/{x}/{y}.png'));
  assert.ok(map.includes('mapVisualLayer==="satellite"'));
  assert.ok(map.includes('mapVisualLayer==="topographic"'));
  assert.ok(map.includes('Imagery © Esri'));
  assert.ok(map.includes('Map style © OpenTopoMap'));
});

test("protected nature areas render as distinct mapped polygons", () => {
  assert.ok(map.includes('async function loadProtectedAreas'));
  assert.ok(map.includes('way["boundary"="protected_area"]'));
  assert.ok(map.includes('way["leisure"="nature_reserve"]'));
  assert.ok(map.includes('kojachee-protected-fill'));
  assert.ok(map.includes('mapVisualLayer==="protected"'));
});

test("hiking trails render as a separate line network with zoom-aware loading", () => {
  assert.ok(map.includes('async function loadHikingTrails'));
  assert.ok(map.includes('way["highway"~"^(path|footway|track|bridleway)$"]'));
  assert.ok(map.includes('kojachee-hiking-trails-line'));
  assert.ok(map.includes('mapVisualLayer==="trails"'));
  assert.ok(map.includes('map.getZoom()<12'));
});

test("all thematic layer controls are actionable and expose selected state", () => {
  for (const layer of ["kojachee","streets","terrain","vegetation","metro","transit","satellite","topographic","dark","protected","trails"]) {
    assert.ok(map.includes('mapVisualLayer==="'+layer+'"'), "missing selected state: "+layer);
    assert.ok(map.includes('setMapVisualLayer("'+layer+'")'), "missing action: "+layer);
  }
});

test("data-backed thematic layers have dedicated loaders, sources and zoom guards", () => {
  const contracts = [
    ["vegetation","loadVegetationPolygons","kojachee-vegetation","map.getZoom()<8"],
    ["protected","loadProtectedAreas","kojachee-protected","map.getZoom()<8"],
    ["trails","loadHikingTrails","kojachee-hiking-trails","map.getZoom()<12"]
  ];
  for (const [layer, loader, source, guard] of contracts) {
    assert.ok(map.includes("async function "+loader), "missing loader: "+layer);
    assert.ok(map.includes('"'+source+'"'), "missing source: "+layer);
    assert.ok(map.includes(guard), "missing zoom guard: "+layer);
    assert.ok(map.includes('mapVisualLayer==="'+layer+'"'), "missing dispatch: "+layer);
  }
});

test("all thematic caches are bounded and have finite TTLs", () => {
  assert.ok(map.includes("const THEMATIC_CACHE_TTL=5*60*1000"));
  assert.ok(map.includes("if(thematicGeojsonCache.size>50)"));
  assert.ok(map.includes("const NEARBY_CACHE_TTL=10*60*1000"));
});

test("viewport refresh dispatches the active data-backed layer", () => {
  const start = map.indexOf('const refresh=()=>{');
  assert.notEqual(start,-1);
  const refresh = map.slice(start,map.indexOf('let refreshTimer:number|undefined',start));
  for (const layer of ["vegetation","metro","protected","trails","kojachee"]) assert.ok(refresh.includes('mapVisualLayer==="'+layer+'"'),"refresh missing "+layer);
});

test("clustered POI features remain selectable and open their details", () => {
  assert.ok(map.includes('cluster:true,clusterMaxZoom:13,clusterRadius:48'));
  assert.ok(map.includes('visiblePlacesRef.current.find(item=>item.id===id)'));
  assert.ok(map.includes('setSelected(place);setMapPanelOpen(true)'));
  assert.ok(map.includes('map.flyTo({center:[Number(place.longitude),Number(place.latitude)]'));
});

test("nearby search prevents stale responses and bounds request volume", () => {
  assert.ok(map.includes("let nearbySearchSequence=0"));
  assert.ok(map.includes("activeNearbySearchController?.abort()"));
  assert.ok(map.includes("selectedCategories.length>12"));
  assert.ok(map.includes("if(requestId!==nearbySearchSequence)return"));
});

test("metro line geometry includes a nationwide Iran overview before city zoom", () => {
  assert.ok(map.includes('const bbox=map.getZoom()<7?"25,44,40,64"'));
  assert.ok(map.includes('way["railway"="subway"]'));
  assert.ok(map.includes('mapVisualLayer==="metro"'));
});

test("terrain combines elevation relief with a visible topographic raster", () => {
  assert.ok(map.includes('layer==="topographic"||layer==="terrain"'));
  assert.ok(map.includes('layer==="terrain"?0.72:0.9'));
});

test("public transport overlays load route relations and expose route labels", () => {
  assert.ok(map.includes("async function loadTransitRoutes"));
  assert.ok(map.includes('relation["route"~"^(bus|trolleybus|tram|train|subway|light_rail|railway)$"]'));
  assert.ok(map.includes('kojachee-transit-route-label'));
  assert.ok(map.includes('setVisible("kojachee-transit-route-label",layer==="transit")'));
});

test("tourism and transit clustered POIs reveal names at city zoom", () => {
  assert.ok(map.includes('nameLayer="kojachee-place-points-label"'));
  assert.ok(map.includes('minzoom:11,layout:{"text-field":["get","name"]'));
  assert.ok(map.includes('text-halo-color":"#ffffff"'));
});

test("metro station discovery does not misclassify ordinary railway stations as metro", () => {
  assert.ok(map.includes('metro_entrance:[["railway","subway_entrance"],["station","subway"]]'));
  assert.ok(!map.includes('metro_entrance:[["railway","subway_entrance"],["station","subway"],["railway","station"]]'));
});

test("terrain view displays mapped summit elevations as Persian map labels", () => {
  assert.ok(map.includes("async function loadTerrainElevationPoints"));
  assert.ok(map.includes('node["natural"="peak"]["ele"]'));
  assert.ok(map.includes('id:"kojachee-elevation-labels"'));
  assert.ok(map.includes('["get","elevation"]'));
  assert.ok(map.includes('setVisible("kojachee-elevation-labels",layer==="terrain")'));
});

test("asynchronous thematic loaders keep late overlays hidden when their view is no longer active", () => {
  assert.ok(map.includes("map.__kojacheeVisualLayer=layer"));
  assert.ok(map.includes('map.__kojacheeVisualLayer==="vegetation"?"visible":"none"'));
  assert.ok(map.includes('map.__kojacheeVisualLayer==="metro"?"visible":"none"'));
  assert.ok(map.includes('map.__kojacheeVisualLayer==="transit"?"visible":"none"'));
  assert.ok(map.includes('map.__kojacheeVisualLayer==="terrain"?"visible":"none"'));
});

test("thematic style changes avoid duplicate network loads and keep map labels readable", () => {
  assert.equal((map.match(/if\(mapVisualLayer==="terrain"\)\{if\(!ensureTerrainRelief\(map\)\)[^}]*void loadTerrainElevationPoints\(map\);\}/g) || []).length, 1);
  assert.equal((map.match(/if\(mapVisualLayer==="transit"\)void loadTransitRoutes\(map\);/g) || []).length, 1);
  assert.equal((map.match(/mapVisualLayer==="transit"&&map.getZoom\(\)>=11\)void loadTransitRoutes\(map\);/g) || []).length, 1);
  assert.ok(map.includes('taxi:"#f2c230"'));
  assert.ok(map.includes("<b>مینیمال و روزمره</b>"));
  assert.ok(css.includes("transform:translateX(-50%)"));
  const markerLabelRule = css.slice(css.indexOf(".kojachee-map-marker-label{"), css.indexOf("}", css.indexOf(".kojachee-map-marker-label{")));
  assert.ok(markerLabelRule.includes("transform:translateX(-50%)"));
  assert.ok(!markerLabelRule.includes("rotate("));
});

test("touch long press selects a geographic point with movement cancellation and click suppression", () => {
  assert.ok(map.includes('event.pointerType!=="touch"'));
  assert.ok(map.includes('Math.hypot(event.clientX-pressOrigin.x,event.clientY-pressOrigin.y)>12'));
  assert.ok(map.includes('},560);'));
  assert.ok(map.includes('map.unproject([origin.x-rect.left,origin.y-rect.top])'));
  assert.ok(map.includes('if(suppressNextMapClick){suppressNextMapClick=false;return;}'));
  assert.ok(map.includes('handleLongPress({lat:lngLat.lat,lon:lngLat.lng'));
  assert.ok(map.includes('canvasContainer.removeEventListener("pointercancel",onPointerEnd)'));
});

test("map POIs use native GeoJSON clustering to reduce per-marker DOM overhead", () => {
  assert.ok(map.includes('cluster:true,clusterMaxZoom:13,clusterRadius:48'));
  assert.ok(map.includes('id:clusterLayer,type:"circle",source:sourceId'));
  assert.ok(map.includes('id:pointLayer,type:"circle",source:sourceId'));
  assert.ok(map.includes('visiblePlacesRef.current=visiblePlaces'));
  assert.ok(map.includes('visiblePlacesRef.current.find(item=>item.id===id)'));
  assert.ok(!map.includes('const renderMarkers=()=>{'));
});


test("MapLibre core stylesheet and responsive canvas sizing are loaded before interaction", () => {
  assert.ok(map.includes('function ensureMapLibreCss():Promise<void>'));
  assert.ok(map.includes('maplibre-gl@6.21.0/dist/maplibre-gl.css'));
  assert.ok(map.includes('await ensureMapLibreCss()'));
  assert.ok(map.includes('new ResizeObserver(scheduleMapResize)'));
  assert.ok(map.includes('window.visualViewport?.addEventListener("resize",scheduleMapResize'));
  assert.ok(map.includes('document.addEventListener("visibilitychange",handleVisibilityChange'));
  assert.ok(map.includes('map.dragPan?.enable?.()'));
  assert.ok(map.includes('map.touchZoomRotate?.enable?.()'));
  assert.ok(css.includes('.maplibregl-canvas-container{cursor:grab;touch-action:pan-x pan-y'));
});

test("tapping an empty map location opens a point action menu instead of doing nothing", () => {
  assert.ok(map.includes('else {setMapPointMenu(point);setNotice("نقطه روی نقشه انتخاب شد'));
  assert.ok(map.includes('setRoutePick("start")'));
  assert.ok(map.includes('setRoutePick("end")'));
});

test("category selection zooms to a useful area and automatically runs nearby discovery", () => {
  assert.ok(map.includes('const requiredZoom=selectedCategories.some'));
  assert.ok(map.includes('map.once("moveend",()=>void findNearbyOSM(selectedCategories))'));
  assert.ok(map.includes('zoom:requiredZoom,duration:650'));
});

test("vegetation view zooms to available mapped coverage and uses saturated solid green polygons", () => {
  assert.ok(map.includes('if(map.getZoom()<8){if(map.__kojacheeVegetationZooming)return;'));
  assert.ok(map.includes('"fill-opacity":0.9'));
  assert.ok(map.includes('"forest","#124b2b"'));
  assert.ok(!map.includes('"scrub"'));
  assert.ok(!map.includes('"grassland"'));
  assert.ok(!map.includes('"orchard"'));
  assert.ok(!map.includes('"park","#23823c"'));
  assert.ok(map.includes('"line-color":"#0d4f2b","line-width":1.4,"line-opacity":0.95'));
  const vegetation = map.slice(map.indexOf("async function loadVegetationPolygons"), map.indexOf("async function loadProtectedAreas"));
  assert.ok(!vegetation.includes('"line-dasharray"'));
});


test("route modes have profile-correct public road-network fallbacks when the primary service fails", () => {
  assert.ok(map.includes("function parseOsrmRoute(route:any):RouteAlternative|null"));
  assert.ok(map.includes("buildPublicRouteFallbackUrl"));
  assert.ok(map.includes("const fallbackAllowed="));
  assert.ok(routing.includes("https://router.project-osrm.org/route/v1/driving/"));
  assert.ok(routing.includes("https://routing.openstreetmap.de/routed-foot/route/v1/driving/"));
  assert.ok(routing.includes("https://routing.openstreetmap.de/routed-bike/route/v1/driving/"));
  assert.ok(map.includes("parseOsrmRoute(route)"));
  assert.ok(map.includes("ترافیک زنده و محدودیت‌های اختصاصی نشان را لحاظ نمی‌کند"));
});


test("local map search results survive failures of remote geocoding providers", () => {
  const searchStart = map.indexOf("const searchMap=async");
  const searchEnd = map.indexOf("const setRoutePoint=", searchStart);
  const search = map.slice(searchStart, searchEnd);
  assert.ok(search.includes("const localMatches="));
  assert.ok(search.includes("try{\n          const response=await fetch(\"https://nominatim.openstreetmap.org/search?"));
  assert.ok(search.includes("localMatches.length===0"));
  assert.ok(search.includes("setSearchResults(combined)"));
});

test("a selected map point can be added directly as an intermediate route stop", () => {
  assert.ok(map.includes("addRouteStop(mapPointMenu)"));
  assert.ok(map.includes('setNotice("نقطه به‌عنوان توقفگاه مسیر اضافه شد.")'));
  assert.ok(map.includes("ثبت به‌عنوان توقفگاه"));
  assert.ok(map.includes("setMapPanelOpen(true)"));
});


 
test("editing route endpoints or stops invalidates stale route geometry and metadata", () => {
  assert.ok(map.includes("const invalidateCalculatedRoute=(message?:string)=>"));
  assert.ok(map.includes("routeRequestController.current?.abort()"));
  assert.ok(map.includes("setRouteAlternatives([]);setSelectedRouteAlternative(0);setRouteCoordinates([])"));
  assert.ok(map.includes('source?.setData({type:"FeatureCollection",features:[]})'));
  assert.ok(map.includes("invalidateCalculatedRoute(\"مقصد تغییر کرد؛ مسیر قبلی پاک شد.\")"));
});

test("intermediate route stops can be removed and reordered without leaving an old route visible", () => {
  assert.ok(map.includes("const removeRouteStop=(index:number)=>"));
  assert.ok(map.includes("const moveRouteStop=(index:number,direction:-1|1)=>"));
  assert.ok(map.includes("moveRouteStop(index,-1)"));
  assert.ok(map.includes("moveRouteStop(index,1)"));
  assert.ok(map.includes("onClick={()=>removeRouteStop(index)}"));
  assert.ok(map.includes("aria-label={\"انتقال توقفگاه \"+(index+1)+\" به بالا\"}"));
});

 
test("scheduled traffic route ignores stale failures after the route is edited", () => {
  const start = map.indexOf("const calculateScheduledRoute=async");
  const end = map.indexOf("const toggleTrackRecording=", start);
  const scheduled = map.slice(start, end);
  assert.ok(scheduled.includes('catch(error){if(requestId===routeRequestSequence.current)setRouteError('));
  assert.ok(scheduled.includes('finally{if(requestId===routeRequestSequence.current)setRouteLoading(false);}'));
});

 
test("multi-stop route editing caps stops at the validated route capacity", () => {
  assert.ok(map.includes("const addRouteStop=(point:Coordinate)=>"));
  assert.ok(map.includes("if(routeStops.length>=18)"));
  assert.ok(map.includes("حداکثر ۱۸ توقفگاه بین مبدأ و مقصد قابل ثبت است"));
});

test("Neshan routing is skipped when more waypoints are present than its request currently forwards", () => {
  assert.ok(map.includes('&&routeStops.length<=4&&supabase){'));
  assert.ok(map.includes("waypoints:routeStops.slice(0,4)"));
});
