import test from "node:test";
import assert from "node:assert/strict";
import { recommendTripGear } from "../src/lib/trip-gear-recommendations.ts";
const catalog = [
  { id: 1, name: "چادر دو نفره", category: "سرپناه و چادر", stockQuantity: 2 },
  { id: 2, name: "کیسه خواب چهارفصل", category: "خواب و استراحت", stockQuantity: 0 },
  { id: 3, name: "اجاق سفری", category: "آشپزی", stockQuantity: 4 },
  { id: 4, name: "چراغ کمپینگ", category: "روشنایی", stockQuantity: 3, isDemo: true }
];
test("camping context ranks shelter and sleep equipment first", () => {
  const result = recommendTripGear(catalog, { tripType: "camping" }, 3);
  assert.deepEqual(result.map(item => item.product.id), [1, 2, 3]);
});
test("demo products are never marked purchasable", () => {
  const result = recommendTripGear(catalog, { tripType: "camping" }, 10);
  assert.equal(result.find(item => item.product.id === 4)?.purchasable, false);
});
test("out-of-stock products remain useful recommendations but cannot be purchased", () => {
  const result = recommendTripGear(catalog, { tripType: "camping" }, 10);
  assert.equal(result.find(item => item.product.id === 2)?.purchasable, false);
});
test("difficult cold-season trips prioritize safety and insulation", () => {
  const result = recommendTripGear([
    { id: 5, name: "کیسه خواب چهارفصل", category: "خواب و استراحت", stockQuantity: 1 },
    { id: 6, name: "چراغ ایمنی و هدلامپ", category: "روشنایی", stockQuantity: 1 }
  ], { tripType: "nature", difficulty: "hard", season: "زمستان" });
  assert.equal(result[0].product.id, 6);
  assert.ok(result.some(item => item.product.id === 5 && item.score >= 5));
});
test("recommendation limit is bounded and invalid limits return no entries", () => {
  assert.equal(recommendTripGear(catalog, { tripType: "camping" }, 100).length, 4);
  assert.equal(recommendTripGear(catalog, { tripType: "camping" }, -1).length, 0);
});
