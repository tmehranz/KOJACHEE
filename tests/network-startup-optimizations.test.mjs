import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("HTML warms the Supabase connection before the first data request", async () => {
  const html = await read("../index.html");
  assert.match(html, /rel="preconnect" href="https:\/\/istrgsypaozpyudpdkeg\.supabase\.co"/);
});

test("non-critical content images are lazy loaded while the hero remains eager", async () => {
  const app = await read("../src/App.tsx");
  assert.match(app, /چشم‌انداز طبیعت ایران" loading="eager" fetchPriority="high"/);
  assert.match(app, /تصویر مطلب کجاچی"} loading="lazy" decoding="async"/);
  assert.match(app, /تصویر نمونه برای " \+ destination\.name\} loading="lazy" decoding="async"/);
});

test("service worker manifest lookup has a bounded timeout", async () => {
  const sw = await read("../public/sw.js");
  assert.match(sw, /setTimeout\(\(\) => manifestController\.abort\(\), 3500\)/);
  assert.match(sw, /signal: manifestController\.signal/);
});
