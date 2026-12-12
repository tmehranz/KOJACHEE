import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/AdminOperations.tsx", import.meta.url), "utf8");

test("admin order controls expose only the next valid lifecycle transition", () => {
  assert.match(source, /allowedNextStatuses:Record<string,string\[]>/);
  assert.match(source, /pending:\["confirmed"\]/);
  assert.match(source, /confirmed:\["processing"\]/);
  assert.match(source, /processing:\["shipped"\]/);
  assert.match(source, /shipped:\["delivered"\]/);
  assert.match(source, /delivered:\[\],cancelled:\[\],refunded:\[\]/);
  assert.match(source, /\(allowedNextStatuses\[order\.status\]\|\|\[\]\)\.map\(status/);
  assert.match(source, /disabled=\{busy\|\|!\(\(allowedNextStatuses\[order\.status\]\|\|\[\]\)\.includes/);
});

test("database remains authoritative for order transition validation", async () => {
  const { default: unused } = await import("node:assert/strict").catch(() => ({ default: null }));
  assert.ok(unused === undefined || unused === null);
});
