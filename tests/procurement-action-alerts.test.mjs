import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const read=p=>readFile(new URL(p,import.meta.url),"utf8");
test("procurement alerts are permission-gated and based on real quote and receipt records",async()=>{
 const [sql,ui,helper,operations]=await Promise.all([
  read("../supabase/migrations/20261210170000_procurement_action_alerts.sql"),
  read("../src/components/AdminProcurementAlerts.tsx"),
  read("../src/lib/adminProcurement.ts"),
  read("../src/components/AdminOperations.tsx")
 ]);
 assert.ok(sql.includes("private.can_manage_inventory()"));
 assert.ok(sql.includes("get_procurement_alerts"));
 assert.ok(sql.includes("overdue_delivery"));
 assert.ok(sql.includes("supplier_price_increase"));
 assert.ok(sql.includes("purchase_price_above_last_cost"));
 assert.ok(sql.includes("cur.cost_toman>=prev.cost_toman*1.10"));
 assert.ok(sql.includes("po.expected_at<current_date"));
 assert.ok(sql.includes("order by case alerts.severity"));
 assert.ok(sql.includes("poi.quantity_received>0"));
 assert.ok(sql.includes("revoke all on function public.get_procurement_alerts() from public,anon"));
 assert.ok(helper.includes('rpc("get_procurement_alerts"'));
 assert.ok(ui.includes("هشدارهای عملیاتی تأمین"));
 assert.ok(ui.includes("افزایش قیمت"));
 assert.ok(ui.includes("تأخیر در تحویل سفارش"));
 assert.ok(operations.includes("<AdminProcurementAlerts />"));
});
