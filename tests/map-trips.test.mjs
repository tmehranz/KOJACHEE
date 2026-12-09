import test from "node:test";
import assert from "node:assert/strict";
import { normalizeCloudTripSnapshot, mergeCloudTrips } from "../src/lib/map-trips.ts";

const place = { id:"osm:node:1", name:"جنگل نمونه", category:"nature", latitude:36, longitude:51 };
const bundle = { id:"trip-1", title:"سفر شمال", createdAt:"2026-12-09T12:00:00.000Z", center:{lat:36,lon:51,zoom:9}, categories:["nature"], places:[place], route:{start:{lat:36,lon:51,label:"مبدأ"},end:{lat:37,lon:52,label:"مقصد"},coordinates:[[51,36],[51.5,36.5],[52,37]],distance:100,time:60,steps:["حرکت کن"],maneuvers:[{lat:36.5,lon:51.5,instruction:"به راست بپیچ"}]} };

test("cloud trip snapshots preserve safe route, stops and place metadata", () => {
  const result = normalizeCloudTripSnapshot({bundle,routeStops:[{lat:36.5,lon:51.5,label:"توقف"}],routeMode:"auto"});
  assert.equal(result?.bundle.title,"سفر شمال");
  assert.equal(result?.bundle.places.length,1);
  assert.equal(result?.bundle.route?.coordinates.length,3);
  assert.equal(result?.routeStops.length,1);
});

test("cloud trip snapshots reject invalid center and malformed objects", () => {
  assert.equal(normalizeCloudTripSnapshot(null),null);
  assert.equal(normalizeCloudTripSnapshot({bundle:{...bundle,center:{lat:100,lon:0,zoom:8}}}),null);
});

test("cloud trip snapshot strips unsafe fields and invalid route points", () => {
  const result = normalizeCloudTripSnapshot({bundle:{...bundle,secret:"discard",route:{...bundle.route,coordinates:[[51,36],[999,999],[52,37]]}},routeStops:[{lat:200,lon:0},{lat:36,lon:51}],routeMode:"admin"});
  assert.equal("secret" in (result?.bundle || {}),false);
  assert.equal(result?.bundle.route?.coordinates.length,2);
  assert.equal(result?.routeStops.length,1);
  assert.equal(result?.routeMode,"auto");
});

test("cloud trip merge is unique and keeps most recent incoming copy", () => {
  const first = normalizeCloudTripSnapshot({bundle,routeStops:[],routeMode:"auto"});
  const newer = normalizeCloudTripSnapshot({bundle:{...bundle,title:"سفر ویرایش‌شده"},routeStops:[],routeMode:"auto"});
  assert.ok(first && newer);
  assert.equal(mergeCloudTrips([first],[newer]).length,1);
  assert.equal(mergeCloudTrips([first],[newer])[0].bundle.title,"سفر ویرایش‌شده");
});

test("cloud trip snapshots preserve safe routing preferences", () => {
  const result = normalizeCloudTripSnapshot({
    bundle,
    routeStops: [],
    routeMode: "truck",
    routePreferences: {
      trafficStrategy: "typical", avoidTolls: true, avoidHighways: true,
      avoidTrafficZone: true, avoidOddEvenZone: false,
      truckHeight: "3.8", truckWidth: "2.4", truckLength: "8.5", truckWeight: "12",
      scheduleDateTime: "2026-12-10T08:30", scheduleType: "ArriveAt",
      ignoredAdminField: "must-not-be-saved"
    }
  });
  assert.equal(result?.routePreferences.trafficStrategy, "typical");
  assert.equal(result?.routePreferences.avoidTolls, true);
  assert.equal(result?.routePreferences.truckHeight, "3.8");
  assert.equal(result?.routePreferences.scheduleType, "ArriveAt");
  assert.ok(result);
  assert.equal("ignoredAdminField" in result.routePreferences, false);
});

test("cloud trip list sorts newest plans first", () => {
  const older = normalizeCloudTripSnapshot({bundle:{...bundle,id:"trip-old",createdAt:"2026-12-01T10:00:00.000Z"},routeStops:[],routeMode:"auto"});
  const newer = normalizeCloudTripSnapshot({bundle:{...bundle,id:"trip-new",createdAt:"2026-12-08T10:00:00.000Z"},routeStops:[],routeMode:"auto"});
  assert.ok(older && newer);
  const merged = mergeCloudTrips([older],[newer]);
  assert.deepEqual(merged.map(item=>item.bundle.id),["trip-new","trip-old"]);
});
