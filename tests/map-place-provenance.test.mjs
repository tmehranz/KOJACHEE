import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const map = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");
const css = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

test("OpenStreetMap places show their source and unreviewed status", () => {
  assert.ok(map.includes("داده اولیه از OpenStreetMap · هنوز توسط کجاچی بررسی نشده"));
  assert.ok(map.includes('href={selected.official_source_url||"https://www.openstreetmap.org"}'));
});

test("Neshan and verified Kojachee places have distinct provenance labels", () => {
  assert.ok(map.includes("اطلاعات دریافتی از نشان · نیازمند بررسی و تکمیل اطلاعات محلی"));
  assert.ok(map.includes("اطلاعات بررسی و تأییدشده کجاچی"));
});

test("source provenance labels are visually distinct and responsive in the detail sheet", () => {
  assert.ok(css.includes(".kojachee-map-source-note"));
  assert.ok(css.includes(".kojachee-map-source-note.verified"));
});
