import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../supabase/functions/kojachee-neshan-services/index.ts", import.meta.url), "utf8");
const match = source.match(/!\/(.*?)\/\.test\(dateTime\)/);
assert.ok(match, "Historical route must validate dateTime with a regex.");
const dateTimePattern = new RegExp(match[1]);

test("historical route accepts the documented ISO local-minute format", () => {
  assert.equal(dateTimePattern.test("2026-12-13T23:59"), true);
});

test("historical route rejects malformed dateTime strings", () => {
  assert.equal(dateTimePattern.test("not-a-date"), false);
  assert.equal(dateTimePattern.test("2026/12/13 23:59"), false);
});
