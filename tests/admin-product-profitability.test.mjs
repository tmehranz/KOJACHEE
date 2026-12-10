import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("product profitability report provides guarded ABC classification and decision metrics", async () => {
  const [migration, refinement, reorderThreshold, helper, component, operations, styles] = await Promise.all([
    read("../supabase/migrations/20261210120008_product_profitability_abc_analysis.sql"),
    read("../supabase/migrations/20261210120009_refine_abc_classification_and_cost_coverage.sql"),
    read("../supabase/migrations/20261210120010_use_configured_reorder_threshold_in_profitability.sql"),
    read("../src/lib/adminProductProfitability.ts"),
    read("../src/components/AdminProductProfitability.tsx"),
    read("../src/components/AdminOperations.tsx"),
    read("../src/styles.css")
  ]);
  assert.ok(migration.includes("private.can_manage_finance()"));
  assert.ok(migration.includes("o.status = 'delivered'"));
  assert.ok(migration.includes("unit_cost_snapshot_toman"));
  assert.ok(migration.includes("cumulative_positive_profit"));
  assert.ok(refinement.includes("r.cumulative_positive_profit - greatest(r.gross_profit_toman, 0) / 2.0"));
  assert.ok(refinement.includes("then null::numeric"));
  assert.ok(migration.includes("then 'UNCOSTED'"));
  assert.ok(migration.includes("then 'NO_SALES'"));
  assert.ok(migration.includes("then 'LOSS'"));
  assert.ok(migration.includes("grant execute on function public.get_product_profitability_report(integer) to authenticated, service_role"));
  assert.ok(helper.includes('rpc("get_product_profitability_report", { p_days: days })'));
  assert.ok(component.includes("تحلیل ABC"));
  assert.ok(component.includes("gross_margin_percent"));
  assert.ok(component.includes("sales_to_current_stock_ratio"));
  assert.ok(component.includes("بهای ناقص"));
  assert.ok(component.includes("زیان‌ده"));
  assert.ok(component.includes("بدون فروش"));
  assert.ok(component.includes("[30, 90, 365]"));
  assert.ok(component.includes("اقدام پیشنهادی"));
  assert.ok(component.includes("تکمیل سوابق بهای خرید"));
  assert.ok(component.includes("row.reorder_threshold"));
  assert.ok(operations.includes("AdminProductProfitability"));
  assert.ok(styles.includes(".admin-profitability-table"));
  assert.ok(styles.includes("@media(max-width:900px)"));
});
