import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read=path=>readFile(new URL(path,import.meta.url),"utf8");

test("admin audit center exposes filters and reads only the RLS-protected audit table", async()=>{
 const [admin,data]=await Promise.all([read("../src/components/AdminOperations.tsx"),read("../src/lib/adminData.ts")]);
 assert.match(admin,/گزارش رخدادهای مدیریتی/);
 assert.match(admin,/auditAction/);
 assert.match(admin,/auditEntity/);
 assert.match(admin,/auditFromDate/);
 assert.match(admin,/auditToDate/);
 assert.match(admin,/listAdminAuditLogs/);
 assert.match(data,/from\("audit_logs"\)/);
 assert.match(data,/limit\(200\)/);
});

test("audit writer is private, immutable to API roles and attached to all existing audited workspaces", async()=>{
 const migration=await read("../supabase/migrations/20261213142000_admin_audit_log_hardening.sql");
 assert.match(migration,/create or replace function private\.write_audit_log/);
 assert.match(migration,/set search_path = ''/);
 assert.match(migration,/revoke all on public\.audit_logs from public, anon, authenticated/);
 assert.match(migration,/grant select on public\.audit_logs to authenticated/);
 assert.match(migration,/drop function if exists public\.write_audit_log/);
 for(const table of ["content_pages","destinations","expenses","financial_transactions","media_assets","orders","products","purchase_orders","suppliers"]) assert.match(migration,new RegExp("audit_"+table));
});
