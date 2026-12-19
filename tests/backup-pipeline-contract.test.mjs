import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("backup workflow exports database roles, schema, data and Storage objects", async () => {
  const workflow = await read("../.github/workflows/kojachee-backup.yml");
  assert.match(workflow, /supabase@3\.7\.0 db dump[\s\S]*?--role-only/);
  assert.match(workflow, /--data-only/);
  assert.match(workflow, /scripts\/backup-storage\.mjs/);
  assert.match(workflow, /scripts\/backup-table-counts\.mjs/);
  assert.match(workflow, /scripts\/encrypt-backup\.mjs/);
  assert.match(workflow, /upload-artifact@v4/);
  assert.match(workflow, /retention-days: 90/);
});

test("restore workflow only restores to an isolated local Supabase stack", async () => {
  const workflow = await read("../.github/workflows/kojachee-restore-rehearsal.yml");
  assert.match(workflow, /RESTORE-TO-LOCAL/);
  assert.match(workflow, /supabase@3\.7\.0 init/);
  assert.match(workflow, /supabase@3\.7\.0 start/);
  assert.match(workflow, /supabase@3\.7\.0 db reset/);
  assert.match(workflow, /LOCAL_DB_URL/);
  assert.match(workflow, /scripts\/restore-storage\.mjs/);
  assert.match(workflow, /EXPECTED_COUNTS_FILE/);
  assert.doesNotMatch(workflow, /db reset --linked|db push|SUPABASE_DB_URL/);
});
