import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
test("exposed SECURITY DEFINER RPCs use an empty search_path", async()=>{
 const sql=await readFile(new URL("../supabase/migrations/20261213143000_harden_security_definer_search_paths.sql",import.meta.url),"utf8");
 const names=["admin_create_seller_settlement","admin_mark_seller_settlement_paid","admin_set_marketplace_commission","admin_update_return_request","answer_product_question","create_cod_order_with_coupon","get_procurement_alerts","get_purchase_order_timeline","get_seller_dashboard_summary","get_seller_orders","get_supplier_product_price_history","request_order_item_return","seller_update_return_request","update_seller_order_item"];
 for(const name of names)assert.match(sql,new RegExp("alter function public\\."+name+"\\("));
 assert.equal((sql.match(/set search_path = ''/g)||[]).length,15);
});
