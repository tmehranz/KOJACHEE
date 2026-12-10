import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const modals = await readFile(new URL("../src/components/PublicModals.tsx", import.meta.url), "utf8");

test("customer, product, cart and destination dialogs are loaded on demand", () => {
  for (const name of ["DestinationModal","ProductModal","CartModal","CheckoutModal","CustomerAccountModal","ModuleModal"]) {
    assert.ok(app.includes("const " + name + " = lazy(() => import(\"./components/PublicModals\")"), name + " should be lazy-loaded");
    assert.ok(app.includes("<Suspense fallback="), name + " should have a loading boundary");
    assert.ok(modals.includes("export function " + name + "("), name + " should be exported from the modal module");
  }
  assert.ok(!app.includes("function CheckoutModal("));
});
