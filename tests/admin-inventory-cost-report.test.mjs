import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("inventory cost report derives weighted cost from received purchase ledger entries", async () => {
  const [data, operations, migration, tieBreakMigration, styles] = await Promise.all([
    read("../src/lib/adminData.ts"),
    read("../src/components/AdminOperations.tsx"),
    read("../supabase/migrations/20261210120002_inventory_cost_report.sql"),
    read("../supabase/migrations/20261210120003_inventory_cost_report_latest_purchase_tiebreak.sql"),
    read("../src/styles.css")
  ]);

  assert.ok(data.includes('rpc("get_inventory_cost_report")'));
  assert.ok(operations.includes("listInventoryCostReport()"));
  assert.ok(operations.includes("InventoryCostRow"));
  assert.ok(operations.includes("weighted_average_cost_toman"));
  assert.ok(operations.includes("estimated_stock_value_toman"));
  assert.ok(operations.includes("گزارش بهای خرید و ارزش تقریبی انبار"));
  assert.ok(operations.includes("فاقد سابقه خرید"));
  assert.ok(operations.includes("قابل محاسبه نیست"));
  assert.ok(operations.includes("جایگزین حسابداری رسمی"));
  assert.ok(styles.includes(".admin-inventory-cost-report"));
  assert.ok(styles.includes("@media(max-width:760px)"));

  assert.ok(migration.includes("private.can_manage_finance()"));
  assert.ok(migration.includes("im.movement_type='purchase_receipt'"));
  assert.ok(migration.includes("im.reference_type='purchase_order'"));
  assert.ok(migration.includes("join public.purchase_order_items poi"));
  assert.ok(migration.includes("round(sum(im.quantity_delta::numeric*poi.unit_cost_toman::numeric)"));
  assert.ok(migration.includes("order by im.created_at desc"));
  assert.ok(migration.includes("estimated_stock_value_toman"));
  assert.ok(migration.includes("grant execute on function public.get_inventory_cost_report() to authenticated, service_role"));
  assert.ok(tieBreakMigration.includes("order by im.created_at desc,po.created_at desc,im.id desc"));
});
