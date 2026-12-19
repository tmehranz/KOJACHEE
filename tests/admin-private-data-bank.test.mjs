import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("admin private bank reads and writes through its dedicated protected table", async () => {
  const adminData = await read("../src/lib/adminData.ts");
  const adminConsole = await read("../src/components/AdminConsole.tsx");
  assert.match(adminData, /from\("admin_data_bank"\)[\s\S]*?select\("categories,entries"\)/);
  assert.match(adminData, /from\("admin_data_bank"\)[\s\S]*?upsert\(/);
  assert.match(adminConsole, /saveAdminDataBank\(settings\.dataBankCategories/);
  assert.match(adminConsole, /getAdminDataBank\(\)/);
  assert.match(adminConsole, /اطلاعات تماس و یادداشت‌ها در تنظیمات عمومی سایت قرار نمی‌گیرند/);
});

test("private bank table is administrator-only and cannot be read by anon or ordinary users", async () => {
  const migration = await read("../supabase/migrations/20261219154645_secure_admin_data_bank.sql");
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /revoke all on public\.admin_data_bank from public, anon, authenticated/i);
  assert.match(migration, /grant select, insert, update, delete on public\.admin_data_bank to authenticated/i);
  assert.match(migration, /to authenticated[\s\S]*?using \(private\.is_admin\(\)\)[\s\S]*?with check \(private\.is_admin\(\)\)/i);
});

test("legacy public site settings cannot reintroduce private bank records", async () => {
  const migration = await read("../supabase/migrations/20261219154828_prevent_private_bank_settings_reintroduction.sql");
  assert.match(migration, /new\.settings := coalesce\(new\.settings, '\{\}'::jsonb\) - 'dataBankCategories' - 'dataBankEntries'/);
  assert.match(migration, /before insert or update of settings on public\.site_settings/i);
});
