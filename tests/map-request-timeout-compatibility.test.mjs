import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");

test("map requests use bounded compatibility timeouts without AbortSignal.timeout", () => {
  assert.match(source, /function withTimeout<T>/);
  assert.equal(source.includes("AbortSignal.timeout"), false);
  assert.ok((source.match(/withTimeout\(/g) || []).length >= 5);
});
