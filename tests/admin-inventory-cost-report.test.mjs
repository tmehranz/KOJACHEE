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

  assert.match(data, /rpc\("get_inventory_cost_report"\)/);
  assert.match(operations, /listInventoryCostReport\(\)/);
  assert.match(operations, /InventoryCostRow/);
  assert.match(operations, /weighted_average_cost_toman/);
  assert.match(operations, /estimated_stock_value_toman/);
  assert.match(operations, /گزارش بهای خرید و ارزش تقریبی انبار/);
  assert.match(operations, /فاقد سابقه خرید/);
  assert.match(operations, /قابل محاسبه نیست/);
  assert.match(operations, /جایگزین حسابداری رسمی/);
  assert.match(styles, /\.admin-inventory-cost-report/);
  assert.match(styles, /@media\(max-width:760px\)/);

  assert.match(migration, /private\.can_manage_finance\(\)/);
  assert.match(migration, /movement_type\s*=\s*'purchase_receipt'/);
  assert.match(migration, /reference_type\s*=\s*'purchase_order'/);
  assert.match(migration, /join public\.purchase_order_items poi/);
  assert.match(migration, /round\(sum\(im\.quantity_delta::numeric\s*\*\s*poi\.unit_cost_toman::numeric\)/);
  assert.match(migration, /order by im\.created_at desc/);
  assert.match(migration, /estimated_stock_value_toman/);
  assert.match(migration, /grant execute on function public\.get_inventory_cost_report[\s\S]*authenticated, service_role/i);
  assert.match(tieBreakMigration, /order by im\.created_at desc,po\.created_at desc,im\.id desc/);
});
