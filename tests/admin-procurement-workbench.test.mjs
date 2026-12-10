import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = p => readFile(new URL(p, import.meta.url), "utf8");

test("supplier comparison uses recorded offers and real receipt ledger, and drafts are guarded", async () => {
  const [migration, component, helper, operations, styles] = await Promise.all([
    read("../supabase/migrations/20261210140000_supplier_comparison_and_replenishment_drafts.sql"),
    read("../src/components/AdminProcurementWorkbench.tsx"),
    read("../src/lib/adminProcurement.ts"),
    read("../src/components/AdminOperations.tsx"),
    read("../src/styles.css")
  ]);
  assert.ok(migration.includes("private.can_manage_inventory()"));
  assert.ok(migration.includes("public.supplier_products"));
  assert.ok(migration.includes("public.inventory_movements"));
  assert.ok(migration.includes("im.reference_type='purchase_order'"));
  assert.ok(migration.includes("avg(extract(epoch from (r.first_received_at-po.created_at))/86400.0)"));
  assert.ok(migration.includes("receipt_fill_rate"));
  assert.ok(migration.includes("An open purchase order already contains this product"));
  assert.ok(migration.includes("Supplier price is missing"));
  assert.ok(migration.includes("private.create_purchase_order("));
  assert.ok(migration.includes("grant execute on function public.create_replenishment_purchase_draft"));
  assert.ok(helper.includes('rpc("get_supplier_product_comparison"'));
  assert.ok(helper.includes('rpc("save_supplier_product_offer"'));
  assert.ok(helper.includes('rpc("create_replenishment_purchase_draft"'));
  assert.ok(component.includes("میانگین اولین رسید واقعی"));
  assert.ok(component.includes("نرخ تکمیل مقدار سفارش"));
  assert.ok(component.includes("ساخت پیش‌نویس خرید"));
  assert.ok(component.includes("window.confirm"));
  assert.ok(component.includes("قیمت ثبت نشده"));
  assert.ok(operations.includes("<AdminProcurementWorkbench onChanged={()=>void load()}/>"));
  assert.ok(styles.includes(".admin-procurement-workbench"));
  assert.ok(styles.includes("@media(max-width:520px)"));
});
