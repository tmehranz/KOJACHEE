import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const mapExplorer = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261209143000_user_map_trips_cloud_sync.sql", import.meta.url), "utf8");

test("trip plans load for the signed-in user and sync on authentication changes", () => {
  assert.match(mapExplorer, /from\("user_map_trips"\)\.select\("trip_key,trip_snapshot,updated_at"\)/);
  assert.match(mapExplorer, /loadCloudFavorites\(session\);void loadCloudTrips\(session\)/);
  assert.match(mapExplorer, /setCloudTrips\(trips\)/);
});

test("trip plans save, restore and delete using the current user's account", () => {
  assert.match(mapExplorer, /from\("user_map_trips"\)\.upsert\(/);
  assert.match(mapExplorer, /const restoreCloudTrip=\(trip:CloudTripSnapshot\)/);
  assert.match(mapExplorer, /setRouteStops\(trip\.routeStops\.map/);
  assert.match(mapExplorer, /setAvoidTolls\(trip\.routePreferences\.avoidTolls\)/);
  assert.match(mapExplorer, /scheduleDateTime:routeScheduleDateTime/);
  assert.match(mapExplorer, /from\("user_map_trips"\)\.delete\(\)/);
  assert.match(mapExplorer, /ذخیره در حساب کاربری/);
});

test("trip plans table enforces owner-only RLS", () => {
  assert.match(migration, /alter table public\.user_map_trips enable row level security/i);
  assert.match(migration, /using \(\(select auth\.uid\(\)\) = user_id\)/i);
  assert.match(migration, /with check \(\(select auth\.uid\(\)\) = user_id\)/i);
  assert.match(migration, /references auth\.users\(id\) on delete cascade/i);
});
