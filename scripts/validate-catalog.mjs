import assert from "node:assert/strict";
import { destinations, products } from "../src/data.ts";

const validRegions = new Set(["شمال", "غرب", "مرکز", "جنوب", "شرق", "شمال‌غرب"]);
const destinationIds = destinations.map(item => item.id);
const destinationNames = destinations.map(item => item.name);
const productIds = products.map(item => item.id);

assert.ok(destinations.length >= 15, "The discovery catalog should contain at least 15 destinations.");
assert.equal(new Set(destinationIds).size, destinationIds.length, "Destination IDs must be unique.");
assert.equal(new Set(destinationNames).size, destinationNames.length, "Destination names must be unique.");
assert.ok(destinations.every(item => item.name.trim() && item.province.trim() && item.tag.trim()), "Each destination needs a name, province, and attraction type.");
assert.ok(destinations.every(item => validRegions.has(item.region)), "Every destination must map to a supported discovery region.");
assert.ok(destinations.every(item => /^https:\/\//.test(item.image)), "Every sample destination needs an HTTPS image URL.");
assert.ok(destinations.filter(item => item.featured).length >= 3, "At least three featured destinations are required.");
assert.equal(new Set(productIds).size, productIds.length, "Product IDs must be unique.");
assert.ok(products.length >= 24, "The sample store should contain at least 24 products.");
assert.ok(products.every(item => item.name.trim() && item.category.trim() && item.tag.trim() && Number.isSafeInteger(item.price) && item.price > 0), "Products must have a name, category, tag, and positive integer price.");
assert.ok(products.every(item => /^https:\/\//.test(item.image)), "Every sample product needs an HTTPS illustrative image URL.");
assert.ok(new Set(products.map(item => item.category)).size >= 9, "The store should expose a broad set of product categories.");

console.log("KOJACHEE catalog validation passed:");
console.log("- " + destinations.length + " destinations, unique IDs/names, valid regions and HTTPS images");
console.log("- " + products.length + " products across " + new Set(products.map(item => item.category)).size + " categories, unique IDs, illustrative images and valid positive integer prices");
