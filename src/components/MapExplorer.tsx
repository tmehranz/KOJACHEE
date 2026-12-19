import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { supabase } from "../lib/supabase";
import { planTehranTransitRoute } from "../lib/tehran-transit";
import { decodeEncodedPolyline, distanceToRouteMeters } from "../lib/map-geometry";
import { buildPublicRouteFallbackUrl, validateRouteAlternative, validateRoutePoints } from "../lib/map-routing";
import { geolocationFailureMessage, isFreshCachedGps, isValidGpsCoordinates } from "../lib/map-geolocation";
import { scoreMapSearchMatch } from "../lib/map-search";
import { readOfflineMapPackages, saveOfflineMapPackage, removeOfflineMapPackage, type OfflineMapPackage } from "../lib/map-offline";
import { openOfflinePlacesDatabase, upsertOfflinePlaces, getAllOfflinePlaces, type OfflinePlace } from "../lib/map-offline-places";
import { buildOfflineTilePlan, clearOfflineTilePacks, downloadOfflineTilePack, readOfflineTilePacks, removeOfflineTilePack, resolveOpenFreeMapTileTemplate, resolveOpenFreeMapOfflineAssets, OFFLINE_RELIEF_TILE_URL, OFFLINE_TILE_MAX_PER_PACK, IRAN_OFFLINE_BOUNDS, type OfflineTilePack, type TileDownloadProgress } from "../lib/map-offline-tiles";
import { invokeNeshanService, resetNeshanServiceCooldown } from "../lib/map-service-health";
import { normalizeMapFavoriteSnapshot, mergeMapFavoriteIds } from "../lib/map-favorites";
import { normalizeCloudTripSnapshot, mergeCloudTrips, type CloudTripSnapshot } from "../lib/map-trips";
import { addRecentSearch, buildRouteGpx, normalizeRecentSearches, swapRouteEndpoints } from "../lib/map-route-tools";
import { createMapResizeScheduler } from "../lib/map-viewport.js";
import {
  LocateFixed, Plus, Minus, Search, Route as RouteIcon, MapPin, Layers3,
  Navigation, X, Save, Trash2, Pencil, Globe2, Map as MapIcon, Fuel, Download, ArrowUpDown,
  Tent, Mountain, Trees, Store, Utensils, Wrench, Hotel, ParkingCircle, Cross,
  ShieldAlert, Ship, Compass, Clock3, Ruler, AlertCircle, CheckCircle2, Flag, RefreshCw, ShieldCheck,
  Mic, Heart, Share2, Volume2, VolumeX, Wind, Navigation2, Home, Satellite
} from "lucide-react";

function withTimeout<T>(task: PromiseLike<T>, milliseconds: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(label)), milliseconds);
    Promise.resolve(task).then(
      value => { window.clearTimeout(timer); resolve(value); },
      error => { window.clearTimeout(timer); reject(error); }
    );
  });
}

type MapPlace = {
  id: string; name: string; category: string; province: string | null; city: string | null;
  address: string | null; description: string | null; latitude: number; longitude: number;
  phone: string | null; website: string | null; opening_hours: string | null;
  travel_modes: string[]; tags: string[]; access_notes: string | null; safety_notes: string | null;
  official_source_url: string | null; verification_status: string; status: string;
  created_at: string; image_url?: string | null; source_kind?: "saved" | "destination" | "osm" | "neshan";
};
type Coordinate = { lat: number; lon: number; label: string };

function toOfflinePlace(place:MapPlace):OfflinePlace{
  return {id:place.id,name:place.name,category:place.category,province:place.province||undefined,city:place.city||undefined,lat:place.latitude,lon:place.longitude,description:place.description||undefined,source:place.source_kind||"kojachee",sourceUpdatedAt:place.created_at||undefined};
}
function fromOfflinePlace(place:OfflinePlace):MapPlace{
  return {id:place.id,name:place.name,category:place.category,province:place.province||null,city:place.city||null,address:null,description:place.description||null,latitude:place.lat,longitude:place.lon,phone:null,website:null,opening_hours:null,travel_modes:["auto","pedestrian"],tags:[],access_notes:null,safety_notes:null,official_source_url:null,verification_status:"unverified",status:"offline",created_at:place.sourceUpdatedAt||place.savedAt||"",source_kind:"saved"};
}
async function persistOfflineMapPlaces(places:MapPlace[]):Promise<void>{
  if(typeof indexedDB==="undefined"||!places.length)return;
  const database=await openOfflinePlacesDatabase();
  try{await upsertOfflinePlaces(database,places.map(toOfflinePlace));}finally{database.close();}
}
async function readPersistedOfflineMapPlaces():Promise<MapPlace[]>{
  if(typeof indexedDB==="undefined")return [];
  const database=await openOfflinePlacesDatabase();
  try{return (await getAllOfflinePlaces(database)).map(fromOfflinePlace);}finally{database.close();}
}

type SearchResult = Coordinate & { type?: string; address?: Record<string, string> };
type MapApi = any;
type MarkerApi = any;

const categories = [
  ["tourism","جاذبه گردشگری","📍"],["nature","طبیعت و آبشار","🌿"],["camping","کمپ و آفرود","⛺"],
  ["accommodation","اقامتگاه","🛏️"],["fuel","پمپ بنزین","⛽"],["repair","تعمیرگاه","🔧"],
  ["market","بازار و سوپرمارکت","🛒"],["shop","فروشگاه","🏪"],["restaurant","رستوران و کافه","🍽️"],
  ["parking","پارکینگ","🅿️"],["health","درمانگاه و داروخانه","🏥"],["emergency","امداد و نجات","🆘"],
  ["services","خدمات جاده‌ای","🧰"],["viewpoint","چشم‌انداز و دیدنی","🏞️"],["water","آب و چشمه","💧"],
  ["transport","پایانه و حمل‌ونقل","🚌"],["ferry","بندر و اسکله","⚓"],
  ["atm","خودپرداز","🏧"],["bank","بانک","🏦"],["toilet","سرویس بهداشتی","🚻"],
  ["ev_charging","شارژ خودروی برقی","🔌"],["police","پلیس و مراکز انتظامی","👮"],
  ["airport","فرودگاه","✈️"],["railway","راه‌آهن","🚆"],["bus_stop","ایستگاه اتوبوس","🚏"],
  ["metro","ایستگاه مترو","🚇"],["taxi","تاکسی","🚕"],["post_office","اداره پست","📮"],
  ["car_wash","کارواش","🚿"],["car_rental","اجاره خودرو","🚙"],["picnic_site","محل پیک‌نیک","🧺"],
  ["other","سایر مکان‌ها","📌"],["cafe","کافه","☕"],["historical","مکان تاریخی و موزه","🏛️"],
  ["hotel","هتل","🏨"],["park","پارک و فضای سبز","🌳"],["entertainment","تفریح و سرگرمی","🎡"],
  ["garden","باغ و باغ‌موزه","🌺"],["health_complex","مجتمع درمانی","⚕️"],["shopping_mall","مرکز خرید","🛍️"],
  ["water_park","پارک آبی","💦"],["lodging","اقامتگاه و مهمانسرا","🛌"],["bus_station","پایانه اتوبوس","🚌"],
  ["metro_entrance","ورودی مترو","🚇"],["train_station","ایستگاه راه‌آهن","🚉"],["helal_ahmar","هلال احمر","🆘"],["speed_camera","دوربین کنترل سرعت","📷"],["speed_bump","سرعت‌گیر","⚠️"],["traffic_signals","چراغ راهنمایی","🚦"],["traffic_calming","آرام‌سازی ترافیک","🛑"]
] as const;
const modes = [
  { id:"auto", label:"رانندگی", costing:"auto", icon:"🚗" },
  { id:"pedestrian", label:"پیاده‌روی", costing:"pedestrian", icon:"🚶" },
  { id:"bicycle", label:"دوچرخه", costing:"bicycle", icon:"🚴" },
  { id:"motorcycle", label:"موتورسیکلت", costing:"motorcycle", icon:"🏍️" },
  { id:"truck", label:"ماشین باربری", costing:"truck", icon:"🚚" },
  { id:"transit", label:"حمل‌ونقل عمومی", costing:null, icon:"🚌" },
  { id:"marine", label:"دریایی", costing:null, icon:"🚢" }
] as const;

const mapCategoryColors:Record<string,string>={tourism:"#b78a42",nature:"#36845a",camping:"#a36b38",accommodation:"#6e719e",fuel:"#df7d35",repair:"#66717c",market:"#8d7a45",shop:"#6b8c75",restaurant:"#bd704d",parking:"#647f9a",health:"#c65b61",emergency:"#bb4444",services:"#8a765a",viewpoint:"#4d947f",water:"#398eaa",transport:"#597e9f",ferry:"#4b91a7",atm:"#607f9b",bank:"#657b8c",toilet:"#6e8d92",ev_charging:"#4d9d82",police:"#426d9c",airport:"#5d789e",railway:"#6f7d8c",bus_stop:"#6a8b9b",metro:"#4673bd",metro_entrance:"#3976c8",taxi:"#f2c230",picnic_site:"#77a45d",cafe:"#a97854",historical:"#a88754",hotel:"#8b719a",park:"#4e9a61",entertainment:"#bd6d83",garden:"#68a36b",shopping_mall:"#9b7aa3",water_park:"#459fb1",lodging:"#8a769b",bus_station:"#6b8295",train_station:"#687a8b",helal_ahmar:"#c74e56",speed_camera:"#b84e4e",speed_bump:"#c18a32",traffic_signals:"#d19b35",traffic_calming:"#8d7a63"};
const thematicGeojsonCache=new Map<string,{savedAt:number;data:any}>();
const THEMATIC_CACHE_TTL=5*60*1000;
let nearbySearchSequence=0;
let activeNearbySearchController:AbortController|null=null;
const nearbyPlacesCache=new Map<string,{savedAt:number;places:MapPlace[]}>();
const NEARBY_CACHE_TTL=10*60*1000;

const iranCenter: [number,number] = [53.5,32.2];

const emptyDraft = {
  id:"", name:"", category:"tourism", province:"", city:"", address:"", description:"",
  latitude:"32.0", longitude:"53.0", phone:"", website:"", opening_hours:"", image_url:"",
  access_notes:"", safety_notes:"", official_source_url:"", verification_status:"unverified",
  status:"draft", tags:"", travel_modes:["auto","pedestrian"] as string[]
};

const decodePolyline5 = (encoded: string): [number, number][] => decodeEncodedPolyline(encoded, 5);
const decodePolyline6 = (encoded: string): [number, number][] => decodeEncodedPolyline(encoded, 6);
function formatDistance(km:number){return km<1?Math.round(km*1000).toLocaleString("fa-IR")+" متر":km.toLocaleString("fa-IR",{maximumFractionDigits:1})+" کیلومتر";}
function formatDuration(seconds:number){const minutes=Math.max(1,Math.round(seconds/60));return minutes>=60?Math.floor(minutes/60).toLocaleString("fa-IR")+" ساعت و "+(minutes%60).toLocaleString("fa-IR")+" دقیقه":minutes.toLocaleString("fa-IR")+" دقیقه";}
function coordinateLabel(point:Coordinate){return point.lat.toFixed(5)+", "+point.lon.toFixed(5);}
function readPlaceMetric(tags:string[],prefix:string):number|null{
  const value=tags.find(tag=>tag.startsWith(prefix+"="))?.slice(prefix.length+1);
  if(value===undefined)return null;const number=Number(value);return Number.isFinite(number)?number:null;
}
function distanceMeters(a:{lat:number;lon:number},b:{lat:number;lon:number}){
  const rad=(value:number)=>value*Math.PI/180;
  const dLat=rad(b.lat-a.lat),dLon=rad(b.lon-a.lon);
  const h=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLon/2)**2;
  return 6371000*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));
}
type RouteAlternative={distance:number;time:number;steps:string[];maneuvers:Array<{lat:number;lon:number;instruction:string}>;coordinates:[number,number][]};
function parseNeshanHistoricalRoute(route:any):RouteAlternative|null{
  const coordinates=decodePolyline5(String(route?.geometry||""));
  if(coordinates.length<2)return null;
  const steps:string[]=[];const maneuvers:Array<{lat:number;lon:number;instruction:string}>=[];
  const directionText:Record<string,string>={right:"به راست بپیچ",left:"به چپ بپیچ",straight:"مستقیم ادامه بده",uturn:"دور بزن","slight-right":"کمی به راست متمایل شو","slight-left":"کمی به چپ متمایل شو","sharp-right":"به‌شدت به راست بپیچ","sharp-left":"به‌شدت به چپ بپیچ"};
  for(const leg of (Array.isArray(route?.legs)?route.legs:[])){
    for(const step of (Array.isArray(leg?.steps)?leg.steps:[])){
      const name=String(step.name||"").trim();
      const type=String(step.type||"");
      const instruction=type==="depart"?"حرکت را آغاز کن":type==="arrive"?"به مقصد می‌رسی":(directionText[String(step.modifier||"")]||"به مسیر ادامه بده")+(name?" و وارد "+name+" شو":"");
      steps.push(instruction);
      const location=step.location;
      if(location&&Number.isFinite(Number(location.latitude))&&Number.isFinite(Number(location.longitude))){
        maneuvers.push({lat:Number(location.latitude),lon:Number(location.longitude),instruction});
      }
    }
  }
  const distanceMeters=Number(route?.distance||0);
  const durationMinutes=Number(route?.duration||0);
  return validateRouteAlternative({coordinates,distance:distanceMeters/1000,time:durationMinutes*60,steps,maneuvers});
}
function parseNeshanRoute(route:any):RouteAlternative|null{
  const coordinates=decodePolyline5(String(route?.overview_polyline?.points||""));
  if(coordinates.length<2)return null;
  const legs=Array.isArray(route.legs)?route.legs:[];
  const maneuvers:Array<{lat:number;lon:number;instruction:string}>=[];
  const steps:string[]=[];
  for(const leg of legs){
    for(const step of (Array.isArray(leg.steps)?leg.steps:[])){
      const instruction=String(step.instruction||step.html_instructions||"ادامه مسیر").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
      if(instruction)steps.push(instruction);
      let point:[number,number]|null=null;
      const start=step.start_location;
      if(Array.isArray(start)&&start.length>=2)point=[Number(start[0]),Number(start[1])];
      else if(start&&Number.isFinite(Number(start.x))&&Number.isFinite(Number(start.y)))point=[Number(start.x),Number(start.y)];
      if(!point||!Number.isFinite(point[0])||!Number.isFinite(point[1]))point=decodePolyline5(String(step.polyline?.points||step.polyline||""))[0]||null;
      if(point)maneuvers.push({lon:point[0],lat:point[1],instruction:instruction||"ادامه مسیر"});
    }
  }
  const routeDistance=Number(route.distance?.value??route.distance??0);
  const routeDuration=Number(route.duration?.value??route.duration??0);
  const legDistance=legs.reduce((sum:any,leg:any)=>sum+Number(leg.distance?.value??leg.distance??0),0);
  const legDuration=legs.reduce((sum:any,leg:any)=>sum+Number(leg.duration?.value??leg.duration??0),0);
  const distanceMeters=routeDistance||legDistance;
  const durationSeconds=routeDuration||legDuration;
  return validateRouteAlternative({distance:distanceMeters/1000,time:durationSeconds,steps:steps.slice(0,40),maneuvers,coordinates});
}
function parseOsrmRoute(route:any):RouteAlternative|null{
  const coordinates=Array.isArray(route?.geometry?.coordinates)?route.geometry.coordinates.map((point:any)=>[Number(point[0]),Number(point[1])] as [number,number]):[];
  if(coordinates.length<2)return null;
  const steps:string[]=[];const maneuvers:Array<{lat:number;lon:number;instruction:string}>=[];
  const direction:Record<string,string>={left:"به چپ بپیچ",right:"به راست بپیچ",straight:"مستقیم ادامه بده",uturn:"دور بزن","slight left":"کمی به چپ متمایل شو","slight right":"کمی به راست متمایل شو"};
  for(const leg of (Array.isArray(route.legs)?route.legs:[]))for(const step of (Array.isArray(leg.steps)?leg.steps:[])){
    const maneuver=step.maneuver||{};const road=String(step.name||"").trim();
    const instruction=maneuver.type==="depart"?"حرکت را آغاز کن":maneuver.type==="arrive"?"به مقصد می‌رسی":(direction[String(maneuver.modifier||"")]||"به مسیر ادامه بده")+(road?" و وارد "+road+" شو":"");
    steps.push(instruction);const location=maneuver.location;
    if(Array.isArray(location)&&location.length>=2&&Number.isFinite(Number(location[0]))&&Number.isFinite(Number(location[1])))maneuvers.push({lon:Number(location[0]),lat:Number(location[1]),instruction});
  }
  return validateRouteAlternative({distance:Number(route.distance)/1000,time:Number(route.duration),steps:steps.slice(0,100),maneuvers,coordinates});
}
function parseValhallaTrip(trip:any):RouteAlternative|null{
  if(!trip?.legs?.length)return null;
  const legs=trip.legs as any[];
  const decodedLegs=legs.map(leg=>decodePolyline6(String(leg.shape||"")));
  const coordinates=decodedLegs.flatMap((leg,index)=>leg.filter((point,pointIndex)=>index===0||pointIndex>0));
  if(coordinates.length<2)return null;
  const maneuvers:Array<{lat:number;lon:number;instruction:string}>=[];
  let offset=0;
  decodedLegs.forEach((leg,index)=>{
    const legOffset=index===0?0:Math.max(0,offset-1);
    (legs[index].maneuvers||[]).forEach((maneuver:any)=>{
      const shapeIndex=Math.max(0,Math.min(leg.length-1,Number(maneuver.begin_shape_index)||0));
      const point=coordinates[Math.min(coordinates.length-1,legOffset+shapeIndex)]||leg[shapeIndex];
      if(point)maneuvers.push({lon:point[0],lat:point[1],instruction:String(maneuver.instruction||maneuver.verbal_pre_transition_instruction||"ادامه مسیر")});
    });
    offset+=leg.length;
  });
  const summary=trip.summary||{};
  return validateRouteAlternative({distance:Number(summary.length||0),time:Number(summary.time||0),steps:maneuvers.map(step=>step.instruction).slice(0,30),maneuvers,coordinates});
}
const mapReportTypes=[
  {id:"traffic",label:"ترافیک سنگین",icon:"🚗",hours:3},
  {id:"accident",label:"تصادف",icon:"🚨",hours:3},
  {id:"police",label:"حضور پلیس",icon:"👮",hours:3},
  {id:"speed_camera",label:"دوربین کنترل سرعت",icon:"📷",hours:24},
  {id:"speed_bump",label:"سرعت‌گیر",icon:"⚠️",hours:24},
  {id:"road_closure",label:"انسداد یا محدودیت مسیر",icon:"⛔",hours:6},
  {id:"hazard",label:"خطر در مسیر",icon:"⚡",hours:6},
  {id:"map_error",label:"اشکال نقشه",icon:"🗺️",hours:24*30},
  {id:"missing_place",label:"مکان ثبت‌نشده",icon:"📍",hours:24*30},
  {id:"pothole",label:"چاله یا خرابی آسفالت",icon:"🕳️",hours:24},
  {id:"roadworks",label:"عملیات عمرانی",icon:"🚧",hours:24},
  {id:"flooding",label:"آب‌گرفتگی",icon:"🌊",hours:6},
  {id:"landslide",label:"ریزش کوه یا سنگ",icon:"⛰️",hours:12},
  {id:"ice",label:"یخ‌زدگی و لغزندگی",icon:"🧊",hours:8},
  {id:"animal",label:"حضور حیوان در جاده",icon:"🦌",hours:3},
  {id:"road_condition",label:"وضعیت نامناسب جاده",icon:"🛣️",hours:24},
  {id:"wrong_direction",label:"اشتباه در مسیر یا جهت",icon:"↪️",hours:24},
  {id:"new_road",label:"راه یا مسیر جدید",icon:"🆕",hours:24*30}
] as const;
const defaultMapPalette={background:"#fffdf8",water:"#e8efed",green:"#eef1e8",road:"#d8d2c7",majorRoad:"#b9ad98",building:"#f0eee8",text:"#667268",halo:"#fffdf8"} as const;
const darkMapPalette={background:"#111b18",water:"#17313a",green:"#183b2c",road:"#43534b",majorRoad:"#b18b5d",building:"#25342e",text:"#e5ece6",halo:"#111b18"} as const;
let neshanSdkPromise:Promise<any>|null=null;
function withMapLoadTimeout<T>(promise:Promise<T>,milliseconds:number,message:string,onTimeout?:()=>void):Promise<T>{
  return new Promise((resolve,reject)=>{
    const timer=window.setTimeout(()=>{onTimeout?.();reject(new Error(message));},milliseconds);
    promise.then(value=>{window.clearTimeout(timer);resolve(value);},error=>{window.clearTimeout(timer);reject(error);});
  });
}
function ensureMapLibreCss():Promise<void>{
  const id="kojachee-maplibre-core-css";let existing=document.getElementById(id) as HTMLLinkElement|null;
  if(existing?.sheet)return Promise.resolve();
  const sources=[
    "https://cdn.jsdelivr.net/npm/maplibre-gl@6.21.0/dist/maplibre-gl.css",
    "https://unpkg.com/maplibre-gl@6.21.0/dist/maplibre-gl.css"
  ];
  return new Promise(resolve=>{
    let index=0,settled=false,timer=0;
    const finish=()=>{if(settled)return;settled=true;window.clearTimeout(timer);resolve();};
    const tryNext=()=>{
      if(settled)return;
      if(index>=sources.length){finish();return;}
      if(existing){existing.onload=null;existing.onerror=null;existing.remove();}
      const link=document.createElement("link");existing=link;link.id=id;link.rel="stylesheet";
      link.onload=finish;
      link.onerror=()=>{window.clearTimeout(timer);link.remove();existing=null;index++;tryNext();};
      timer=window.setTimeout(()=>{link.remove();existing=null;index++;tryNext();},5000);
      link.href=sources[index++];document.head.appendChild(link);
    };
    tryNext();
  });
}
async function loadOpenMapLibreUmdSdk():Promise<any>{
  const existing=(window as any).maplibregl?.default||(window as any).maplibregl;
  if(existing?.Map&&existing?.NavigationControl&&existing?.ScaleControl)return existing;
  const id="kojachee-maplibre-umd-js";
  const urls=[
    "https://unpkg.com/maplibre-gl@5.16.0/dist/maplibre-gl.js",
    "https://cdn.jsdelivr.net/npm/maplibre-gl@5.16.0/dist/maplibre-gl.js",
    "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js",
    "https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.js"
  ];
  const load=(url:string)=>new Promise<any>((resolve,reject)=>{
    const prior=document.getElementById(id) as HTMLScriptElement|null;
    if(prior)prior.remove();
    const script=document.createElement("script");script.id=id;script.async=true;script.src=url;
    script.onload=()=>{const sdk=(window as any).maplibregl?.default||(window as any).maplibregl;if(sdk?.Map&&sdk?.NavigationControl&&sdk?.ScaleControl)resolve(sdk);else reject(new Error("نسخه UMD موتور نقشه ناقص بارگذاری شد."));};
    script.onerror=()=>{script.remove();reject(new Error("منبع UMD موتور نقشه پاسخ نداد."));};
    document.head.appendChild(script);
  });
  let lastError:unknown=null;
  for(const [index,url] of urls.entries()){
    try{return await withMapLoadTimeout(load(url),7000,"بارگذاری نسخه UMD نقشه از منبع "+(index+1)+" بیش از ۷ ثانیه طول کشید.");}
    catch(error){lastError=error;}
  }
  throw lastError instanceof Error?lastError:new Error("هیچ CDN نسخه UMD نقشه پاسخ معتبر نداد.");
}
async function loadOpenMapLibreSdk():Promise<any>{
  const urls=[
    "https://esm.sh/maplibre-gl@6.21.0",
    "https://cdn.jsdelivr.net/npm/maplibre-gl@6.21.0/+esm",
    "https://unpkg.com/maplibre-gl@6.21.0/dist/maplibre-gl.mjs"
  ];
  const attempts=urls.map(async url=>{
    const loaded=await withMapLoadTimeout(import(/* @vite-ignore */ url),9000,"بارگذاری موتور نقشه از این منبع پاسخ نداد.");
    const module=loaded?.default?.Map?loaded.default:loaded;
    if(module?.Map&&module?.NavigationControl&&module?.ScaleControl)return module;
    throw new Error("ماژول نقشه ناقص دریافت شد.");
  });
  try{return await Promise.any(attempts);}
  catch{
    try{return await loadOpenMapLibreUmdSdk();}
    catch(error){throw new Error("هیچ‌یک از سه منبع جایگزین موتور نقشه در ۹ ثانیه پاسخ معتبر ندادند؛ بارگذاری ESM و UMD نیز ناموفق بود. "+(error instanceof Error?error.message:""));}
  }
}
function loadNeshanMapSdk():Promise<any>{
  const existing=(window as any).maplibregl?.default||(window as any).maplibregl;
  if(existing?.Map&&existing?.NavigationControl&&existing?.ScaleControl)return Promise.resolve(existing);
  if(!neshanSdkPromise){
    neshanSdkPromise=new Promise((resolve,reject)=>{
      const cssId="kojachee-neshan-maplibre-css";
      if(!document.getElementById(cssId)){
        const link=document.createElement("link");link.id=cssId;link.rel="stylesheet";
        link.href="https://unpkg.com/@neshan-maps-platform/maplibre-sdk@6.16.0/dist/neshan-maplibre-sdk.css";
        document.head.appendChild(link);
      }
      const scriptId="kojachee-neshan-maplibre-js";
      const finish=()=>{
        const sdk=(window as any).maplibregl?.default||(window as any).maplibregl;
        if(sdk?.Map&&sdk?.NavigationControl&&sdk?.ScaleControl)resolve(sdk);
        else{neshanSdkPromise=null;reject(new Error("SDK نشان کنترل‌های اصلی نقشه را ارائه نکرد."));}
      };
      const failed=()=>{neshanSdkPromise=null;reject(new Error("اتصال به SDK رسمی نقشه نشان برقرار نشد؛ اتصال اینترنت یا محدودیت CDN را بررسی کن."));};
      const existingScript=document.getElementById(scriptId) as HTMLScriptElement|null;
      if(existingScript){
        existingScript.addEventListener("load",finish,{once:true});
        existingScript.addEventListener("error",failed,{once:true});
        if((window as any).maplibregl)finish();
      }else{
        const script=document.createElement("script");script.id=scriptId;
        script.src="https://unpkg.com/@neshan-maps-platform/maplibre-sdk@6.16.0/dist/neshan-maplibre-sdk.umd.js";
        script.async=true;script.onload=finish;script.onerror=failed;document.head.appendChild(script);
      }
    });
  }
  return withMapLoadTimeout(neshanSdkPromise,12000,"مهلت بارگذاری نقشه نشان تمام شد؛ نقشه را دوباره باز کن یا از نقشه پایه استفاده کن.",()=>{neshanSdkPromise=null;});
}
function ensureIsochroneLayers(map:any){
  if(!map.getSource("kojachee-isochrone"))map.addSource("kojachee-isochrone",{type:"geojson",data:{type:"FeatureCollection",features:[]}});
  if(!map.getLayer("kojachee-isochrone-fill"))map.addLayer({id:"kojachee-isochrone-fill",type:"fill",source:"kojachee-isochrone",paint:{"fill-color":"#2d8b63","fill-opacity":0.18}});
  if(!map.getLayer("kojachee-isochrone-line"))map.addLayer({id:"kojachee-isochrone-line",type:"line",source:"kojachee-isochrone",paint:{"line-color":"#24784f","line-width":2.5,"line-opacity":0.9}});
}
function applyNeshanLiveLayers(map:any,trafficEnabled:boolean,poiEnabled:boolean){
  const style=map.getStyle?.();const layers=style?.layers||[];
  const sources=style?.sources||{};
  if(!sources.traffic&&!sources.points_source)return;
  for(const layer of layers){
    const source=String(layer.source||"");
    const isTraffic=source==="traffic"||String(layer.id).toLowerCase().includes("traffic");
    const isPoi=source==="points_source"||source==="poi"||String(layer.id).toLowerCase().includes("poi");
    try{
      if(isTraffic)map.setLayoutProperty(layer.id,"visibility",trafficEnabled?"visible":"none");
      if(isPoi)map.setLayoutProperty(layer.id,"visibility",poiEnabled?"visible":"none");
    }catch{/* Some vendor layers are not user-toggleable. */}
  }
}

