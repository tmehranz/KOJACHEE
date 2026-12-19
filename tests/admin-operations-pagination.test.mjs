import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/AdminOperations.tsx", import.meta.url), "utf8");
const dataSource = await readFile(new URL("../src/lib/adminData.ts", import.meta.url), "utf8");

test("operational tabs render bounded 50-row windows with a shared load-more control", () => {
  assert.match(source, /const \[visibleRows,setVisibleRows\]=useState\(50\)/);
  assert.match(source, /useEffect\(\(\)=>\{setVisibleRows\(50\);\},\[tab\]\)/);
  assert.match(source, /activeTabCount>visibleRows/);
  assert.match(source, /نمایش ۵۰ مورد بیشتر در فهرست این بخش/);
});

test("large operational lists are sliced before rendering while form dropdowns retain full loaded options", () => {
  for (const expression of [
    "filteredAuditLogs.slice(0,visibleRows).map",
    "customers.slice(0,visibleRows).map",
    "suppliers.slice(0,visibleRows).map",
    "pages.slice(0,visibleRows).map",
    "filteredMedia.slice(0,visibleRows).map",
    "orders.slice(0,visibleRows).map",
    "inventoryProducts.slice(0,visibleRows).map",
    "reorderRows.slice(0,visibleRows).map",
    "filteredInventoryMovements.slice(0,visibleRows).map",
    "financialAccounts.slice(0,visibleRows).map",
    "inventoryCostRows.slice(0,visibleRows).map",
    "financialTransactions.slice(0,visibleRows).map",
    "expenses.slice(0,visibleRows).map",
    "purchaseOrders.slice(0,visibleRows).map"
  ]) assert.ok(source.includes(expression), "missing pagination for " + expression);
  assert.match(source, /inventoryProducts\.map\(p=><option/);
  assert.match(source, /suppliers\.map\(s=><option/);
});


test("operational tables request 100-row server pages and can append later pages", () => {
  assert.match(source, /const PAGE_SIZE=100/);
  assert.match(source, /add\("orders","سفارش‌ها",\(\)=>listOrders\(0,PAGE_SIZE\)\)/);
  assert.match(source, /loadMoreActiveTab=async/);
  assert.match(dataSource, /range\(offset,offset\+pageSize-1\)/);
  for (const fn of ["listOrders","listCustomers","listSuppliers","listInventoryProducts","listInventoryMovements","listFinancialTransactions","listExpenses","listPurchaseOrders","listAdminAuditLogs"]) {
    assert.match(dataSource, new RegExp("export async function " + fn + "\\(offset=0,pageSize="));
  }
  assert.match(source, /activeTabHasMore/);
  assert.match(source, /بارگذاری ۱۰۰ رکورد بعدی از سرور/);
});
