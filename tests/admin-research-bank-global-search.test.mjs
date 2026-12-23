import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/components/AdminResearchBank.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/styles-admin-fixes.css", import.meta.url), "utf8");

test("research bank searches the full active dataset server-side for all three tabs", () => {
  assert.match(source, /globalSuppliers/);
  assert.match(source, /globalIdeas/);
  assert.match(source, /globalProducts/);
  assert.match(source, /\.or\(`name\.ilike\.\$\{pattern\}/);
  assert.match(source, /\.or\(`title\.ilike\.\$\{pattern\}/);
  assert.match(source, /\.or\(`name\.ilike\.\$\{pattern\},brand\.ilike/);
  assert.match(source, /range\(0,999\)/);
  assert.match(source, /setTimeout\(async\(\)/);
});

test("research bank exposes supplier, idea, and product filters and sort controls", () => {
  for (const label of [
    "فیلتر نوع تأمین‌کننده",
    "فیلتر شهر تأمین‌کننده",
    "فیلتر اعتبارسنجی",
    "مرتب‌سازی تأمین‌کنندگان",
    "فیلتر وضعیت ایده",
    "مرتب‌سازی ایده‌ها",
    "فیلتر دسته محصول",
    "فیلتر وضعیت محصول",
    "مرتب‌سازی محصولات"
  ]) assert.ok(source.includes(label), `missing control: ${label}`);
});

test("research bank filters remain responsive and keyboard-visible on mobile", () => {
  assert.match(styles, /\.admin-bank-filterbar/);
  assert.match(styles, /@media\(max-width:640px\)/);
  assert.match(styles, /\.admin-bank-filterbar select:focus-visible/);
});
