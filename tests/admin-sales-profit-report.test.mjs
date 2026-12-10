import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("sales profit report snapshots historical COGS on the sale inventory movement", async () => {
  const [migration, movingAverageMigration, sequenceMigration, helper, component, operations, styles] = await Promise.all([
    read("../supabase/migrations/20261210120004_sales_cogs_profit_reporting.sql"),
    read("../supabase/migrations/20261210120006_moving_average_cogs_from_inventory_ledger.sql"),
    read("../supabase/migrations/20261210120007_inventory_ledger_sequence_for_moving_average_cogs.sql"),
    read("../src/lib/adminProfit.ts"),
    read("../src/components/AdminSalesProfitReport.tsx"),
    read("../src/components/AdminOperations.tsx"),
    read("../src/styles.css")
  ]);

  assert.ok(migration.includes("unit_cost_snapshot_toman"));
  assert.ok(migration.includes("cogs_recorded_at"));
  assert.ok(migration.includes("private.capture_sale_cost_snapshot()"));
  assert.ok(migration.includes("new.movement_type <> 'sale'"));
  assert.ok(migration.includes("receipt.movement_type = 'purchase_receipt'"));
  assert.ok(migration.includes("sum(receipt.quantity_delta::numeric * poi.unit_cost_toman::numeric)"));
  assert.ok(migration.includes("where o.status = 'delivered'"));
  assert.ok(migration.includes("private.can_manage_finance()"));
  assert.ok(migration.includes("grant execute on function public.get_sales_profit_report() to authenticated, service_role"));
  assert.ok(movingAverageMigration.includes("v_stock_quantity"));
  assert.ok(movingAverageMigration.includes("v_stock_value"));
  assert.ok(movingAverageMigration.includes("v_event.movement_type in ('sale', 'damage')"));
  assert.ok(movingAverageMigration.includes("v_event.return_unit_cost"));
  assert.ok(sequenceMigration.includes("ledger_sequence bigint"));
  assert.ok(sequenceMigration.includes("new.ledger_sequence := nextval"));
  assert.ok(sequenceMigration.includes("im.ledger_sequence < new.ledger_sequence"));
  assert.ok(sequenceMigration.includes("order by im.ledger_sequence"));

  assert.ok(helper.includes('rpc("get_sales_profit_report")'));
  assert.ok(component.includes("gross_profit_toman"));
  assert.ok(component.includes("uncosted_line_count"));
  assert.ok(component.includes("قابل محاسبه نیست"));
  assert.ok(component.includes("فقط سفارش‌های تحویل‌شده"));
  assert.ok(component.includes("سود ناخالص کالا"));
  assert.ok(operations.includes("AdminSalesProfitReport"));
  assert.ok(styles.includes(".admin-sales-profit-row"));
  assert.ok(styles.includes("@media(max-width:900px)"));
});
