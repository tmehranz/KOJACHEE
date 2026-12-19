import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../supabase/migrations/20261219161000_enforce_catalog_publication_quality.sql", import.meta.url), "utf8");

test("published non-demo products require approved review and at least one gallery image", () => {
  assert.match(migration, /is_demo\s+or status <> 'published'/);
  assert.match(migration, /review_status = 'approved' and cardinality\(gallery_urls\) > 0/);
});

test("published destinations require verified source, coordinates, image, season, duration, access and safety", () => {
  for (const token of ["verification_status = 'verified'", "official_source_url ~ '\^https\?://'", "latitude is not null", "longitude is not null", "cover_image_url ~ '\^https\?://'", "cardinality(best_seasons) > 0", "visit_duration_minutes is not null", "length(trim(access_notes)) > 0", "length(trim(safety_notes)) > 0"]) {
    assert.ok(migration.includes(token.replaceAll("\\", "")) || migration.includes(token), "missing destination guard: " + token);
  }
});

test("verified suppliers require independently verified contact and traceable source", () => {
  assert.match(migration, /contact_verification_status = 'verified'/);
  assert.match(migration, /source_url ~ '\^https\?://'/);
  assert.match(migration, /last_verified_at is not null/);
});
