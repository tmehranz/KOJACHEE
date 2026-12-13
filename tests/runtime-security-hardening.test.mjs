import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read=path=>readFile(new URL(path,import.meta.url),"utf8");
test("runtime report storage enforces ownership, admin-only reads and per-user rate limits",async()=>{
 const sql=await read("../supabase/migrations/20261213143506_centralized_client_runtime_reports.sql");
 assert.match(sql,/enable row level security/i);
 assert.match(sql,/users submit own runtime reports/);
 assert.match(sql,/user_id = \(select auth.uid\(\)\)/);
 assert.match(sql,/admins read runtime reports/);
 assert.match(sql,/private\.is_admin\(\)/);
 assert.match(sql,/limit_client_error_reports/);
 assert.match(sql,/pg_advisory_xact_lock/);
 assert.match(sql,/recent_count >= 30/);
 assert.match(sql,/revoke all on public\.client_error_reports from public, anon, authenticated/i);
});
test("marketplace policy consolidation preserves admin and seller ownership paths",async()=>{
 const sql=await read("../supabase/migrations/20261213143408_consolidate_marketplace_rls_policies.sql");
 for(const table of ["product_questions","product_reviews","products","seller_stores"]) assert.ok(sql.includes("on public."+table));
 assert.match(sql,/private\.can_edit_content\(\)/);
 assert.match(sql,/private\.is_store_owner\(seller_store_id\)/);
 assert.match(sql,/seller_store_id is null or review_status = 'approved'/);
});
