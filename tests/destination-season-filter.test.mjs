import test from "node:test";
import assert from "node:assert/strict";
import { matchesDestinationSeason } from "../src/lib/destination-filters.ts";

test("season filter matches a season inside compound Persian labels", () => {
  assert.equal(matchesDestinationSeason("بهار و پاییز", "بهار"), true);
  assert.equal(matchesDestinationSeason("پاییز تا اوایل بهار", "بهار"), true);
  assert.equal(matchesDestinationSeason("تابستان", "زمستان"), false);
});

test("season filter is permissive for missing metadata and all-seasons selection", () => {
  assert.equal(matchesDestinationSeason(undefined, "بهار"), true);
  assert.equal(matchesDestinationSeason("زمستان", "همه فصل‌ها"), true);
});

test("season matching normalizes whitespace and Arabic/Persian characters", () => {
  assert.equal(matchesDestinationSeason("بهار، تابستان", "تابستان"), true);
  assert.equal(matchesDestinationSeason("بهار و پاییز", " زمستان "), false);
});
