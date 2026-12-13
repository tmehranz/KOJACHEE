import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../supabase/migrations/20261214090000_public_demo_product_catalog_read.sql", import.meta.url), "utf8");

test("published demo products and their media/specifications are publicly readable", () => {
  assert.match(migration, /status = 'published'[\s\S]*?is_demo = true/);
  assert.match(migration, /product_media public read[\s\S]*?p\.is_demo = true/);
  assert.match(migration, /product specs public read[\s\S]*?p\.is_demo = true/);
  assert.match(migration, /private\.can_manage_product\(product_id\)/);
});

test("demo catalog RLS remains read-only and does not widen public writes", () => {
  assert.doesNotMatch(migration, /for (?:insert|update|delete) to (?:anon|public)/i);
  assert.doesNotMatch(migration, /with check\s*\(/i);
  assert.match(migration, /for select to anon, authenticated/i);
});
