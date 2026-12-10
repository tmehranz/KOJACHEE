import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const modals = await readFile(new URL("../src/components/PublicModals.tsx", import.meta.url), "utf8");
const account = await readFile(new URL("../src/components/CustomerAccountModal.tsx", import.meta.url), "utf8");

test("customer account opens from a dedicated eager module while heavier dialogs remain lazy", () => {
  assert.ok(app.includes('import { CustomerAccountModal } from "./components/CustomerAccountModal"'), "account dialog should not depend on a deferred shared chunk");
  assert.ok(app.includes("{accountOpen && <CustomerAccountModal close={() => setAccountOpen(false)}/> }".replace("/> }","/>}")), "account dialog should render directly when opened");
  assert.ok(account.includes("export function CustomerAccountModal("), "dedicated account module should export the dialog");
  for (const name of ["DestinationModal","ProductModal","CartModal","CheckoutModal","ModuleModal"]) {
    assert.ok(app.includes("const " + name + " = lazy(() => import(\"./components/PublicModals\")"), name + " should remain lazy-loaded");
    assert.ok(modals.includes("export function " + name + "("), name + " should remain in the shared public modal module");
  }
  assert.ok(!app.includes("function CheckoutModal("));
});
