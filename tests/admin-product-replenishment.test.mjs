import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("smart replenishment uses delivered demand, committed inbound stock and per-product parameters", async () => {
  const [migration, roundingFix, helper, component, operations, styles] = await Promise.all([
    read("../supabase/migrations/20261210130000_smart_product_replenishment.sql"),
    read("../supabase/migrations/20261210130001_fix_replenishment_pack_rounding.sql"),
    read("../src/lib/adminProductReplenishment.ts"),
    read("../src/components/AdminProductReplenishment.tsx"),
    read("../src/components/AdminOperations.tsx"),
    read("../src/styles.css")
  ]);
  assert.ok(migration.includes("public.can_manage_inventory()"));
  assert.ok(migration.includes("o.status = 'delivered'"));
  assert.ok(migration.includes("po.status in ('sent', 'partially_received')"));
  assert.ok(migration.includes("lead_time_days"));
  assert.ok(migration.includes("safety_stock_days"));
  assert.ok(migration.includes("target_cover_days"));
  assert.ok(migration.includes("minimum_order_quantity"));
  assert.ok(migration.includes("order_multiple"));
  assert.ok(migration.includes("greatest(poi.quantity_ordered - poi.quantity_received, 0)"));
  assert.ok(migration.includes("'LEAD_TIME_MISSING'"));
  assert.ok(migration.includes("'OUT_OF_STOCK'"));
  assert.ok(migration.includes("grant execute on function public.get_product_replenishment_report(integer) to authenticated, service_role"));
  assert.ok(migration.includes("grant execute on function public.save_product_replenishment_settings(uuid,uuid,integer,integer,integer,integer,integer) to authenticated, service_role"));
  assert.ok(helper.includes('rpc("get_product_replenishment_report", { p_days: days })'));
  assert.ok(helper.includes('rpc("save_product_replenishment_settings"'));
  assert.ok(component.includes("میانگین فروش روزانه"));
  assert.ok(component.includes("خرید باز"));
  assert.ok(component.includes("زمان تأمین نامشخص"));
  assert.ok(component.includes("ذخیره پارامترها"));
  assert.ok(component.includes("حداقل مقدار سفارش"));
  assert.ok(component.includes("مضرب بسته‌بندی"));
  assert.ok(component.includes("نه سفارش قطعی"));
  assert.ok(roundingFix.includes("ceil(greatest(m.raw_qty, m.moq)::numeric / m.order_multiple)"));
  assert.ok(operations.includes("<AdminProductReplenishment />"));
  assert.ok(styles.includes(".admin-product-replenishment"));
  assert.ok(styles.includes("@media(max-width:520px)"));
});
