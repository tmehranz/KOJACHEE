import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/AdminOperations.tsx", import.meta.url), "utf8");

const deferredModules = [
  "AdminSalesProfitReport",
  "AdminProductProfitability",
  "AdminProductReplenishment",
  "AdminProcurementWorkbench",
  "AdminProcurementAlerts",
  "AdminPurchaseOrderTimeline"
];

test("heavy admin analytics and procurement modules are loaded on demand", () => {
  for (const name of deferredModules) {
    assert.match(source, new RegExp(`const ${name} = lazy\\(\\(\\) => import\\(`));
    assert.match(source, new RegExp(`<Suspense fallback={<AdminSectionFallback />}><${name}\\b`));
  }
  assert.match(source, /import \{ lazy, Suspense,/);
});

test("admin lazy modules provide a visible loading state", () => {
  assert.match(source, /در حال بارگذاری این بخش مدیریتی/);
  assert.match(source, /role="status"/);
});
