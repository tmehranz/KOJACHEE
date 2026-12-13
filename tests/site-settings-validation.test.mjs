import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const adminData = await readFile(new URL("../src/lib/adminData.ts", import.meta.url), "utf8");
const adminUi = await readFile(new URL("../src/components/AdminOperations.tsx", import.meta.url), "utf8");

test("global site settings are validated before persistence", () => {
  assert.match(adminData, /export function validatePublicSiteSettings\(settings: SiteSettings\)/);
  assert.match(adminData, /validatePublicSiteSettings\(settings\);[\s\S]*from\("site_settings"\)/);
});

test("global settings validation protects colors, links, contact data and layout permutations", () => {
  assert.match(adminData, /\^#\[0-9a-fA-F\]\{6\}\$/);
  assert.match(adminData, /url\.protocol !== "https:" && url\.protocol !== "http:"/);
  assert.match(adminData, /ایمیل پشتیبانی معتبر نیست/);
  assert.match(adminData, /ترتیب منوی اصلی ناقص یا تکراری است/);
  assert.match(adminData, /ترتیب بخش‌های صفحه اصلی ناقص یا تکراری است/);
  assert.match(adminData, /فایل تعاملی Rive باید با پسوند \.riv باشد/);
});


test("custom navigation validates unique ids, safe URLs and one-level parent-child relationships", () => {
  const fn = adminData.slice(adminData.indexOf("export function validatePublicSiteSettings"), adminData.indexOf("export async function getPublicSiteSettings"));
  assert.match(fn, /customNavLinks/);
  assert.match(fn, /زیرمنو باید به یک پیوند اصلی معتبر/);
  assert.match(fn, /فقط یک سطح تو‌در‌تو مجاز است/);
  assert.match(fn, /پیوندهای منو فقط می‌توانند از HTTP یا HTTPS استفاده کنند/);
});

test("admin settings still provide save and discard controls", () => {
  assert.match(adminUi, /ذخیره و انتشار تنظیمات مرکزی اپ|تنظیمات ذخیره شده‌اند/);
  assert.match(adminUi, /بازگردانی تغییرات ذخیره‌نشده/);
});


test("admin settings provide an immediate brand preview and explicit unsaved-change state", () => {
  assert.match(adminUi, /className="admin-live-preview"/);
  assert.match(adminUi, /settingsDraft\.brandName/);
  assert.match(adminUi, /settingsDraft\.logoUrl/);
  assert.match(adminUi, /settingsDraft\.primaryColor/);
  assert.match(adminUi, /settingsDraft\.accentColor/);
  assert.match(adminUi, /settingsDraft\.heroTitle/);
  assert.match(adminUi, /const settingsDirty=JSON\.stringify\(settingsDraft\)!==JSON\.stringify\(settings\)/);
  assert.match(adminUi, /disabled=\{busy\|\|!settingsDirty\}/);
});
