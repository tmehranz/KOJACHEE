import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const pages = await readFile(new URL("../src/components/PublicCatalogPages.tsx", import.meta.url), "utf8");

test("tourism and store pages are split from the initial application bundle", () => {
  for (const name of ["TourismPage","StorePage"]) {
    assert.ok(app.includes("const " + name + " = lazy(() => import(\"./components/PublicCatalogPages\")"), name + " should be lazy-loaded");
    assert.ok(app.includes("<Suspense fallback="), name + " should have a loading boundary");
    assert.ok(pages.includes("export function " + name + "("), name + " should be exported");
  }
  assert.ok(pages.includes("list of published"));
  assert.ok(pages.includes("loading=\"lazy\""));
  assert.ok(!app.includes('tab === "tourism" && <>'));
  assert.ok(!app.includes('tab === "store" && <>'));
});
