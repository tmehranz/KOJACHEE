import test from "node:test";
import assert from "node:assert/strict";
import { normalizeMapSearchText, scoreMapSearchMatch } from "../src/lib/map-search.ts";

test("normalizes Arabic/Persian letter variants, diacritics and spacing", () => {
  assert.equal(normalizeMapSearchText("  كَاشان‌  يزد "), "کاشان یزد");
});

test("normalizes Persian and Arabic digits to comparable Latin digits", () => {
  assert.equal(normalizeMapSearchText("مسیر ۱۲۳ و ٤٥"), "مسیر 123 و 45");
});

test("ranks exact and prefix place-name matches above metadata matches", () => {
  assert.ok(scoreMapSearchMatch("کاشان", ["کاشان", "اصفهان"]) > scoreMapSearchMatch("کاشان", ["باغ فین", "کاشان"]));
  assert.equal(scoreMapSearchMatch("باغ فین", ["باغ فین کاشان"]), 85);
});

test("supports multiword matches across place metadata and rejects empty queries", () => {
  assert.equal(scoreMapSearchMatch("کاشان باغ", ["باغ فین", "کاشان"]), 30);
  assert.equal(scoreMapSearchMatch("   ", ["کاشان"]), 0);
  assert.equal(scoreMapSearchMatch("تهران", ["اصفهان", "مرکز"]), 0);
});
