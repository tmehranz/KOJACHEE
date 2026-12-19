import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("OpenFreeMap is the truthful default until a Neshan Web key is configured", async () => {
  const component = await read("../src/components/MapExplorer.tsx");
  const migration = await read("../supabase/migrations/20261219170104_set_openfreemap_default_when_neshan_web_key_missing.sql");
  assert.match(component, /mapProvider:"openfreemap",neshanWebKey:""/);
  assert.match(component, /mapSettings\.mapProvider==="neshan"&&Boolean\(appliedNeshanWebKey\)/);
  assert.match(migration, /config->>'mapProvider' = 'neshan'/);
  assert.match(migration, /config->>'neshanWebKey'/);
  assert.match(migration, /"openfreemap"/);
});
