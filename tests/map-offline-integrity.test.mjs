import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/lib/map-offline-tiles.ts", import.meta.url), "utf8");

test("offline map packs are not registered when any tile download fails", () => {
  assert.match(source, /if\s*\(progress\.failed\s*>\s*0\)/);
  assert.match(source, /دانلود بسته کامل نشد/);
  assert.match(source, /writeOfflineTilePack\(storage, pack\)/);
  assert.ok(source.indexOf("if (progress.failed > 0)") < source.indexOf("writeOfflineTilePack(storage, pack)"));
});

test("newly downloaded tiles are rolled back when a pack fails", () => {
  assert.match(source, /const newlyCachedUrls: string\[\] = \[\]/);
  assert.match(source, /newlyCachedUrls\.push\(url\)/);
  assert.match(source, /newlyCachedUrls\.map\(url => cache\.delete\(url\)\)/);
});
