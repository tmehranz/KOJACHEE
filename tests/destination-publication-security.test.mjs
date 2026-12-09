import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const data = await readFile(new URL("../src/lib/adminData.ts", import.meta.url), "utf8");
const model = await readFile(new URL("../src/data.ts", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261209034941_require_verified_destinations_for_public.sql", import.meta.url), "utf8");
const integrity = await readFile(new URL("../supabase/migrations/20261209035541_destination_data_integrity_constraints.sql", import.meta.url), "utf8");
const coordinateFix = await readFile(new URL("../supabase/migrations/20261209035604_fix_destination_coordinate_pair_constraint.sql", import.meta.url), "utf8");

test("public destination catalog only requests verified non-demo records", () => {
  assert.match(data, /\.eq\("status", "published"\)\.eq\("is_demo", false\)\.eq\("verification_status", "verified"\)/);
  assert.match(data, /verification_status,official_source_url,source_verified_at,access_notes,safety_notes/);
});

test("destination detail model carries source, access, and safety metadata", () => {
  assert.match(app, /verification_status: string \| null/);
  assert.match(app, /officialSourceUrl: safePageUrl\(row\.official_source_url \|\| undefined\)/);
  assert.match(app, /accessNotes: row\.access_notes/);
  assert.match(app, /safetyNotes: row\.safety_notes/);
  assert.match(model, /verificationStatus\?: string/);
});

test("public destination RLS requires editorial verification and keeps editor access", () => {
  assert.match(migration, /to anon[\s\S]*verification_status = 'verified'/);
  assert.match(migration, /to authenticated[\s\S]*private\.can_edit_content\(\)/);
  assert.match(migration, /is_demo = false/);
});

test("database constraints enforce verified sources, publication, coordinates, and visit duration", () => {
  assert.match(integrity, /official_source_url is not null/);
  assert.match(integrity, /source_verified_at is not null/);
  assert.match(integrity, /is_demo = true[\s\S]*status <> 'published'[\s\S]*verification_status = 'verified'/);
  assert.match(integrity, /latitude between -90 and 90/);
  assert.match(integrity, /longitude between -180 and 180/);
  assert.match(integrity, /visit_duration_minutes between 1 and 10080/);
});

test("destination coordinates must be supplied as a valid pair", () => {
  assert.match(coordinateFix, /\(latitude is null\) = \(longitude is null\)/);
  assert.match(coordinateFix, /latitude between -90 and 90/);
  assert.match(coordinateFix, /longitude between -180 and 180/);
});
