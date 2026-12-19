import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const admin = await readFile(new URL("../src/components/AdminServerCatalog.tsx", import.meta.url), "utf8");
const data = await readFile(new URL("../src/lib/adminData.ts", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261209034941_require_verified_destinations_for_public.sql", import.meta.url), "utf8");

test("admin destination editor captures source verification, coordinates, access, and safety", () => {
  for (const field of ["verificationStatus", "officialSourceUrl", "latitude", "longitude", "visitDuration", "accessNotes", "safetyNotes", "tags"]) {
    assert.ok(admin.includes(field), "missing admin destination field: " + field);
  }
  assert.ok(admin.includes('destination.status === "published" && destination.verificationStatus !== "verified"'));
  assert.ok(admin.includes('destination.verificationStatus === "verified" && !officialSourceUrl'));
  assert.ok(admin.includes("source_verified_at: destination.verificationStatus === \"verified\""));
});

test("destination editor validates coordinate pairs and source URLs", () => {
  assert.ok(admin.includes("(latitude === null) !== (longitude === null)"));
  assert.ok(admin.includes("latitude < -90 || latitude > 90"));
  assert.ok(admin.includes("longitude! < -180 || longitude! > 180"));
  assert.ok(admin.includes("const sourceUrl = new URL(officialSourceUrl)"));
  assert.ok(admin.includes('sourceUrl.protocol !== "https:" && sourceUrl.protocol !== "http:"'));
});

test("public destination query only returns published, non-demo, verified records", () => {
  assert.ok(data.includes('.eq("status", "published").eq("is_demo", false).eq("verification_status", "verified")'));
  assert.ok(data.includes("official_source_url,source_verified_at,access_notes,safety_notes"));
});

test("RLS permits only verified public destinations while editors retain full read access", () => {
  assert.ok(migration.includes("to anon"));
  assert.ok(migration.includes("verification_status = 'verified'"));
  assert.ok(migration.includes("is_demo = false"));
  assert.ok(migration.includes("to authenticated"));
  assert.ok(migration.includes("private.can_edit_content()"));
});


test("public destination publication requires a complete visitor and safety record", () => {
  for (const token of [
    'destination.status === "published"',
    "latitude === null || longitude === null",
    "!destination.image.trim() || !isHttpUrl(destination.image.trim())",
    "!seasons.length",
    "visitDuration === null",
    "!destination.accessNotes.trim() || !destination.safetyNotes.trim()",
    'if (!officialSourceUrl)'
  ]) assert.ok(admin.includes(token), "missing publication guard: " + token);
});

test("CSV import cannot publish destinations with missing coordinates, image, season, duration, access, or safety", () => {
  for (const token of [
    "status === \"published\" && (latitude === null || longitude === null)",
    "status === \"published\" && !isHttpUrl(values.image_url || \"\")",
    "status === \"published\" && !(values.best_seasons || \"\").split",
    "status === \"published\" && duration === null",
    "status === \"published\" && (!values.access_notes?.trim() || !values.safety_notes?.trim())"
  ]) assert.ok(admin.includes(token), "missing CSV publication guard: " + token);
});
