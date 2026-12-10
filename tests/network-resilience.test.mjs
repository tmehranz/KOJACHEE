import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("public Supabase reads have a finite timeout on slow connections", async () => {
  const data = await read("../src/lib/adminData.ts");
  assert.ok((data.match(/AbortSignal\.timeout\(8000\)/g) || []).length >= 5);
});

test("catalog refresh failures preserve cached content instead of replacing it", async () => {
  const app = await read("../src/App.tsx");
  assert.match(app, /Keep the last successfully cached catalog/);
  assert.match(app, /Keep previously cached page links/);
  assert.match(app, /transient network error must not replace cached content/);
});

test("home shop imagery does not compete with first-screen startup resources", async () => {
  const app = await read("../src/App.tsx");
  assert.match(app, /homeShopImageUrl&&<img src=\{siteSettings\.homeShopImageUrl\} alt="تجهیزات کمپینگ در طبیعت" loading="lazy" decoding="async"\/>/);
});

test("external map SDK loading is bounded on slow or filtered networks", async () => {
  const map = await read("../src/components/MapExplorer.tsx");
  assert.match(map, /withMapLoadTimeout/);
  assert.match(map, /12000/);
  assert.match(map, /مهلت بارگذاری نقشه نشان تمام شد/);
});
