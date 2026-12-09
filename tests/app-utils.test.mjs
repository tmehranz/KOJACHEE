import test from "node:test";
import assert from "node:assert/strict";
import { buildMainAppTabUrl, isValidDateRange, isValidIsoDate, matchesSearch, normalizePackingTitle, resolveMainAppTab } from "../src/lib/app-utils.ts";

test("validates real ISO calendar dates and rejects impossible dates", () => {
  assert.equal(isValidIsoDate("2026-12-09"), true);
  assert.equal(isValidIsoDate("2026-02-29"), false);
  assert.equal(isValidIsoDate("2024-02-29"), true);
  assert.equal(isValidIsoDate("2026-13-01"), false);
  assert.equal(isValidIsoDate("09-12-2026"), false);
});

test("validates optional trip dates and chronological ranges", () => {
  assert.equal(isValidDateRange("", ""), true);
  assert.equal(isValidDateRange("2026-12-09", ""), true);
  assert.equal(isValidDateRange("2026-12-09", "2026-12-10"), true);
  assert.equal(isValidDateRange("2026-12-11", "2026-12-10"), false);
  assert.equal(isValidDateRange("2026-02-30", ""), false);
});

test("normalizes checklist labels to prevent Persian/Arabic duplicate variants", () => {
  assert.equal(normalizePackingTitle(" شارژرِ گوشی "), normalizePackingTitle("شارژر گوشی"));
  assert.equal(normalizePackingTitle("كابل"), normalizePackingTitle("کابل"));
});

test("search matches reordered words and Persian/Arabic spelling variants", () => {
  assert.equal(matchesSearch("كاشان باغ", ["باغ فین", "استان اصفهان", "کاشان"]), true);
  assert.equal(matchesSearch("شارژر ۱۲v", ["شارژر خودرو", "12V"]), true);
  assert.equal(matchesSearch("جنگل شمال", ["کویر مرکزی"]), false);
  assert.equal(matchesSearch("   ", ["هر متنی"]), true);
});

test("app sections support direct links and browser history URL state", () => {
  assert.equal(resolveMainAppTab("https://example.test/KOJACHEE/?tab=map"), "map");
  assert.equal(resolveMainAppTab("https://example.test/KOJACHEE/?page=about"), "content");
  assert.equal(resolveMainAppTab("https://example.test/KOJACHEE/?tab=invalid"), "home");
  assert.equal(buildMainAppTabUrl("https://example.test/KOJACHEE/?page=about", "map"), "/KOJACHEE/?tab=map");
  assert.equal(buildMainAppTabUrl("https://example.test/KOJACHEE/?tab=map", "content", "about"), "/KOJACHEE/?page=about&tab=content");
});
