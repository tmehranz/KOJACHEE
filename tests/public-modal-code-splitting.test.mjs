import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const modals = await readFile(new URL("../src/components/PublicModals.tsx", import.meta.url), "utf8");
const account = await readFile(new URL("../src/components/CustomerAccountModal.tsx", import.meta.url), "utf8");

test("customer account dialog is deferred until the account panel is opened while heavier dialogs remain lazy", () => {
  assert.match(app, /const CustomerAccountModal = lazy\(\(\) => import\("\.\/components\/CustomerAccountModal"\)/, "account dialog should be code-split from the public startup bundle");
  assert.match(app, /accountOpen && <Suspense fallback=/, "account dialog should expose a loading fallback when first opened");
  assert.ok(account.includes("export function CustomerAccountModal("), "dedicated account module should export the dialog");
  for (const name of ["DestinationModal","ProductModal","CartModal","CheckoutModal","ModuleModal"]) {
    assert.ok(app.includes("const " + name + " = lazy(() => import(\"./components/PublicModals\")"), name + " should remain lazy-loaded");
    assert.ok(modals.includes("export function " + name + "("), name + " should remain in the shared public modal module");
  }
  assert.ok(!app.includes("function CheckoutModal("));
});
