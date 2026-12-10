import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const modals = await readFile(new URL("../src/components/PublicModals.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
const data = await readFile(new URL("../src/data.ts", import.meta.url), "utf8");

test("destination cards use lazy-loaded semantic images with meaningful alternative text", () => {
  assert.match(app, /<img src=\{destination\.image\} alt=\{\(destination\.imageStatus === "provided" \? "تصویر " : "تصویر نمونه برای "\) \+ destination\.name\} loading="lazy" decoding="async"/);
  assert.match(app, /تصویر ثبت نشده/);
  assert.match(app, /live=\{publicDestinationsLive\}/);
  assert.match(modals, /اطلاعات از کاتالوگ منتشرشده کجاچی دریافت شده است/);
  assert.match(modals, /destination\.verificationStatus === "verified"/);
  assert.match(modals, /destination\.officialSourceUrl/);
  assert.match(modals, /destination\.accessNotes/);
  assert.match(modals, /destination\.safetyNotes/);
  assert.match(modals, /این مقصد از فهرست نمونه اولیه نمایش داده می‌شود/);
  assert.match(app, /تصویر نمونه/);
});

test("live destination records distinguish provided cover photos from missing images", () => {
  assert.match(app, /imageStatus: row\.cover_image_url \? \("provided" as const\) : \("missing" as const\)/);
  assert.match(data, /imageStatus\?: "sample" \| "provided" \| "missing"/);
});

test("destination cards adapt to compact horizontal mobile layouts", () => {
  assert.match(styles, /\.destination\{display:grid;grid-template-columns:minmax\(112px,\.78fr\) minmax\(0,1\.22fr\)/);
  assert.match(styles, /\.destphoto>img\{position:absolute;z-index:-2/);
});
