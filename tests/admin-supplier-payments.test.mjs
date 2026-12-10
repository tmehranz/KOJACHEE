import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("supplier payments are atomically linked to purchase orders and finance accounts", async () => {
  const [data, operations, paymentSql, balanceSql, styles] = await Promise.all([
    read("../src/lib/adminData.ts"),
    read("../src/components/AdminOperations.tsx"),
    read("../supabase/migrations/20261210120000_record_supplier_payments.sql"),
    read("../supabase/migrations/20261210120001_supplier_purchase_balances.sql"),
    read("../src/styles.css")
  ]);

  assert.match(data, /rpc\("record_supplier_payment"/);
  assert.match(data, /rpc\("get_supplier_purchase_balances"/);
  assert.match(operations, /listSupplierPurchaseBalances\(\)/);
  assert.match(operations, /recordSupplierPayment\(/);
  assert.match(operations, /Number\.isSafeInteger\(amount\)/);
  assert.match(operations, /amount>balance\.outstanding_toman/);
  assert.match(operations, /ثبت پرداخت و کاهش بدهی/);
  assert.match(operations, /بدهی باز به تأمین‌کنندگان/);
  assert.match(operations, /مانده بدهی تأمین‌کنندگان/);
  assert.match(operations, /پرداخت تأمین‌کننده/);
  assert.match(styles, /\.purchase-order-payment/);
  assert.match(styles, /@media\(max-width:620px\)/);

  assert.match(paymentSql, /private\.can_manage_finance\(\)/);
  assert.match(paymentSql, /from public\.purchase_orders[\s\S]*for update/i);
  assert.match(paymentSql, /from public\.financial_accounts[\s\S]*is_active = true[\s\S]*for update/i);
  assert.match(paymentSql, /category = 'supplier_payment'/);
  assert.match(paymentSql, /p_amount_toman > v_remaining/);
  assert.match(paymentSql, /insert into public\.financial_transactions/);
  assert.match(paymentSql, /reference_type, reference_id/);
  assert.match(paymentSql, /grant execute on function public\.record_supplier_payment[\s\S]*authenticated, service_role/i);

  assert.match(balanceSql, /sum\(ft\.amount_toman\)/);
  assert.match(balanceSql, /greatest\(po\.total_toman - coalesce\(payments\.paid_toman, 0\), 0\)/);
  assert.match(balanceSql, /private\.can_manage_finance\(\)/);
  assert.match(balanceSql, /grant execute on function public\.get_supplier_purchase_balances[\s\S]*authenticated, service_role/i);
});
