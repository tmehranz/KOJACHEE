import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/lib/adminData.ts", import.meta.url), "utf8");

test("admin settings, private bank and media updates have bounded network waits", () => {
  assert.match(source, /upsert\(\{ id: "global", settings: safeSettings[\s\S]*?abortSignal\(AbortSignal\.timeout\(12000\)\)\.single\(\)/);
  assert.match(source, /upsert\(\{ id: "global", categories, entries[\s\S]*?abortSignal\(AbortSignal\.timeout\(12000\)\)\.single\(\)/);
  assert.match(source, /select\("id,alt_text,caption"\)\.abortSignal\(AbortSignal\.timeout\(12000\)\)\.single\(\)/);
});
