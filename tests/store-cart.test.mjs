import test from "node:test";
import assert from "node:assert/strict";
import { normalizeStoreCart, updateStoreCartQuantity, summarizeStoreCart } from "../src/lib/store-cart.ts";

const catalog = [
  { id: 11, price: 1000, stockQuantity: 3, shippingFeeToman: 500, shippingAdditionalUnitToman: 100 },
  { id: 22, price: 2500, stockQuantity: 30, shippingFeeToman: 700, shippingAdditionalUnitToman: 200 },
];

test("normalization removes deleted, invalid, unavailable and over-stock cart lines", () => {
  assert.deepEqual(normalizeStoreCart({ 11: 8, 22: 25, 99: 2, 33: -1 }, catalog), { 11: 3, 22: 20 });
});

test("normalization floors fractional quantities and rejects malformed cart values", () => {
  assert.deepEqual(normalizeStoreCart({ 11: 2.8, 22: "3", 99: "oops" }, catalog), { 11: 2, 22: 3 });
  assert.deepEqual(normalizeStoreCart(null, catalog), {});
  assert.deepEqual(normalizeStoreCart([1, 2], catalog), {});
});

test("normalization returns the original cart reference when it is already valid", () => {
  const cart = { 11: 2, 22: 3 };
  assert.equal(normalizeStoreCart(cart, catalog), cart);
});

test("quantity updates cannot exceed stock or the twenty-unit line cap", () => {
  const atStock = updateStoreCartQuantity({ 11: 2 }, catalog[0], 5);
  assert.deepEqual(atStock, { 11: 3 });
  const capped = updateStoreCartQuantity({ 22: 19 }, catalog[1], 5);
  assert.deepEqual(capped, { 22: 20 });
});

test("quantity updates remove zero lines and do not mutate the input", () => {
  const original = { 11: 1, 22: 2 };
  const next = updateStoreCartQuantity(original, catalog[0], -1);
  assert.deepEqual(next, { 22: 2 });
  assert.deepEqual(original, { 11: 1, 22: 2 });
});

test("unavailable products cannot be added to cart", () => {
  const unavailable = { id: 33, price: 500, stockQuantity: 0 };
  assert.deepEqual(updateStoreCartQuantity({}, unavailable, 1), {});
});

test("cart summary calculates quantity, goods subtotal and per-product shipping correctly", () => {
  const summary = summarizeStoreCart({ 11: 2, 22: 3, 99: 5 }, catalog);
  assert.deepEqual(summary, { count: 5, subtotal: 9500, shipping: 1700, total: 11200 });
});
