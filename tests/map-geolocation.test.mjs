import test from "node:test";
import assert from "node:assert/strict";
import { geolocationFailureMessage, isFreshCachedGps, isValidGpsCoordinates } from "../src/lib/map-geolocation.ts";

test("accepts only finite GPS coordinates within geographic bounds and nonnegative accuracy",()=>{
 assert.equal(isValidGpsCoordinates({latitude:35.7,longitude:51.4,accuracy:12}),true);
 assert.equal(isValidGpsCoordinates({latitude:91,longitude:51,accuracy:5}),false);
 assert.equal(isValidGpsCoordinates({latitude:35,longitude:181,accuracy:5}),false);
 assert.equal(isValidGpsCoordinates({latitude:35,longitude:51,accuracy:-1}),false);
 assert.equal(isValidGpsCoordinates({latitude:NaN,longitude:51,accuracy:5}),false);
});

test("maps browser geolocation errors to actionable Persian guidance",()=>{
 assert.match(geolocationFailureMessage({code:1}),/مجوز مکان‌یابی مسدود است/);
 assert.match(geolocationFailureMessage({code:2}),/سرویس Location گوشی/);
 assert.match(geolocationFailureMessage({code:3}),/بیش از حد طول کشید/);
 assert.equal(geolocationFailureMessage({code:99,message:"unexpected"}),"unexpected");
});

test("accepts only nonfuture cached positions within the configured freshness window",()=>{
 const now=1_000_000;
 assert.equal(isFreshCachedGps({lat:35,lon:51,savedAt:now-1000},now),true);
 assert.equal(isFreshCachedGps({lat:35,lon:51,savedAt:now+1000},now),false);
 assert.equal(isFreshCachedGps({lat:35,lon:51,savedAt:now-86_400_001},now),false);
 assert.equal(isFreshCachedGps({lat:95,lon:51,savedAt:now},now),false);
});