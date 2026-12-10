import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("inventory management exposes an auditable movement ledger with search and signed quantities", async () => {
  const [operations, data] = await Promise.all([
    read("../src/components/AdminOperations.tsx"),
    read("../src/lib/adminData.ts")
  ]);

  assert.match(data, /export async function listInventoryMovements/);
  assert.match(data, /from\("inventory_movements"\)/);
  assert.match(data, /products\(name,sku\)/);
  assert.match(operations, /listInventoryMovements\(\)/);
  assert.match(operations, /inventoryMovements/);
  assert.match(operations, /filteredInventoryMovements/);
  assert.match(operations, /movement_type/);
  assert.match(operations, /quantity_delta/);
  assert.match(operations, /admin-inventory-ledger/);
  assert.match(operations, /جست‌وجو در گردش‌های انبار/);
  assert.match(operations, /ثبت‌شده در دفتر گردش/);
  assert.match(operations, /loadFailures\.includes\("دفتر گردش انبار"\)/);
  assert.match(operations, /تلاش دوباره/);
  assert.match(operations, /item\.products\?\.\[0\]\?\.sku/);
});
