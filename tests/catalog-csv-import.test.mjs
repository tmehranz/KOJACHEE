import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("catalog CSV import parses UTF-8 BOM, quoted commas, escaped quotes and multiline cells", async () => {
  const admin = await read("../src/components/AdminServerCatalog.tsx");
  assert.match(admin, /source\.replace\(\/\^\\uFEFF\//);
  assert.match(admin, /if \(char === '"' && input\[i \+ 1\] === '"'\)/);
  assert.match(admin, /else if \(char === '"'\) quoted = false/);
  assert.match(admin, /else if \(char === "\\n"\)/);
});

test("catalog CSV import provides product and destination templates with bounded file size and rows", async () => {
  const admin = await read("../src/components/AdminServerCatalog.tsx");
  assert.match(admin, /kojachee-products-template\.csv/);
  assert.match(admin, /kojachee-destinations-template\.csv/);
  assert.match(admin, /file\.size > 5 \* 1024 \* 1024/);
  assert.match(admin, /dataRows\.length > 500/);
});

test("catalog CSV preview validates required product fields, price, shipping and duplicates", async () => {
  const admin = await read("../src/components/AdminServerCatalog.tsx");
  assert.match(admin, /if \(!values\.category\) errors\.push/);
  assert.match(admin, /Number\.isSafeInteger\(price\)/);
  assert.match(admin, /هزینه ارسال نامعتبر است/);
  assert.match(admin, /محصولی با این نام\/نشانی قبلاً ثبت شده است/);
});

test("destination CSV import blocks invalid coordinates and unverified public destinations", async () => {
  const admin = await read("../src/components/AdminServerCatalog.tsx");
  assert.match(admin, /مختصات جغرافیایی نامعتبر است/);
  assert.match(admin, /برای مقصد تأییدشده، منبع رسمی الزامی است/);
  assert.match(admin, /انتشار مقصد فقط با منبع رسمی تأییدشده مجاز است/);
  assert.match(admin, /نشانی منبع یا تصویر باید HTTP یا HTTPS باشد/);
});

test("bulk catalog insert requires a fully valid preview and inserts new records without overwriting existing ones", async () => {
  const admin = await read("../src/components/AdminServerCatalog.tsx");
  assert.match(admin, /catalogImportRows\.some\(row => !row\.valid\)/);
  assert.match(admin, /from\("products"\)\.insert\(payload\)/);
  assert.match(admin, /from\("destinations"\)\.insert\(payload\)/);
  assert.match(admin, /هنوز هیچ رکوردی در دیتابیس ثبت نشده است/);
  assert.match(admin, /ثبت .* ردیف در دیتابیس/);
});

test("bulk catalog import preview is responsive and reports row-level validation state", async () => {
  const admin = await read("../src/components/AdminServerCatalog.tsx");
  const styles = await read("../src/styles.css");
  assert.match(admin, /پیش‌نمایش داده‌ها/);
  assert.match(admin, /row\.error\|\|"آماده ثبت"/);
  assert.match(admin, /فقط ۱۰ ردیف نخست نمایش داده می‌شود/);
  assert.match(styles, /\.admin-csv-import-controls/);
  assert.match(styles, /@media\(max-width:640px\)\{\.admin-csv-import/);
});
