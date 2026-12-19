import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/lib/runtime-monitor.ts", import.meta.url), "utf8");

test("CLS is aggregated using the web-vitals session window rules", () => {
  assert.match(source, /clsSessionValue/);
  assert.match(source, /now - clsLastShift > 1000/);
  assert.match(source, /now - clsSessionStart > 5000/);
  assert.match(source, /hadRecentInput/);
  assert.match(source, /visibilitychange/);
  assert.match(source, /pagehide/);
});

test("only meaningful CLS session-window breaches are reported", () => {
  assert.match(source, /clsSessionValue > 0\.1/);
  assert.match(source, /CLS session:/);
  assert.doesNotMatch(source, /CLS shift:/);
});
