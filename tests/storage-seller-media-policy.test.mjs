import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  new URL("../supabase/migrations/20261219163708_fix_seller_product_storage_folder_scope.sql", import.meta.url),
  "utf8",
);

test("seller product media storage policies qualify the outer object path inside product lookups", () => {
  assert.equal((migration.match(/storage\.objects\.name/g) || []).length, 8);
  assert.doesNotMatch(migration, /storage\.foldername\(p\.name\)/);
  assert.match(migration, /kojachee product media owner upload/);
  assert.match(migration, /kojachee product media owner update/);
  assert.match(migration, /kojachee product media owner delete/);
});

test("seller media writes stay restricted to content editors or the approved store owner", () => {
  assert.equal((migration.match(/private\.can_edit_content\(\)/g) || []).length, 4);
  assert.equal((migration.match(/private\.is_store_owner\(/g) || []).length, 4);
  assert.match(migration, /p\.seller_store_id = \(storage\.foldername\(storage\.objects\.name\)\)\[1\]::uuid/);
});
