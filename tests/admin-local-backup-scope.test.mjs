import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/AdminConsole.tsx", import.meta.url), "utf8");

test("admin backup UI explicitly distinguishes local browser catalog backup from a server database backup", () => {
  assert.match(source, /پشتیبان محلی تنظیمات و کاتالوگ اولیه/);
  assert.match(source, /سفارش‌ها، مشتریان، انبار، دفتر مالی، بانک خصوصی/);
  assert.match(source, /جایگزین پشتیبان کامل پایگاه داده و آزمون بازیابی عملیاتی نیست/);
});

test("restoring a local admin backup never claims to restore operational Supabase data", () => {
  assert.match(source, /پشتیبان محلی بازیابی شد/);
  assert.match(source, /داده‌های عملیاتی Supabase تغییر نکردند/);
});
