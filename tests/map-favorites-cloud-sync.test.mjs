import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const mapExplorer = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261209131500_user_map_favorites_cloud_sync.sql", import.meta.url), "utf8");

test("map favorites hydrate from the signed-in account and merge with local storage", () => {
  assert.match(mapExplorer, /from\("user_map_favorites"\)\.select\("place_key,place_snapshot"\)/);
  assert.match(mapExplorer, /mergeMapFavoriteIds\(current,snapshots\.map\(place=>place\.id\)\)/);
  assert.match(mapExplorer, /setCloudFavoritePlaces\(snapshots\)/);
  assert.match(mapExplorer, /queueMicrotask\(\(\)=>\{void loadCloudFavorites\(session\);void loadCloudTrips\(session\);\}\)/);
});

test("saved map places sync through owner-scoped RLS and never rely on a service role", () => {
  assert.match(migration, /alter table public\.user_map_favorites enable row level security/i);
  assert.match(migration, /using \(\(select auth\.uid\(\)\) = user_id\)/i);
  assert.match(migration, /with check \(\(select auth\.uid\(\)\) = user_id\)/i);
  assert.match(mapExplorer, /upsert\(\{user_id:userId,place_key:place\.id,place_snapshot:snapshot/);
  assert.doesNotMatch(mapExplorer, /SERVICE_ROLE_KEY/);
});

test("cloud-saved place snapshots are included when showing saved places", () => {
  assert.match(mapExplorer, /\.\.\.offlinePlaces,\.\.\.cloudFavoritePlaces/);
  assert.match(mapExplorer, /setCloudFavoritePlaces\(current=>current\.filter\(item=>item\.id!==place\.id\)\)/);
});
