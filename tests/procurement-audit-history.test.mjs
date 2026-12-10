import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read=p=>readFile(new URL(p,import.meta.url),"utf8");
test("procurement history captures quote and lifecycle changes with permission-gated RPCs",async()=>{
 const [sql,ui,helper,operations,timeline]=await Promise.all([
  read("../supabase/migrations/20261210160000_procurement_audit_and_price_history.sql"),
  read("../src/components/AdminProcurementWorkbench.tsx"),
  read("../src/lib/adminProcurement.ts"),
  read("../src/components/AdminOperations.tsx"),
  read("../src/components/AdminPurchaseOrderTimeline.tsx")
 ]);
 assert.ok(sql.includes("supplier_product_price_history"));
 assert.ok(sql.includes("capture_supplier_product_price_history"));
 assert.ok(sql.includes("purchase_order_events"));
 assert.ok(sql.includes("capture_purchase_order_event"));
 assert.ok(sql.includes("Only draft purchase orders can be marked as sent"));
 assert.ok(sql.includes("get_supplier_product_price_history"));
 assert.ok(sql.includes("get_purchase_order_timeline"));
 assert.ok(sql.includes("private.can_manage_inventory()"));
 assert.ok(helper.includes('rpc("get_supplier_product_price_history"'));
 assert.ok(helper.includes('rpc("mark_purchase_order_sent"'));
 assert.ok(ui.includes("تغییر قیمت"));
 assert.ok(ui.includes("تغییر قیمت"));
 assert.ok(operations.includes("ثبت ارسال به تأمین‌کننده"));
 assert.ok(timeline.includes("تاریخچه و پیگیری سفارش"));
 assert.ok(timeline.includes("getPurchaseOrderTimeline"));
 assert.ok(ui.includes("getSupplierProductPriceHistory"));
 assert.ok(ui.includes("تغییر قیمت"));
});