function applyMapVisualLayer(map:any,layer:string){
  map.__kojacheeVisualLayer=layer;
  const layers=map.getStyle?.()?.layers||[];const streetMode=layer==="streets";const vegetationMode=layer==="vegetation";
  const setVisible=(id:string,visible:boolean)=>{if(map.getLayer(id))try{map.setLayoutProperty(id,"visibility",visible?"visible":"none");}catch{}};
  setVisible("kojachee-vegetation-fill",layer==="vegetation");
  setVisible("kojachee-vegetation-outline",layer==="vegetation");
  setVisible("kojachee-metro-line",layer==="metro");
  setVisible("kojachee-metro-line-casing",layer==="metro");
  setVisible("kojachee-protected-fill",layer==="protected");
  setVisible("kojachee-protected-outline",layer==="protected");
  setVisible("kojachee-hiking-trails-line",layer==="trails");
  setVisible("kojachee-transit-route-line",layer==="transit");
  setVisible("kojachee-transit-route-casing",layer==="transit");
  setVisible("kojachee-transit-route-label",layer==="transit");
  setVisible("kojachee-elevation-labels",layer==="terrain");
  const ensureRaster=(id:string,url:string,attribution:string,visible:boolean,opacity:number)=>{
    const sourceId=id+"-source";
    if(!map.getSource(sourceId))map.addSource(sourceId,{type:"raster",tiles:[url],tileSize:256,attribution});
    if(!map.getLayer(id)){const firstSymbol=map.getStyle?.()?.layers?.find((entry:any)=>entry.type==="symbol")?.id;map.addLayer({id,type:"raster",source:sourceId,layout:{visibility:visible?"visible":"none"},paint:{"raster-opacity":opacity}},firstSymbol);}
    else map.setLayoutProperty(id,"visibility",visible?"visible":"none");
  };
  ensureRaster("kojachee-satellite","https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}","Imagery © Esri, Maxar, Earthstar Geographics",layer==="satellite",1);
  ensureRaster("kojachee-topographic","https://tile.opentopomap.org/{z}/{x}/{y}.png","Map data © OpenStreetMap contributors, SRTM | Map style © OpenTopoMap (CC-BY-SA)",layer==="topographic"||layer==="terrain",layer==="terrain"?0.72:0.9);
  for(const item of layers){const id=String(item.id).toLowerCase();const type=item.type;try{
    if(type==="line"&&/(transportation|road|street|highway)/.test(id)){
      const major=/(motorway|trunk|primary)/.test(id);
      map.setPaintProperty(item.id,"line-color",streetMode?(major?"#d97732":"#f4b65d"):layer==="dark"?(major?"#b18b5d":"#53665c"):(major?"#d6a36a":"#e6cda7"));
      map.setPaintProperty(item.id,"line-width",streetMode?["interpolate",["linear"],["zoom"],8,1.8,13,3.8,17,7.5]:["interpolate",["linear"],["zoom"],8,0.7,13,1.5,17,3.2]);
      map.setPaintProperty(item.id,"line-opacity",streetMode?1:0.88);
    }
    if(type==="fill-extrusion"&&/(building)/.test(id))map.setPaintProperty(item.id,"fill-extrusion-opacity",streetMode?0.12:0.72);

  }catch{/* Style layers can expose different paint properties. */}}
}
function ensureTerrainRelief(map:any){
  try{
    if(!map.getSource("kojachee-dem"))map.addSource("kojachee-dem",{type:"raster-dem",url:"https://tiles.mapterhorn.com/tilejson.json",tileSize:256});
    if(!map.getLayer("kojachee-hillshade")){
      const firstSymbol=map.getStyle()?.layers?.find((layer:any)=>layer.type==="symbol")?.id;
      map.addLayer({id:"kojachee-hillshade",type:"hillshade",source:"kojachee-dem",paint:{"hillshade-exaggeration":0.72,"hillshade-shadow-color":"#675d51","hillshade-highlight-color":"#fff7e6","hillshade-accent-color":"#8a745d"}},firstSymbol);
    }else map.setLayoutProperty("kojachee-hillshade","visibility","visible");
    map.setTerrain({source:"kojachee-dem",exaggeration:1.25});return true;
  }catch{return false;}
}
async function loadTerrainElevationPoints(map:any){
  if(!map?.getBounds||!map.isStyleLoaded?.()||map.getZoom()<8)return;
  const bounds=map.getBounds();const bbox=[bounds.getSouth(),bounds.getWest(),bounds.getNorth(),bounds.getEast()].map((value:number)=>value.toFixed(5)).join(",");
  const query='[out:json][timeout:12];node["natural"="peak"]["ele"]('+bbox+');out center tags 250;';
  const cacheKey="elevation:"+bbox;const cached=thematicGeojsonCache.get(cacheKey);
  let data:any=cached&&Date.now()-cached.savedAt<THEMATIC_CACHE_TTL?cached.data:null;
  if(!data)for(const endpoint of ["https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter"]){
    const controller=new AbortController();const timeout=window.setTimeout(()=>controller.abort(),9000);
    try{const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded;charset=UTF-8"},body:"data="+encodeURIComponent(query),signal:controller.signal});if(!response.ok)throw new Error("Elevation labels unavailable");data=await response.json();break;}catch{}finally{window.clearTimeout(timeout);}
  }
  if(!data)return;
  thematicGeojsonCache.set(cacheKey,{savedAt:Date.now(),data});
  if(thematicGeojsonCache.size>50)thematicGeojsonCache.delete(thematicGeojsonCache.keys().next().value!);
  const features=(data.elements||[]).flatMap((item:any)=>{
    const tags=item.tags||{};const elevation=Number(String(tags.ele||"").replace(",",".").replace(/\s*m$/i,""));
    const lat=Number(item.lat??item.center?.lat),lon=Number(item.lon??item.center?.lon);
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||!Number.isFinite(elevation))return [];
    return [{type:"Feature",properties:{name:String(tags.name||"قله"),elevation:Math.round(elevation)},geometry:{type:"Point",coordinates:[lon,lat]}}];
  });
  const geojson={type:"FeatureCollection",features};const source=map.getSource("kojachee-elevation-points");
  if(source)source.setData(geojson);else{
    map.addSource("kojachee-elevation-points",{type:"geojson",data:geojson});
    map.addLayer({id:"kojachee-elevation-labels",type:"symbol",source:"kojachee-elevation-points",layout:{visibility:map.__kojacheeVisualLayer==="terrain"?"visible":"none","text-field":["concat",["get","name"]," · ",["to-string",["get","elevation"]]," m"],"text-size":["interpolate",["linear"],["zoom"],8,9,14,12],"text-offset":[0,1.1],"text-anchor":"top","text-font":["Noto Sans Regular"]},paint:{"text-color":"#5c5140","text-halo-color":"#fff8e8","text-halo-width":1.5}});
  }
}
async function loadVegetationPolygons(map:any){
  if(!map?.getBounds||!map.isStyleLoaded?.())return;
  if(map.getZoom()<8){if(map.__kojacheeVegetationZooming)return;map.__kojacheeVegetationZooming=true;const center=map.getCenter();map.once("moveend",()=>{map.__kojacheeVegetationZooming=false;void loadVegetationPolygons(map);});map.flyTo({center:[center.lng,center.lat],zoom:8,duration:650});return;}
  const bounds=map.getBounds();const bbox=[bounds.getSouth(),bounds.getWest(),bounds.getNorth(),bounds.getEast()].map((value:number)=>value.toFixed(5)).join(",");
  const query='[out:json][timeout:20];(way["natural"="wood"]('+bbox+');way["landuse"="forest"]('+bbox+'););out geom 1200;'
  const cacheKey="vegetation:"+bbox;const cached=thematicGeojsonCache.get(cacheKey);
  let data:any=cached&&Date.now()-cached.savedAt<THEMATIC_CACHE_TTL?cached.data:null;
  if(!data)for(const endpoint of ["https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter"]){
    const controller=new AbortController();const timeout=window.setTimeout(()=>controller.abort(),9000);
    try{const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded;charset=UTF-8"},body:"data="+encodeURIComponent(query),signal:controller.signal});if(!response.ok)throw new Error("Vegetation source unavailable");data=await response.json();break;}catch{}finally{window.clearTimeout(timeout);}
  }
  if(!data)return;
  thematicGeojsonCache.set(cacheKey,{savedAt:Date.now(),data});
  if(thematicGeojsonCache.size>50)thematicGeojsonCache.delete(thematicGeojsonCache.keys().next().value!);
  const features=(data.elements||[]).flatMap((element:any)=>{
    const points=Array.isArray(element.geometry)?element.geometry:[];if(points.length<4)return [];
    const ring=points.map((point:any)=>[Number(point.lon),Number(point.lat)]).filter((point:number[])=>Number.isFinite(point[0])&&Number.isFinite(point[1]));
    if(ring.length<4)return [];if(ring[0][0]!==ring[ring.length-1][0]||ring[0][1]!==ring[ring.length-1][1])ring.push(ring[0]);
    const tags=element.tags||{};const kind=tags.natural==="wood"?"wood":tags.landuse==="forest"?"forest":"";if(!kind)return [];
    return [{type:"Feature",properties:{kind,name:tags.name||""},geometry:{type:"Polygon",coordinates:[ring]}}];
  });
  const geojson={type:"FeatureCollection",features};const source=map.getSource("kojachee-vegetation");
  if(source)source.setData(geojson);else{
    map.addSource("kojachee-vegetation",{type:"geojson",data:geojson});
    const firstSymbol=map.getStyle()?.layers?.find((layer:any)=>layer.type==="symbol")?.id;
    map.addLayer({id:"kojachee-vegetation-fill",type:"fill",source:"kojachee-vegetation",layout:{visibility:map.__kojacheeVisualLayer==="vegetation"?"visible":"none"},paint:{"fill-color":["match",["get","kind"],"forest","#124b2b","wood","#176534","#176b35"],"fill-opacity":0.9}},firstSymbol);
    map.addLayer({id:"kojachee-vegetation-outline",type:"line",source:"kojachee-vegetation",layout:{visibility:map.__kojacheeVisualLayer==="vegetation"?"visible":"none"},paint:{"line-color":"#0d4f2b","line-width":1.4,"line-opacity":0.95}},firstSymbol);
  }
}
async function loadProtectedAreas(map:any){
  if(!map?.getBounds||!map.isStyleLoaded?.()||map.getZoom()<8)return;
  const bounds=map.getBounds();const bbox=[bounds.getSouth(),bounds.getWest(),bounds.getNorth(),bounds.getEast()].map((value:number)=>value.toFixed(5)).join(",");
  const query='[out:json][timeout:12];(way["boundary"="protected_area"]('+bbox+');way["leisure"="nature_reserve"]('+bbox+');way["boundary"="national_park"]('+bbox+'););out geom tags;';
  const cacheKey="protected:"+bbox;const cached=thematicGeojsonCache.get(cacheKey);
  let data:any=cached&&Date.now()-cached.savedAt<THEMATIC_CACHE_TTL?cached.data:null;
  if(!data)for(const endpoint of ["https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter"]){
    const controller=new AbortController();const timeout=window.setTimeout(()=>controller.abort(),9000);
    try{const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded;charset=UTF-8"},body:"data="+encodeURIComponent(query),signal:controller.signal});if(!response.ok)throw new Error("Protected area source unavailable");data=await response.json();break;}catch{}finally{window.clearTimeout(timeout);}
  }
  if(!data)return;
  thematicGeojsonCache.set(cacheKey,{savedAt:Date.now(),data});
  const features=(data.elements||[]).flatMap((element:any)=>{
    const points=Array.isArray(element.geometry)?element.geometry:[];if(points.length<4)return [];
    const ring=points.map((point:any)=>[Number(point.lon),Number(point.lat)]).filter((point:number[])=>Number.isFinite(point[0])&&Number.isFinite(point[1]));
    if(ring.length<4)return [];if(ring[0][0]!==ring[ring.length-1][0]||ring[0][1]!==ring[ring.length-1][1])ring.push(ring[0]);
    const tags=element.tags||{};return [{type:"Feature",properties:{name:tags.name||"منطقه حفاظت‌شده",kind:tags.boundary||tags.leisure||"protected"},geometry:{type:"Polygon",coordinates:[ring]}}];
  });
  const geojson={type:"FeatureCollection",features};const source=map.getSource("kojachee-protected");
  if(source)source.setData(geojson);else{
    map.addSource("kojachee-protected",{type:"geojson",data:geojson});
    const firstSymbol=map.getStyle()?.layers?.find((layer:any)=>layer.type==="symbol")?.id;
    map.addLayer({id:"kojachee-protected-fill",type:"fill",source:"kojachee-protected",layout:{visibility:map.__kojacheeVisualLayer==="protected"?"visible":"none"},paint:{"fill-color":"#2e8050","fill-opacity":0.26}},firstSymbol);
    map.addLayer({id:"kojachee-protected-outline",type:"line",source:"kojachee-protected",layout:{visibility:map.__kojacheeVisualLayer==="protected"?"visible":"none"},paint:{"line-color":"#1c7042","line-width":2,"line-dasharray":[2,1]}},firstSymbol);
  }
}
async function loadHikingTrails(map:any){
  if(!map?.getBounds||!map.isStyleLoaded?.()||map.getZoom()<12)return;
  const bounds=map.getBounds();const bbox=[bounds.getSouth(),bounds.getWest(),bounds.getNorth(),bounds.getEast()].map((value:number)=>value.toFixed(5)).join(",");
  const query='[out:json][timeout:12];way["highway"~"^(path|footway|track|bridleway)$"]('+bbox+');out geom tags;';
  const cacheKey="trails:"+bbox;const cached=thematicGeojsonCache.get(cacheKey);
  let data:any=cached&&Date.now()-cached.savedAt<THEMATIC_CACHE_TTL?cached.data:null;
  if(!data)for(const endpoint of ["https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter"]){
    const controller=new AbortController();const timeout=window.setTimeout(()=>controller.abort(),9000);
    try{const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded;charset=UTF-8"},body:"data="+encodeURIComponent(query),signal:controller.signal});if(!response.ok)throw new Error("Hiking trail source unavailable");data=await response.json();break;}catch{}finally{window.clearTimeout(timeout);}
  }
  if(!data)return;
  thematicGeojsonCache.set(cacheKey,{savedAt:Date.now(),data});
  if(thematicGeojsonCache.size>50)thematicGeojsonCache.delete(thematicGeojsonCache.keys().next().value!);
  const features=(data.elements||[]).flatMap((element:any)=>{
    const points=Array.isArray(element.geometry)?element.geometry:[];const coordinates=points.map((point:any)=>[Number(point.lon),Number(point.lat)]).filter((point:number[])=>Number.isFinite(point[0])&&Number.isFinite(point[1]));
    if(coordinates.length<2)return [];const tags=element.tags||{};
    return [{type:"Feature",properties:{name:tags.name||"مسیر پیاده‌روی",kind:tags.highway||"path",difficulty:tags.sac_scale||"unknown"},geometry:{type:"LineString",coordinates}}];
  });
  const geojson={type:"FeatureCollection",features};const source=map.getSource("kojachee-hiking-trails");
  if(source)source.setData(geojson);else{
    map.addSource("kojachee-hiking-trails",{type:"geojson",data:geojson});
    const firstSymbol=map.getStyle()?.layers?.find((layer:any)=>layer.type==="symbol")?.id;
    map.addLayer({id:"kojachee-hiking-trails-line",type:"line",source:"kojachee-hiking-trails",layout:{visibility:map.__kojacheeVisualLayer==="trails"?"visible":"none","line-join":"round","line-cap":"round"},paint:{"line-color":["match",["get","kind"],"track","#b87b42","bridleway","#a56c38","#2d8a69"],"line-width":["interpolate",["linear"],["zoom"],12,1.8,16,4.2],"line-dasharray":[2,1]}},firstSymbol);
  }
}
async function loadTransitRoutes(map:any){
  if(!map?.getBounds||!map.isStyleLoaded?.()||map.getZoom()<11)return;
  const bounds=map.getBounds();const bbox=[bounds.getSouth(),bounds.getWest(),bounds.getNorth(),bounds.getEast()].map((value:number)=>value.toFixed(5)).join(",");
  const query='[out:json][timeout:16];relation["route"~"^(bus|trolleybus|tram|train|subway|light_rail|railway)$"]('+bbox+');out geom 80;';
  const cacheKey="transit:"+bbox;const cached=thematicGeojsonCache.get(cacheKey);
  let data:any=cached&&Date.now()-cached.savedAt<THEMATIC_CACHE_TTL?cached.data:null;
  if(!data)for(const endpoint of ["https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter"]){
    const controller=new AbortController();const timeout=window.setTimeout(()=>controller.abort(),11000);
    try{const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded;charset=UTF-8"},body:"data="+encodeURIComponent(query),signal:controller.signal});if(!response.ok)throw new Error("Transit route source unavailable");data=await response.json();break;}catch{}finally{window.clearTimeout(timeout);}
  }
  if(!data)return;
  thematicGeojsonCache.set(cacheKey,{savedAt:Date.now(),data});
  if(thematicGeojsonCache.size>50)thematicGeojsonCache.delete(thematicGeojsonCache.keys().next().value!);
  const features=(data.elements||[]).flatMap((relation:any)=>{
    const tags=relation.tags||{};const members=Array.isArray(relation.members)?relation.members:[];
    return members.filter((member:any)=>member.type==="way"&&Array.isArray(member.geometry)&&member.geometry.length>1).map((member:any)=>({
      type:"Feature",properties:{name:tags.name||tags.ref||"خط حمل‌ونقل عمومی",ref:tags.ref||"",mode:tags.route||"bus",colour:/^#[0-9a-f]{6}$/i.test(String(tags.colour||tags.color||""))?String(tags.colour||tags.color):tags.route==="tram"?"#a65b9a":["train","railway"].includes(tags.route)?"#607d8b":"#d4a12d"},
      geometry:{type:"LineString",coordinates:member.geometry.map((point:any)=>[Number(point.lon),Number(point.lat)]).filter((point:number[])=>Number.isFinite(point[0])&&Number.isFinite(point[1]))}
    })).filter((feature:any)=>feature.geometry.coordinates.length>1);
  });
  const geojson={type:"FeatureCollection",features};const source=map.getSource("kojachee-transit-routes");
  if(source)source.setData(geojson);else{
    map.addSource("kojachee-transit-routes",{type:"geojson",data:geojson});
    map.addLayer({id:"kojachee-transit-route-casing",type:"line",source:"kojachee-transit-routes",layout:{visibility:map.__kojacheeVisualLayer==="transit"?"visible":"none","line-join":"round","line-cap":"round"},paint:{"line-color":"#fff","line-width":["interpolate",["linear"],["zoom"],11,4,16,9]}});
    map.addLayer({id:"kojachee-transit-route-line",type:"line",source:"kojachee-transit-routes",layout:{visibility:map.__kojacheeVisualLayer==="transit"?"visible":"none","line-join":"round","line-cap":"round"},paint:{"line-color":["coalesce",["get","colour"],"#d4a12d"],"line-width":["interpolate",["linear"],["zoom"],11,2,16,5],"line-opacity":0.92}});
    map.addLayer({id:"kojachee-transit-route-label",type:"symbol",source:"kojachee-transit-routes",layout:{visibility:map.__kojacheeVisualLayer==="transit"?"visible":"none","symbol-placement":"line","text-field":["coalesce",["get","ref"],["get","name"]],"text-size":["interpolate",["linear"],["zoom"],11,9,16,12],"text-font":["Noto Sans Regular"]},paint:{"text-color":"#344a36","text-halo-color":"#fffdf4","text-halo-width":1.5}});
  }
}
async function loadMetroLineGeometry(map:any){
  if(!map?.getBounds||!map.isStyleLoaded?.())return;
  const bounds=map.getBounds();const bbox=map.getZoom()<7?"25,44,40,64":[bounds.getSouth(),bounds.getWest(),bounds.getNorth(),bounds.getEast()].map((value:number)=>value.toFixed(5)).join(",");
  const query='[out:json][timeout:18];way["railway"="subway"]('+bbox+');out geom tags;';
  const cacheKey="metro:"+bbox;const cached=thematicGeojsonCache.get(cacheKey);
  let data:any=cached&&Date.now()-cached.savedAt<THEMATIC_CACHE_TTL?cached.data:null;
  if(!data)for(const endpoint of ["https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter"]){
    const controller=new AbortController();const timeout=window.setTimeout(()=>controller.abort(),9000);
    try{const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded;charset=UTF-8"},body:"data="+encodeURIComponent(query),signal:controller.signal});if(!response.ok)throw new Error("Metro source unavailable");data=await response.json();break;}catch{}finally{window.clearTimeout(timeout);}
  }
  if(!data)return;
  thematicGeojsonCache.set(cacheKey,{savedAt:Date.now(),data});
  if(thematicGeojsonCache.size>50)thematicGeojsonCache.delete(thematicGeojsonCache.keys().next().value!);
  if(thematicGeojsonCache.size>50)thematicGeojsonCache.delete(thematicGeojsonCache.keys().next().value!);
  const features=(data.elements||[]).flatMap((element:any)=>{
    const points=Array.isArray(element.geometry)?element.geometry:[];const coordinates=points.map((point:any)=>[Number(point.lon),Number(point.lat)]).filter((point:number[])=>Number.isFinite(point[0])&&Number.isFinite(point[1]));
    if(coordinates.length<2)return [];
    const tags=element.tags||{};return [{type:"Feature",properties:{name:tags.name||tags.ref||"خط مترو",ref:tags.ref||"",colour:tags.colour||tags.color||"#3976c8"},geometry:{type:"LineString",coordinates}}];
  });
  const geojson={type:"FeatureCollection",features};const source=map.getSource("kojachee-metro-lines");
  if(source)source.setData(geojson);else{
    map.addSource("kojachee-metro-lines",{type:"geojson",data:geojson});
    map.addLayer({id:"kojachee-metro-line-casing",type:"line",source:"kojachee-metro-lines",layout:{"line-join":"round","line-cap":"round",visibility:map.__kojacheeVisualLayer==="metro"?"visible":"none"},paint:{"line-color":"#fff","line-width":["interpolate",["linear"],["zoom"],10,4,15,9]}});
    map.addLayer({id:"kojachee-metro-line",type:"line",source:"kojachee-metro-lines",layout:{"line-join":"round","line-cap":"round",visibility:map.__kojacheeVisualLayer==="metro"?"visible":"none"},paint:{"line-color":["coalesce",["get","colour"],"#3976c8"],"line-width":["interpolate",["linear"],["zoom"],10,2.4,15,5.5]}});
  }
}

function applyKojacheeCartography(map:any,palette:any){
  const layers=map.getStyle?.()?.layers||[];
  for(const layer of layers){
    const id=String(layer.id).toLowerCase(),type=layer.type;
    try{
      if(type==="background")map.setPaintProperty(id,"background-color",palette.background);
      if(type==="fill"&&/(water|ocean|lake|river)/.test(id))map.setPaintProperty(id,"fill-color",palette.water);
      if(type==="fill"&&/(park|landcover|landuse|grass|wood|forest|green)/.test(id))map.setPaintProperty(id,"fill-color",palette.green);
      if(type==="fill"&&/(building)/.test(id))map.setPaintProperty(id,"fill-color",palette.building);
      if(type==="line"&&/(transportation|road|street|highway)/.test(id))map.setPaintProperty(id,"line-color",/(motorway|trunk|primary)/.test(id)?palette.majorRoad:palette.road);
      if(type==="line"&&/(waterway)/.test(id))map.setPaintProperty(id,"line-color",palette.water);
      if(type==="symbol"&&/(label|place|poi|housenum)/.test(id)){map.setPaintProperty(id,"text-color",palette.text);map.setPaintProperty(id,"text-halo-color",palette.halo);}
    }catch{/* Some style layers do not expose the paint property being customized. */}
  }
}

export default function MapExplorer({ adminMode = false, onExit }: { adminMode?: boolean; onExit?: () => void }) {
  const mapElement=useRef<HTMLDivElement>(null);
  const routeRequestSequence=useRef(0);
  const routeRequestController=useRef<AbortController|null>(null);
  const mapRef=useRef<MapApi>(null);
  const mapLibrary=useRef<MapApi>(null);
  const markers=useRef<MarkerApi[]>([]);
  const routePickRef=useRef<"start"|"end"|"stop"|null>(null);
  const editModeRef=useRef(false);
  const [mapReady,setMapReady]=useState(false);
  const [mapError,setMapError]=useState("");
  const [mapRetryCount,setMapRetryCount]=useState(0);
  const [world,setWorld]=useState(false);
  const [baseStyle,setBaseStyle]=useState("positron");
  const [mapView3D,setMapView3D]=useState(false);
  const [mapVisualLayer,setMapVisualLayer]=useState("kojachee");
  const [visualLayerNotice,setVisualLayerNotice]=useState("");
  const [neshanTrafficEnabled,setNeshanTrafficEnabled]=useState(true);
  const [neshanPoiEnabled,setNeshanPoiEnabled]=useState(true);
  const [mapSettings,setMapSettings]=useState<any>({defaultStyle:"positron",mapProvider:"openfreemap",neshanWebKey:"",neshanStyle:"light",mapHeight:420,panelWidth:340,markerSize:34,markerColor:"#285b43",routeColor:"#285b43",palette:defaultMapPalette,categories:categories.map(([id,label,icon])=>({id,label,icon,enabled:true}))});
  const neshanWebKey=String(mapSettings.neshanWebKey||"").trim();
  const [appliedNeshanWebKey,setAppliedNeshanWebKey]=useState("");
  const useNeshanMap=mapSettings.mapProvider==="neshan"&&Boolean(appliedNeshanWebKey)&&!world&&navigator.onLine;
  const resolvedNeshanStyle="light";
  const resolvedBaseStyle=baseStyle;
  const activeMapStyle=useNeshanMap?"neshan:"+resolvedNeshanStyle:"openfreemap:"+resolvedBaseStyle;
  const mapStyleUrl=useNeshanMap?"https://static.neshan.org/sdk/maplibre/styles/"+resolvedNeshanStyle+".json":"https://tiles.openfreemap.org/styles/"+resolvedBaseStyle;
  const mapPalette=mapVisualLayer==="dark"?darkMapPalette:{...defaultMapPalette,...(mapSettings.palette||{})};
  const [mapDataUpdatedAt,setMapDataUpdatedAt]=useState<string>("");
  const [refreshingMap,setRefreshingMap]=useState(false);
  const [reportOpen,setReportOpen]=useState(false);
  const [reportMode,setReportMode]=useState(false);
  const [reportPoint,setReportPoint]=useState<Coordinate|null>(null);
  const [reportType,setReportType]=useState<string>("traffic");
  const [reportDescription,setReportDescription]=useState("");
  const [reportBusy,setReportBusy]=useState(false);
  const [mapReports,setMapReports]=useState<any[]>([]);
  const mapReportsRef=useRef<any[]>([]);
  mapReportsRef.current=mapReports;
  const alertedMapReportIdsRef=useRef<Set<string>>(new Set());
  const [showReportQueue,setShowReportQueue]=useState(false);
  const reportModeRef=useRef(false);
  reportModeRef.current=reportMode;
  const reportMarkers=useRef<MarkerApi[]>([]);
  const transitStopMarkers=useRef<MarkerApi[]>([]);
  const [mapSettingsOpen,setMapSettingsOpen]=useState(false);
  const [mapPanelOpen,setMapPanelOpen]=useState(false);
  const sheetPointerStart=useRef<number|null>(null);
  const sheetDragged=useRef(false);
  const [mapSearchOpen,setMapSearchOpen]=useState(false);
  const [categoryPanelOpen,setCategoryPanelOpen]=useState(false);
  const [mapPointMenu,setMapPointMenu]=useState<Coordinate|null>(null);
  const [mapSettingsSaving,setMapSettingsSaving]=useState(false);
  const [neshanServiceTesting,setNeshanServiceTesting]=useState(false);
  const [neshanServiceStatus,setNeshanServiceStatus]=useState("");
  const customCategories=useMemo(()=>categories.map(([id,label,icon])=>{const saved=mapSettings.categories?.find((item:any)=>item.id===id);return {id,label:saved?.label||label,icon:saved?.icon||icon,enabled:saved?.enabled!==false};}).filter(item=>item.enabled),[mapSettings]);
  const getCategoryMeta=(id:string)=>{const item=customCategories.find((entry:any)=>entry.id===id);return item?[item.id,item.label,item.icon] as const:categories[categories.length-1];};
  const lastAppliedStyle=useRef("liberty");
  const [places,setPlaces]=useState<MapPlace[]>([]);
  const [externalPlaces,setExternalPlaces]=useState<MapPlace[]>([]);
  const [loadingPlaces,setLoadingPlaces]=useState(true);
  const [notice,setNotice]=useState("");
  const [selected,setSelected]=useState<MapPlace|null>(null);
  const [categoryFilter,setCategoryFilter]=useState<string[]>(["tourism","nature","camping","viewpoint","accommodation","picnic_site","historical","park","entertainment","garden","services"]);
  const [favoriteIds,setFavoriteIds]=useState<string[]>(()=>{try{const saved=JSON.parse(localStorage.getItem("kojachee-map-favorites-v1")||"[]");return Array.isArray(saved)?saved.filter((id:any)=>typeof id==="string"):[];}catch{return [];}});
  const [cloudFavoritePlaces,setCloudFavoritePlaces]=useState<MapPlace[]>([]);
  const [cloudTrips,setCloudTrips]=useState<CloudTripSnapshot[]>([]);
  const [cloudTripsLoading,setCloudTripsLoading]=useState(false);
  const [favoritesOnly,setFavoritesOnly]=useState(false);
  const [offlinePackages,setOfflinePackages]=useState<OfflineMapPackage<MapPlace>[]>(()=>readOfflineMapPackages<MapPlace>(window.localStorage));
  const [offlineTilePacks,setOfflineTilePacks]=useState<OfflineTilePack[]>(()=>readOfflineTilePacks(window.localStorage));
  const [offlineTileProgress,setOfflineTileProgress]=useState<TileDownloadProgress|null>(null);
  const [offlineTileBusy,setOfflineTileBusy]=useState(false);
  const [offlineStorageUsage,setOfflineStorageUsage]=useState("");
  useEffect(()=>{let active=true;const update=async()=>{try{const estimate=await navigator.storage?.estimate?.();if(active&&estimate){const used=Number(estimate.usage||0);const quota=Number(estimate.quota||0);setOfflineStorageUsage(quota?((used/1024/1024).toFixed(1)+" از "+(quota/1024/1024).toFixed(0)+" مگابایت حافظه مرورگر"):((used/1024/1024).toFixed(1)+" مگابایت استفاده‌شده"));}}catch{if(active)setOfflineStorageUsage("");}};void update();return()=>{active=false;};},[offlineTilePacks]);
  const [offlinePlaces,setOfflinePlaces]=useState<MapPlace[]>(()=>navigator.onLine?[]:(readOfflineMapPackages<MapPlace>(window.localStorage)[0]?.places||[]));
  const [isOnline,setIsOnline]=useState(()=>navigator.onLine);
  const [showLayers,setShowLayers]=useState(false);
  const [editMode,setEditMode]=useState(false);
  const [draft,setDraft]=useState({...emptyDraft});
  const [formOpen,setFormOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [searchText,setSearchText]=useState("");
  const [recentSearches,setRecentSearches]=useState<string[]>(()=>{try{return normalizeRecentSearches(JSON.parse(localStorage.getItem("kojachee-map-recent-searches-v1")||"[]"),6);}catch{return [];}});
  const lastNominatimSearch=useRef(0);
  const mapSearchSequence=useRef(0);
  const [searchResults,setSearchResults]=useState<SearchResult[]>([]);
  const [searching,setSearching]=useState(false);
  const [routeMode,setRouteMode]=useState<string>("auto");
  const [routeStart,setRouteStart]=useState<Coordinate|null>(null);
  const [offRoutePoint,setOffRoutePoint]=useState<Coordinate|null>(null);
  const [routeEnd,setRouteEnd]=useState<Coordinate|null>(null);
  const [routePick,setRoutePick]=useState<"start"|"end"|"stop"|null>(null);
  const [routeStops,setRouteStops]=useState<Coordinate[]>([]);
  const [routeCoordinates,setRouteCoordinates]=useState<[number,number][]>([]);
  const routeCoordinatesRef=useRef<[number,number][]>([]);
  routeCoordinatesRef.current=routeCoordinates;
  const routeDeviationCountRef=useRef(0);
  const lastRouteDeviationAlertRef=useRef(0);
  const [truckHeight,setTruckHeight]=useState("");
  const [truckWidth,setTruckWidth]=useState("");
  const [truckLength,setTruckLength]=useState("");
  const [truckWeight,setTruckWeight]=useState("");
  const [avoidTolls,setAvoidTolls]=useState(false);
  const [avoidHighways,setAvoidHighways]=useState(false);
  const [avoidTrafficZone,setAvoidTrafficZone]=useState(false);
  const [avoidOddEvenZone,setAvoidOddEvenZone]=useState(false);
  const [routeLoading,setRouteLoading]=useState(false);
  const [routeInfo,setRouteInfo]=useState<{distance:number;time:number;steps:string[];maneuvers:Array<{lat:number;lon:number;instruction:string}>}|null>(null);
  const [routeAlternatives,setRouteAlternatives]=useState<RouteAlternative[]>([]);
  const [selectedRouteAlternative,setSelectedRouteAlternative]=useState(0);
  const [routeError,setRouteError]=useState("");
  const [routeTrafficStrategy,setRouteTrafficStrategy]=useState<"live"|"no_traffic"|"typical">("live");
  const [routeScheduleDateTime,setRouteScheduleDateTime]=useState("");
  const [routeScheduleType,setRouteScheduleType]=useState<"DepartAt"|"ArriveAt">("DepartAt");
  const [isochroneMetric,setIsochroneMetric]=useState<"time"|"distance">("time");
  const [isochroneValue,setIsochroneValue]=useState("15");
  const [isochroneData,setIsochroneData]=useState<any>(null);
  const [isochroneLoading,setIsochroneLoading]=useState(false);
  const [matrixLoading,setMatrixLoading]=useState(false);
  const [travelMatrixResults,setTravelMatrixResults]=useState<Array<{place:MapPlace;distance:number;duration:number}>>([]);
  const [trackRecording,setTrackRecording]=useState(false);
  const [recordedTrackPoints,setRecordedTrackPoints]=useState<Coordinate[]>([]);
  const trackRecordingRef=useRef(false);
  trackRecordingRef.current=trackRecording;
  const recordedTrackRef=useRef<Coordinate[]>([]);
  recordedTrackRef.current=recordedTrackPoints;
  const [gpsPoint,setGpsPoint]=useState<Coordinate|null>(null);
  const [navigationActive,setNavigationActive]=useState(false);
  const [navigationMuted,setNavigationMuted]=useState(false);
  const [navigationCurrent,setNavigationCurrent]=useState("");
  const [followLocation,setFollowLocation]=useState(false);
  const [airQualityOpen,setAirQualityOpen]=useState(false);
  const [airQualityLoading,setAirQualityLoading]=useState(false);
  const [airQuality,setAirQuality]=useState<{aqi:number|null;pm25:number|null;pm10:number|null;ozone:number|null;no2:number|null;time:string}|null>(null);
  const navigationActiveRef=useRef(false);
  const navigationMutedRef=useRef(false);
  const followLocationRef=useRef(false);
  const navigationManeuversRef=useRef<Array<{lat:number;lon:number;instruction:string}>>([]);
  const navigationIndexRef=useRef(0);
  const navigationAnnouncedRef=useRef(-1);
  const navigationDestinationRef=useRef<Coordinate|null>(null);
  const [voiceSearchListening,setVoiceSearchListening]=useState(false);
  const [gpsStatus,setGpsStatus]=useState<"idle"|"locating"|"located"|"error">("idle");
  const [gpsAccuracy,setGpsAccuracy]=useState<number|null>(null);
  const [gpsSpeed,setGpsSpeed]=useState<number|null>(null);
  const [gpsLive,setGpsLive]=useState(false);
  const gpsWatchId=useRef<number|null>(null);
  const liveGpsMarker=useRef<any>(null);

  routePickRef.current=routePick;
  editModeRef.current=editMode;
  navigationActiveRef.current=navigationActive;
  navigationMutedRef.current=navigationMuted;
  followLocationRef.current=followLocation;

  useEffect(()=>{try{localStorage.setItem("kojachee-map-favorites-v1",JSON.stringify(favoriteIds));}catch{/* Favorites remain usable for this session when storage is unavailable. */}},[favoriteIds]);
  useEffect(()=>{try{localStorage.setItem("kojachee-map-recent-searches-v1",JSON.stringify(recentSearches));}catch{/* Recent searches remain available for this session. */}},[recentSearches]);
  useEffect(()=>{
    const database=supabase;
    if(!database)return;
    let active=true;
    const loadCloudTrips=async(session:any)=>{
      if(!session?.user?.id){if(active){setCloudTrips([]);setCloudTripsLoading(false);}return;}
      setCloudTripsLoading(true);
      try{
        const {data,error}=await database.from("user_map_trips").select("trip_key,trip_snapshot,updated_at").eq("user_id",session.user.id).order("updated_at",{ascending:false}).limit(50);
        if(error)throw error;
        if(!active)return;
        const trips=(Array.isArray(data)?data:[]).map((row:any)=>normalizeCloudTripSnapshot(row.trip_snapshot)).filter(Boolean) as CloudTripSnapshot[];
        setCloudTrips(trips);
      }catch{
        if(active)setNotice("دریافت برنامه‌های سفر از حساب کاربری ناموفق بود؛ بسته‌های محلی همچنان در دسترس‌اند.");
      }finally{if(active)setCloudTripsLoading(false);}
    };
    const loadCloudFavorites=async(session:any)=>{
      if(!session?.user?.id){if(active)setCloudFavoritePlaces([]);return;}
      try{
        const {data,error}=await database.from("user_map_favorites").select("place_key,place_snapshot").eq("user_id",session.user.id).order("updated_at",{ascending:false}).limit(1000);
        if(error)throw error;
        if(!active)return;
        const snapshots=(Array.isArray(data)?data:[]).map((row:any)=>normalizeMapFavoriteSnapshot(row.place_snapshot)).filter(Boolean) as MapPlace[];
        setCloudFavoritePlaces(snapshots);
        setFavoriteIds(current=>mergeMapFavoriteIds(current,snapshots.map(place=>place.id)));
      }catch{
        if(active)setNotice("همگام‌سازی ذخیره‌های نقشه در دسترس نیست؛ ذخیره محلی همچنان فعال است.");
      }
    };
    void database.auth.getSession().then(({data}:any)=>{void loadCloudFavorites(data.session);void loadCloudTrips(data.session);});
    const {data:{subscription}}=database.auth.onAuthStateChange((_event,session)=>{queueMicrotask(()=>{void loadCloudFavorites(session);void loadCloudTrips(session);});});
    return()=>{active=false;subscription.unsubscribe();};
  },[]);

  useEffect(()=>{let alive=true;const loadSaved=async()=>{try{const saved=await readPersistedOfflineMapPlaces();if(alive&&saved.length)setOfflinePlaces(current=>Array.from(new Map([...saved,...current].map(place=>[place.id,place])).values()));}catch{/* IndexedDB may be unavailable in private browsing or restricted contexts. */}};void loadSaved();const online=()=>{setIsOnline(true);void loadSaved();};const offline=()=>{setIsOnline(false);void loadSaved();const latest=readOfflineMapPackages<MapPlace>(window.localStorage)[0];if(latest)setOfflinePlaces(current=>Array.from(new Map([...(latest.places||[]),...current].map(place=>[place.id,place])).values()));};window.addEventListener("online",online);window.addEventListener("offline",offline);return()=>{alive=false;window.removeEventListener("online",online);window.removeEventListener("offline",offline);};},[]);

  const speakPersian=(text:string)=>{
    if(!text.trim()||navigationMutedRef.current)return;
    if(!("speechSynthesis" in window)||typeof SpeechSynthesisUtterance==="undefined"){setNotice("راهنمای صوتی در این مرورگر پشتیبانی نمی‌شود؛ راهنمای متنی مسیر فعال است.");return;}
    window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(text);utterance.lang="fa-IR";utterance.rate=0.94;utterance.pitch=1;window.speechSynthesis.speak(utterance);
  };
  const startVoiceSearch=()=>{
    const Recognition=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition;
    if(!Recognition){setNotice("جست‌وجوی صوتی در این مرورگر پشتیبانی نمی‌شود. از مرورگر به‌روز یا جست‌وجوی نوشتاری استفاده کن.");return;}
    const recognition=new Recognition();recognition.lang="fa-IR";recognition.interimResults=false;recognition.maxAlternatives=1;
    setVoiceSearchListening(true);setMapSearchOpen(true);setNotice("در حال شنیدن نام مکان به زبان فارسی…");
    recognition.onresult=(event:any)=>{const phrase=String(event.results?.[0]?.[0]?.transcript||"").trim();if(phrase){setSearchText(phrase);setNotice("عبارت گفتاری دریافت شد؛ برای نمایش نتایج، جست‌وجو را بزن.");}};
    recognition.onerror=(event:any)=>setNotice(event?.error==="not-allowed"?"دسترسی میکروفون برای سایت مجاز نیست.":"تشخیص گفتار انجام نشد؛ دوباره تلاش کن یا جست‌وجو را تایپ کن.");
    recognition.onend=()=>setVoiceSearchListening(false);
    try{recognition.start();}catch{setVoiceSearchListening(false);setNotice("میکروفون در حال استفاده است یا اجازه دسترسی ندارد.");}
  };
  const toggleFavorite=async(place:MapPlace)=>{
    const removing=favoriteIds.includes(place.id);
    setFavoriteIds(current=>removing?current.filter(id=>id!==place.id):mergeMapFavoriteIds(current,[place.id]));
    if(!supabase)return;
    try{
      const session=await supabase.auth.getSession();
      const userId=session.data.session?.user?.id;
      if(!userId){setNotice("مکان روی همین دستگاه ذخیره شد؛ برای همگام‌سازی بین دستگاه‌ها وارد حساب کاربری شو.");return;}
      if(removing){
        const {error}=await supabase.from("user_map_favorites").delete().eq("user_id",userId).eq("place_key",place.id);
        if(error)throw error;
        setCloudFavoritePlaces(current=>current.filter(item=>item.id!==place.id));
      }else{
        const snapshot=normalizeMapFavoriteSnapshot(place);
        if(!snapshot)throw new Error("اطلاعات مکان برای ذخیره ابری معتبر نیست.");
        const {error}=await supabase.from("user_map_favorites").upsert({user_id:userId,place_key:place.id,place_snapshot:snapshot,updated_at:new Date().toISOString()},{onConflict:"user_id,place_key"});
        if(error)throw error;
        setCloudFavoritePlaces(current=>[...current.filter(item=>item.id!==place.id),snapshot as MapPlace]);
      }
      setNotice(removing?"مکان از ذخیره‌های همگام‌شده حذف شد.":"مکان در حساب کاربری ذخیره و بین دستگاه‌ها همگام شد.");
    }catch{
      setNotice("ذخیره محلی انجام شد، اما همگام‌سازی ابری ناموفق بود. اتصال حساب را بررسی کن.");
    }
  };
  const sharePlace=async(place:MapPlace)=>{
    const text=[place.name,place.address,place.city,place.province,"مختصات: "+place.latitude+", "+place.longitude].filter(Boolean).join(" · ");
    const url=window.location.origin+window.location.pathname+"#map="+place.latitude+","+place.longitude;
    try{if(navigator.share){await navigator.share({title:place.name,text,url});}else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text+" · "+url);setNotice("نشانی و مختصات مکان کپی شد.");}else setNotice(text+" · "+url);}
    catch(error:any){if(error?.name!=="AbortError")setNotice("اشتراک‌گذاری از این دستگاه ممکن نشد.");}
  };
  const loadAirQuality=async()=>{
    const mapCenter=mapRef.current?.getCenter();
    const center=gpsPoint?{lat:gpsPoint.lat,lon:gpsPoint.lon}:mapCenter?{lat:mapCenter.lat,lon:mapCenter.lng}:null;
    if(!center){setNotice("ابتدا نقشه را در محدوده موردنظر قرار بده یا موقعیت خودت را پیدا کن.");return;}
    setAirQualityLoading(true);setAirQualityOpen(true);
    try{
      const params=new URLSearchParams({latitude:String(center.lat),longitude:String(center.lon),current:"us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide",timezone:"auto"});
      const response=await withTimeout(fetch("https://air-quality-api.open-meteo.com/v1/air-quality?"+params.toString(),{headers:{Accept:"application/json"}}),8000,"دریافت کیفیت هوا بیش از ۸ ثانیه طول کشید.");
      if(!response.ok)throw new Error(response.status===429?"سرویس کیفیت هوا موقتاً محدود شده است.":"داده کیفیت هوا در دسترس نیست.");
      const result=await response.json();const current=result.current||{};
      setAirQuality({aqi:Number.isFinite(Number(current.us_aqi))?Number(current.us_aqi):null,pm25:Number.isFinite(Number(current.pm2_5))?Number(current.pm2_5):null,pm10:Number.isFinite(Number(current.pm10))?Number(current.pm10):null,ozone:Number.isFinite(Number(current.ozone))?Number(current.ozone):null,no2:Number.isFinite(Number(current.nitrogen_dioxide))?Number(current.nitrogen_dioxide):null,time:String(current.time||new Date().toISOString())});
    }catch(error){setAirQuality(null);setNotice(error instanceof Error?error.message:"دریافت کیفیت هوا ناموفق بود.");}
    finally{setAirQualityLoading(false);}
  };
  const startVoiceNavigation=()=>{
    if(!routeInfo){setNotice("ابتدا مبدأ و مقصد را تعیین و مسیر را محاسبه کن.");return;}
    if(!gpsPoint){setNotice("برای شروع راهنمای زنده، ابتدا موقعیت من را فعال کن و پس از دریافت GPS دوباره شروع را بزن.");void locateMe();return;}
    if(routeInfo.maneuvers.length===0){setNotice("این مسیر راهنمای مرحله‌ای ندارد؛ نقشه و خط مسیر در دسترس‌اند.");return;}
    navigationManeuversRef.current=routeInfo.maneuvers;navigationIndexRef.current=0;navigationAnnouncedRef.current=0;
    routeDeviationCountRef.current=0;lastRouteDeviationAlertRef.current=0;setOffRoutePoint(null);
    alertedMapReportIdsRef.current.clear();
    navigationDestinationRef.current=routeEnd;navigationActiveRef.current=true;setNavigationActive(true);
    followLocationRef.current=true;setFollowLocation(true);setMapPanelOpen(false);
    const first=routeInfo.maneuvers[0].instruction;setNavigationCurrent(first);speakPersian(first);
    setNotice("راهنمای زنده مسیر فعال شد؛ موقعیت GPS برای دنبال‌کردن مسیر استفاده می‌شود.");
  };
  const stopVoiceNavigation=()=>{
    navigationActiveRef.current=false;setNavigationActive(false);followLocationRef.current=false;setFollowLocation(false);
    navigationManeuversRef.current=[];navigationDestinationRef.current=null;routeDeviationCountRef.current=0;setOffRoutePoint(null);
    if("speechSynthesis" in window)window.speechSynthesis.cancel();setNotice("راهنمای مسیر متوقف شد.");
  };
  const enrichMapPoint=async(point:Coordinate)=>{
    if(!world&&supabase){
      try{
        const sessionResult=await supabase.auth.getSession();
        if(sessionResult.data.session){
          const reverse=await invokeNeshanService(supabase,{body:{action:"reverse",point}});
          const data=reverse.data?.ok?reverse.data?.data:null;
          const address=String(data?.formatted_address||data?.route_name||data?.place||"").trim();
          if(address)return {...point,label:address};
        }
      }catch{/* Open reverse geocoder fallback. */}
    }
    try{
      const response=await withTimeout(fetch("https://photon.komoot.io/reverse?"+new URLSearchParams({lat:String(point.lat),lon:String(point.lon),lang:"fa"}).toString(),{headers:{Accept:"application/json"}}),6000,"دریافت نشانی مکان بیش از ۶ ثانیه طول کشید.");
      if(response.ok){const item=(await response.json()).features?.[0];const p=item?.properties||{};const label=[p.name,p.street,p.city||p.locality,p.state].filter(Boolean).join("، ");if(label)return {...point,label};}
    }catch{/* Keep the coordinate label. */}
    return point;
  };

  const loadPlaces=useCallback(async()=>{
    if(!supabase){setLoadingPlaces(false);setNotice("اتصال پایگاه داده نقشه پیکربندی نشده است.");return;}
    setLoadingPlaces(true);
    try{
      let query=supabase.from("map_places").select("id,name,category,province,city,address,description,latitude,longitude,phone,website,opening_hours,travel_modes,tags,access_notes,safety_notes,official_source_url,verification_status,status,created_at,image_url").eq("is_demo",false).order("name").limit(600);
      let destinationsQuery=supabase.from("destinations").select("id,name,province,region,summary,description,latitude,longitude,cover_image_url,status,is_demo,verification_status,official_source_url,access_notes,safety_notes,tags").eq("is_demo",false).order("name").limit(600);
      if(!adminMode){query=query.eq("status","published");destinationsQuery=destinationsQuery.eq("status","published");}
      const [placesResult,destinationsResult]=await withTimeout(Promise.allSettled([query,destinationsQuery]),8000,"بارگذاری مکان‌های نقشه بیش از ۸ ثانیه طول کشید.");
      const data=placesResult.status==="fulfilled"&&!placesResult.value.error?placesResult.value.data:null;
      const error=placesResult.status==="rejected"?placesResult.reason:placesResult.value.error;
      const destinationRows=destinationsResult.status==="fulfilled"&&!destinationsResult.value.error?destinationsResult.value.data:null;
      const destinationError=destinationsResult.status==="rejected"?destinationsResult.reason:destinationsResult.value.error;
      const saved=(data||[]).map((item:any)=>({...item,source_kind:"saved"})) as MapPlace[];
      const mapped=(destinationRows||[]).filter((item:any)=>item.latitude!==null&&item.longitude!==null).map((item:any)=>({
        id:"destination:"+item.id,name:item.name,category:"tourism",province:item.province,city:item.region,
        address:null,description:item.description||item.summary,latitude:Number(item.latitude),longitude:Number(item.longitude),
        phone:null,website:null,opening_hours:null,travel_modes:["auto","pedestrian"],tags:item.tags||[],
        access_notes:item.access_notes,safety_notes:item.safety_notes,official_source_url:item.official_source_url,
        verification_status:item.verification_status||"unverified",status:item.status,created_at:"",image_url:item.cover_image_url,source_kind:"destination"
      })) as MapPlace[];
      const combined=[...saved,...mapped];
      setPlaces(combined);
      void persistOfflineMapPlaces(combined).catch(()=>setNotice("ذخیره خودکار مکان‌ها برای استفاده آفلاین انجام نشد؛ فضای ذخیره‌سازی مرورگر را بررسی کن."));
      setMapDataUpdatedAt(new Date().toISOString());
      const problems=[error,destinationError].filter(Boolean).map(item=>item instanceof Error?item.message:String((item as any)?.message||item));
      setNotice(problems.length?"بخشی از اطلاعات نقشه بارگذاری نشد؛ داده‌های در دسترس نمایش داده می‌شوند. "+problems.join(" · "):"");
    }catch(error){
      setNotice("دریافت اطلاعات نقشه با اختلال روبه‌رو شد؛ داده‌های ذخیره‌شده آفلاین همچنان در دسترس‌اند. "+(error instanceof Error?error.message:""));
    }finally{setLoadingPlaces(false);}
  },[adminMode]);

  useEffect(()=>{void loadPlaces();},[loadPlaces]);

  const fetchMapReports=useCallback(async()=>{
    if(!supabase)return;
    try{
      let query=supabase.from("map_reports").select("id,report_type,title,description,latitude,longitude,status,expires_at,place_name,created_at,created_by,reviewed_by,reviewed_at,updated_at,source").order("created_at",{ascending:false}).limit(100);
      if(!adminMode)query=query.eq("status","verified").gt("expires_at",new Date().toISOString());
      const {data,error}=await withTimeout(query,8000,"بارگذاری گزارش‌های نقشه بیش از ۸ ثانیه طول کشید.");
      if(error)throw error;
      setMapReports(data||[]);
    }catch(error){setNotice("گزارش‌های نقشه موقتاً بارگذاری نشدند. "+(error instanceof Error?error.message:""));}
  },[adminMode]);
  useEffect(()=>{void fetchMapReports();const timer=window.setInterval(()=>{if(document.visibilityState==="visible"){void loadPlaces();void fetchMapReports();}},300000);return()=>window.clearInterval(timer);},[fetchMapReports,loadPlaces]);

  useEffect(()=>{let alive=true;(async()=>{
    if(!supabase)return;
    try{
      const {data,error}=await withTimeout(supabase.from("map_settings").select("config").eq("id",1).maybeSingle(),8000,"بارگذاری تنظیمات نقشه بیش از ۸ ثانیه طول کشید.");
      if(error)throw error;
      if(!alive||!data?.config)return;
      setMapSettings((current:any)=>({...current,...data.config,categories:categories.map(([id,label,icon])=>({...({id,label,icon,enabled:true}),...(data.config.categories||[]).find((item:any)=>item.id===id)}))}));
      setAppliedNeshanWebKey(String(data.config.neshanWebKey||"").trim());
      if(data.config.defaultStyle)setBaseStyle(data.config.defaultStyle);
    }catch(error){if(alive)setNotice("تنظیمات نقشه با موفقیت دریافت نشد؛ تنظیمات پیش‌فرض فعال‌اند. "+(error instanceof Error?error.message:""));}
  })();return()=>{alive=false;};},[]);

  const testNeshanServiceConnection=async()=>{
    if(!supabase){setNeshanServiceStatus("اتصال Supabase در دسترس نیست.");return;}
    setNeshanServiceTesting(true);setNeshanServiceStatus("در حال بررسی اتصال امن سرویس نشان…");
    try{
      const session=await supabase.auth.getSession();
      if(!session.data.session)throw new Error("برای آزمایش سرویس نشان باید با حساب کاربری وارد شده باشی.");
      const result=await supabase.functions.invoke("kojachee-neshan-services",{body:{action:"reverse",point:{lat:35.6892,lon:51.3890}}});
      if(result.error)throw result.error;
      if(result.data?.ok&&result.data?.data){resetNeshanServiceCooldown();setNeshanServiceStatus("اتصال سرویس نشان فعال است؛ Reverse Geocoding پاسخ معتبر داد.");}
      else if(result.data?.code==="NESHAN_SERVICE_KEY_MISSING")setNeshanServiceStatus("کلید سرویس نشان هنوز روی سرور ثبت نشده است. در Supabase → Edge Functions → Secrets متغیر NESHAN_SERVICE_KEY را اضافه کن.");
      else setNeshanServiceStatus("سرویس نشان پاسخ موفق نداد: "+String(result.data?.error||result.data?.data?.message||"خطای نامشخص"));
    }catch(error){setNeshanServiceStatus(error instanceof Error?error.message:"آزمایش اتصال سرویس نشان ناموفق بود.");}
    finally{setNeshanServiceTesting(false);}
  };

  const saveMapSettings=async()=>{if(!supabase||mapSettingsSaving)return;setMapSettingsSaving(true);try{const user=(await supabase.auth.getUser()).data.user;if(!user)throw new Error("نشست مدیر معتبر نیست.");const config={...mapSettings,defaultStyle:baseStyle};const {error}=await supabase.from("map_settings").upsert({id:1,config,updated_by:user.id,updated_at:new Date().toISOString()},{onConflict:"id"});if(error)throw error;setMapSettings(config);setAppliedNeshanWebKey(String(config.neshanWebKey||"").trim());setNotice("تنظیمات نقشه برای همه کاربران ذخیره شد.");}catch(error){setNotice(error instanceof Error?error.message:"ذخیره تنظیمات نقشه ناموفق بود.");}finally{setMapSettingsSaving(false);}};

  useEffect(()=>{
    let cancelled=false;let resizeObserver:ResizeObserver|null=null;let resizeScheduler:ReturnType<typeof createMapResizeScheduler>|null=null;let scheduleMapResize=()=>{};let handleVisibilityChange=()=>{};
    let mapLoaded=false;let mapLoadTimeout:number|undefined;
    setMapReady(false);setMapError("");
    const init=async()=>{
      try{
        await ensureMapLibreCss();
        let lib:any;
        if(useNeshanMap){
          try{lib=await loadNeshanMapSdk();}
          catch{
            if(!cancelled){
              setMapSettings((current:any)=>current.mapProvider==="openfreemap"?current:{...current,mapProvider:"openfreemap"});
              setNotice("نقشه نشان در دسترس نبود؛ نقشه پایه کجاچی جایگزین شد.");
            }
            return;
          }
        }else lib=await loadOpenMapLibreSdk();
        if(cancelled||!mapElement.current)return;
        mapLibrary.current=lib;
        const map=new lib.Map({
          container:mapElement.current,
          style:mapStyleUrl,
          ...(useNeshanMap?{apiKey:appliedNeshanWebKey,traffic:true,poi:true}:{}),
          center:iranCenter,zoom:4.4,minZoom:2,maxZoom:18,renderWorldCopies:false,
          attributionControl:{compact:true}
        });
        mapRef.current=map;
        mapLoadTimeout=window.setTimeout(()=>{
          if(cancelled||mapLoaded)return;
          if(useNeshanMap){
            setMapSettings((current:any)=>current.mapProvider==="openfreemap"?current:{...current,mapProvider:"openfreemap"});
            setNotice("بارگذاری نقشه نشان طول کشید؛ نقشه پایه کجاچی جایگزین شد.");
          }else setMapError("بارگذاری نقشه بیش از حد طول کشید. اتصال اینترنت یا دسترسی به سرویس نقشه را بررسی کن و دوباره تلاش کن.");
        },18000);
        resizeScheduler=createMapResizeScheduler(()=>{if(!cancelled&&mapRef.current===map)map.resize();},callback=>window.requestAnimationFrame(callback),handle=>window.cancelAnimationFrame(handle));
        scheduleMapResize=()=>resizeScheduler?.schedule();
        handleVisibilityChange=()=>{if(document.visibilityState==="visible")scheduleMapResize();};
        window.addEventListener("resize",scheduleMapResize,{passive:true});
        window.addEventListener("orientationchange",scheduleMapResize,{passive:true});
        window.visualViewport?.addEventListener("resize",scheduleMapResize,{passive:true});
        document.addEventListener("visibilitychange",handleVisibilityChange);
        if(typeof ResizeObserver!=="undefined"&&mapElement.current){resizeObserver=new ResizeObserver(scheduleMapResize);resizeObserver.observe(mapElement.current);}
        map.addControl(new lib.NavigationControl({showCompass:true,showZoom:false}),"top-left");
        map.addControl(new lib.ScaleControl({maxWidth:120,unit:"metric"}),"bottom-left");
        map.on("load",()=>{
          if(cancelled)return;
          mapLoaded=true;if(mapLoadTimeout!==undefined)window.clearTimeout(mapLoadTimeout);setMapError("");
          map.addSource("kojachee-route",{type:"geojson",data:{type:"FeatureCollection",features:[]}});
          map.addLayer({id:"kojachee-route-line",type:"line",source:"kojachee-route",layout:{"line-join":"round","line-cap":"round"},paint:{"line-color":mapSettings.routeColor,"line-width":5,"line-opacity":0.92}});
          map.dragPan?.enable?.();map.scrollZoom?.enable?.();map.doubleClickZoom?.enable?.();map.touchZoomRotate?.enable?.();map.keyboard?.enable?.();
          scheduleMapResize();
          lastAppliedStyle.current=activeMapStyle;
          applyKojacheeCartography(map,mapPalette);
          setMapReady(true);
        });
        map.on("click",(event:any)=>{
          if(suppressNextMapClick){suppressNextMapClick=false;return;}
          const point={lat:event.lngLat.lat,lon:event.lngLat.lng,label:"نقطه انتخاب‌شده روی نقشه"};
          setMapPointMenu(null);
          if(reportModeRef.current){setReportPoint(point);setReportMode(false);setReportOpen(true);setNotice("نقطه گزارش روی نقشه انتخاب شد.");return;}
          if(adminMode&&editModeRef.current){
            setDraft(current=>({...current,latitude:point.lat.toFixed(6),longitude:point.lon.toFixed(6)}));
            setFormOpen(true);setSelected(null);return;
          }
          if(routePickRef.current==="start"){invalidateCalculatedRoute("مبدأ تغییر کرد؛ مقصد را بررسی و دوباره مسیریابی کن.");setRouteStart(point);setRoutePick(null);void enrichMapPoint(point).then(enriched=>setRouteStart(current=>current&&current.lat===point.lat&&current.lon===point.lon?enriched:current));}
          else if(routePickRef.current==="end"){invalidateCalculatedRoute("مقصد تغییر کرد؛ مسیر قبلی پاک شد.");setRouteEnd(point);setRoutePick(null);void enrichMapPoint(point).then(enriched=>setRouteEnd(current=>current&&current.lat===point.lat&&current.lon===point.lon?enriched:current));}
          else if(routePickRef.current==="stop"){addRouteStop(point);setRoutePick(null);setMapPanelOpen(true);setNotice("توقفگاه روی نقشه انتخاب شد.");void enrichMapPoint(point).then(enriched=>setRouteStops(current=>current.map(stop=>stop.lat===point.lat&&stop.lon===point.lon?enriched:stop)));}
          else {setMapPointMenu(point);setNotice("نقطه روی نقشه انتخاب شد؛ می‌توانی آن را مبدأ یا مقصد قرار بدهی.");void enrichMapPoint(point).then(enriched=>setMapPointMenu(current=>current&&current.lat===point.lat&&current.lon===point.lon?enriched:current));}
        });
        let suppressNextMapClick=false;
        const handleLongPress=(point:Coordinate)=>{
          if(reportModeRef.current){setReportPoint(point);setReportMode(false);setReportOpen(true);setNotice("نقطه گزارش روی نقشه انتخاب شد.");return;}
          if(adminMode&&editModeRef.current){setDraft(current=>({...current,latitude:point.lat.toFixed(6),longitude:point.lon.toFixed(6)}));setFormOpen(true);setSelected(null);return;}
          if(routePickRef.current==="start"){invalidateCalculatedRoute("مبدأ تغییر کرد؛ مقصد را بررسی و دوباره مسیریابی کن.");setRouteStart(point);setRoutePick(null);setMapPanelOpen(true);void enrichMapPoint(point).then(enriched=>setRouteStart(current=>current&&current.lat===point.lat&&current.lon===point.lon?enriched:current));setNotice("مبدأ با لمس طولانی انتخاب شد.");}
          else if(routePickRef.current==="end"){invalidateCalculatedRoute("مقصد تغییر کرد؛ مسیر قبلی پاک شد.");setRouteEnd(point);setRoutePick(null);setMapPanelOpen(true);void enrichMapPoint(point).then(enriched=>setRouteEnd(current=>current&&current.lat===point.lat&&current.lon===point.lon?enriched:current));setNotice("مقصد با لمس طولانی انتخاب شد.");}
          else if(routePickRef.current==="stop"){invalidateCalculatedRoute("توقفگاه جدید اضافه شد؛ مسیر قبلی پاک شد.");setRouteStops(current=>[...current,point]);setRoutePick(null);setMapPanelOpen(true);void enrichMapPoint(point).then(enriched=>setRouteStops(current=>current.map(stop=>stop.lat===point.lat&&stop.lon===point.lon?enriched:stop)));setNotice("توقفگاه با لمس طولانی افزوده شد.");}
          else {setMapPointMenu(point);void enrichMapPoint(point).then(setMapPointMenu);}
        };
        const canvasContainer=map.getCanvasContainer();
        let pressTimer:number|undefined;
        let pressOrigin:{x:number;y:number;pointerId:number}|null=null;
        const clearPress=()=>{if(pressTimer!==undefined){window.clearTimeout(pressTimer);pressTimer=undefined;}pressOrigin=null;};
        const onPointerDown=(event:PointerEvent)=>{
          if(event.pointerType!=="touch"||event.button!==0)return;
          clearPress();pressOrigin={x:event.clientX,y:event.clientY,pointerId:event.pointerId};
          const origin=pressOrigin;
          pressTimer=window.setTimeout(()=>{
            if(!pressOrigin||pressOrigin.pointerId!==origin.pointerId)return;
            const rect=map.getCanvas().getBoundingClientRect();
            const lngLat=map.unproject([origin.x-rect.left,origin.y-rect.top]);
            suppressNextMapClick=true;
            handleLongPress({lat:lngLat.lat,lon:lngLat.lng,label:"نقطه انتخاب‌شده با لمس طولانی"});
            window.setTimeout(()=>{suppressNextMapClick=false;},1200);
            pressTimer=undefined;
          },560);
        };
        const onPointerMove=(event:PointerEvent)=>{
          if(!pressOrigin||pressOrigin.pointerId!==event.pointerId)return;
          if(Math.hypot(event.clientX-pressOrigin.x,event.clientY-pressOrigin.y)>12)clearPress();
        };
        const onPointerEnd=(event:PointerEvent)=>{if(pressOrigin?.pointerId===event.pointerId)clearPress();};
        canvasContainer.addEventListener("pointerdown",onPointerDown,{passive:true});
        canvasContainer.addEventListener("pointermove",onPointerMove,{passive:true});
        canvasContainer.addEventListener("pointerup",onPointerEnd,{passive:true});
        canvasContainer.addEventListener("pointercancel",onPointerEnd,{passive:true});
        map.on("contextmenu",(event:any)=>{
          event.preventDefault?.();
          if(suppressNextMapClick)return;
          handleLongPress({lat:event.lngLat.lat,lon:event.lngLat.lng,label:"نقطه انتخاب‌شده با نگه‌داشتن انگشت"});
        });
        map.once("remove",()=>{clearPress();canvasContainer.removeEventListener("pointerdown",onPointerDown);canvasContainer.removeEventListener("pointermove",onPointerMove);canvasContainer.removeEventListener("pointerup",onPointerEnd);canvasContainer.removeEventListener("pointercancel",onPointerEnd);});
        map.on("error",(event:any)=>{
          if(!event?.error||map.isStyleLoaded())return;
          if(useNeshanMap){
            setMapSettings((current:any)=>current.mapProvider==="openfreemap"?current:{...current,mapProvider:"openfreemap"});
            setNotice("سبک نقشه نشان بارگذاری نشد؛ نقشه پایه کجاچی جایگزین شد.");
          }else setMapError("بارگذاری نقشه پایه با مشکل روبه‌رو شد؛ اتصال اینترنت را بررسی کن.");
        });
      }catch(error){if(!cancelled)setMapError("بارگذاری موتور نقشه از منابع اصلی و جایگزین انجام نشد. اتصال اینترنت یا دسترسی به CDN را بررسی کن. "+(error instanceof Error?error.message:""));}
    };
    void init();
    return()=>{cancelled=true;if(mapLoadTimeout!==undefined)window.clearTimeout(mapLoadTimeout);resizeObserver?.disconnect();resizeScheduler?.dispose();window.removeEventListener("resize",scheduleMapResize);window.removeEventListener("orientationchange",scheduleMapResize);window.visualViewport?.removeEventListener("resize",scheduleMapResize);document.removeEventListener("visibilitychange",handleVisibilityChange);if(gpsWatchId.current!==null){navigator.geolocation?.clearWatch(gpsWatchId.current);gpsWatchId.current=null;}liveGpsMarker.current?.remove();liveGpsMarker.current=null;markers.current.forEach(marker=>marker.remove());markers.current=[];transitStopMarkers.current.forEach(marker=>marker.remove());transitStopMarkers.current=[];mapRef.current?.remove();mapRef.current=null;};
  },[adminMode,useNeshanMap,appliedNeshanWebKey,mapRetryCount]);

  useEffect(()=>{
    const map=mapRef.current;if(!map||!mapReady||lastAppliedStyle.current===activeMapStyle)return;
    lastAppliedStyle.current=activeMapStyle;
    map.setStyle(mapStyleUrl);
    map.once("style.load",()=>{
      applyKojacheeCartography(map,mapPalette);
      applyMapVisualLayer(map,mapVisualLayer);
      if(mapVisualLayer==="terrain"){if(!ensureTerrainRelief(map))setVisualLayerNotice("منبع ارتفاعی در دسترس نیست؛ نمای پایه توپوگرافیک نمایش داده می‌شود.");void loadTerrainElevationPoints(map);}
      if(mapVisualLayer==="vegetation")void loadVegetationPolygons(map);
      if(mapVisualLayer==="metro")void loadMetroLineGeometry(map);
      if(mapVisualLayer==="protected")void loadProtectedAreas(map);
      if(mapVisualLayer==="trails")void loadHikingTrails(map);
      if(mapVisualLayer==="transit")void loadTransitRoutes(map);
      if(!map.getSource("kojachee-route")){
        map.addSource("kojachee-route",{type:"geojson",data:{type:"FeatureCollection",features:[]}});
        map.addLayer({id:"kojachee-route-line",type:"line",source:"kojachee-route",layout:{"line-join":"round","line-cap":"round"},paint:{"line-color":mapSettings.routeColor,"line-width":5,"line-opacity":0.92}});
      }
    });
  },[activeMapStyle,mapStyleUrl,mapReady,routeCoordinates,mapSettings.routeColor,mapPalette]);

  // Reveal the calculated route progressively on the map canvas. The map root
  // itself is never transformed, so pan/zoom and fixed controls remain native.
  useEffect(()=>{
    const map=mapRef.current;if(!map||!mapReady)return;
    let cancelled=false;let frame:number|undefined;
    const applyRoute=()=>{
      if(cancelled)return;
      const source=map.getSource("kojachee-route");
      if(!source)return;
      const coordinates=routeCoordinates;
      const empty={type:"FeatureCollection",features:[]};
      if(coordinates.length<2){source.setData(empty);return;}
      const full={type:"FeatureCollection",features:[{type:"Feature",properties:{},geometry:{type:"LineString",coordinates}}]};
      const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches||document.documentElement.dataset.motion==="off";
      if(reduced){source.setData(full);return;}
      const started=performance.now();
      const speedValue=Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--kojachee-motion-speed"))||1;
      const duration=Math.min(1450,Math.max(620,coordinates.length*12))/Math.min(1.6,Math.max(.5,speedValue));
      const draw=(now:number)=>{
        if(cancelled)return;
        const progress=Math.min(1,Math.max(0,(now-started)/duration));
        const segment=progress*(coordinates.length-1);
        const completed=Math.floor(segment);
        const visible=coordinates.slice(0,completed+1);
        if(progress<1&&completed<coordinates.length-1){
          const fraction=segment-completed;
          const from=coordinates[completed],to=coordinates[completed+1];
          visible.push([
            from[0]+(to[0]-from[0])*fraction,
            from[1]+(to[1]-from[1])*fraction
          ]);
        }
        if(visible.length<2)visible.push(coordinates[1]);
        source.setData({type:"FeatureCollection",features:[{type:"Feature",properties:{},geometry:{type:"LineString",coordinates:visible}}]});
        if(progress<1)frame=window.requestAnimationFrame(draw);
      };
      frame=window.requestAnimationFrame(draw);
    };
    if(map.isStyleLoaded?.())applyRoute();else map.once("style.load",applyRoute);
    return()=>{cancelled=true;if(frame!==undefined)window.cancelAnimationFrame(frame);map.off("style.load",applyRoute);};
  },[routeCoordinates,mapReady,activeMapStyle]);

  useEffect(()=>{
    const map=mapRef.current;if(!map||!mapReady)return;
    map.flyTo({center:world?[0,18]:iranCenter,zoom:world?1.6:4.4,duration:650});
    setSelected(null);
  },[world,mapReady]);

  useEffect(()=>{
    const map=mapRef.current;if(!map||!mapReady)return;
    const apply=()=>{
      applyKojacheeCartography(map,mapPalette);applyMapVisualLayer(map,mapVisualLayer);
      if(mapVisualLayer==="terrain"){
        const ok=ensureTerrainRelief(map);
        setVisualLayerNotice(ok?"مدل ارتفاعی و سایه‌روشن عوارض زمین فعال است.":"منبع ارتفاعی در دسترس نیست؛ نمای توپوگرافیک پایه نمایش داده می‌شود.");
      }else{
        try{map.setTerrain(null);}catch{}
        if(map.getLayer("kojachee-hillshade"))map.setLayoutProperty("kojachee-hillshade","visibility","none");
        setVisualLayerNotice("");
      }
      if(mapVisualLayer==="vegetation")void loadVegetationPolygons(map);
      if(mapVisualLayer==="metro")void loadMetroLineGeometry(map);
      if(mapVisualLayer==="protected")void loadProtectedAreas(map);
      if(mapVisualLayer==="trails")void loadHikingTrails(map);
    };
    if(map.isStyleLoaded?.())apply();else map.once("style.load",apply);
    const refresh=()=>{
      if(mapVisualLayer==="vegetation"&&map.getZoom()>=9)void loadVegetationPolygons(map);
      if(mapVisualLayer==="terrain"&&map.getZoom()>=8)void loadTerrainElevationPoints(map);
      if(mapVisualLayer==="metro"&&map.getZoom()>=10){void loadMetroLineGeometry(map);void findNearbyOSM(["metro_entrance"]);}
      if(mapVisualLayer==="protected"&&map.getZoom()>=8)void loadProtectedAreas(map);
      if(mapVisualLayer==="trails"&&map.getZoom()>=12)void loadHikingTrails(map);
      if(mapVisualLayer==="transit"&&map.getZoom()>=11)void loadTransitRoutes(map);
      if((mapVisualLayer==="kojachee"||mapVisualLayer==="transit")&&map.getZoom()>=7)void findNearbyOSM(categoryFilter);
    };
    let refreshTimer:number|undefined;const scheduleRefresh=()=>{if(refreshTimer!==undefined)window.clearTimeout(refreshTimer);refreshTimer=window.setTimeout(refresh,700);};
    map.on("moveend",scheduleRefresh);return()=>{map.off("moveend",scheduleRefresh);if(refreshTimer!==undefined)window.clearTimeout(refreshTimer);};
  },[mapReady,mapPalette,mapVisualLayer,activeMapStyle,categoryFilter]);
  useEffect(()=>{
    const map=mapRef.current;if(!map||!mapReady)return;
    const apply=()=>{ensureIsochroneLayers(map);if(isochroneData)map.getSource("kojachee-isochrone")?.setData(isochroneData);};
    if(map.isStyleLoaded?.())apply();else map.once("style.load",apply);
  },[mapReady,activeMapStyle,isochroneData]);
  useEffect(()=>{
    const map=mapRef.current;if(!map||!mapReady||!useNeshanMap)return;
    const apply=()=>applyNeshanLiveLayers(map,neshanTrafficEnabled,neshanPoiEnabled);
    if(map.isStyleLoaded?.())apply();else map.once("style.load",apply);
  },[mapReady,useNeshanMap,neshanTrafficEnabled,neshanPoiEnabled,activeMapStyle]);

  useEffect(()=>{
    const map=mapRef.current;if(!map||!mapReady||world)return;
    if(mapVisualLayer==="kojachee"&&map.getZoom()>=7)void findNearbyOSM(categoryFilter);
    if(mapVisualLayer==="metro"&&map.getZoom()>=10){void findNearbyOSM(["metro_entrance"]);void loadMetroLineGeometry(map);}
    if(mapVisualLayer==="transit"&&map.getZoom()>=7)void findNearbyOSM(categoryFilter);
  },[mapReady]);
  const visiblePlaces=useMemo(()=>Array.from(new Map([...places,...externalPlaces,...offlinePlaces,...cloudFavoritePlaces].map(place=>[place.id,place])).values()).filter(place=>(mapVisualLayer==="kojachee"||mapVisualLayer==="metro"||mapVisualLayer==="transit")&&customCategories.some(category=>category.id===place.category)&&(categoryFilter.length===0||categoryFilter.includes(place.category))&&(!favoritesOnly||favoriteIds.includes(place.id))),[places,externalPlaces,offlinePlaces,cloudFavoritePlaces,categoryFilter,customCategories,favoritesOnly,favoriteIds,mapVisualLayer]);

  const visiblePlacesRef=useRef<MapPlace[]>([]);
  visiblePlacesRef.current=visiblePlaces;
  useEffect(()=>{
    const map=mapRef.current;if(!map||!mapReady)return;
    const sourceId="kojachee-place-points",clusterLayer="kojachee-place-clusters",countLayer="kojachee-place-cluster-count",pointLayer="kojachee-place-points-circle",iconLayer="kojachee-place-points-icon",nameLayer="kojachee-place-points-label";
    const onCluster=(event:any)=>{const feature=event.features?.[0],clusterId=feature?.properties?.cluster_id,coordinates=feature?.geometry?.coordinates;if(clusterId===undefined||!Array.isArray(coordinates))return;map.getSource(sourceId)?.getClusterExpansionZoom(clusterId,(error:any,zoom:number)=>{if(!error)map.easeTo({center:coordinates,zoom:Math.min(zoom,18),duration:450});});event.originalEvent?.stopPropagation?.();};
    const onPlace=(event:any)=>{const id=String(event.features?.[0]?.properties?.placeId||"");const place=visiblePlacesRef.current.find(item=>item.id===id);if(!place)return;event.originalEvent?.stopPropagation?.();setSelected(place);setMapPanelOpen(true);setShowLayers(false);setCategoryPanelOpen(false);setMapSearchOpen(false);map.flyTo({center:[Number(place.longitude),Number(place.latitude)],zoom:Math.max(map.getZoom(),13),duration:450});};
    const setPointer=()=>{map.getCanvas().style.cursor="pointer";},clearPointer=()=>{map.getCanvas().style.cursor="";};
    const applyPlaceLayers=()=>{
      if(!map.isStyleLoaded?.())return;
      const features=world?[]:visiblePlaces.map(place=>({type:"Feature",id:place.id,properties:{placeId:place.id,name:place.name,category:place.category,color:place.category==="metro_entrance"?(place.tags.find(tag=>tag.startsWith("line_colour="))?.split("=").slice(1).join("=")||mapCategoryColors.metro):mapCategoryColors[place.category]||mapSettings.markerColor,icon:place.category==="metro_entrance"?(place.tags.find(tag=>tag.startsWith("line_ref="))?.split("=").slice(1).join("=")||"M"):String(getCategoryMeta(place.category)[2]||"📍")},geometry:{type:"Point",coordinates:[Number(place.longitude),Number(place.latitude)]}})).filter((feature:any)=>Number.isFinite(feature.geometry.coordinates[0])&&Number.isFinite(feature.geometry.coordinates[1]));
      const data={type:"FeatureCollection",features};
      if(!map.getSource(sourceId))map.addSource(sourceId,{type:"geojson",data,cluster:true,clusterMaxZoom:13,clusterRadius:48});else map.getSource(sourceId).setData(data);
      if(!map.getLayer(clusterLayer))map.addLayer({id:clusterLayer,type:"circle",source:sourceId,filter:["has","point_count"],paint:{"circle-color":["step",["get","point_count"],"#5b8b68",20,"#3d7655",75,"#24543d"],"circle-radius":["step",["get","point_count"],19,20,23,75,28],"circle-stroke-width":3,"circle-stroke-color":"#ffffff","circle-opacity":0.95}});
      if(!map.getLayer(countLayer))map.addLayer({id:countLayer,type:"symbol",source:sourceId,filter:["has","point_count"],layout:{"text-field":["to-string",["get","point_count"]],"text-size":12},paint:{"text-color":"#ffffff"}});
      if(!map.getLayer(pointLayer))map.addLayer({id:pointLayer,type:"circle",source:sourceId,filter:["!",["has","point_count"]],paint:{"circle-color":["get","color"],"circle-radius":["interpolate",["linear"],["zoom"],4,5,10,7,15,10],"circle-stroke-color":"#ffffff","circle-stroke-width":2,"circle-opacity":0.96}});
      if(!map.getLayer(iconLayer))map.addLayer({id:iconLayer,type:"symbol",source:sourceId,filter:["!",["has","point_count"]],layout:{"text-field":["get","icon"],"text-size":["interpolate",["linear"],["zoom"],4,10,11,13,15,16],"text-allow-overlap":false,"text-ignore-placement":false}});
      if(!map.getLayer(nameLayer))map.addLayer({id:nameLayer,type:"symbol",source:sourceId,filter:["!",["has","point_count"]],minzoom:11,layout:{"text-field":["get","name"],"text-size":11,"text-anchor":"top","text-offset":[0,1.15],"text-max-width":10,"text-optional":true},paint:{"text-color":"#33483b","text-halo-color":"#ffffff","text-halo-width":1.5}});
      map.on("click",clusterLayer,onCluster);map.on("click",pointLayer,onPlace);map.on("click",iconLayer,onPlace);map.on("click",nameLayer,onPlace);
      map.on("mouseenter",clusterLayer,setPointer);map.on("mouseleave",clusterLayer,clearPointer);map.on("mouseenter",pointLayer,setPointer);map.on("mouseleave",pointLayer,clearPointer);map.on("mouseenter",iconLayer,setPointer);map.on("mouseleave",iconLayer,clearPointer);
    };
    if(map.isStyleLoaded?.())applyPlaceLayers();else map.once("style.load",applyPlaceLayers);
    return()=>{map.off("style.load",applyPlaceLayers);map.off("click",clusterLayer,onCluster);map.off("click",pointLayer,onPlace);map.off("click",iconLayer,onPlace);map.off("click",nameLayer,onPlace);map.off("mouseenter",clusterLayer,setPointer);map.off("mouseleave",clusterLayer,clearPointer);map.off("mouseenter",pointLayer,setPointer);map.off("mouseleave",pointLayer,clearPointer);map.off("mouseenter",iconLayer,setPointer);map.off("mouseleave",iconLayer,clearPointer);if(map.getCanvas())map.getCanvas().style.cursor="";};
  },[visiblePlaces,mapReady,activeMapStyle,world,mapSettings.markerColor,customCategories]);

  useEffect(()=>{
    const map=mapRef.current,lib=mapLibrary.current;if(!map||!mapReady||!lib)return;
    if(!gpsPoint){liveGpsMarker.current?.remove();liveGpsMarker.current=null;return;}
    if(!liveGpsMarker.current){
      const element=document.createElement("div");element.className="kojachee-live-location";element.setAttribute("role","img");element.setAttribute("aria-label","موقعیت زنده شما");element.innerHTML='<span class="kojachee-live-location-pulse"></span><span class="kojachee-live-location-ring"><span class="kojachee-live-location-core"></span></span>';
      liveGpsMarker.current=new lib.Marker({element,anchor:"center"}).setLngLat([gpsPoint.lon,gpsPoint.lat]).addTo(map);
    }else liveGpsMarker.current.setLngLat([gpsPoint.lon,gpsPoint.lat]);
  },[gpsPoint,mapReady]);

  useEffect(()=>{
    const map=mapRef.current;if(!map||!mapReady)return;
    const source=map.getSource("kojachee-route");
    if(source&&routeInfo===null){source.setData({type:"FeatureCollection",features:[]});setRouteCoordinates([]);}
  },[routeInfo,mapReady]);

  const locateMe=async()=>{
    if(!window.isSecureContext){setGpsStatus("error");setNotice("برای مکان‌یابی دقیق، نقشه باید از نشانی امن HTTPS باز شود.");return;}
    if(!navigator.geolocation){setGpsStatus("error");setNotice("این مرورگر قابلیت مکان‌یابی را ارائه نمی‌کند. از مرورگر به‌روز استفاده کن.");return;}
    setGpsStatus("locating");
    try{
      const cached=(()=>{try{return JSON.parse(localStorage.getItem("kojachee-map-last-position")||"null");}catch{return null;}})();
      if(isFreshCachedGps(cached)){
        const cachedPoint={lat:Number(cached.lat),lon:Number(cached.lon),label:"آخرین موقعیت ذخیره‌شده"};
        setGpsPoint(cachedPoint);setGpsAccuracy(Number(cached.accuracy)||null);setRouteStart(cachedPoint);
        mapRef.current?.easeTo({center:[cachedPoint.lon,cachedPoint.lat],zoom:Math.max(mapRef.current.getZoom(),15),duration:250});
        setNotice("موقعیت قبلی فوراً نمایش داده شد؛ در حال به‌روزرسانی GPS…");
      }else setNotice("در حال دریافت موقعیت مکانی…");
      const requestPosition=(options:PositionOptions)=>new Promise<GeolocationPosition>((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,options));
      let position:GeolocationPosition;
      try{
        position=await requestPosition({enableHighAccuracy:false,timeout:2600,maximumAge:300000});
      }catch(firstError:any){
        if(firstError?.code===1)throw firstError;
        setNotice("در حال دریافت موقعیت دقیق‌تر از GPS…");
        position=await requestPosition({enableHighAccuracy:true,timeout:6500,maximumAge:60000});
      }
      if(!isValidGpsCoordinates(position.coords))throw new Error("دستگاه مختصات GPS معتبر ارسال نکرد.");
      const point={lat:position.coords.latitude,lon:position.coords.longitude,label:"موقعیت فعلی من"};
      try{localStorage.setItem("kojachee-map-last-position",JSON.stringify({lat:point.lat,lon:point.lon,accuracy:position.coords.accuracy,savedAt:Date.now()}));}catch{}
      setGpsPoint(point);setGpsAccuracy(position.coords.accuracy);setGpsSpeed(typeof position.coords.speed==="number"&&Number.isFinite(position.coords.speed)&&position.coords.speed>=0?position.coords.speed*3.6:null);setRouteStart(point);setGpsStatus("located");setGpsLive(true);
      if(gpsWatchId.current!==null)navigator.geolocation.clearWatch(gpsWatchId.current);
      gpsWatchId.current=navigator.geolocation.watchPosition(update=>{
        if(!isValidGpsCoordinates(update.coords))return;
        const livePoint={lat:update.coords.latitude,lon:update.coords.longitude,label:"موقعیت زنده من"};
        setGpsPoint(livePoint);setGpsAccuracy(update.coords.accuracy);setGpsSpeed(typeof update.coords.speed==="number"&&Number.isFinite(update.coords.speed)&&update.coords.speed>=0?update.coords.speed*3.6:null);setGpsStatus("located");setGpsLive(true);
        if(trackRecordingRef.current){
          setRecordedTrackPoints(previous=>{
            const last=previous[previous.length-1];
            if(last&&distanceMeters(last,livePoint)<15)return previous;
            const next=[...previous.slice(-999),livePoint];
            recordedTrackRef.current=next;
            return next;
          });
        }
         try{localStorage.setItem("kojachee-map-last-position",JSON.stringify({lat:livePoint.lat,lon:livePoint.lon,accuracy:update.coords.accuracy,savedAt:Date.now()}));}catch{}
         if(followLocationRef.current)mapRef.current?.easeTo({center:[livePoint.lon,livePoint.lat],zoom:Math.max(mapRef.current.getZoom(),15),duration:450});
         if(navigationActiveRef.current){
           const now=Date.now();
           const deviation=distanceToRouteMeters(livePoint,routeCoordinatesRef.current);
           const deviationThreshold=Math.max(100,Number.isFinite(update.coords.accuracy)?update.coords.accuracy*1.5:100);
           if(Number.isFinite(deviation)&&routeCoordinatesRef.current.length>1&&deviation>deviationThreshold){
             routeDeviationCountRef.current+=1;
             if(routeDeviationCountRef.current>=3&&now-lastRouteDeviationAlertRef.current>45000){
               lastRouteDeviationAlertRef.current=now;routeDeviationCountRef.current=0;setOffRoutePoint(livePoint);
               const message="هشدار انحراف از مسیر: حدود "+Math.round(deviation).toLocaleString("fa-IR")+" متر از مسیر برنامه‌ریزی‌شده فاصله گرفته‌ای؛ مسیر را دوباره بررسی کن.";
               setNotice(message);setNavigationCurrent(message);if(!navigationMutedRef.current)speakPersian(message);
             }
           }else routeDeviationCountRef.current=0;
           const warning=mapReportsRef.current
             .filter(report=>report.status==="verified"&&["traffic","accident","police","speed_camera","speed_bump","road_closure","hazard"].includes(report.report_type))
             .filter(report=>!report.expires_at||new Date(report.expires_at).getTime()>now)
             .map(report=>({report,distance:distanceMeters(livePoint,{lat:Number(report.latitude),lon:Number(report.longitude)})}))
             .filter(item=>Number.isFinite(item.distance)&&item.distance<(["road_closure","hazard","accident"].includes(item.report.report_type)?500:350))
             .sort((a,b)=>a.distance-b.distance)[0];
           if(warning&&!alertedMapReportIdsRef.current.has(String(warning.report.id))){
             alertedMapReportIdsRef.current.add(String(warning.report.id));
             const label=mapReportTypes.find(item=>item.id===warning.report.report_type)?.label||"گزارش مسیر";
             const message="هشدار مسیر: "+label+" در حدود "+Math.max(50,Math.round(warning.distance/50)*50)+" متر جلوتر";
             setNotice(message);
             if(!navigationMutedRef.current)speakPersian(message);
           }
           const destination=navigationDestinationRef.current;
           if(destination&&distanceMeters(livePoint,destination)<35){navigationActiveRef.current=false;setNavigationActive(false);followLocationRef.current=false;setFollowLocation(false);setNavigationCurrent("به مقصد رسیدی.");if("speechSynthesis" in window&&!navigationMutedRef.current){window.speechSynthesis.cancel();const done=new SpeechSynthesisUtterance("به مقصد رسیدید.");done.lang="fa-IR";window.speechSynthesis.speak(done);}return;}
           const maneuvers=navigationManeuversRef.current;let index=navigationIndexRef.current;const next=maneuvers[index];
           if(next){const distance=distanceMeters(livePoint,next);
             if(distance<45&&index<maneuvers.length-1){index+=1;navigationIndexRef.current=index;const step=maneuvers[index];setNavigationCurrent(step.instruction);navigationAnnouncedRef.current=index;speakPersian(step.instruction);}
             else if(distance<420&&navigationAnnouncedRef.current!==index){const step=maneuvers[index];const spoken="تا حدود "+Math.max(50,Math.round(distance/50)*50)+" متر دیگر، "+step.instruction;setNavigationCurrent(spoken);navigationAnnouncedRef.current=index;speakPersian(spoken);}
           }
         }
      },watchError=>{
        setGpsLive(false);setGpsStatus("error");
        setNotice(watchError.code===1?"دسترسی مکان‌یابی زنده لغو شد؛ برای نمایش دوباره موقعیت، مجوز Location را فعال کن.":"ارتباط زنده با GPS قطع شد؛ برای اتصال مجدد روی «موقعیت من» بزن.");
      },{enableHighAccuracy:true,maximumAge:5000,timeout:20000});
      mapRef.current?.flyTo({center:[point.lon,point.lat],zoom:16,duration:900});
      setNotice("موقعیت شما پیدا شد · دقت تقریبی "+Math.max(1,Math.round(position.coords.accuracy)).toLocaleString("fa-IR")+" متر");
    }catch(error:any){
      setGpsLive(false);setGpsStatus("error");
      setNotice(geolocationFailureMessage(error));
    }
  };

  const useMyLocationAsOrigin=async()=>{setMapPointMenu(null);setCategoryPanelOpen(false);setShowLayers(false);setMapPanelOpen(true);if(gpsPoint){setRouteStart(gpsPoint);setRoutePick("end");setNotice("موقعیت من به‌عنوان مبدأ ثبت شد؛ اکنون مقصد را انتخاب کن.");return;}await locateMe();let cached:any=null;try{cached=JSON.parse(localStorage.getItem("kojachee-map-last-position")||"null");}catch{}if(cached&&isFreshCachedGps(cached)){const point={lat:Number(cached.lat),lon:Number(cached.lon),label:"موقعیت فعلی من"};setRouteStart(point);setRoutePick("end");setNotice("موقعیت من به‌عنوان مبدأ ثبت شد؛ اکنون مقصد را انتخاب کن.");}else{setRoutePick(null);setNotice("موقعیت GPS دریافت نشد؛ مبدأ ثبت نشد. مجوز مکان‌یابی و GPS را بررسی کن.");}};
  const swapRoute=()=>{
    invalidateCalculatedRoute("مبدأ و مقصد جابه‌جا شدند؛ مسیر قبلی پاک شد.");
    const next=swapRouteEndpoints(routeStart,routeEnd);setRouteStart(next.start);setRouteEnd(next.end);setRouteInfo(null);setRouteAlternatives([]);setSelectedRouteAlternative(0);setRouteError("");setRouteStops([]);setNotice("مبدأ و مقصد جابه‌جا شدند؛ مسیر را دوباره محاسبه کن.");
  };
  const clearRoute=()=>{
    routeRequestController.current?.abort();routeRequestSequence.current+=1;setRouteStart(null);setOffRoutePoint(null);setRouteEnd(null);setRouteStops([]);setRouteInfo(null);setRouteAlternatives([]);setSelectedRouteAlternative(0);setRouteCoordinates([]);setRouteError("");setNavigationActive(false);navigationActiveRef.current=false;setFollowLocation(false);followLocationRef.current=false;setNavigationCurrent("");transitStopMarkers.current.forEach(marker=>marker.remove());transitStopMarkers.current=[];if("speechSynthesis" in window)window.speechSynthesis.cancel();setNotice("مبدأ، مقصد و مسیر پاک شدند.");
  };
  const exportRouteGpx=()=>{
    try{const xml=buildRouteGpx((routeStart?.label||"مبدأ")+" - "+(routeEnd?.label||"مقصد"),routeCoordinates);const blob=new Blob([xml],{type:"application/gpx+xml;charset=utf-8"});const url=URL.createObjectURL(blob);const anchor=document.createElement("a");anchor.href=url;anchor.download="kojachee-route-"+new Date().toISOString().slice(0,10)+".gpx";document.body.appendChild(anchor);anchor.click();anchor.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);setNotice("فایل GPX مسیر آماده شد.");}catch(error){setNotice(error instanceof Error?error.message:"خروجی GPX ساخته نشد.");}
  };
  const recalculateFromOffRoute=()=>{
    if(!offRoutePoint||!routeEnd){setNotice("موقعیت فعلی یا مقصد برای محاسبه مجدد در دسترس نیست.");return;}
    const currentPoint=offRoutePoint;
    stopVoiceNavigation();setRouteStart(currentPoint);setOffRoutePoint(null);setRouteInfo(null);setRouteAlternatives([]);setRouteCoordinates([]);setNotice("در حال محاسبه مسیر تازه از موقعیت فعلی GPS…");void calculateRoute(currentPoint);
  };
  const shareRoute=async()=>{
    if(!routeStart||!routeEnd||!routeInfo){setNotice("ابتدا مسیر را محاسبه کن.");return;}
    const summary="مسیر کجاچی: "+(routeStart.label||coordinateLabel(routeStart))+" تا "+(routeEnd.label||coordinateLabel(routeEnd))+" · "+formatDistance(routeInfo.distance)+" · "+formatDuration(routeInfo.time)+" · مختصات: "+routeStart.lat+","+routeStart.lon+" → "+routeEnd.lat+","+routeEnd.lon;
    try{if(navigator.share)await navigator.share({title:"مسیر سفر کجاچی",text:summary,url:window.location.href});else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(summary);setNotice("خلاصه مسیر کپی شد.");}else setNotice(summary);}catch(error){if(error instanceof Error&&error.name==="AbortError")return;setNotice("اشتراک‌گذاری مسیر در این دستگاه در دسترس نیست.");}
  };

  const searchMap=async(event:FormEvent)=>{
    event.preventDefault();const queryText=searchText.trim();if(!queryText)return;
    setRecentSearches(current=>addRecentSearch(queryText,current,6));
    const requestId=++mapSearchSequence.current;
    const controller=new AbortController();
    const timeout=window.setTimeout(()=>controller.abort(),12000);
    setSearching(true);setSearchResults([]);setNotice("در حال جست‌وجوی نام مکان و تطبیق نتایج…");
    try{
      const center=mapRef.current?.getCenter();
      const localMatches=[...places,...externalPlaces]
        .map(place=>({place,score:world?0:scoreMapSearchMatch(queryText,[place.name,place.city,place.province,place.address,...(place.tags||[])])}))
        .filter(item=>item.score>0&&Number.isFinite(Number(item.place.latitude))&&Number.isFinite(Number(item.place.longitude)))
        .sort((a,b)=>b.score-a.score)
        .slice(0,8)
        .map(({place})=>({lat:Number(place.latitude),lon:Number(place.longitude),label:[place.name,place.city,place.province].filter(Boolean).join("، "),type:place.category}));
      let remote:SearchResult[]=[];
      if(!world&&supabase){
        try{
          const sessionResult=await supabase.auth.getSession();
          if(requestId!==mapSearchSequence.current)return;
          if(sessionResult.data.session){
            const neshan=await invokeNeshanService(supabase,{body:{action:"search",term:queryText,center:{lat:center?.lat??iranCenter[1],lon:center?.lng??iranCenter[0]}}});
            if(requestId!==mapSearchSequence.current)return;
            const items=neshan.data?.ok?neshan.data?.data?.items||[]:[];
            remote=items.map((item:any)=>({lat:Number(item.location?.y),lon:Number(item.location?.x),label:[item.title,item.address,item.region,item.neighbourhood].filter(Boolean).join("، ")||queryText,type:item.type,address:item.address})).filter((item:SearchResult)=>Number.isFinite(item.lat)&&Number.isFinite(item.lon)&&Math.abs(item.lat)<=90&&Math.abs(item.lon)<=180);
            if(remote.length)setNotice("نتایج جست‌وجو از سرویس رسمی نشان دریافت شد.");
          }
        }catch{/* Neshan needs a service key; open geocoders remain the fallback. */}
      }
      if(requestId!==mapSearchSequence.current)return;
      if(remote.length<3){
        const waitMs=Math.max(0,900-(Date.now()-lastNominatimSearch.current));if(waitMs>0)await new Promise(resolve=>window.setTimeout(resolve,waitMs));
        if(requestId!==mapSearchSequence.current)return;
        lastNominatimSearch.current=Date.now();
      }
      const photonParams=new URLSearchParams({q:queryText,lang:"fa",limit:"8"});
      if(center){photonParams.set("lat",String(center.lat));photonParams.set("lon",String(center.lng));}
      if(remote.length<3)try{
        const response=await fetch("https://photon.komoot.io/api/?"+photonParams.toString(),{headers:{Accept:"application/json"},signal:controller.signal});
        if(requestId!==mapSearchSequence.current)return;
        if(response.ok){const photon=await response.json();const photonResults=(photon.features||[]).filter((feature:any)=>world||String(feature.properties?.countrycode||"").toLowerCase()==="ir").map((feature:any)=>{
          const [lon,lat]=feature.geometry?.coordinates||[];const p=feature.properties||{};
          return {lat:Number(lat),lon:Number(lon),label:[p.name,p.street,p.housenumber,p.city||p.locality,p.state,p.country].filter(Boolean).join("، ")||queryText,type:p.type};
        }).filter((item:SearchResult)=>Number.isFinite(item.lat)&&Number.isFinite(item.lon)&&Math.abs(item.lat)<=90&&Math.abs(item.lon)<=180);
        remote=[...remote,...photonResults];}
      }catch(error){if(controller.signal.aborted)throw new Error("زمان جست‌وجو تمام شد؛ اتصال اینترنت را بررسی و دوباره تلاش کن.");}
      if(requestId!==mapSearchSequence.current)return;
      if(remote.length<3){
        const params=new URLSearchParams({format:"jsonv2",q:queryText,limit:"8","accept-language":"fa","addressdetails":"1"});
        if(!world)params.set("countrycodes","ir");
        try{
          const response=await fetch("https://nominatim.openstreetmap.org/search?"+params.toString(),{headers:{"Accept":"application/json","Accept-Language":"fa"},signal:controller.signal});
          if(requestId!==mapSearchSequence.current)return;
          if(response.ok){const data=await response.json() as Array<Record<string,any>>;remote=[...remote,...data.map(item=>({lat:Number(item.lat),lon:Number(item.lon),label:String(item.display_name||item.name||queryText),type:item.type})).filter(item=>Number.isFinite(item.lat)&&Number.isFinite(item.lon)&&Math.abs(item.lat)<=90&&Math.abs(item.lon)<=180)];}
          else if(remote.length===0&&localMatches.length===0)setNotice(response.status===429?"سرویس جست‌وجوی عمومی موقتاً محدود شده؛ نتایج محلی همچنان نمایش داده می‌شوند.":"سرویس جست‌وجوی عمومی پاسخ نداد؛ نتایج محلی بررسی می‌شوند.");
        }catch(error){if(controller.signal.aborted)throw new Error("زمان جست‌وجو تمام شد؛ اتصال اینترنت را بررسی و دوباره تلاش کن.");}
      }
      if(requestId!==mapSearchSequence.current)return;
      const seen=new Set<string>();const combined=[...localMatches,...remote].filter(item=>{
        if(!Number.isFinite(item.lat)||!Number.isFinite(item.lon)||Math.abs(item.lat)>90||Math.abs(item.lon)>180)return false;
        const key=item.lat.toFixed(4)+":"+item.lon.toFixed(4);if(seen.has(key))return false;seen.add(key);return true;
      }).slice(0,12);
      setSearchResults(combined);if(combined.length===0)setNotice("نتیجه‌ای پیدا نشد. نام شهر یا جاذبه را کوتاه‌تر بنویس یا جست‌وجوی جهانی را امتحان کن.");
      else setNotice(combined.length.toLocaleString("fa-IR")+" نتیجه پیدا شد؛ نزدیک‌ترین تطبیق‌های محلی در ابتدای فهرست قرار گرفتند.");
    }catch(error){if(requestId===mapSearchSequence.current)setNotice(error instanceof Error?error.message:"جست‌وجوی مکان ناموفق بود.");}
    finally{window.clearTimeout(timeout);if(requestId===mapSearchSequence.current)setSearching(false);}
  };

  const invalidateCalculatedRoute=(message?:string)=>{
    routeRequestController.current?.abort();
    routeRequestSequence.current+=1;
    setRouteLoading(false);
    setRouteInfo(null);setRouteAlternatives([]);setSelectedRouteAlternative(0);setRouteCoordinates([]);
    setRouteError("");
    transitStopMarkers.current.forEach(marker=>marker.remove());transitStopMarkers.current=[];
    const source=mapRef.current?.getSource("kojachee-route");
    source?.setData({type:"FeatureCollection",features:[]});
    if(navigationActiveRef.current)stopVoiceNavigation();
    if(message)setNotice(message);
  };
  const addRouteStop=(point:Coordinate)=>{
    if(routeStops.length>=18){setRouteError("حداکثر ۱۸ توقفگاه بین مبدأ و مقصد قابل ثبت است.");setNotice("ظرفیت توقفگاه‌های این مسیر تکمیل شده است.");return;}
    invalidateCalculatedRoute("توقفگاه جدید اضافه شد؛ مسیر قبلی پاک شد.");
    setRouteStops(current=>current.length>=18?current:[...current,point]);
    setMapPanelOpen(true);
  };
  const removeRouteStop=(index:number)=>{
    if(index<0||index>=routeStops.length)return;
    invalidateCalculatedRoute("توقفگاه حذف شد؛ برای دریافت مسیر تازه، دوباره مسیریابی را اجرا کن.");
    setRouteStops(current=>current.filter((_,currentIndex)=>currentIndex!==index));
  };
  const moveRouteStop=(index:number,direction:-1|1)=>{
    const target=index+direction;
    if(index<0||index>=routeStops.length||target<0||target>=routeStops.length)return;
    invalidateCalculatedRoute("ترتیب توقفگاه‌ها تغییر کرد؛ مسیر قبلی پاک شد. برای محاسبه مسیر تازه، مسیریابی را اجرا کن.");
    setRouteStops(current=>{const next=[...current];[next[index],next[target]]=[next[target],next[index]];return next;});
  };
  const setRoutePoint=(kind:"start"|"end",point:Coordinate)=>{
    invalidateCalculatedRoute("نقطه مسیر تغییر کرد؛ مسیر قبلی پاک شد. مبدأ و مقصد را بررسی و دوباره مسیریابی کن.");
    if(kind==="start")setRouteStart(point);else setRouteEnd(point);
    setSearchResults([]);setRoutePick(null);
    mapRef.current?.flyTo({center:[point.lon,point.lat],zoom:13,duration:550});
  };

  const selectRouteAlternative=(index:number)=>{
    const selectedRoute=routeAlternatives[index];if(!selectedRoute)return;
    setSelectedRouteAlternative(index);
    setRouteCoordinates(selectedRoute.coordinates);
    setRouteInfo({distance:selectedRoute.distance,time:selectedRoute.time,steps:selectedRoute.steps,maneuvers:selectedRoute.maneuvers});
    const map=mapRef.current;const source=map?.getSource("kojachee-route");
    if(source)source.setData({type:"FeatureCollection",features:[{type:"Feature",properties:{},geometry:{type:"LineString",coordinates:selectedRoute.coordinates}}]});
    if(map&&mapLibrary.current){const bounds=new (mapLibrary.current as any).LngLatBounds(selectedRoute.coordinates[0],selectedRoute.coordinates[0]);selectedRoute.coordinates.forEach(point=>bounds.extend(point));map.fitBounds(bounds,{padding:70,duration:550});}
  };

  const calculateRoute=async(originOverride?:Coordinate)=>{
    const origin=originOverride||routeStart;
    if(!origin||!routeEnd){setRouteError("ابتدا مبدأ و مقصد را با جست‌وجو، GPS یا انتخاب روی نقشه مشخص کن.");return;}
    const requestId=++routeRequestSequence.current;
    routeRequestController.current?.abort();
    const requestController=new AbortController();
    routeRequestController.current=requestController;
    if(!validateRoutePoints([origin,...routeStops,routeEnd])){setRouteError("مختصات مبدأ، مقصد یا توقفگاه‌ها معتبر نیست؛ نقاط مسیر را دوباره انتخاب کن.");return;}
    // A new route request must never leave the previous mode's geometry/details visible.
    setRouteInfo(null);setRouteAlternatives([]);setSelectedRouteAlternative(0);setRouteCoordinates([]);setRouteError("");setNotice("");
    mapRef.current?.getSource("kojachee-route")?.setData({type:"FeatureCollection",features:[]});
    if(routeMode==="marine"){setRouteError("مسیریابی دریایی هنوز فعال نیست؛ برای مسیر امن دریایی به شبکه مسیرهای کشتیرانی، محدودیت‌های بندری و داده‌های هیدروگرافی معتبر نیاز داریم. مسیر مستقیم ساختگی نمایش داده نمی‌شود.");return;}
     if(routeMode==="transit"){
       if(routeStops.length){setRouteError("مسیریابی حمل‌ونقل عمومی در این نسخه برای مسیر مستقیم مبدأ تا مقصد است؛ توقفگاه‌های میانی را حذف کن.");return;}
       setRouteLoading(true);setRouteError("");
       try{
         const transit=await planTehranTransitRoute(origin,routeEnd);
         if(requestId!==routeRequestSequence.current)return;
         transitStopMarkers.current.forEach(marker=>marker.remove());transitStopMarkers.current=[];
         const transitMap=mapRef.current;const transitLib=mapLibrary.current;
         if(transitMap&&transitLib){
           transit.stops.forEach(stop=>{
             const element=document.createElement("button");element.type="button";element.className="kojachee-transit-stop-marker "+stop.mode;
             element.textContent=stop.mode==="metro"?"🚇":"🚌";
             element.title=stop.name+" · "+(stop.mode==="metro"?"ایستگاه مترو":"ایستگاه اتوبوس")+(stop.line?" · خط "+stop.line:"");
             element.setAttribute("aria-label",element.title);
             const marker=new transitLib.Marker({element,anchor:"center"}).setLngLat([stop.lon,stop.lat]).addTo(transitMap);
             transitStopMarkers.current.push(marker);
           });
         }
         setRouteCoordinates(transit.coordinates);
         const source=mapRef.current?.getSource("kojachee-route");
         source?.setData({type:"FeatureCollection",features:[{type:"Feature",properties:{transit:true},geometry:{type:"LineString",coordinates:transit.coordinates}}]});
         const routeMap=mapRef.current;const bounds=new (mapLibrary.current as any).LngLatBounds(transit.coordinates[0],transit.coordinates[0]);
         transit.coordinates.forEach((point:[number,number])=>bounds.extend(point));
         routeMap?.fitBounds(bounds,{padding:70,duration:650});
         setRouteInfo({distance:transit.distance,time:transit.time,steps:transit.steps,maneuvers:transit.maneuvers});
         setNotice("حمل‌ونقل عمومی تهران: "+transit.transitSummary+" · زمان تخمینی؛ خط روی نقشه شماتیک است و داده حرکت زنده ندارد.");
       }catch(error){if(requestId===routeRequestSequence.current)setRouteError(error instanceof Error?error.message:"محاسبه مسیر حمل‌ونقل عمومی ناموفق بود.");}
       finally{if(requestId===routeRequestSequence.current)setRouteLoading(false);}
       return;
     }
    if(routeMode!=="transit"){transitStopMarkers.current.forEach(marker=>marker.remove());transitStopMarkers.current=[];}
    setRouteLoading(true);setRouteError("");
    try{
      const mode=modes.find(item=>item.id===routeMode);
      if(!world&&(routeMode==="auto"||routeMode==="motorcycle"||routeMode==="pedestrian")&&routeStops.length<=4&&supabase){
        try{
          const sessionResult=await supabase.auth.getSession();
          if(requestId!==routeRequestSequence.current)return;
          if(sessionResult.data.session){
            const neshan=await invokeNeshanService(supabase,{body:{
              action:routeMode==="pedestrian"?"pedestrian_directions":routeMode==="auto"&&routeTrafficStrategy==="no_traffic"?"direction_no_traffic":routeMode==="auto"&&routeTrafficStrategy==="typical"?"direction_typical":"directions",origin:origin,destination:routeEnd,waypoints:routeStops.slice(0,4),
              travelMode:routeMode==="motorcycle"?"motorcycle":"car",
              alternatives:routeStops.length===0,avoidTrafficZone,avoidOddEvenZone
            }});
            if(requestId!==routeRequestSequence.current)return;
            const neshanRoutes=neshan.data?.ok?(neshan.data?.data?.routes||[]):[];
            const parsed=neshanRoutes.map((route:any)=>parseNeshanRoute(route)).filter((route:any)=>route&&route.coordinates.length>1) as RouteAlternative[];
            if(parsed.length){
              setRouteAlternatives(parsed);setSelectedRouteAlternative(0);
              const primary=parsed[0];setRouteCoordinates(primary.coordinates);
              const geojson={type:"FeatureCollection",features:[{type:"Feature",properties:{},geometry:{type:"LineString",coordinates:primary.coordinates}}]};
              const routeMap=mapRef.current;const source=routeMap?.getSource("kojachee-route");
              if(source)source.setData(geojson);
              const bounds=new (mapLibrary.current as any).LngLatBounds(primary.coordinates[0],primary.coordinates[0]);
              primary.coordinates.forEach((point:[number,number])=>bounds.extend(point));
              routeMap?.fitBounds(bounds,{padding:70,duration:650});
              setRouteInfo({distance:primary.distance,time:primary.time,steps:primary.steps,maneuvers:primary.maneuvers});
              setNotice(routeMode==="pedestrian"?"مسیر پیاده با سرویس رسمی نشان محاسبه شد.":routeTrafficStrategy==="no_traffic"?"مسیر خودرو با داده پایه و بدون ترافیک زنده نشان محاسبه شد.":routeTrafficStrategy==="typical"?"مسیر خودرو بر اساس الگوی معمول ترافیک نشان محاسبه شد.":"مسیر با سرویس رسمی نشان و داده ترافیکی آن محاسبه شد.");
              return;
            }
          }
        }catch{/* Neshan needs its server key and active routing permission; fall back without fake traffic data. */}
      }
      let primary:RouteAlternative|null=null;let alternatives:RouteAlternative[]=[];
      const routeTimeout=window.setTimeout(()=>requestController.abort(),25000);
      try{
        const response=await fetch("https://valhalla1.openstreetmap.de/route",{
          method:"POST",headers:{"Content-Type":"application/json","X-Client-Id":"kojachee.app"},signal:requestController.signal,
          body:JSON.stringify({locations:[origin,...routeStops,routeEnd].map(point=>({lat:point.lat,lon:point.lon,type:"break"})),alternates:routeStops.length===0?2:0,costing:mode?.costing||"auto",...(routeMode==="auto"||routeMode==="truck"?{costing_options:{[mode?.costing||"auto"]:{...(avoidTolls?{use_tolls:0}:{}),...(avoidHighways?{use_highways:0}:{}),...(routeMode==="truck"&&truckHeight.trim()&&Number.isFinite(Number(truckHeight))&&Number(truckHeight)>0?{height:Number(truckHeight)}:{}),...(routeMode==="truck"&&truckWidth.trim()&&Number.isFinite(Number(truckWidth))&&Number(truckWidth)>0?{width:Number(truckWidth)}:{}),...(routeMode==="truck"&&truckLength.trim()&&Number.isFinite(Number(truckLength))&&Number(truckLength)>0?{length:Number(truckLength)}:{}),...(routeMode==="truck"&&truckWeight.trim()&&Number.isFinite(Number(truckWeight))&&Number(truckWeight)>0?{weight:Number(truckWeight)}:{})}}}:{}),units:"kilometers",shape_format:"polyline6",directions_options:{units:"kilometers",language:"fa-IR"}})
        });
        if(!response.ok)throw new Error("Valhalla HTTP "+response.status);
        const result=await response.json();if(requestId!==routeRequestSequence.current)return;
        primary=parseValhallaTrip(result.trip);
        alternatives=(Array.isArray(result.alternates)?result.alternates:[]).map((item:any)=>parseValhallaTrip(item.trip||item)).filter((item:any)=>item&&item.coordinates.length>1) as RouteAlternative[];
        if(!primary)throw new Error("Valhalla route geometry unavailable");
      }catch(valhallaError){
        const fallbackMode=routeMode==="auto"||routeMode==="pedestrian"||routeMode==="bicycle";
        const fallbackAllowed=(
          routeMode==="auto"&&routeStops.length===0&&!avoidTolls&&!avoidHighways&&!avoidTrafficZone&&!avoidOddEvenZone
        )||(
          (routeMode==="pedestrian"||routeMode==="bicycle")&&routeStops.length<=4&&!avoidTolls&&!avoidHighways&&!avoidTrafficZone&&!avoidOddEvenZone
        );
        if(!fallbackMode||!fallbackAllowed||requestController.signal.aborted)throw valhallaError;
        const fallbackUrl=buildPublicRouteFallbackUrl(routeMode as "auto"|"pedestrian"|"bicycle",[origin,...routeStops,routeEnd],routeMode==="auto");
        if(!fallbackUrl)throw valhallaError;
        const fallbackTimeout=window.setTimeout(()=>requestController.abort(),12000);
        try{
          const fallback=await fetch(fallbackUrl,{headers:{Accept:"application/json"},signal:requestController.signal});
          if(!fallback.ok)throw new Error("سرویس عمومی جایگزین مسیریابی پاسخ نداد (HTTP "+fallback.status+").");
          const payload=await fallback.json();if(requestId!==routeRequestSequence.current)return;
          const parsed=(Array.isArray(payload.routes)?payload.routes:[]).map((route:any)=>parseOsrmRoute(route)).filter((route:any)=>route&&route.coordinates.length>1) as RouteAlternative[];
          if(!parsed.length)throw new Error("سرویس جایگزین برای این شیوه سفر مسیر معتبری پیدا نکرد.");
          primary=parsed[0];alternatives=parsed.slice(1);
          setNotice(routeMode==="pedestrian"?"مسیر پیاده از پروفایل پیاده‌روی OpenStreetMap محاسبه شد؛ این مسیر ترافیک زنده ندارد.":routeMode==="bicycle"?"مسیر دوچرخه از پروفایل دوچرخه OpenStreetMap محاسبه شد؛ پوشش مسیر به داده راه‌ها وابسته است.":"مسیر پایه از سرویس عمومی OSRM دریافت شد؛ این مسیر ترافیک زنده و محدودیت‌های اختصاصی نشان را لحاظ نمی‌کند.");
        }finally{window.clearTimeout(fallbackTimeout);}
      }finally{window.clearTimeout(routeTimeout);}
      if(requestId!==routeRequestSequence.current)return;
      if(!primary)throw new Error("برای این مبدأ و مقصد مسیر قابل محاسبه‌ای پیدا نشد.");
      const routes=[primary,...alternatives].filter((route,index,array)=>index===0||array.findIndex(candidate=>candidate.coordinates.length===route.coordinates.length&&candidate.distance===route.distance)===index);
       setRouteAlternatives(routes);setSelectedRouteAlternative(0);
       const coordinates=primary.coordinates;
       setRouteCoordinates(coordinates);
       const geojson={type:"FeatureCollection",features:[{type:"Feature",properties:{},geometry:{type:"LineString",coordinates}}]};
       const map=mapRef.current;const source=map?.getSource("kojachee-route");
       if(source)source.setData(geojson);
       const bounds=new (mapLibrary.current as any).LngLatBounds(coordinates[0],coordinates[0]);
       coordinates.forEach((point:[number,number])=>bounds.extend(point));
       map?.fitBounds(bounds,{padding:70,duration:650});
       setRouteInfo({distance:primary.distance,time:primary.time,steps:primary.steps,maneuvers:primary.maneuvers});
       if(!world&&(routeMode==="auto"||routeMode==="motorcycle"||routeMode==="pedestrian"))setNotice("مسیر از سرویس عمومی Valhalla محاسبه شد؛ این مسیر ترافیک زنده نشان را لحاظ نمی‌کند.");
    }catch(error){if(requestId===routeRequestSequence.current)setRouteError(error instanceof Error&&error.name==="AbortError"?"درخواست مسیر لغو شد یا بیش از ۲۵ ثانیه طول کشید؛ دوباره تلاش کن.":error instanceof Error?error.message:"محاسبه مسیر ناموفق بود.");}
    finally{if(requestId===routeRequestSequence.current)setRouteLoading(false);}
  };

  const optimizeRouteStops=async()=>{
    if(!routeStart||!routeEnd||routeStops.length<2){setRouteError("برای بهینه‌سازی ترتیب توقفگاه‌ها، مبدأ، مقصد و دست‌کم دو توقفگاه لازم است.");return;}
    if(world||!supabase){setRouteError("بهینه‌سازی چندمقصدی نشان فقط برای نقشه ایران و با نشست معتبر فعال است.");return;}
    const requestId=++routeRequestSequence.current;
    routeRequestController.current?.abort();
    const requestController=new AbortController();
    routeRequestController.current=requestController;
    if(!validateRoutePoints([routeStart,...routeStops,routeEnd])){setRouteError("مختصات توقفگاه‌ها معتبر نیست؛ ترتیب مسیر تغییر نکرد.");return;}
    setRouteLoading(true);setRouteError("");
    try{
      const session=await supabase.auth.getSession();
      if(requestId!==routeRequestSequence.current)return;
      if(!session.data.session)throw new Error("برای استفاده از بهینه‌سازی مسیر نشان، ابتدا وارد حساب کاربری شو.");
      const points=[routeStart,...routeStops,routeEnd];
      const response=await invokeNeshanService(supabase,{body:{
        action:"optimize_stops",points,roundTrip:false,sourceIsAnyPoint:false,lastIsAnyPoint:false
      }});
      if(requestId!==routeRequestSequence.current)return;
      if(response.error)throw response.error;
      if(!response.data?.ok)throw new Error(response.data?.error||"سرویس بهینه‌سازی مسیر پاسخ معتبر نداد.");
      const optimized=Array.isArray(response.data?.data?.points)?response.data.data.points:[];
      if(optimized.length!==points.length)throw new Error("پاسخ بهینه‌سازی ناقص بود؛ ترتیب توقفگاه‌ها تغییر نکرد.");
      const ordered=optimized.map((item:any)=>Number(item.index));
      if(ordered.length!==points.length||ordered.some((index:number)=>!Number.isInteger(index)||index<0||index>=points.length)||new Set(ordered).size!==points.length)throw new Error("ترتیب بازگشتی سرویس معتبر نبود.");
      if(ordered[0]!==0||ordered[ordered.length-1]!==points.length-1)throw new Error("سرویس ترتیب مبدأ و مقصد ثابت را رعایت نکرد؛ مسیر قبلی بدون تغییر باقی ماند.");
      const middle=ordered.slice(1,-1).map((index:number)=>points[index]);
      setRouteStops(middle);
      setRouteInfo(null);setRouteAlternatives([]);setRouteCoordinates([]);
      const source=mapRef.current?.getSource("kojachee-route");
      source?.setData({type:"FeatureCollection",features:[]});
      setNotice("ترتیب توقفگاه‌ها با الگوریتم بهینه‌سازی نشان مرتب شد؛ اکنون مسیر را دوباره محاسبه کن.");
    }catch(error){if(requestId===routeRequestSequence.current)setRouteError(error instanceof Error?error.message:"بهینه‌سازی ترتیب توقفگاه‌ها ناموفق بود.");}
    finally{if(requestId===routeRequestSequence.current)setRouteLoading(false);}
  };

  const calculateScheduledRoute=async()=>{
    if(!routeStart||!routeEnd){setRouteError("ابتدا مبدأ و مقصد را مشخص کن.");return;}
    if(routeStops.length>0){setRouteError("پیش‌بینی ترافیک آینده در این نسخه برای مسیر بدون توقفگاه میانی فعال است.");return;}
    if(world||!supabase||routeMode!=="auto"){setRouteError("پیش‌بینی ترافیک نشان در این نسخه برای خودرو و نقشه ایران فعال است.");return;}
    const requestId=++routeRequestSequence.current;
    routeRequestController.current?.abort();
    const requestController=new AbortController();
    routeRequestController.current=requestController;
    if(!validateRoutePoints([routeStart,routeEnd])){setRouteError("مختصات مبدأ یا مقصد معتبر نیست.");return;}
    const localDate=new Date(routeScheduleDateTime);
    if(!routeScheduleDateTime||!Number.isFinite(localDate.getTime())){setRouteError("زمان حرکت یا رسیدن را انتخاب کن.");return;}
    const utcDateTime=localDate.toISOString().slice(0,16);
    setRouteLoading(true);setRouteError("");
    try{
      const session=await supabase.auth.getSession();
      if(requestId!==routeRequestSequence.current)return;
      if(!session.data.session)throw new Error("برای استفاده از پیش‌بینی ترافیک نشان باید وارد حساب کاربری شوی.");
      const result=await invokeNeshanService(supabase,{body:{
        action:"direction_historical",origin:routeStart,destination:routeEnd,
        routingType:routeScheduleType,dateTime:utcDateTime,avoidTrafficZone,alternatives:true
      }});
      if(requestId!==routeRequestSequence.current)return;
      if(result.error)throw result.error;
      const routes=result.data?.ok?(result.data?.data?.routes||[]):[];
      const parsed=routes.map((route:any)=>parseNeshanHistoricalRoute(route)).filter((route:any)=>route&&route.coordinates.length>1) as RouteAlternative[];
      if(!parsed.length)throw new Error(result.data?.error||"برای زمان انتخاب‌شده مسیر پیش‌بینی‌شده‌ای از نشان دریافت نشد.");
      setRouteAlternatives(parsed);setSelectedRouteAlternative(0);
      const primary=parsed[0];setRouteCoordinates(primary.coordinates);
      const map=mapRef.current;const source=map?.getSource("kojachee-route");
      source?.setData({type:"FeatureCollection",features:[{type:"Feature",properties:{},geometry:{type:"LineString",coordinates:primary.coordinates}}]});
      const bounds=new (mapLibrary.current as any).LngLatBounds(primary.coordinates[0],primary.coordinates[0]);
      primary.coordinates.forEach((point:[number,number])=>bounds.extend(point));
      map?.fitBounds(bounds,{padding:70,duration:650});
      setRouteInfo({distance:primary.distance,time:primary.time,steps:primary.steps,maneuvers:primary.maneuvers});
      setNotice("مسیر با پیش‌بینی ترافیک نشان برای "+(routeScheduleType==="DepartAt"?"زمان حرکت":"زمان رسیدن")+" انتخاب‌شده محاسبه شد.");
    }catch(error){if(requestId===routeRequestSequence.current)setRouteError(error instanceof Error?error.message:"پیش‌بینی ترافیک مسیر ناموفق بود.");}
    finally{if(requestId===routeRequestSequence.current)setRouteLoading(false);}
  };

  const toggleTrackRecording=()=>{
    if(trackRecordingRef.current){
      trackRecordingRef.current=false;setTrackRecording(false);
      setNotice("ثبت مسیر متوقف شد · "+recordedTrackRef.current.length.toLocaleString("fa-IR")+" نقطه GPS ثبت شد.");
      return;
    }
    recordedTrackRef.current=[];setRecordedTrackPoints([]);
    trackRecordingRef.current=true;setTrackRecording(true);
    setNotice("ثبت مسیر پیموده‌شده آغاز شد؛ GPS را روشن نگه دار و هنگام پایان، ثبت را متوقف کن.");
    if(!gpsPoint)void locateMe();
  };
  const matchRecordedTrack=async()=>{
    const database=supabase;const points=recordedTrackRef.current.slice(-1000);
    if(!database||world){setNotice("تطبیق مسیر نشان فقط در نقشه ایران و با نشست معتبر فعال است.");return;}
    if(points.length<2){setNotice("برای تطبیق مسیر دست‌کم دو نقطه GPS لازم است.");return;}
    setRouteLoading(true);
    try{
      const session=await database.auth.getSession();
      if(!session.data.session)throw new Error("برای تطبیق مسیر با نقشه نشان باید وارد حساب کاربری شوی.");
      const result=await invokeNeshanService(database,{body:{action:"map_matching",points}});
      if(result.error)throw result.error;
      const geometry=result.data?.ok?String(result.data?.data?.geometry||""):"";
      const coordinates=decodePolyline5(geometry);
      if(coordinates.length<2)throw new Error(result.data?.error||"مسیر GPS به شبکه راه‌های نشان متصل نشد.");
      setRouteCoordinates(coordinates);setRouteInfo(null);setRouteAlternatives([]);
      const source=mapRef.current?.getSource("kojachee-route");
      source?.setData({type:"FeatureCollection",features:[{type:"Feature",properties:{matched:true},geometry:{type:"LineString",coordinates}}]});
      const map=mapRef.current;const bounds=new (mapLibrary.current as any).LngLatBounds(coordinates[0],coordinates[0]);
      coordinates.forEach((point:[number,number])=>bounds.extend(point));
      map?.fitBounds(bounds,{padding:70,duration:650});
      setNotice("مسیر GPS با شبکه راه‌های نشان تطبیق داده شد و روی نقشه نمایش داده شد.");
    }catch(error){setNotice(error instanceof Error?error.message:"تطبیق مسیر GPS ناموفق بود.");}
    finally{setRouteLoading(false);}
  };

  const compareNearbyTravelTimes=async()=>{
    const database=supabase;
    const originPoint=gpsPoint||routeStart;
    if(!database||world||!originPoint){setNotice("برای مقایسه زمان سفر، ابتدا GPS یا مبدأ را مشخص کن.");return;}
    const candidates=visiblePlaces.filter(place=>Number.isFinite(Number(place.latitude))&&Number.isFinite(Number(place.longitude))&&distanceMeters(originPoint,{lat:Number(place.latitude),lon:Number(place.longitude)})>50).slice(0,10);
    if(!candidates.length){setNotice("ابتدا یک یا چند دسته مکان اطراف را روی نقشه بارگذاری کن.");return;}
    setMatrixLoading(true);setTravelMatrixResults([]);
    try{
      const session=await database.auth.getSession();
      if(!session.data.session)throw new Error("برای مقایسه زمان سفر نشان باید وارد حساب کاربری شوی.");
      const result=await invokeNeshanService(database,{body:{
        action:"distance_matrix",origins:[originPoint],destinations:candidates.map(place=>({lat:Number(place.latitude),lon:Number(place.longitude)})),
        travelMode:routeMode==="motorcycle"?"motorcycle":"car",traffic:true
      }});
      if(result.error)throw result.error;
      const elements=result.data?.ok?result.data?.data?.rows?.[0]?.elements:[];
      if(!Array.isArray(elements)||!elements.length)throw new Error(result.data?.error||"ماتریس فاصله نشان پاسخ معتبری نداد.");
      const rows=candidates.map((place,index)=>({place,distance:Number(elements[index]?.distance?.value),duration:Number(elements[index]?.duration?.value)}))
        .filter(row=>Number.isFinite(row.distance)&&Number.isFinite(row.duration)&&row.duration>=0)
        .sort((a,b)=>a.duration-b.duration);
      if(!rows.length)throw new Error("برای مکان‌های انتخاب‌شده زمان مسیر معتبری از نشان دریافت نشد.");
      setTravelMatrixResults(rows);
      setNotice("زمان و مسافت مسیر تا "+rows.length.toLocaleString("fa-IR")+" مکان اطراف با داده ترافیکی نشان مقایسه شد.");
    }catch(error){setNotice(error instanceof Error?error.message:"مقایسه زمان سفر ناموفق بود.");}
    finally{setMatrixLoading(false);}
  };

  const calculateIsochrone=async()=>{
    if(!supabase||world){setNotice("محدوده دسترسی نشان برای نقشه ایران و حساب کاربری واردشده فعال است.");return;}
    const center=gpsPoint||routeStart||(()=>{const mapCenter=mapRef.current?.getCenter();return mapCenter?{lat:mapCenter.lat,lon:mapCenter.lng,label:"مرکز نقشه"}:null;})();
    if(!center){setNotice("ابتدا موقعیت خودت یا نقطه مرکزی محدوده را مشخص کن.");return;}
    const value=Number(isochroneValue);
    if(!Number.isFinite(value)||value<=0){setNotice("مقدار زمان یا مسافت معتبر نیست.");return;}
    setIsochroneLoading(true);
    try{
      const session=await supabase.auth.getSession();
      if(!session.data.session)throw new Error("برای استفاده از محدوده دسترسی نشان باید وارد حساب کاربری شوی.");
      const result=await invokeNeshanService(supabase,{body:{
        action:"isochrone",point:center,polygon:true,denoise:0.35,
        ...(isochroneMetric==="time"?{timeMinutes:value}:{distanceKm:value})
      }});
      if(result.error)throw result.error;
      const geojson=result.data?.ok?result.data?.data:null;
      if(geojson?.type!=="FeatureCollection"||!Array.isArray(geojson.features)||geojson.features.length===0)throw new Error(result.data?.error||"محدوده دسترسی معتبری از نشان دریافت نشد.");
      setIsochroneData(geojson);
      setNotice("محدوده دسترسی "+(isochroneMetric==="time"?value.toLocaleString("fa-IR")+" دقیقه":"تا "+value.toLocaleString("fa-IR")+" کیلومتر")+" روی نقشه نمایش داده شد.");
    }catch(error){setNotice(error instanceof Error?error.message:"محاسبه محدوده دسترسی ناموفق بود.");}
    finally{setIsochroneLoading(false);}
  };

  const openNewPlace=()=>{
    setSelected(null);setDraft({...emptyDraft,latitude:String(mapRef.current?.getCenter().lat||32),longitude:String(mapRef.current?.getCenter().lng||53)});
    setEditMode(true);setFormOpen(true);
  };
  const openEditPlace=(place:MapPlace)=>{
    const savedId=place.source_kind==="saved"?place.id:"";
    setDraft({id:savedId,name:place.name,category:place.category,province:place.province||"",city:place.city||"",address:place.address||"",description:place.description||"",latitude:String(place.latitude),longitude:String(place.longitude),phone:place.phone||"",website:place.website||"",opening_hours:place.opening_hours||"",image_url:place.image_url||"",access_notes:place.access_notes||"",safety_notes:place.safety_notes||"",official_source_url:place.official_source_url||"",verification_status:place.source_kind==="osm"?"submitted":place.verification_status,status:"draft",tags:(place.tags||[]).join("، "),travel_modes:place.travel_modes||["auto","pedestrian"]});
    setFormOpen(true);setEditMode(true);
  };
  const uploadPlacePhoto=async(file:File|null)=>{
    if(!file||!supabase)return;
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)){setNotice("فقط تصویر JPG، PNG یا WebP قابل بارگذاری است.");return;}
    if(file.size>5*1024*1024){setNotice("حجم تصویر باید حداکثر ۵ مگابایت باشد.");return;}
    setBusy(true);
    try{
      const user=(await supabase.auth.getUser()).data.user;
      if(!user)throw new Error("برای بارگذاری تصویر باید با حساب مدیر وارد شوی.");
      const extension=file.type==="image/jpeg"?"jpg":file.type==="image/png"?"png":"webp";
      const objectPath=user.id+"/"+(crypto.randomUUID?.()||String(Date.now()))+"."+extension;
      const uploaded=await supabase.storage.from("map-place-photos").upload(objectPath,file,{cacheControl:"3600",upsert:false,contentType:file.type});
      if(uploaded.error)throw uploaded.error;
      const publicUrl=supabase.storage.from("map-place-photos").getPublicUrl(objectPath).data.publicUrl;
      setDraft(previous=>({...previous,image_url:publicUrl}));
      setNotice("تصویر مکان بارگذاری شد؛ با ذخیره فرم به کارت مکان اضافه می‌شود.");
    }catch(error){setNotice(error instanceof Error?error.message:"بارگذاری تصویر ناموفق بود.");}
    finally{setBusy(false);}
  };
  const savePlace=async(event:FormEvent)=>{
    event.preventDefault();if(!supabase||busy)return;
    const latitude=Number(draft.latitude),longitude=Number(draft.longitude);
    if(!draft.name.trim()||draft.name.trim().length<2||!Number.isFinite(latitude)||latitude < -90||latitude>90||!Number.isFinite(longitude)||longitude < -180||longitude>180){setNotice("نام مکان و مختصات جغرافیایی معتبر الزامی است.");return;}
    if(draft.status==="published"&&draft.verification_status!=="verified"){setNotice("برای انتشار عمومی، وضعیت بررسی منبع را ابتدا روی «تأییدشده» قرار بده.");return;}
    setBusy(true);setNotice("");
    try{
      const user=(await supabase.auth.getUser()).data.user;
      if(!user)throw new Error("نشست مدیر معتبر نیست؛ دوباره وارد پنل شو.");
      const payload={name:draft.name.trim(),category:draft.category,province:draft.province.trim()||null,city:draft.city.trim()||null,address:draft.address.trim()||null,description:draft.description.trim()||null,latitude,longitude,phone:draft.phone.trim()||null,website:draft.website.trim()||null,opening_hours:draft.opening_hours.trim()||null,image_url:draft.image_url.trim()||null,access_notes:draft.access_notes.trim()||null,safety_notes:draft.safety_notes.trim()||null,official_source_url:draft.official_source_url.trim()||null,verification_status:draft.verification_status,status:draft.status,tags:draft.tags.split(/[،,]/).map(value=>value.trim()).filter(Boolean).slice(0,20),travel_modes:draft.travel_modes,updated_by:user.id,updated_at:new Date().toISOString()};
      const query=draft.id?supabase.from("map_places").update(payload).eq("id",draft.id):supabase.from("map_places").insert({...payload,created_by:user.id});
      const {error}=await query;if(error)throw error;
      setFormOpen(false);setEditMode(false);setNotice("مکان با موفقیت ذخیره شد.");setExternalPlaces([]);await loadPlaces();
    }catch(error){setNotice(error instanceof Error?error.message:"ذخیره مکان ناموفق بود.");}
    finally{setBusy(false);}
  };
  const deletePlace=async(place:MapPlace)=>{
    if(!supabase||!window.confirm("مکان «"+place.name+"» از نقشه حذف شود؟"))return;
    setBusy(true);const {error}=await supabase.from("map_places").delete().eq("id",place.id);setBusy(false);
    if(error)setNotice("حذف مکان ناموفق بود: "+error.message);else{setSelected(null);setNotice("مکان حذف شد.");await loadPlaces();}
  };

  const findNearbyOSM=async(selectedCategoriesOverride:string[]=categoryFilter)=>{
    const requestId=++nearbySearchSequence;
    activeNearbySearchController?.abort();activeNearbySearchController=null;setSearching(false);
    const selectedCategories=selectedCategoriesOverride;
    if(selectedCategories.length===0){setNotice("ابتدا دسته‌های موردنظر را انتخاب کن.");setShowLayers(true);return;}
    if(selectedCategories.length>12){setNotice("برای حفظ سرعت، حداکثر ۱۲ گروه موضوعی را هم‌زمان انتخاب کن.");return;}
    const map=mapRef.current;if(!map){setNotice("نقشه هنوز آماده نیست.");return;}
    const requiredZoom=selectedCategories.some(id=>["metro_entrance","metro","speed_camera","speed_bump","traffic_signals","traffic_calming"].includes(id))?10:8;
    if(map.getZoom()<requiredZoom){setExternalPlaces([]);setNotice("برای جست‌وجوی دقیق این دسته، نقشه در حال بزرگ‌نمایی روی محدوده فعلی است…");map.once("moveend",()=>void findNearbyOSM(selectedCategories));map.flyTo({center:[map.getCenter().lng,map.getCenter().lat],zoom:requiredZoom,duration:650});return;}
    const bounds=map.getBounds();const bbox=[bounds.getSouth(),bounds.getWest(),bounds.getNorth(),bounds.getEast()].map(value=>value.toFixed(5)).join(",");
    const filterMap:Record<string,Array<[string,string]>>={
      tourism:[["tourism","attraction"],["tourism","museum"],["tourism","artwork"],["historic","monument"],["historic","castle"],["historic","ruins"],["historic","archaeological_site"]],
      nature:[["natural","waterfall"],["natural","spring"],["natural","cave_entrance"],["natural","peak"],["natural","beach"],["natural","wood"],["natural","heath"],["leisure","nature_reserve"],["boundary","protected_area"]],
      camping:[["tourism","camp_site"],["tourism","caravan_site"],["tourism","wilderness_hut"],["tourism","picnic_site"],["leisure","camp_site"],["shop","outdoor"]],
      accommodation:[["tourism","hotel"],["tourism","guest_house"],["tourism","hostel"],["tourism","motel"]],
      fuel:[["amenity","fuel"]],repair:[["shop","car_repair"],["shop","tyres"],["amenity","car_repair"]],
      market:[["shop","supermarket"],["shop","convenience"]],shop:[["shop","outdoor"],["shop","general"],["shop","mall"]],
      restaurant:[["amenity","restaurant"],["amenity","cafe"],["amenity","fast_food"]],parking:[["amenity","parking"]],
      health:[["amenity","hospital"],["amenity","clinic"],["amenity","pharmacy"]],emergency:[["amenity","fire_station"],["emergency","yes"]],
      services:[["highway","services"],["highway","rest_area"]],viewpoint:[["tourism","viewpoint"],["man_made","tower"]],
      water:[["natural","spring"],["amenity","drinking_water"]],transport:[["amenity","bus_station"],["public_transport","station"]],
      ferry:[["amenity","ferry_terminal"]],atm:[["amenity","atm"]],bank:[["amenity","bank"]],toilet:[["amenity","toilets"]],ev_charging:[["amenity","charging_station"]],police:[["amenity","police"]],airport:[["aeroway","aerodrome"]],railway:[["railway","station"]],bus_stop:[["highway","bus_stop"],["public_transport","platform"]],metro:[["railway","subway_entrance"],["station","subway"]],taxi:[["amenity","taxi"],["amenity","taxi_rank"]],post_office:[["amenity","post_office"]],car_wash:[["amenity","car_wash"]],car_rental:[["amenity","car_rental"]],picnic_site:[["tourism","picnic_site"],["leisure","picnic_table"]],other:[["tourism","information"]],cafe:[["amenity","cafe"]],historical:[["tourism","museum"],["historic","monument"],["historic","archaeological_site"]],hotel:[["tourism","hotel"]],park:[["leisure","park"]],entertainment:[["amenity","cinema"],["leisure","amusement_arcade"]],garden:[["leisure","garden"]],health_complex:[["amenity","hospital"],["amenity","clinic"]],shopping_mall:[["shop","mall"]],water_park:[["leisure","water_park"]],lodging:[["tourism","guest_house"],["tourism","hostel"]],bus_station:[["amenity","bus_station"]],metro_entrance:[["railway","subway_entrance"],["station","subway"]],train_station:[["railway","station"]],helal_ahmar:[["emergency","ambulance_station"]],speed_camera:[["highway","speed_camera"]],speed_bump:[["traffic_calming","bump"],["traffic_calming","hump"],["traffic_calming","table"]],traffic_signals:[["highway","traffic_signals"]],traffic_calming:[["traffic_calming","yes"],["traffic_calming","choker"],["traffic_calming","cushion"]]
    };
    const filters=selectedCategories.flatMap(id=>filterMap[id]||[]);
    if(filters.length===0){setNotice("برای دسته‌های انتخاب‌شده داده جست‌وجوی عمومی تعریف نشده است.");return;}
    const cacheBounds=[bounds.getSouth(),bounds.getWest(),bounds.getNorth(),bounds.getEast()].map(value=>(Math.round(value*100)/100).toFixed(2)).join(",");
    const cacheKey=selectedCategories.slice().sort().join(",")+"|"+cacheBounds;
    const cached=nearbyPlacesCache.get(cacheKey);
    if(cached&&Date.now()-cached.savedAt<NEARBY_CACHE_TTL){
      setExternalPlaces(cached.places);setMapDataUpdatedAt(new Date(cached.savedAt).toISOString());
      setNotice(cached.places.length?cached.places.length.toLocaleString("fa-IR")+" مکان از حافظه سریع نقشه بارگذاری شد.":"برای این محدوده مکان ثبت‌شده‌ای در حافظه سریع وجود ندارد.");
      return;
    }
    const clauses=filters.flatMap(([key,value])=>["node[\""+key+"\"=\""+value+"\"]("+bbox+");","way[\""+key+"\"=\""+value+"\"]("+bbox+");"]).join("");
    const queryText="[out:json][timeout:16];("+clauses+");out center tags 300;";
    setSearching(true);setNotice("در حال کشف جاذبه‌ها و امکانات سفر در محدوده نقشه…");
    const neshanNearbyPromise=(async()=>{
      const neshanLayerByCategory:Record<string,string>={
        tourism:"interests",nature:"natural_feature",camping:"campground",accommodation:"lodging_tourist",
        restaurant:"restaurant",parking:"parking",health:"clinic",emergency:"helal_ahmar",police:"traffic_police",
        airport:"airport",railway:"train_station",bus_stop:"bus_station",metro:"metro_entrance",
        transport:"transit_station",market:"shopping_mall",shop:"shopping_mall",post_office:"post_office",
        picnic_site:"park",viewpoint:"interests",cafe:"cafe",historical:"historical",hotel:"hotel",park:"park",entertainment:"entertainment",garden:"garden",health_complex:"health_complex",shopping_mall:"shopping_mall",water_park:"water_park",lodging:"lodging",bus_station:"bus_station",metro_entrance:"metro_entrance",train_station:"train_station",helal_ahmar:"helal_ahmar"
      };
      const found:MapPlace[]=[];
      const database=supabase;
      if(world||!database)return found;
      try{
        const sessionResult=await database.auth.getSession();
        if(!sessionResult.data.session)return found;
        const center=map.getCenter();
        const layers=[...new Set(selectedCategories.map(id=>neshanLayerByCategory[id]).filter(Boolean))].slice(0,4);
        const responses=await Promise.all(layers.map(async layer=>{
          try{
            const response=await invokeNeshanService(database,{body:{action:"nearby",point:{lat:center.lat,lon:center.lng},layer,searchRadius:10000}});
            return response.data?.ok?{layer,items:response.data?.data?.layerPoints?.nearestPoints||[]}:null;
          }catch{return null;}
        }));
        for(const result of responses.filter(Boolean) as Array<{layer:string;items:any[]}>){
          const category=selectedCategories.find(id=>neshanLayerByCategory[id]===result.layer)||"other";
          for(const item of result.items){
            const latitude=Number(item.location?.latitude),longitude=Number(item.location?.longitude);
            if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||!item.name)continue;
            const distance=Number(item.distance?.value??item.distance);
            const duration=Number(item.duration?.value??item.duration);
            const tags=[Number.isFinite(distance)?"neshan_distance_m="+distance:"",Number.isFinite(duration)?"neshan_duration_s="+duration:"",item.poiHash?"neshan_poi_hash="+String(item.poiHash):""].filter(Boolean);
            found.push({id:"neshan:"+(item.poiHash||result.layer+":"+latitude.toFixed(5)+":"+longitude.toFixed(5)),name:String(item.name),category,province:null,city:null,address:null,description:null,latitude,longitude,phone:null,website:null,opening_hours:null,travel_modes:["auto","motorcycle"],tags,access_notes:null,safety_notes:null,official_source_url:null,verification_status:"unverified",status:"external",created_at:"",source_kind:"neshan"});
          }
        }
      }catch{/* Neshan Nearby requires an enabled service key; OSM results remain the fallback. */}
      return found;
    })();
    try{
      let result:any=null,lastError:unknown=null;
      for(const endpoint of ["https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter"]){
        const controller=new AbortController();activeNearbySearchController=controller;const timeout=window.setTimeout(()=>controller.abort(),11000);
        try{
          const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded;charset=UTF-8"},body:"data="+encodeURIComponent(queryText),signal:controller.signal});
          if(!response.ok)throw new Error(response.status===429||response.status===504?"سرویس داده نقشه موقتاً شلوغ است.":"پاسخ سرویس داده نقشه معتبر نبود.");
          result=await response.json();break;
        }catch(error){lastError=error;}
        finally{window.clearTimeout(timeout);}
      }
      if(requestId!==nearbySearchSequence)return;
      if(!result)throw lastError instanceof Error?lastError:new Error("سرویس‌های داده نقشه در دسترس نیستند.");
      const found=(result.elements||[]).map((item:any)=>{
        const tags=item.tags||{};const coords=item.center||item;
        const matchingCategories=selectedCategories.filter(id=>(filterMap[id]||[]).some(([key,value])=>tags[key]===value));
        const categoryPriority:Record<string,string[]>={"amenity=cafe":["cafe","restaurant"],"tourism=hotel":["hotel","accommodation"],"tourism=museum":["historical","tourism"],"historic=monument":["historical","tourism"],"natural=spring":["water","nature"],"shop=outdoor":["camping","shop"],"amenity=hospital":["health_complex","health"],"amenity=clinic":["health_complex","health"],"amenity=bus_station":["bus_station","transport"],"railway=station":["train_station","railway"],"railway=subway_entrance":["metro_entrance","metro"],"leisure=park":["park","viewpoint"]};
        const preferredCategory=Object.entries(tags).flatMap(([key,value])=>categoryPriority[key+"="+String(value)]||[]).find(id=>matchingCategories.includes(id));
        const category=preferredCategory||matchingCategories[0]||"other";
        const address=[tags["addr:street"],tags["addr:housenumber"],tags["addr:suburb"]].filter(Boolean).join("، ");
        const transitTags=category==="metro_entrance"?["line_name="+String(tags.line||tags["line:name"]||tags.network||tags.operator||"نامشخص"),"line_ref="+String(tags.ref||tags["line:ref"]||""),"line_colour="+String(tags.colour||tags.color||"")]:[];
        return {id:"osm:"+item.type+":"+item.id,name:String(tags.name||tags.brand||tags.operator||""),category,province:tags["addr:province"]||null,city:tags["addr:city"]||tags["addr:town"]||null,address:address||null,description:tags.description||null,latitude:Number(coords.lat),longitude:Number(coords.lon),phone:tags.phone||tags["contact:phone"]||null,website:tags.website||tags["contact:website"]||null,opening_hours:tags.opening_hours||null,travel_modes:["auto","pedestrian"],tags:[...Object.entries(tags).filter(([key])=>!key.startsWith("addr:")).map(([key,value])=>key+"="+String(value)).slice(0,17),...transitTags],access_notes:null,safety_notes:null,official_source_url:"https://www.openstreetmap.org/"+item.type+"/"+item.id,verification_status:"unverified",status:"external",created_at:"",source_kind:"osm"};
      }).filter((item:any)=>item.name&&Number.isFinite(item.latitude)&&Number.isFinite(item.longitude)) as MapPlace[];
      const neshanPlaces=await Promise.race([neshanNearbyPromise,new Promise<MapPlace[]>(resolve=>window.setTimeout(()=>resolve([]),5000))]);
      if(requestId!==nearbySearchSequence)return;
      const merged=[...neshanPlaces,...found].filter((place,index,array)=>array.findIndex(other=>other.id===place.id||(Math.abs(Number(other.latitude)-Number(place.latitude))<0.0007&&Math.abs(Number(other.longitude)-Number(place.longitude))<0.0007))===index);
      nearbyPlacesCache.set(cacheKey,{savedAt:Date.now(),places:merged});
      if(nearbyPlacesCache.size>40){const oldest=[...nearbyPlacesCache.entries()].sort((a,b)=>a[1].savedAt-b[1].savedAt)[0];if(oldest)nearbyPlacesCache.delete(oldest[0]);}
      setExternalPlaces(merged);setMapDataUpdatedAt(new Date().toISOString());
      setNotice(merged.length?merged.length.toLocaleString("fa-IR")+" مکان از منابع نقشه در محدوده فعلی پیدا شد. اطلاعات بیرونی تا بررسی کجاچی تأییدشده محسوب نمی‌شوند.":"در محدوده فعلی مکان نام‌دار سازگاری پیدا نشد.");
    }catch(error){if(requestId===nearbySearchSequence){setNotice(error instanceof Error?error.message:"جست‌وجوی مکان‌های اطراف ناموفق بود.");}}
    finally{if(requestId===nearbySearchSequence){activeNearbySearchController=null;setSearching(false);}}
  };
  const toggleCategory=(id:string)=>{
    const next=categoryFilter.includes(id)?categoryFilter.filter(value=>value!==id):[...categoryFilter,id];
    if(next.length>12){setNotice("برای حفظ سرعت، حداکثر ۱۲ دسته را هم‌زمان انتخاب کن.");return;}
    setCategoryFilter(next);
    if(next.length>0)void findNearbyOSM(next);else{setExternalPlaces([]);setNotice("فیلتر دسته‌بندی پاک شد.");}
  };
  const refreshMapData=async()=>{if(refreshingMap)return;setRefreshingMap(true);try{await Promise.all([loadPlaces(),fetchMapReports()]);if(categoryFilter.length>0)await findNearbyOSM();else{setMapDataUpdatedAt(new Date().toISOString());setNotice("بانک مکان‌های کجاچی و گزارش‌های نقشه تازه‌سازی شدند. داده‌های آزاد OSM با انتخاب دسته و جست‌وجوی محدوده دریافت می‌شوند.");}}catch{setNotice("به‌روزرسانی کامل نشد؛ اتصال اینترنت و وضعیت سرویس‌ها را بررسی کن.");}finally{setRefreshingMap(false);}};
  const submitMapReport=async()=>{if(!supabase||!reportPoint||reportBusy)return;const selectedType=mapReportTypes.find(item=>item.id===reportType)||mapReportTypes[0];setReportBusy(true);const {error}=await supabase.from("map_reports").insert({report_type:selectedType.id,title:selectedType.label,description:reportDescription.trim()||null,latitude:reportPoint.lat,longitude:reportPoint.lon,place_name:reportPoint.label,status:"pending",source:"community",created_by:null,expires_at:new Date(Date.now()+selectedType.hours*3600000).toISOString()});setReportBusy(false);if(error){setNotice("ثبت گزارش ناموفق بود: "+error.message);return;}setReportOpen(false);setReportDescription("");setReportMode(false);setNotice("گزارش دریافت شد و پس از بررسی تیم کجاچی در نقشه نمایش داده می‌شود.");};
  const reviewMapReport=async(report:any,status:"verified"|"rejected")=>{if(!supabase)return;const user=(await supabase.auth.getUser()).data.user;if(!user){setNotice("برای بررسی گزارش‌ها باید با حساب مدیر وارد شوی.");return;}const selectedType=mapReportTypes.find(item=>item.id===report.report_type)||mapReportTypes[0];const update:any={status,reviewed_by:user.id,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()};if(status==="verified"&&new Date(report.expires_at).getTime()<=Date.now())update.expires_at=new Date(Date.now()+selectedType.hours*3600000).toISOString();const {error}=await supabase.from("map_reports").update(update).eq("id",report.id);if(error){setNotice("به‌روزرسانی گزارش ناموفق بود: "+error.message);return;}setNotice(status==="verified"?"گزارش تأیید و برای کاربران نمایش داده شد.":"گزارش رد شد.");await fetchMapReports();};
  const categoryCount=[...places,...externalPlaces].reduce<Record<string,number>>((acc,place)=>{acc[place.category]=(acc[place.category]||0)+1;return acc;},{});

  const createTripBundle=():OfflineMapPackage<MapPlace>|null=>{
    const map=mapRef.current;
    if(!map){setNotice("نقشه هنوز آماده نیست؛ پس از بارگذاری دوباره تلاش کن.");return null;}
    const center=map.getCenter();
    const localPlaces=Array.from(new Map([...visiblePlaces].map(place=>[place.id,place])).values()).slice(0,300);
    if(localPlaces.length===0&&!routeCoordinates.length){setNotice("برای ذخیره سفر، ابتدا مکان‌های اطراف را بارگذاری یا یک مسیر محاسبه کن.");return null;}
    return {
      id:"trip-"+Date.now().toString(36),
      title:routeEnd?.label?("سفر به "+routeEnd.label):"سفر ذخیره‌شده کجاچی",
      createdAt:new Date().toISOString(),
      center:{lat:center.lat,lon:center.lng,zoom:map.getZoom()},
      categories:categoryFilter,
      places:localPlaces,
      route:routeCoordinates.length>1?{
        start:routeStart?{lat:routeStart.lat,lon:routeStart.lon,label:routeStart.label}:null,
        end:routeEnd?{lat:routeEnd.lat,lon:routeEnd.lon,label:routeEnd.label}:null,
        coordinates:routeCoordinates,
        distance:routeInfo?.distance,
        time:routeInfo?.time,
        steps:routeInfo?.steps||[],
        maneuvers:routeInfo?.maneuvers||[]
      }:null
    };
  };
  const downloadIranOfflineBase=async()=>{
    if(!navigator.onLine){setNotice("برای دریافت نقشه آفلاین ایران ابتدا به اینترنت متصل شو.");return;}
    setOfflineTileBusy(true);setOfflineTileProgress({completed:0,total:0,bytes:0,cached:0,failed:0});
    try{
      const tileTemplate=await resolveOpenFreeMapTileTemplate();
      const styleAssets=await resolveOpenFreeMapOfflineAssets("https://tiles.openfreemap.org/styles/"+baseStyle);
      const vectorUrls=buildOfflineTilePlan(IRAN_OFFLINE_BOUNDS,4,9,OFFLINE_TILE_MAX_PER_PACK,tileTemplate);
      const reliefUrls=buildOfflineTilePlan(IRAN_OFFLINE_BOUNDS,4,6,OFFLINE_TILE_MAX_PER_PACK,OFFLINE_RELIEF_TILE_URL);
      const urls=[...new Set([...vectorUrls,...reliefUrls,...styleAssets])];
      if(urls.length>OFFLINE_TILE_MAX_PER_PACK)throw new Error("بسته پایه ایران از سقف ۳۰۰۰ کاشی بیشتر شد؛ سطح بزرگ‌نمایی را کاهش بده.");
      const pack=await downloadOfflineTilePack({id:"iran-overview-z4-9",title:"نقشه پایه کل ایران · بزرگ‌نمایی ۴ تا ۹",urls,minZoom:4,maxZoom:9,onProgress:setOfflineTileProgress});
      setOfflineTilePacks(readOfflineTilePacks(window.localStorage));
      setNotice("نقشه پایه کل ایران تا بزرگ‌نمایی ۹ ذخیره شد؛ "+pack.tileCount.toLocaleString("fa-IR")+" کاشی و فایل سبک نقشه برای استفاده آفلاین آماده است. برای جزئیات خیابان‌ها، محدوده شهر یا استان را جداگانه دانلود کن.");
    }catch(error){setNotice(error instanceof Error?error.message:"دانلود نقشه پایه ایران ناموفق بود.");}
    finally{setOfflineTileBusy(false);}
  };
  const downloadCurrentOfflineArea=async()=>{
    if(!navigator.onLine){setNotice("برای دانلود محدوده باید آنلاین باشی.");return;}
    const map=mapRef.current;
    if(!map?.getBounds){setNotice("محدوده نقشه هنوز آماده نیست.");return;}
    const bounds=map.getBounds();
    const area={west:Number(bounds.getWest()),south:Number(bounds.getSouth()),east:Number(bounds.getEast()),north:Number(bounds.getNorth())};
    setOfflineTileBusy(true);setOfflineTileProgress({completed:0,total:0,bytes:0,cached:0,failed:0});
    try{
      const tileTemplate=await resolveOpenFreeMapTileTemplate();
      const styleAssets=await resolveOpenFreeMapOfflineAssets("https://tiles.openfreemap.org/styles/"+baseStyle);
      const areaUrls=buildOfflineTilePlan(area,9,12,OFFLINE_TILE_MAX_PER_PACK,tileTemplate);
      const urls=[...new Set([...areaUrls,...styleAssets])];
      const id="area-"+Math.round(area.west*1000)+"-"+Math.round(area.south*1000)+"-"+Date.now();
      const pack=await downloadOfflineTilePack({id,title:"محدوده ذخیره‌شده نقشه",urls,minZoom:9,maxZoom:12,onProgress:setOfflineTileProgress});
      setOfflineTilePacks(readOfflineTilePacks(window.localStorage));
      setNotice("محدوده فعلی نقشه ذخیره شد؛ "+pack.tileCount.toLocaleString("fa-IR")+" کاشی. برای دانلود محدوده کوچک‌تر، روی نقشه بیشتر بزرگ‌نمایی کن.");
    }catch(error){setNotice(error instanceof Error?error.message:"دانلود محدوده نقشه ناموفق بود.");}
    finally{setOfflineTileBusy(false);}
  };
  const deleteOfflineTilePack=async(pack:OfflineTilePack)=>{
    if(!window.confirm("بسته «"+pack.title+"» از حافظه این دستگاه حذف شود؟"))return;
    try{
      const next=await removeOfflineTilePack(pack.id,pack.tileUrls||[],window.localStorage);
      setOfflineTilePacks(next);
      setOfflineTileProgress(null);
      setNotice("بسته «"+pack.title+"» حذف شد. کاشی‌های مشترک با بسته‌های دیگر حفظ شدند.");
    }catch(error){setNotice(error instanceof Error?error.message:"حذف بسته نقشه آفلاین انجام نشد.");}
  };
  const clearOfflineMapTiles=async()=>{
    if(!window.confirm("تمام نقشه‌های دانلودشده این دستگاه پاک شوند؟ برنامه‌های سفر و مسیرهای ذخیره‌شده حذف نمی‌شوند."))return;
    try{await clearOfflineTilePacks(window.localStorage);setOfflineTilePacks([]);setOfflineTileProgress(null);setNotice("کاشی‌ها و فایل‌های نقشه آفلاین از این دستگاه پاک شدند؛ برنامه‌های سفر دست‌نخورده باقی ماندند.");}
    catch{setNotice("پاک‌سازی نقشه‌های آفلاین انجام نشد.");}
  };
  const saveOfflineTrip=()=>{
    const bundle=createTripBundle();if(!bundle)return;
    try{
      const saved=saveOfflineMapPackage(window.localStorage,bundle);
      setOfflinePackages(saved);
      setNotice("بسته سفر روی همین دستگاه ذخیره شد: "+bundle.places.length.toLocaleString("fa-IR")+" مکان و "+(routeCoordinates.length>1?"مسیر محاسبه‌شده":"بدون مسیر")+"؛ اطلاعات سفر ذخیره شد؛ نقشه پایه و جزئیات آفلاین از بخش دانلود نقشه قابل دریافت است.");
    }catch(error){setNotice(error instanceof Error?error.message:"ذخیره بسته سفر ناموفق بود.");}
  };
  const saveCloudTrip=async()=>{
    if(!supabase){setNotice("اتصال حساب کاربری برای ذخیره ابری پیکربندی نشده است.");return;}
    setCloudTripsLoading(true);
    try{
      const session=await supabase.auth.getSession();
      const userId=session.data.session?.user?.id;
      if(!userId){setNotice("برای ذخیره و همگام‌سازی برنامه سفر، ابتدا وارد حساب کاربری شو.");return;}
      const bundle=createTripBundle();if(!bundle)return;
    const snapshot=normalizeCloudTripSnapshot({bundle,routeStops,routeMode,routePreferences:{
      trafficStrategy:routeTrafficStrategy,avoidTolls,avoidHighways,avoidTrafficZone,avoidOddEvenZone,
      truckHeight,truckWidth,truckLength,truckWeight,scheduleDateTime:routeScheduleDateTime,scheduleType:routeScheduleType
    }});
    if(!snapshot){setNotice("اطلاعات برنامه سفر معتبر نیست و ذخیره نشد.");return;}
      const {error}=await supabase.from("user_map_trips").upsert({
        user_id:userId,trip_key:snapshot.bundle.id,title:snapshot.bundle.title,trip_snapshot:snapshot,updated_at:new Date().toISOString()
      },{onConflict:"user_id,trip_key"});
      if(error)throw error;
      setCloudTrips(current=>mergeCloudTrips(current,[snapshot]));
      setNotice("برنامه سفر در حساب کاربری ذخیره شد و پس از ورود در دستگاه‌های دیگر نیز در دسترس خواهد بود.");
    }catch{
      setNotice("ذخیره ابری سفر ناموفق بود؛ بسته محلی همچنان قابل استفاده است.");
    }finally{setCloudTripsLoading(false);}
  };
  const restoreCloudTrip=(trip:CloudTripSnapshot)=>{
    restoreOfflineTrip(trip.bundle as OfflineMapPackage<MapPlace>);
    setRouteStops(trip.routeStops.map(stop=>({...stop})));
    setRouteMode(trip.routeMode);
    setRouteTrafficStrategy(trip.routePreferences.trafficStrategy);
    setAvoidTolls(trip.routePreferences.avoidTolls);
    setAvoidHighways(trip.routePreferences.avoidHighways);
    setAvoidTrafficZone(trip.routePreferences.avoidTrafficZone);
    setAvoidOddEvenZone(trip.routePreferences.avoidOddEvenZone);
    setTruckHeight(trip.routePreferences.truckHeight);
    setTruckWidth(trip.routePreferences.truckWidth);
    setTruckLength(trip.routePreferences.truckLength);
    setTruckWeight(trip.routePreferences.truckWeight);
    setRouteScheduleDateTime(trip.routePreferences.scheduleDateTime);
    setRouteScheduleType(trip.routePreferences.scheduleType);
    setNotice("برنامه سفر از حساب کاربری بازیابی شد؛ مسیر، توقفگاه‌ها و ترجیحات سفر بارگذاری شدند.");
  };
  const deleteCloudTrip=async(trip:CloudTripSnapshot)=>{
    if(!supabase)return;
    const session=await supabase.auth.getSession();const userId=session.data.session?.user?.id;
    if(!userId){setNotice("برای حذف برنامه سفر ابری باید وارد حساب کاربری باشی.");return;}
    try{
      const {error}=await supabase.from("user_map_trips").delete().eq("user_id",userId).eq("trip_key",trip.bundle.id);
      if(error)throw error;
      setCloudTrips(current=>current.filter(item=>item.bundle.id!==trip.bundle.id));
      setNotice("برنامه سفر از حساب کاربری حذف شد.");
    }catch{setNotice("حذف برنامه سفر ابری انجام نشد؛ دوباره تلاش کن.");}
  };
  const restoreOfflineTrip=(bundle:OfflineMapPackage<MapPlace>)=>{
    setOfflinePlaces(bundle.places||[]);
    setCategoryFilter(bundle.categories||[]);
    setFavoritesOnly(false);
    setRouteStart(bundle.route?.start?{...bundle.route.start,label:bundle.route.start.label||"مبدأ ذخیره‌شده"}:null);
    setRouteEnd(bundle.route?.end?{...bundle.route.end,label:bundle.route.end.label||"مقصد ذخیره‌شده"}:null);
    const savedRoute=bundle.route;
    if(savedRoute&&Array.isArray(savedRoute.coordinates)&&savedRoute.coordinates.length>1){
      setRouteCoordinates(savedRoute.coordinates);
      setRouteInfo({distance:savedRoute.distance||0,time:savedRoute.time||0,steps:savedRoute.steps||[],maneuvers:savedRoute.maneuvers||[]});
      mapRef.current?.getSource("kojachee-route")?.setData({type:"FeatureCollection",features:[{type:"Feature",properties:{offline:true},geometry:{type:"LineString",coordinates:savedRoute.coordinates}}]});
    }
    mapRef.current?.flyTo({center:[bundle.center.lon,bundle.center.lat],zoom:bundle.center.zoom,duration:550});
    setNotice("بسته سفر بازیابی شد؛ "+bundle.places.length.toLocaleString("fa-IR")+" مکان ذخیره‌شده در دسترس است. برای راهنمای صوتی زنده به GPS و اتصال سرویس مسیریابی نیاز داری.");
  };
  const deleteOfflineTrip=(id:string)=>{
    const saved=removeOfflineMapPackage<MapPlace>(window.localStorage,id);
    setOfflinePackages(saved);
    if(!saved.length)setOfflinePlaces([]);
    setNotice("بسته سفر از حافظه این دستگاه حذف شد.");
  };
  const modeName=modes.find(item=>item.id===routeMode)?.label||"رانندگی";
  const selectedNeshanDistance=selected?readPlaceMetric(selected.tags||[],"neshan_distance_m"):null;
  const selectedNeshanDuration=selected?readPlaceMetric(selected.tags||[],"neshan_duration_s"):null;
  useEffect(()=>{const map=mapRef.current;if(map&&mapReady&&map.getLayer("kojachee-route-line"))map.setPaintProperty("kojachee-route-line","line-color",mapSettings.routeColor);},[mapSettings.routeColor,mapReady]);
  useEffect(()=>{const map=mapRef.current,lib=mapLibrary.current;if(!map||!mapReady||!lib)return;reportMarkers.current.forEach(marker=>marker.remove());reportMarkers.current=[];mapReports.filter(report=>report.status==="verified"&&new Date(report.expires_at).getTime()>Date.now()).forEach(report=>{const type=mapReportTypes.find(item=>item.id===report.report_type);const element=document.createElement("button");element.type="button";element.className="kojachee-report-marker";element.textContent=type?.icon||"⚑";element.setAttribute("aria-label",report.title);element.addEventListener("click",event=>{event.stopPropagation();setNotice((report.title||"گزارش مسیر")+(report.description?" — "+report.description:"")+" · گزارش تأییدشده کاربران");});const marker=new lib.Marker({element,anchor:"center"}).setLngLat([Number(report.longitude),Number(report.latitude)]).addTo(map);reportMarkers.current.push(marker);});return()=>{reportMarkers.current.forEach(marker=>marker.remove());reportMarkers.current=[];};},[mapReports,mapReady]);

  return <section className={"kojachee-map-workspace kojachee-map-app "+(adminMode?"kojachee-map-admin":"")}>
    <div className="kojachee-map-heading">
      <div><span className="kojachee-map-brand-mark"><Compass size={15}/> KOJACHEE MAP</span><span className="eyebrow">{adminMode?"مدیریت داده‌های مکانی":"سفر هوشمند با کجاچی"}</span><h2>{adminMode?"مرکز مدیریت نقشه":"نقشه و مسیریاب کجاچی"}</h2><p>{adminMode?"مکان‌ها را روی نقشه انتخاب کن، مختصات را ثبت کن و اطلاعات گردشگری و خدمات سفر را مدیریت کن.":"نقشه زنده، جست‌وجوی مکان، مسیر سفر و نقاط کاربردی را یک‌جا ببین."}</p></div>{!adminMode&&<div className="kojachee-map-provenance" role="note"><span>پوسته نقشه: {useNeshanMap?"نشان":"OpenFreeMap"}</span><span>داده مکان‌ها: بانک کجاچی + OpenStreetMap</span><small>پوشش و تازگی نقاط آزاد به محدوده و منبع داده بستگی دارد؛ ترافیک زنده فقط پس از تأیید اتصال سرویس اعلام می‌شود.</small></div>}
      <div className="kojachee-map-world-tabs" role="tablist"><button type="button" className={!world?"active":""} onClick={()=>setWorld(false)}><MapIcon size={16}/> نقشه ایران</button><button type="button" className={world?"active":""} onClick={()=>setWorld(true)}><Globe2 size={16}/> نقشه جهان</button></div>
    </div>
    <div className="kojachee-map-toolbar">
      <form className="kojachee-map-search kojachee-map-search-overlay" onSubmit={searchMap} aria-busy={searching}><Search size={17}/><input aria-label="جست‌وجوی شهر، مکان یا نشانی" value={searchText} onChange={event=>setSearchText(event.target.value)} placeholder={world?"جست‌وجوی شهر یا مکان در جهان":"جست‌وجوی شهر، جاذبه یا نشانی در ایران"}/>{searchText&&<button type="button" className="kojachee-map-search-clear" aria-label="پاک‌کردن جست‌وجو" onClick={()=>{setSearchText("");setSearchResults([]);}}> <X size={15}/> </button>}<button type="submit" disabled={searching}>{searching?"در حال جست‌وجو…":"جست‌وجو"}</button></form>
      {recentSearches.length>0&&<div className="kojachee-map-recent-searches" aria-label="جست‌وجوهای اخیر"><span>اخیر:</span>{recentSearches.slice(0,5).map(term=><button type="button" key={term} onClick={()=>setSearchText(term)}>{term}</button>)}<button type="button" aria-label="پاک‌کردن جست‌وجوهای اخیر" onClick={()=>setRecentSearches([])}>پاک‌کردن</button></div>}
      
      <button type="button" className="kojachee-map-tool" onClick={locateMe}><LocateFixed size={17}/> موقعیت من</button>
      {!adminMode&&<button type="button" className="kojachee-map-tool" onClick={()=>{setAirQualityOpen(true);void loadAirQuality();}} disabled={airQualityLoading}><Wind size={17}/> کیفیت هوای محدوده</button>}
      {adminMode&&<button type="button" className={"kojachee-map-tool "+(editMode?"active":"")} onClick={()=>{setEditMode(value=>!value);setFormOpen(false);}}><Pencil size={16}/> {editMode?"خروج از ویرایش":"حالت ویرایش نقشه"}</button>}
      <button type="button" className="kojachee-map-tool" onClick={()=>{setShowLayers(value=>!value);setMapPanelOpen(false);setCategoryPanelOpen(false);}}><Layers3 size={17}/> لایه‌ها</button>
      <button type="button" className="kojachee-map-tool" onClick={()=>{const center=mapRef.current?.getCenter();setMapPointMenu(null);setShowLayers(false);setMapPanelOpen(false);setCategoryPanelOpen(false);setReportPoint(gpsPoint|| (center?{lat:center.lat,lon:center.lng,label:"محدوده فعلی نقشه"}:null));setReportOpen(true);}}><Flag size={16}/> گزارش مسیر / اصلاح نقشه</button>
      <button type="button" className="kojachee-map-tool" onClick={()=>void refreshMapData()} disabled={refreshingMap||searching}><RefreshCw className={refreshingMap?"kojachee-map-refreshing":""} size={16}/> {refreshingMap?"در حال به‌روزرسانی…":"به‌روزرسانی داده‌ها"}</button>
      {adminMode&&<button type="button" className="kojachee-map-tool" onClick={()=>setShowReportQueue(value=>!value)}><ShieldCheck size={16}/> گزارش‌های کاربران ({mapReports.filter(report=>report.status==="pending").length.toLocaleString("fa-IR")})</button>}
    </div>
    <div className="kojachee-map-freshness"><span><i/> بانک کجاچی و گزارش‌های تأییدشده</span><small>آخرین تازه‌سازی: {mapDataUpdatedAt?new Date(mapDataUpdatedAt).toLocaleTimeString("fa-IR",{hour:"2-digit",minute:"2-digit"}):"هنوز انجام نشده"}</small></div>
    {searchResults.length>0&&<div className="kojachee-map-search-results">{searchResults.map((result,index)=><article key={index}><span>{result.label}</span><button type="button" onClick={()=>{mapRef.current?.flyTo({center:[result.lon,result.lat],zoom:14,duration:600});setSearchResults([]);}}>نمایش</button><button type="button" onClick={()=>setRoutePoint("start",result)}>مبدأ</button><button type="button" onClick={()=>setRoutePoint("end",result)}>مقصد</button><button type="button" onClick={()=>{setRouteStops(current=>[...current,result]);setSearchResults([]);}}>توقف</button></article>)}</div>}
    {showLayers&&<section className="kojachee-map-layers kojachee-map-layer-drawer" aria-label="انتخاب لایه نمایشی"><div className="kojachee-map-layer-heading"><div><b>نمای نقشه</b><small>سبک نمایش و اطلاعات سفر</small></div><button type="button" onClick={()=>setShowLayers(false)} aria-label="بستن لایه‌ها"><X size={17}/></button></div>
      <div className="kojachee-map-view-toggle"><button type="button" className={!mapView3D?"selected":""} onClick={()=>{setMapView3D(false);mapRef.current?.easeTo({pitch:0,bearing:0,duration:450});}}>۲بعدی</button><button type="button" className={mapView3D?"selected":""} onClick={()=>{setMapView3D(true);mapRef.current?.easeTo({pitch:52,bearing:-12,duration:650});}}>۳بعدی</button></div>
      <div className="kojachee-map-layer-grid">
        <button type="button" className={mapVisualLayer==="luxury"?"selected featured kojachee-map-luxury-layer": "kojachee-map-luxury-layer"} onClick={()=>{setMapVisualLayer("luxury");setBaseStyle("positron");setMapView3D(false);setCategoryFilter(["tourism","nature","camping","viewpoint","accommodation","picnic_site","historical","park","entertainment","garden","services"]);setFavoritesOnly(false);setShowLayers(false);mapRef.current?.easeTo({pitch:0,bearing:0,duration:500});setNotice("نمای روشن و مینیمال نقشه کجاچی فعال شد.");}}><Compass size={19}/><b>نمای روشن کجاچی</b><small>نقشه سفید و خوانا با جزئیات طبیعت‌محور</small></button>
        <button type="button" className={mapVisualLayer==="kojachee"?"selected featured":""} onClick={()=>{const layerCategories=["tourism","nature","camping","viewpoint","accommodation","picnic_site","historical","park","entertainment","garden","services"];setMapVisualLayer("kojachee");setBaseStyle("liberty");setCategoryFilter(layerCategories);setExternalPlaces([]);setFavoritesOnly(false);setShowLayers(false);void findNearbyOSM(layerCategories);}}><Mountain size={19}/><b>گردشگری کجاچی</b><small>جاذبه‌ها، طبیعت و کمپ</small></button>
        <button type="button" className={mapVisualLayer==="streets"?"selected":""} onClick={()=>{setMapVisualLayer("streets");setBaseStyle("liberty");setCategoryFilter([]);setShowLayers(false);setNotice("نمای خیابان‌ها فعال شد؛ معابر اصلی با رنگ و ضخامت برجسته نمایش داده می‌شوند.");}}><MapIcon size={19}/><b>خیابان‌ها</b><small>معابر برجسته و خوانا</small></button>
        <button type="button" className={mapVisualLayer==="terrain"?"selected":""} onClick={()=>{setMapVisualLayer("terrain");setBaseStyle("fiord");setCategoryFilter([]);setMapView3D(true);setShowLayers(false);mapRef.current?.easeTo({pitch:62,bearing:-12,duration:650});setNotice("نمای عوارض زمین فعال شد؛ در صورت دسترسی به داده ارتفاع، برجستگی کوه‌ها و دره‌ها به‌صورت سه‌بعدی نمایش داده می‌شود.");}}><Mountain size={19}/><b>عوارض زمین</b><small>سایه‌روشن و برجستگی ارتفاعی</small></button>
        <button type="button" className={mapVisualLayer==="vegetation"?"selected":""} onClick={()=>{setMapVisualLayer("vegetation");setBaseStyle("fiord");setCategoryFilter([]);setFavoritesOnly(false);setShowLayers(false);setNotice("پوشش گیاهی واقعی محدوده در حال دریافت است.");}}><Trees size={19}/><b>پوشش گیاهی</b><small>پهنه‌های سبز تفکیک‌شده</small></button>
        <button type="button" className={mapVisualLayer==="transit"?"selected":""} onClick={()=>{const transitCategories=["taxi","bus_stop","bus_station","transport","airport","railway","train_station","metro_entrance","ferry"];setMapVisualLayer("transit");setBaseStyle("positron");setCategoryFilter(transitCategories);setFavoritesOnly(false);setShowLayers(false);setCategoryPanelOpen(false);setMapPanelOpen(false);void findNearbyOSM(transitCategories);setNotice("حمل‌ونقل عمومی محدوده در حال بارگذاری است؛ تاکسی، اتوبوس، پایانه، فرودگاه، راه‌آهن و مترو با نمادهای تفکیک‌شده نمایش داده می‌شوند. برای دیدن خطوط اتوبوس، شهر را بزرگ‌نمایی کن؛ پوشش خطوط به داده‌های ثبت‌شده OSM وابسته است.");}}><Navigation size={19}/><b>حمل‌ونقل عمومی</b><small>تاکسی، اتوبوس، قطار و فرودگاه</small></button>
        <button type="button" className={mapVisualLayer==="metro"?"selected":""} onClick={()=>{setMapVisualLayer("metro");setBaseStyle("positron");setCategoryFilter(["metro_entrance"]);setFavoritesOnly(false);setShowLayers(false);void findNearbyOSM(["metro_entrance"]);setNotice("ورودی‌ها و خطوط مترو در محدوده نقشه در حال بارگذاری هستند.");}}><Navigation size={19}/><b>مترو و خطوط</b><small>ورودی، ایستگاه و رنگ خطوط</small></button>
        <button type="button" className={mapVisualLayer==="minimal"?"selected":""} onClick={()=>{setMapVisualLayer("minimal");setBaseStyle("positron");setCategoryFilter([]);setShowLayers(false);setMapView3D(false);mapRef.current?.easeTo({pitch:0,bearing:0,duration:400});}}><Layers3 size={19}/><b>مینیمال و روزمره</b><small>روشن و خلوت</small></button>
        <button type="button" className={mapVisualLayer==="protected"?"selected":""} onClick={()=>{setMapVisualLayer("protected");setBaseStyle("positron");setCategoryFilter([]);setShowLayers(false);setMapView3D(false);mapRef.current?.easeTo({pitch:0,duration:350});setNotice("مناطق حفاظت‌شده و پارک‌های طبیعی در حال دریافت هستند.");}}><Trees size={19}/><b>مناطق حفاظت‌شده</b><small>پارک ملی و ذخیره‌گاه طبیعی</small></button>
        <button type="button" className={mapVisualLayer==="trails"?"selected":""} onClick={()=>{setMapVisualLayer("trails");setBaseStyle("liberty");setCategoryFilter([]);setShowLayers(false);setMapView3D(false);mapRef.current?.easeTo({pitch:0,duration:350});setNotice("مسیرهای پیاده‌روی و راه‌های طبیعت‌گردی در حال دریافت هستند.");}}><Mountain size={19}/><b>مسیرهای طبیعت‌گردی</b><small>راه‌های پیاده، پاکوب و مسیرهای ثبت‌شده</small></button>
        <button type="button" className={mapVisualLayer==="satellite"?"selected":""} onClick={()=>{setMapVisualLayer("satellite");setBaseStyle("liberty");setCategoryFilter([]);setShowLayers(false);setMapView3D(false);mapRef.current?.easeTo({pitch:0,duration:350});setNotice("تصویر ماهواره‌ای در حال بارگذاری است.");}}><Satellite size={19}/><b>ماهواره‌ای</b><small>تصویر واقعی سطح زمین</small></button>
        <button type="button" className={mapVisualLayer==="topographic"?"selected":""} onClick={()=>{setMapVisualLayer("topographic");setBaseStyle("positron");setCategoryFilter([]);setShowLayers(false);setMapView3D(false);mapRef.current?.easeTo({pitch:0,duration:350});setNotice("نقشه توپوگرافی و خطوط پستی‌وبلندی در حال بارگذاری است.");}}><Mountain size={19}/><b>توپوگرافی</b><small>پستی‌وبلندی و شبکه طبیعی</small></button>
        <button type="button" className={mapVisualLayer==="dark"?"selected":""} onClick={()=>{setMapVisualLayer("dark");setBaseStyle("dark");setCategoryFilter([]);setShowLayers(false);}}><Globe2 size={19}/><b>شب</b><small>تیره و کم‌نور</small></button>
      </div>
      {useNeshanMap&&<div className="kojachee-map-neshan-live-toggles"><b>اطلاعات زنده نشان</b><label><input type="checkbox" checked={neshanTrafficEnabled} onChange={event=>setNeshanTrafficEnabled(event.target.checked)}/> ترافیک زنده</label><label><input type="checkbox" checked={neshanPoiEnabled} onChange={event=>setNeshanPoiEnabled(event.target.checked)}/> مکان‌های مهم</label></div>}
      <div className="kojachee-map-layer-note">{visualLayerNotice||"هر لایه، داده و نمادگذاری اختصاصی خود را دارد؛ با انتخاب لایه، نقشه روی همان موضوع متمرکز می‌شود."}</div>
      <div className="kojachee-map-layer-category"><b>دسته‌های مکان</b><button type="button" onClick={()=>{setCategoryFilter([]);setFavoritesOnly(false);}}>همه</button></div>
      <div className="kojachee-map-layer-chips">{customCategories.map(({id,label,icon:emoji})=><button type="button" key={id} className={categoryFilter.includes(id)?"selected":""} onClick={()=>{setFavoritesOnly(false);toggleCategory(id);}}>{emoji} {label} {categoryCount[id]?<small>{categoryCount[id]}</small>:null}</button>)}</div>
      <button type="button" className="kojachee-map-discover" onClick={()=>void findNearbyOSM()} disabled={searching}>{searching?"در حال جست‌وجو…":"کشف مکان‌های اطراف"}</button></section>}
    {categoryPanelOpen&&!adminMode&&<section className="kojachee-map-category-drawer" aria-label="دسته‌بندی مکان‌ها"><div><b>دسته‌بندی مکان‌ها</b><button type="button" onClick={()=>setCategoryPanelOpen(false)} aria-label="بستن دسته‌ها"><X size={17}/></button></div><p>دسته‌های موردنیاز را انتخاب کن؛ نقاط همان گروه روی نقشه نمایش داده می‌شوند.</p><div className="kojachee-map-layer-chips">{customCategories.map(({id,label,icon})=><button type="button" key={id} className={categoryFilter.includes(id)?"selected":""} onClick={()=>{setFavoritesOnly(false);toggleCategory(id);}}>{icon} {label}{categoryCount[id]?<small>{categoryCount[id]}</small>:null}</button>)}</div><button type="button" className="kojachee-map-discover" disabled={searching||categoryFilter.length===0} onClick={()=>{void findNearbyOSM();setCategoryPanelOpen(false);}}>{searching?"در حال دریافت…":"نمایش مکان‌های انتخاب‌شده"}</button><button type="button" className="kojachee-map-category-clear" onClick={()=>{setCategoryFilter([]);setExternalPlaces([]);setFavoritesOnly(false);}}>پاک‌کردن فیلترها</button></section>}
    {editMode&&adminMode&&<div className="kojachee-map-edit-hint"><Pencil size={16}/> روی نقطه دلخواه نقشه بزن تا مختصات همان مکان در فرم ثبت شود؛ سپس «افزودن مکان» را انتخاب کن.</div>}
    {world&&<div className="kojachee-map-world-note"><Globe2 size={18}/> نمای پایه جهان فعال است؛ بانک مکان‌ها، لایه‌های محلی و مسیرهای جهانی در فاز توسعه بعدی تکمیل می‌شوند.</div>}
    <div className="kojachee-map-main" style={{gridTemplateColumns:`${mapSettings.panelWidth}px minmax(0,1fr)`}}>
      <div className="kojachee-map-canvas-wrap" data-map-layer={mapVisualLayer} style={{height:mapSettings.mapHeight}}>
        <div ref={mapElement} className="kojachee-map-canvas" aria-label="نقشه تعاملی کجاچی"/>
        {!adminMode&&<div className="kojachee-map-float-ui" dir="rtl">

          <div className="kojachee-map-provenance-float" role="note"><b>پوسته: {useNeshanMap?"نشان":"OpenFreeMap"}</b><span>مکان‌ها: بانک کجاچی + OpenStreetMap</span><small>پوشش نقاط و ترافیک زنده به اتصال و منبع داده وابسته است.</small></div>
          <div className="kojachee-map-float-top" aria-label="محدوده نقشه">
            <div className="kojachee-map-world-switch"><button type="button" className={!world?"active":""} onClick={()=>setWorld(false)}>ایران</button><button type="button" className={world?"active":""} onClick={()=>setWorld(true)}>جهان</button></div>
          </div>
        </div>}
        {!adminMode&&<div className="kojachee-map-right-tools" aria-label="ابزارهای اصلی نقشه">
          <button type="button" className="kojachee-map-icon-button kojachee-map-north-reset" title="بازگشت به حالت شمالی" aria-label="بازگشت به حالت شمالی" onClick={()=>{const map=mapRef.current;if(!map)return;map.easeTo({bearing:0,pitch:0,duration:450});setNotice("جهت نقشه به سمت شمال تنظیم شد.");}}><Compass size={20}/></button>
          <button type="button" className={"kojachee-map-icon-button "+(showLayers?"active":"")} title="لایه‌های نقشه" aria-label="لایه‌های نقشه" aria-pressed={showLayers} onClick={()=>{setShowLayers(value=>!value);setMapPanelOpen(false);setCategoryPanelOpen(false);}}><Layers3 size={20}/></button>
          <button type="button" className={"kojachee-map-icon-button "+(mapPanelOpen?"active":"")} title="مسیریابی" aria-label="مسیریابی" aria-pressed={mapPanelOpen} onClick={()=>{setMapPanelOpen(true);setShowLayers(false);setCategoryPanelOpen(false);}}><RouteIcon size={20}/></button>
          <button type="button" className={"kojachee-map-icon-button "+(followLocation?"active":"")} title="موقعیت من" aria-label="موقعیت من" onClick={locateMe}><LocateFixed size={20}/></button>
          <button type="button" className="kojachee-map-icon-button" title="کیفیت هوای محدوده" aria-label="کیفیت هوای محدوده" aria-expanded={airQualityOpen} onClick={()=>{setAirQualityOpen(true);void loadAirQuality();}}><Wind size={19}/></button>
          <button type="button" className={"kojachee-map-icon-button "+(followLocation?"active":"")} title="دنبال‌کردن موقعیت زنده" aria-label="دنبال‌کردن موقعیت زنده" aria-pressed={followLocation} onClick={()=>{const next=!followLocation;setFollowLocation(next);followLocationRef.current=next;if(next&&gpsPoint)mapRef.current?.easeTo({center:[gpsPoint.lon,gpsPoint.lat],zoom:Math.max(mapRef.current.getZoom(),15),duration:350});setNotice(next?"دوربین نقشه موقعیت زنده را دنبال می‌کند.":"دنبال‌کردن خودکار موقعیت خاموش شد.");}}><Navigation2 size={19}/></button>
          <div className="kojachee-map-zoom-inline" aria-label="کنترل بزرگ‌نمایی نقشه">
            <button type="button" onClick={()=>mapRef.current?.zoomIn()} aria-label="بزرگ‌نمایی" title="بزرگ‌نمایی"><Plus size={18}/></button>
            <button type="button" onClick={()=>mapRef.current?.zoomOut()} aria-label="کوچک‌نمایی" title="کوچک‌نمایی"><Minus size={18}/></button>
          </div>
        </div>}
        {!mapReady&&!mapError&&<div className="kojachee-map-loading">در حال بارگذاری نقشه زنده…</div>}
        {mapError&&<div className="kojachee-map-error"><AlertCircle/><span>{mapError}</span><button type="button" className="kojachee-map-retry" onClick={()=>{setMapReady(false);setMapError("");setMapRetryCount(count=>count+1);}}>تلاش دوباره</button></div>}
        {adminMode&&<div className="kojachee-map-zoom" aria-label="کنترل بزرگ‌نمایی نقشه"><button type="button" onClick={()=>mapRef.current?.zoomIn()} aria-label="بزرگ‌نمایی" title="بزرگ‌نمایی"><Plus/></button><button type="button" onClick={()=>mapRef.current?.zoomOut()} aria-label="کوچک‌نمایی" title="کوچک‌نمایی"><Minus/></button></div>}
        {adminMode&&<button className="kojachee-map-add-floating" type="button" onClick={openNewPlace}><Plus size={17}/> افزودن مکان</button>}
        {gpsPoint&&<div className="kojachee-map-gps-chip"><span className="kojachee-live-status-dot"/> {gpsLive?"موقعیت زنده فعال":"آخرین موقعیت ثبت‌شده"} · دقت {gpsAccuracy?Math.round(gpsAccuracy).toLocaleString("fa-IR")+" متر":"نامشخص"}{gpsSpeed!==null?" · سرعت GPS "+Math.round(gpsSpeed).toLocaleString("fa-IR")+" کیلومتر/ساعت":""}</div>}{gpsStatus==="error"&&<button type="button" className="kojachee-map-gps-retry" onClick={()=>void locateMe()}>تلاش مجدد مکان‌یابی</button>}
         {mapPointMenu&&<div className="kojachee-map-point-menu" dir="rtl"><b>نقطه انتخاب‌شده</b><small>{mapPointMenu.label} · {coordinateLabel(mapPointMenu)}</small><div><button type="button" onClick={()=>{invalidateCalculatedRoute("مبدأ تغییر کرد؛ مقصد را انتخاب و دوباره مسیریابی کن.");setRouteStart(mapPointMenu);setRoutePick("end");setMapPanelOpen(true);setMapPointMenu(null);setNotice("نقطه به‌عنوان مبدأ ثبت شد؛ مقصد را انتخاب کن.");}}>ثبت به‌عنوان مبدأ</button><button type="button" onClick={()=>{invalidateCalculatedRoute("مقصد تغییر کرد؛ مسیر قبلی پاک شد.");setRouteEnd(mapPointMenu);setRoutePick(null);setMapPanelOpen(true);setMapPointMenu(null);setNotice("نقطه به‌عنوان مقصد ثبت شد.");}}>ثبت به‌عنوان مقصد</button><button type="button" onClick={()=>{invalidateCalculatedRoute("توقفگاه جدید اضافه شد؛ مسیر قبلی پاک شد.");addRouteStop(mapPointMenu);setMapPointMenu(null);setNotice("نقطه به‌عنوان توقفگاه مسیر اضافه شد.");}}>ثبت به‌عنوان توقفگاه</button><button type="button" onClick={()=>{setReportPoint(mapPointMenu);setReportOpen(true);setMapPointMenu(null);}}>گزارش این نقطه</button><button type="button" onClick={()=>setMapPointMenu(null)}>بستن</button></div></div>}
         {navigationActive&&<div className="kojachee-map-voice-navigation-banner" dir="rtl"><div className="kojachee-map-navigation-symbol"><Navigation size={20}/></div><div className="kojachee-map-navigation-copy"><small>راهنمای زنده مسیر · {modeName}</small><b>{navigationCurrent||"در مسیر حرکت کن"}</b></div><button type="button" aria-label={navigationMuted?"فعال‌کردن صدا":"بی‌صدا کردن"} onClick={()=>{const next=!navigationMuted;setNavigationMuted(next);navigationMutedRef.current=next;if(next&&"speechSynthesis" in window)window.speechSynthesis.cancel();else speakPersian(navigationCurrent);}}>{navigationMuted?<VolumeX size={19}/>:<Volume2 size={19}/>}</button><button type="button" className="end" onClick={stopVoiceNavigation}>پایان</button></div>}
         {airQualityOpen&&<div className="kojachee-map-air-quality" dir="rtl"><div className="kojachee-map-air-head"><b><Wind size={17}/> کیفیت هوای محدوده</b><button type="button" aria-label="بستن کیفیت هوا" onClick={()=>setAirQualityOpen(false)}><X size={17}/></button></div>{airQualityLoading?<p>در حال دریافت برآورد کیفیت هوا…</p>:airQuality?<><div className="kojachee-map-aqi"><strong>{airQuality.aqi??"—"}</strong><span>شاخص کیفیت هوا (AQI) · طبقه‌بندی فارسی</span><b>{airQuality.aqi===null?"نامشخص":airQuality.aqi<=50?"پاک":airQuality.aqi<=100?"سالم":airQuality.aqi<=150?"ناسالم برای گروه‌های حساس":airQuality.aqi<=200?"ناسالم":airQuality.aqi<=300?"بسیار ناسالم":"خطرناک"}</b></div><div className="kojachee-map-aqi-scale"><span>۰–۵۰ پاک</span><span>۵۱–۱۰۰ سالم</span><span>۱۰۱–۱۵۰ حساس</span><span>۱۵۱–۲۰۰ ناسالم</span><span>۲۰۱–۳۰۰ بسیار ناسالم</span><span>۳۰۱–۵۰۰ خطرناک</span></div><div className="kojachee-map-pollutants"><span>PM2.5 <b>{airQuality.pm25??"—"} µg/m³</b></span><span>PM10 <b>{airQuality.pm10??"—"} µg/m³</b></span><span>اوزون <b>{airQuality.ozone??"—"} µg/m³</b></span><span>NO₂ <b>{airQuality.no2??"—"} µg/m³</b></span></div><small>برآورد مدل CAMS/Open-Meteo · {new Date(airQuality.time).toLocaleString("fa-IR")} · نه اندازه‌گیری مستقیم ایستگاه</small></>:<p>داده فعلاً در دسترس نیست.</p>}</div>}
      </div>
      <aside className={"kojachee-map-side "+(mapPanelOpen?"is-open":"is-closed")} style={{maxHeight:mapSettings.mapHeight}}>
        <button type="button" className="kojachee-map-sheet-handle" onPointerDown={event=>{sheetPointerStart.current=event.clientY;sheetDragged.current=false;event.currentTarget.setPointerCapture(event.pointerId);}} onPointerUp={event=>{const start=sheetPointerStart.current;sheetPointerStart.current=null;if(start===null)return;const delta=event.clientY-start;if(Math.abs(delta)>22){sheetDragged.current=true;setMapPanelOpen(delta<0);}}} onPointerCancel={()=>{sheetPointerStart.current=null;}} onClick={()=>{if(sheetDragged.current){sheetDragged.current=false;return;}setMapPanelOpen(value=>!value);}} aria-label={mapPanelOpen?"جمع‌کردن پنل دسترسی":"بازکردن پنل دسترسی"}><span/><span className="kojachee-map-sheet-handle-label">{mapPanelOpen?"برای بستن به پایین بکشید":"برای دسترسی به ابزارها به بالا بکشید"}</span></button>
        <button type="button" className="kojachee-map-panel-close" onClick={()=>setMapPanelOpen(false)} aria-label="بستن پنل"><X size={18}/></button>
        <div className="kojachee-map-side-head"><div><b>دسترسی سریع و ابزارهای نقشه</b><small>{loadingPlaces?"در حال دریافت مکان‌ها…":visiblePlaces.length.toLocaleString("fa-IR")+" مکان و نقطه نقشه"}</small></div><button type="button" className="kojachee-map-settings-toggle" onClick={()=>{setMapPanelOpen(true);setMapSettingsOpen(value=>!value);}}><Layers3 size={15}/> تنظیمات</button></div>
        {mapSettingsOpen&&<div className="kojachee-map-settings-panel"><b>تنظیمات نقشه</b>
          <label className="kojachee-map-style-select">پوسته پایه<select value={baseStyle} onChange={event=>setBaseStyle(event.target.value)}><option value="liberty">استاندارد</option><option value="bright">روشن</option><option value="positron">مینیمال</option><option value="fiord">طبیعت</option></select></label>
          {adminMode&&<div className="kojachee-map-neshan-provider-settings"><b>اتصال نقشه رسمی نشان</b><label>ارائه‌دهنده نقشه<select value={mapSettings.mapProvider||"openfreemap"} onChange={event=>setMapSettings((v:any)=>({...v,mapProvider:event.target.value}))}><option value="openfreemap">OpenFreeMap · جهانی</option><option value="neshan">نقشه رسمی نشان · ایران</option></select></label>{mapSettings.mapProvider==="neshan"&&<><label>کلید Web نشان<input type="password" autoComplete="new-password" value={mapSettings.neshanWebKey||""} onChange={event=>setMapSettings((v:any)=>({...v,neshanWebKey:event.target.value}))} placeholder="کلید Web نشان"/></label><small>کلید Web را از پنل نشان بساز و دسترسی دامنه را روی tmehranz.github.io محدود کن. کلید Service خصوصی را اینجا وارد نکن. تا زمان درج کلید معتبر و ذخیره تنظیمات، نقشه جهانی OpenFreeMap نمایش داده می‌شود.</small><small>برای راه‌اندازی کامل، دو کلید جدا لازم است: کلید Web برای نمایش نقشه و کلید Service برای جست‌وجو، مسیریابی و داده‌های مکانی. کلید Service فقط باید در Secrets سرور ذخیره شود.</small><div className="kojachee-map-neshan-setup-links"><a href="https://platform.neshan.org/" target="_blank" rel="noreferrer">دریافت کلیدهای نشان</a><a href="https://supabase.com/dashboard/project/istrgsypaozpyudpdkeg/functions/secrets" target="_blank" rel="noreferrer">تنظیم کلید خصوصی در Supabase</a></div><button type="button" className="kojachee-map-route-button" onClick={()=>void testNeshanServiceConnection()} disabled={neshanServiceTesting}>{neshanServiceTesting?"در حال آزمایش…":"آزمایش اتصال سرویس‌های نشان"}</button>{neshanServiceStatus&&<small role="status">{neshanServiceStatus}</small>}<label>پوسته نقشه نشان<select value={mapSettings.neshanStyle||"light"} onChange={event=>setMapSettings((v:any)=>({...v,neshanStyle:event.target.value}))}><option value="light">روشن</option><option value="monochrome_light">تک‌رنگ روشن</option><option value="pastel">پاستلی</option></select></label></>}</div>}

          {!adminMode&&<div className="kojachee-map-layer-chips">{customCategories.map(({id,label,icon})=><button type="button" key={id} className={categoryFilter.includes(id)?"selected":""} onClick={()=>toggleCategory(id)}>{icon} {label}</button>)}</div>}
          {adminMode&&<><label>ارتفاع نقشه ({mapSettings.mapHeight}px)<input type="range" min="300" max="620" step="10" value={mapSettings.mapHeight} onChange={event=>setMapSettings((v:any)=>({...v,mapHeight:Number(event.target.value)}))}/></label><label>عرض پنل کناری ({mapSettings.panelWidth}px)<input type="range" min="280" max="440" step="10" value={mapSettings.panelWidth} onChange={event=>setMapSettings((v:any)=>({...v,panelWidth:Number(event.target.value)}))}/></label><label>اندازه آیکون مکان‌ها ({mapSettings.markerSize}px)<input type="range" min="24" max="48" step="2" value={mapSettings.markerSize} onChange={event=>setMapSettings((v:any)=>({...v,markerSize:Number(event.target.value)}))}/></label><label>رنگ نشانگرها<input type="color" value={mapSettings.markerColor} onChange={event=>setMapSettings((v:any)=>({...v,markerColor:event.target.value}))}/></label><label>رنگ مسیر<input type="color" value={mapSettings.routeColor} onChange={event=>setMapSettings((v:any)=>({...v,routeColor:event.target.value}))}/></label><b>هویت بصری نقشه کجاچی</b>{([["background","پس‌زمینه"],["water","آب‌ها"],["green","فضای سبز"],["road","خیابان‌ها"],["majorRoad","راه‌های اصلی"],["building","ساختمان‌ها"],["text","متن و برچسب‌ها"]] as const).map(([key,label])=><label key={key}>{label}<input type="color" value={mapPalette[key]} onChange={event=>setMapSettings((v:any)=>({...v,palette:{...mapPalette,[key]:event.target.value}}))}/></label>)}<b>شخصی‌سازی دسته‌ها و آیکون‌ها</b>{categories.map(([id,defaultLabel,defaultIcon])=>{const item=mapSettings.categories?.find((entry:any)=>entry.id===id)||{id,label:defaultLabel,icon:defaultIcon,enabled:true};return <div className="kojachee-map-category-editor" key={id}><input aria-label="نام دسته" value={item.label} onChange={event=>setMapSettings((v:any)=>({...v,categories:v.categories.map((entry:any)=>entry.id===id?{...entry,label:event.target.value}:entry)}))}/><input aria-label="آیکون دسته" value={item.icon} maxLength={8} onChange={event=>setMapSettings((v:any)=>({...v,categories:v.categories.map((entry:any)=>entry.id===id?{...entry,icon:event.target.value}:entry)}))}/><label><input type="checkbox" checked={item.enabled!==false} onChange={event=>setMapSettings((v:any)=>({...v,categories:v.categories.map((entry:any)=>entry.id===id?{...entry,enabled:event.target.checked}:entry)}))}/> نمایش</label></div>;})}<button type="button" className="kojachee-map-route-button" onClick={()=>void saveMapSettings()} disabled={mapSettingsSaving}>{mapSettingsSaving?"در حال ذخیره…":"ذخیره تنظیمات برای همه کاربران"}</button></>}
        </div>}
        {adminMode&&showReportQueue&&<div className="kojachee-map-report-queue"><b>گزارش‌های ارسالی کاربران</b>{mapReports.filter(report=>report.status==="pending").length===0?<small>گزارش بررسی‌نشده‌ای وجود ندارد.</small>:mapReports.filter(report=>report.status==="pending").map(report=><article key={report.id}><b>{mapReportTypes.find(item=>item.id===report.report_type)?.icon} {report.title}</b><small>{report.place_name||coordinateLabel({lat:Number(report.latitude),lon:Number(report.longitude),label:""})}</small>{report.description&&<p>{report.description}</p>}<div><button type="button" onClick={()=>{mapRef.current?.flyTo({center:[Number(report.longitude),Number(report.latitude)],zoom:15});}}>نمایش</button><button type="button" onClick={()=>void reviewMapReport(report,"verified")}>تأیید</button><button type="button" onClick={()=>void reviewMapReport(report,"rejected")}>رد</button></div></article>)}</div>}
        {selected?<div className="kojachee-map-place-detail">
           <div className="kojachee-map-place-sheet-handle"><span/></div>
           <button className="kojachee-map-back" onClick={()=>setSelected(null)} type="button">بازگشت به مسیریابی</button>
           {selected.image_url&&<img className="kojachee-map-place-cover" src={selected.image_url} alt={selected.name} loading="lazy"/>}
           <div className="kojachee-map-place-title-row"><span className="kojachee-map-place-emoji">{getCategoryMeta(selected.category)[2]}</span><div><h3>{selected.name}</h3><span className="kojachee-map-category">{getCategoryMeta(selected.category)[1]}</span></div></div>
           {selected.source_kind==="osm"?<div className="kojachee-map-source-note"><span>داده اولیه از OpenStreetMap · هنوز توسط کجاچی بررسی نشده</span><a href={selected.official_source_url||"https://www.openstreetmap.org"} target="_blank" rel="noreferrer">مشاهده منبع</a></div>:selected.source_kind==="neshan"?<div className="kojachee-map-source-note">اطلاعات دریافتی از نشان · نیازمند بررسی و تکمیل اطلاعات محلی</div>:selected.verification_status==="verified"?<div className="kojachee-map-source-note verified"><ShieldCheck size={14}/> اطلاعات بررسی و تأییدشده کجاچی</div>:selected.source_kind==="destination"?<div className="kojachee-map-source-note">مقصد ثبت‌شده در بانک گردشگری کجاچی</div>:null}
           {selected.category==="metro_entrance"&&<div className="kojachee-map-transit-info"><b>اطلاعات ایستگاه و خط</b><span>خط: {selected.tags.find(tag=>tag.startsWith("line_name="))?.split("=").slice(1).join("=")||"در منبع ثبت نشده"}</span><span>شناسه خط: {selected.tags.find(tag=>tag.startsWith("line_ref="))?.split("=").slice(1).join("=")||"ثبت نشده"}</span><span>اپراتور: {selected.tags.find(tag=>tag.startsWith("operator="))?.split("=").slice(1).join("=")||"ثبت نشده"}</span></div>}
           {selected.province&&<p>{selected.city?selected.city+"، ":""}{selected.province}</p>}
           {gpsPoint&&<small className="kojachee-map-place-distance">فاصله مستقیم از موقعیت شما: {formatDistance(distanceMeters(gpsPoint,{lat:Number(selected.latitude),lon:Number(selected.longitude)})/1000)}</small>}{selectedNeshanDistance!==null&&<small className="kojachee-map-place-distance">مسافت مسیر از مرکز نقشه (نشان): {formatDistance(selectedNeshanDistance/1000)}{selectedNeshanDuration!==null?" · زمان تقریبی "+formatDuration(selectedNeshanDuration):""}</small>}
           {selected.description&&<p>{selected.description}</p>}{selected.address&&<small>{selected.address}</small>}
           {selected.opening_hours&&<p><b>ساعت کاری:</b> {selected.opening_hours}</p>}
           {selected.access_notes&&<p><b>دسترسی:</b> {selected.access_notes}</p>}{selected.safety_notes&&<p><b>نکات ایمنی:</b> {selected.safety_notes}</p>}
           {selected.phone&&<a href={"tel:"+selected.phone}>تماس با مکان</a>}{selected.website&&<a href={selected.website} target="_blank" rel="noreferrer">وب‌سایت</a>}
           <div className="kojachee-map-detail-actions">
             <button type="button" className="primary" onClick={()=>{setRouteEnd({lat:Number(selected.latitude),lon:Number(selected.longitude),label:selected.name});if(gpsPoint)setRouteStart(gpsPoint);setSelected(null);setMapPanelOpen(true);setNotice("مکان به‌عنوان مقصد مسیریابی انتخاب شد.");}}><RouteIcon size={15}/> مسیریابی تا این مکان</button>
             <button type="button" aria-pressed={favoriteIds.includes(selected.id)} onClick={()=>toggleFavorite(selected)}><Heart size={15} fill={favoriteIds.includes(selected.id)?"currentColor":"none"}/>{favoriteIds.includes(selected.id)?"ذخیره‌شده":"ذخیره مکان"}</button>
             <button type="button" onClick={()=>void sharePlace(selected)}><Share2 size={15}/> اشتراک‌گذاری</button>
             {adminMode&&selected.source_kind==="osm"&&<button type="button" onClick={()=>openEditPlace(selected)}><Plus size={14}/> ثبت در بانک کجاچی</button>}
             {adminMode&&selected.source_kind==="destination"&&<small>ویرایش اطلاعات کامل این مقصد از بخش «داده‌های سرور ← مقصدها» انجام می‌شود.</small>}
             {adminMode&&(!selected.source_kind||selected.source_kind==="saved")&&<><button type="button" onClick={()=>openEditPlace(selected)}><Pencil size={14}/> ویرایش</button><button type="button" onClick={()=>void deletePlace(selected)}><Trash2 size={14}/> حذف</button></>}
           </div>
         </div>:<><div className="kojachee-map-route-panel"><h3><RouteIcon size={17}/> مسیریابی</h3><div className="kojachee-map-route-quick-actions"><button type="button" onClick={swapRoute} disabled={!routeStart||!routeEnd}><ArrowUpDown size={14}/> جابه‌جایی مبدأ و مقصد</button><button type="button" onClick={clearRoute} disabled={!routeStart&&!routeEnd&&!routeInfo&&!routeStops.length}><Trash2 size={14}/> پاک‌کردن مسیر</button></div><label>مبدأ<input readOnly value={routeStart?.label|| (routeStart?coordinateLabel(routeStart):"انتخاب موقعیت یا نقطه روی نقشه")} /></label><div className="kojachee-map-point-actions"><button type="button" onClick={()=>{setRoutePick("start");setNotice("برای تعیین مبدأ روی نقشه کلیک کن.");}}>انتخاب روی نقشه</button><button type="button" onClick={()=>void useMyLocationAsOrigin()}>موقعیت من</button></div><label>مقصد<input readOnly value={routeEnd?.label|| (routeEnd?coordinateLabel(routeEnd):"انتخاب مکان یا نقطه روی نقشه")} /></label><div className="kojachee-map-point-actions"><button type="button" onClick={()=>{setRoutePick("end");setNotice("برای تعیین مقصد روی نقشه کلیک کن.");}}>انتخاب روی نقشه</button><button type="button" onClick={()=>{setRouteEnd(null);setRouteError("");}}>پاک‌کردن مقصد</button></div><div className="kojachee-map-stops"><div><b>توقفگاه‌های بین مسیر</b><div><button type="button" onClick={()=>{setRoutePick("stop");setNotice("برای افزودن توقفگاه روی نقشه کلیک کن.");}}>+ افزودن از نقشه</button><button type="button" disabled={routeLoading||routeStops.length<2||!routeStart||!routeEnd} onClick={()=>void optimizeRouteStops()}>بهینه‌سازی ترتیب با نشان</button></div></div>{routeStops.map((stop,index)=><p key={index}><span>{index+1}. {stop.label||coordinateLabel(stop)}</span><span className="kojachee-map-stop-actions"><button type="button" aria-label={"انتقال توقفگاه "+(index+1)+" به بالا"} title="انتقال به بالا" disabled={routeLoading||index===0} onClick={()=>moveRouteStop(index,-1)}>↑</button><button type="button" aria-label={"انتقال توقفگاه "+(index+1)+" به پایین"} title="انتقال به پایین" disabled={routeLoading||index===routeStops.length-1} onClick={()=>moveRouteStop(index,1)}>↓</button><button type="button" onClick={()=>removeRouteStop(index)}>حذف</button></span></p>)}</div><div className="kojachee-map-mode-grid">{modes.map(mode=><button type="button" key={mode.id} className={routeMode===mode.id?"active":""} disabled={mode.id==="marine"} title={mode.id==="transit"?"مسیریابی ترکیبی تهران با داده شبکه اتوبوس و مترو؛ زمان‌بندی زنده نیست":mode.id==="marine"?"شبکه مسیریابی دریایی هنوز متصل نیست":undefined} onClick={()=>{if(mode.id==="marine")return;setRouteMode(mode.id);}}><span>{mode.icon}</span>{mode.label}</button>)}</div>{(routeMode==="auto"||routeMode==="motorcycle"||routeMode==="truck")&&<div className="kojachee-map-route-preferences"><b>ترجیحات مسیر</b>{(routeMode==="auto"||routeMode==="motorcycle")&&<><label><input type="checkbox" checked={avoidTrafficZone} onChange={event=>setAvoidTrafficZone(event.target.checked)}/> پرهیز از طرح ترافیک (نشان)</label><label><input type="checkbox" checked={avoidOddEvenZone} onChange={event=>setAvoidOddEvenZone(event.target.checked)}/> پرهیز از طرح زوج‌وفرد (نشان)</label></>}<label><input type="checkbox" checked={avoidTolls} onChange={event=>setAvoidTolls(event.target.checked)}/> پرهیز از عوارضی (مسیر عمومی)</label><label><input type="checkbox" checked={avoidHighways} onChange={event=>setAvoidHighways(event.target.checked)}/> پرهیز از بزرگراه (مسیر عمومی)</label>{(routeMode==="auto"||routeMode==="motorcycle")&&<small>طرح ترافیک و زوج‌وفرد فقط با اتصال موفق سرویس ترافیکی نشان اعمال می‌شوند.</small>}</div>}{routeMode==="truck"&&<div className="kojachee-map-truck-options"><b>ابعاد و وزن خودرو (اختیاری)</b><small>برای بررسی محدودیت ارتفاع، عرض، طول و وزن مجاز مسیر، مقادیر واقعی وسیله نقلیه را وارد کن.</small><label>ارتفاع (متر)<input type="number" min="0" step="0.1" value={truckHeight} onChange={event=>setTruckHeight(event.target.value)}/></label><label>عرض (متر)<input type="number" min="0" step="0.1" value={truckWidth} onChange={event=>setTruckWidth(event.target.value)}/></label><label>طول (متر)<input type="number" min="0" step="0.1" value={truckLength} onChange={event=>setTruckLength(event.target.value)}/></label><label>وزن کل (تن)<input type="number" min="0" step="0.1" value={truckWeight} onChange={event=>setTruckWeight(event.target.value)}/></label></div>}{routeMode==="transit"&&<div className="kojachee-map-transit-note"><b>حمل‌ونقل عمومی تهران</b><span>زمان تخمینی · خط مسیر شماتیک · بدون زمان‌بندی زنده</span><small>منابع داده: <a href="https://github.com/mosayeb-a/tehran-bus-data" target="_blank" rel="noreferrer">شبکه اتوبوس</a> · <a href="https://github.com/mostafa-kheibary/tehran-metro-data" target="_blank" rel="noreferrer">شبکه مترو</a> · مجوز ODbL</small></div>}<div className="kojachee-map-route-strategy">{routeMode==="auto"&&<label>روش محاسبه مسیر خودرو<select value={routeTrafficStrategy} onChange={event=>setRouteTrafficStrategy(event.target.value as "live"|"no_traffic"|"typical")}><option value="live">ترافیک زنده نشان</option><option value="no_traffic">بدون ترافیک (زمان پایه)</option><option value="typical">الگوی معمول ترافیک</option></select></label>}{routeMode==="pedestrian"&&<small>مسیریابی پیاده با سرویس رسمی نشان؛ در صورت عدم دسترسی سرویس، مسیر جایگزین عمومی استفاده می‌شود.</small>}</div><button className="kojachee-map-route-button" type="button" disabled={routeLoading} onClick={()=>void calculateRoute()}>{routeLoading?"در حال محاسبه مسیر…":"محاسبه مسیر"}</button>{routeMode==="auto"&&<div className="kojachee-map-scheduled-route"><b>پیش‌بینی ترافیک نشان</b><small>برنامه‌ریزی مسیر تا ۷ روز آینده · فعلاً تهران، مشهد و کرج · زمان به UTC تبدیل می‌شود</small><label>نوع زمان<select value={routeScheduleType} onChange={event=>setRouteScheduleType(event.target.value as "DepartAt"|"ArriveAt")}><option value="DepartAt">زمان حرکت</option><option value="ArriveAt">زمان رسیدن</option></select></label><input type="datetime-local" value={routeScheduleDateTime} onChange={event=>setRouteScheduleDateTime(event.target.value)} aria-label="زمان برنامه‌ریزی مسیر"/><button type="button" disabled={routeLoading||!routeScheduleDateTime||routeStops.length>0} onClick={()=>void calculateScheduledRoute()}>محاسبه با ترافیک پیش‌بینی‌شده</button>{routeStops.length>0&&<small>برای پیش‌بینی آینده، فعلاً توقفگاه‌های میانی را حذف کن.</small>}</div>}{routeError&&<p className="kojachee-map-error-text">{routeError}</p>}{routeInfo&&<div className="kojachee-map-route-result">{routeAlternatives.length>1&&<div className="kojachee-map-route-alternatives"><small>مسیرهای پیشنهادی</small>{routeAlternatives.map((route,index)=><button type="button" key={index} className={selectedRouteAlternative===index?"active":""} onClick={()=>selectRouteAlternative(index)}><b>مسیر {index+1}</b><span>{formatDistance(route.distance)}</span><span>{formatDuration(route.time)}</span></button>)}</div>}<div><Ruler size={16}/><b>{formatDistance(routeInfo.distance)}</b><small>مسافت تقریبی</small></div><div><Clock3 size={16}/><b>{formatDuration(routeInfo.time)}</b><small>زمان تخمینی</small></div>{routeInfo.steps.length>0&&<details><summary>راهنمای مسیر ({routeInfo.steps.length} مرحله)</summary><ol>{routeInfo.steps.map((step,index)=><li key={index}>{step}</li>)}</ol></details>}<div className="kojachee-map-route-export-actions"><button type="button" onClick={exportRouteGpx} disabled={routeCoordinates.length<2}><Download size={14}/> دریافت فایل GPX</button><button type="button" onClick={()=>void shareRoute()}><Share2 size={14}/> اشتراک‌گذاری مسیر</button></div>{offRoutePoint&&<button type="button" className="kojachee-map-reroute-button" onClick={recalculateFromOffRoute}><Navigation2 size={15}/> محاسبه مجدد از موقعیت فعلی</button>}<button type="button" className="kojachee-map-start-navigation" onClick={startVoiceNavigation}><Navigation size={16}/> شروع راهنمای زنده مسیر</button></div>}</div><div className="kojachee-map-offline-tools"><div><b>بسته سفر آفلاین</b><small>{isOnline?"اتصال اینترنت برقرار است":"آفلاین هستی"} · {offlinePackages.length.toLocaleString("fa-IR")} بسته ذخیره‌شده روی این دستگاه</small></div><div className="kojachee-map-offline-tile-panel"><b>دانلود نقشه واقعی برای استفاده آفلاین</b><small>ابتدا نقشه پایه تمام ایران تا بزرگ‌نمایی ۹ را ذخیره کن؛ سپس برای جزئیات خیابان‌ها، روی شهر یا استان موردنظر بزرگ‌نمایی و محدوده فعلی را در بزرگ‌نمایی ۹ تا ۱۲ دانلود کن.</small><div className="kojachee-map-trip-save-actions"><button type="button" disabled={offlineTileBusy||!isOnline} onClick={()=>void downloadIranOfflineBase()}>{offlineTileBusy?"در حال دانلود…":"دانلود نقشه پایه کل ایران"}</button><button type="button" disabled={offlineTileBusy||!isOnline} onClick={()=>void downloadCurrentOfflineArea()}>دانلود جزئیات محدوده فعلی</button></div>{offlineTileProgress&&<div className="kojachee-map-offline-progress"><small>{offlineTileProgress.completed.toLocaleString("fa-IR")} از {offlineTileProgress.total.toLocaleString("fa-IR")} کاشی · {(offlineTileProgress.bytes/1024/1024).toFixed(1)} مگابایت · {offlineTileProgress.cached.toLocaleString("fa-IR")} از قبل ذخیره‌شده</small><progress max={Math.max(1,offlineTileProgress.total)} value={offlineTileProgress.completed}/></div>}{offlineTilePacks.length>0&&<div className="kojachee-map-offline-list">{offlineTilePacks.map(pack=><article key={pack.id}><div><b>{pack.title}</b><small>{pack.tileCount.toLocaleString("fa-IR")} کاشی و فایل نقشه · {(pack.bytes/1024/1024).toFixed(1)} مگابایت</small></div><div className="kojachee-map-offline-pack-actions"><small>ذخیره‌شده</small><button type="button" disabled={offlineTileBusy} onClick={()=>void deleteOfflineTilePack(pack)}>حذف بسته</button></div></article>)}</div>}<small>هر بسته با سقف ۳۰۰۰ کاشی و کمتر از ۵۰ مگابایت دانلود می‌شود. دانلودها فقط با اقدام خودت آغاز می‌شوند.</small>{offlineStorageUsage&&<small>مصرف حافظه مرورگر: {offlineStorageUsage}</small>}<button type="button" onClick={()=>void clearOfflineMapTiles()} disabled={offlineTileBusy||offlineTilePacks.length===0}>پاک‌کردن نقشه‌های دانلودشده</button></div><div className="kojachee-map-trip-save-actions"><button type="button" onClick={saveOfflineTrip}>ذخیره روی دستگاه</button><button type="button" disabled={cloudTripsLoading} onClick={()=>void saveCloudTrip()}>{cloudTripsLoading?"در حال همگام‌سازی…":"ذخیره در حساب کاربری"}</button></div><small>برای همگام‌سازی بین گوشی و رایانه، ابتدا با همان حساب کجاچی وارد شو. ذخیره روی دستگاه بدون ورود هم کار می‌کند.</small>{offlinePackages.length>0&&<div className="kojachee-map-offline-list">{offlinePackages.map(bundle=><article key={bundle.id}><div><b>{bundle.title}</b><small>{bundle.places.length.toLocaleString("fa-IR")} مکان · {new Date(bundle.createdAt).toLocaleDateString("fa-IR")}</small></div><button type="button" onClick={()=>restoreOfflineTrip(bundle)}>بازیابی</button><button type="button" onClick={()=>deleteOfflineTrip(bundle.id)} aria-label={"حذف "+bundle.title}>حذف</button></article>)}{cloudTripsLoading&&<small>در حال دریافت برنامه‌های سفر از حساب کاربری…</small>}{cloudTrips.length>0&&<div className="kojachee-map-offline-list kojachee-map-cloud-trip-list"><b>برنامه‌های همگام‌شده حساب کاربری</b>{cloudTrips.map(trip=><article key={trip.bundle.id}><div><b>{trip.bundle.title}</b><small>{trip.bundle.places.length.toLocaleString("fa-IR")} مکان · {trip.routeStops.length.toLocaleString("fa-IR")} توقفگاه · {new Date(trip.bundle.createdAt).toLocaleDateString("fa-IR")}</small></div><button type="button" onClick={()=>restoreCloudTrip(trip)}>بازیابی</button><button type="button" onClick={()=>void deleteCloudTrip(trip)} aria-label={"حذف "+trip.bundle.title}>حذف</button></article>)}</div>}</div>}<small>بسته‌های نقشه پایه و محدوده‌های انتخابی نیز در حافظه آفلاین مرورگر نگهداری می‌شوند؛ جست‌وجو، مسیریابی زنده و ترافیک همچنان به اینترنت یا سرویس مسیریابی نیاز دارند.</small></div><div className="kojachee-map-track-tools"><b>ثبت و تطبیق مسیر پیموده‌شده</b><small>{recordedTrackPoints.length.toLocaleString("fa-IR")} نقطه GPS ثبت شده · حداقل فاصله ثبت ۱۵ متر</small><div><button type="button" className={trackRecording?"recording":""} onClick={toggleTrackRecording}>{trackRecording?"توقف ثبت مسیر":"شروع ثبت مسیر"}</button><button type="button" disabled={routeLoading||recordedTrackPoints.length<2||trackRecording} onClick={()=>void matchRecordedTrack()}>{routeLoading?"در حال تطبیق…":"تطبیق با جاده‌های نشان"}</button></div></div><div className="kojachee-map-matrix-tools"><b>مقایسه زمان دسترسی به مکان‌های اطراف</b><small>بر اساس مسیر جاده‌ای و ترافیک نشان، نه فاصله مستقیم</small><button type="button" disabled={matrixLoading} onClick={()=>void compareNearbyTravelTimes()}>{matrixLoading?"در حال مقایسه…":"مقایسه زمان مسیر تا مکان‌ها"}</button>{travelMatrixResults.length>0&&<ol>{travelMatrixResults.map((row,index)=><li key={row.place.id||row.place.name}><button type="button" onClick={()=>{setSelected(row.place);mapRef.current?.flyTo({center:[Number(row.place.longitude),Number(row.place.latitude)],zoom:15});}}><b>{row.place.name}</b><span>{formatDuration(row.duration)} · {formatDistance(row.distance/1000)}</span></button></li>)}</ol>}</div><div className="kojachee-map-isochrone-tools"><b>محدوده دسترسی روی نقشه</b><small>نمایش محدوده‌ای که از نقطه مرکزی در زمان یا مسافت مشخص قابل رسیدن است</small><select value={isochroneMetric} onChange={event=>setIsochroneMetric(event.target.value as "time"|"distance")}><option value="time">بر اساس زمان (دقیقه)</option><option value="distance">بر اساس مسافت (کیلومتر)</option></select><input type="number" min={isochroneMetric==="time"?1:0.1} max={isochroneMetric==="time"?180:100} step={isochroneMetric==="time"?1:0.5} value={isochroneValue} onChange={event=>setIsochroneValue(event.target.value)} aria-label="مقدار محدوده دسترسی"/><div><button type="button" disabled={isochroneLoading} onClick={()=>void calculateIsochrone()}>{isochroneLoading?"در حال محاسبه…":"محاسبه محدوده با نشان"}</button>{isochroneData&&<button type="button" onClick={()=>{setIsochroneData(null);mapRef.current?.getSource("kojachee-isochrone")?.setData({type:"FeatureCollection",features:[]});}}>پاک‌کردن</button>}</div></div><div className="kojachee-map-nearby"><b>دسته‌های محبوب سفر</b>{customCategories.slice(0,8).map(({id,label,icon:emoji})=><button type="button" key={id} onClick={()=>{setCategoryFilter([id]);setShowLayers(true);}}><span>{emoji}</span>{label}<small>{categoryCount[id]||0}</small></button>)}</div></>}
      </aside>
      {!adminMode&&<nav className="kojachee-map-bottom-dock" aria-label="نوار دسترسی نقشه">
        <button type="button" className={mapPanelOpen?"active":""} onClick={()=>{setMapPanelOpen(value=>!value);setShowLayers(false);setCategoryPanelOpen(false);}}><RouteIcon size={19}/><span>مسیریابی</span></button>
        <button type="button" className={showLayers?"active":""} onClick={()=>{setShowLayers(value=>!value);setMapPanelOpen(false);setCategoryPanelOpen(false);}}><Layers3 size={19}/><span>لایه‌ها</span></button>
        <button type="button" className={categoryPanelOpen?"active":""} onClick={()=>{setCategoryPanelOpen(value=>!value);setMapPanelOpen(false);setShowLayers(false);}}><Compass size={19}/><span>دسته‌ها</span></button>
        <button type="button" className={favoritesOnly?"active":""} onClick={()=>{setFavoritesOnly(value=>!value);setCategoryFilter([]);setMapPanelOpen(false);setShowLayers(false);setCategoryPanelOpen(false);}}><Heart size={19}/><span>ذخیره‌ها</span></button>
        <button type="button" onClick={locateMe}><LocateFixed size={19}/><span>موقعیت من</span></button>
        <button type="button" className="kojachee-map-return-site" onClick={()=>onExit?.()} aria-label="بازگشت به سایت اصلی کجاچی"><Home size={19}/><span>بازگشت به بخش قبلی</span></button>
      </nav>}
    </div>
    {notice&&<p className="kojachee-map-notice" role="status">{notice}</p>}
    {adminMode&&<div className="kojachee-map-admin-summary"><b>راهنمای مدیریت مکان‌ها</b><span>هر مکان ابتدا پیش‌نویس و تأییدنشده ذخیره می‌شود. برای انتشار عمومی باید منبع معتبر بررسی و وضعیت تأیید ثبت شود.</span><button type="button" onClick={openNewPlace}><Plus size={15}/> ثبت مکان جدید</button></div>}
    {reportOpen&&<div className="kojachee-map-form-backdrop"><form className="kojachee-map-report-form" onSubmit={event=>{event.preventDefault();void submitMapReport();}}><div className="kojachee-map-form-head"><div><span className="eyebrow">مشارکت کاربران در به‌روزرسانی نقشه</span><h3>گزارش مسیر یا اصلاح نقشه</h3></div><button type="button" onClick={()=>{setReportOpen(false);setReportMode(false);}}><X/></button></div><p>گزارش شما پس از بررسی تیم کجاچی روی نقشه نمایش داده می‌شود؛ گزارش‌های موقت پس از زمان اعتبارشان خودکار از نمایش خارج می‌شوند.</p><label>نوع گزارش<select value={reportType} onChange={event=>setReportType(event.target.value)}>{mapReportTypes.map(item=><option key={item.id} value={item.id}>{item.icon} {item.label}</option>)}</select></label><div className="kojachee-map-report-point"><span>{reportPoint?coordinateLabel(reportPoint):"موقعیت انتخاب نشده"}</span><button type="button" onClick={()=>{setReportMode(true);setReportOpen(false);setNotice("برای ثبت محل دقیق گزارش، روی نقشه ضربه بزن.");}}>انتخاب نقطه روی نقشه</button></div><label>توضیحات تکمیلی<textarea rows={3} value={reportDescription} onChange={event=>setReportDescription(event.target.value)} maxLength={500} placeholder="مثلاً مسیر مسدود است یا مکان جدیدی ثبت نشده…"/></label><div className="kojachee-map-form-actions"><button className="primary" type="submit" disabled={!reportPoint||reportBusy}><Flag size={15}/>{reportBusy?"در حال ارسال…":"ارسال گزارش برای بررسی"}</button><button type="button" className="admin-secondary" onClick={()=>setReportOpen(false)}>انصراف</button></div></form></div>}
    {formOpen&&adminMode&&<div className="kojachee-map-form-backdrop"><form className="kojachee-map-form" onSubmit={savePlace}><div className="kojachee-map-form-head"><div><span className="eyebrow">مدیریت نقاط نقشه</span><h3>{draft.id?"ویرایش مکان":"ثبت مکان جدید"}</h3></div><button type="button" onClick={()=>setFormOpen(false)}><X/></button></div><div className="kojachee-map-form-grid">
      <label>نام مکان<input value={draft.name} onChange={e=>setDraft(v=>({...v,name:e.target.value}))} required maxLength={180}/></label>
      <label>دسته‌بندی<select value={draft.category} onChange={e=>setDraft(v=>({...v,category:e.target.value}))}>{mapSettings.categories.map((item:any)=><option key={item.id} value={item.id}>{item.label||categories.find(entry=>entry[0]===item.id)?.[1]||item.id}{item.enabled===false?" (غیرفعال)":""}</option>)}</select></label>
      <label>استان<input value={draft.province} onChange={e=>setDraft(v=>({...v,province:e.target.value}))}/></label>
      <label>شهر / شهرستان<input value={draft.city} onChange={e=>setDraft(v=>({...v,city:e.target.value}))}/></label>
      <label>عرض جغرافیایی (Latitude)<input type="number" step="0.000001" value={draft.latitude} onChange={e=>setDraft(v=>({...v,latitude:e.target.value}))} required/></label>
      <label>طول جغرافیایی (Longitude)<input type="number" step="0.000001" value={draft.longitude} onChange={e=>setDraft(v=>({...v,longitude:e.target.value}))} required/></label>
      <label className="wide">نشانی<input value={draft.address} onChange={e=>setDraft(v=>({...v,address:e.target.value}))}/></label>
      <label className="wide">توضیحات<textarea rows={3} value={draft.description} onChange={e=>setDraft(v=>({...v,description:e.target.value}))}/></label>
      <label>شماره تماس<input value={draft.phone} onChange={e=>setDraft(v=>({...v,phone:e.target.value}))}/></label>
      <label>وب‌سایت<input type="url" value={draft.website} onChange={e=>setDraft(v=>({...v,website:e.target.value}))}/></label>
      <label>ساعت کاری<input value={draft.opening_hours} onChange={e=>setDraft(v=>({...v,opening_hours:e.target.value}))}/></label><label className="wide">تصویر مکان<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>void uploadPlacePhoto(e.target.files?.[0]||null)}/><small>JPG، PNG یا WebP · حداکثر ۵ مگابایت</small></label><label className="wide">نشانی تصویر (اختیاری)<input type="url" value={draft.image_url} onChange={e=>setDraft(v=>({...v,image_url:e.target.value}))} placeholder="https://..."/></label>{draft.image_url&&<div className="wide kojachee-map-photo-preview"><img src={draft.image_url} alt="پیش‌نمایش تصویر مکان"/><button type="button" onClick={()=>setDraft(v=>({...v,image_url:""}))}>حذف تصویر</button></div>}
      <label>منبع رسمی / لینک بررسی<input type="url" value={draft.official_source_url} onChange={e=>setDraft(v=>({...v,official_source_url:e.target.value}))}/></label>
      <label className="wide">شرایط دسترسی<input value={draft.access_notes} onChange={e=>setDraft(v=>({...v,access_notes:e.target.value}))}/></label>
      <label className="wide">نکات ایمنی<input value={draft.safety_notes} onChange={e=>setDraft(v=>({...v,safety_notes:e.target.value}))}/></label>
      <label className="wide">برچسب‌ها (با ویرگول جدا کن)<input value={draft.tags} onChange={e=>setDraft(v=>({...v,tags:e.target.value}))}/></label>
      <div className="wide kojachee-map-form-modes"><b>روش‌های دسترسی مرتبط</b>{[["auto","خودرو"],["pedestrian","پیاده"],["bicycle","دوچرخه"],["truck","باربری"],["marine","دریایی"]].map(([id,label])=><label key={id}><input type="checkbox" checked={draft.travel_modes.includes(id)} onChange={e=>setDraft(v=>({...v,travel_modes:e.target.checked?[...v.travel_modes,id]:v.travel_modes.filter(mode=>mode!==id)}))}/>{label}</label>)}</div>
      <label>وضعیت بررسی منبع<select value={draft.verification_status} onChange={e=>setDraft(v=>({...v,verification_status:e.target.value}))}><option value="unverified">بررسی‌نشده</option><option value="submitted">در انتظار بررسی</option><option value="verified">تأییدشده</option><option value="rejected">ردشده</option></select></label>
      <label>وضعیت نمایش<select value={draft.status} onChange={e=>setDraft(v=>({...v,status:e.target.value}))}><option value="draft">پیش‌نویس</option><option value="published">انتشار عمومی</option><option value="archived">بایگانی</option></select></label>
    </div><div className="kojachee-map-form-actions"><button className="primary" type="submit" disabled={busy}><Save size={16}/>{busy?"در حال ذخیره…":"ذخیره مکان"}</button><button className="admin-secondary" type="button" onClick={()=>setFormOpen(false)}>انصراف</button></div></form></div>}
    <div className="kojachee-map-footnote">نقشه با پوسته اختصاصی کجاچی روی داده‌های باز OpenStreetMap · مکان‌های آزاد از Overpass در زمان جست‌وجو دریافت می‌شوند · مکان‌های اختصاصی و گزارش‌های تأییدشده کاربران هر ۵ دقیقه از پایگاه داده تازه‌سازی می‌شوند. داده‌های ترافیک زنده و هشدارهای مسیر تا زمان اتصال منبع معتبر و پایدار، فعال یا ادعا نمی‌شوند.</div>
  </section>;
}
