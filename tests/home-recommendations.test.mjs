import test from "node:test";
import assert from "node:assert/strict";
import { recommendDestinations, recordDestinationView } from "../src/lib/home-recommendations.ts";

const places = [
  { id: 1, name: "الف", province: "الف", region: "شمال", tag: "جنگل", description: "", image: "", featured: true },
  { id: 2, name: "ب", province: "ب", region: "شمال", tag: "جنگل", description: "", image: "" },
  { id: 3, name: "پ", province: "پ", region: "جنوب", tag: "ساحل", description: "", image: "" },
  { id: 4, name: "ت", province: "ت", region: "مرکز", tag: "کویر", description: "", image: "", verificationStatus: "verified" }
];

test("personalized ranking favors saved and similar destinations", () => {
  const ranked = recommendDestinations(places, [3], [1]);
  assert.equal(ranked[0].id, 3);
  assert.equal(ranked[1].id, 2);
});

test("recently viewed places are excluded and output is bounded", () => {
  const ranked = recommendDestinations(places, [], [1, 2], 1);
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].id, 4);
});

test("invalid limits and IDs are handled safely", () => {
  assert.deepEqual(recommendDestinations(places, [0, -1, 1], [], -3), []);
  assert.equal(recommendDestinations(places, [], [], 100).length, 4);
});

test("view tracking safely ignores invalid IDs when storage is unavailable", () => {
  assert.doesNotThrow(() => recordDestinationView(-1));
});
