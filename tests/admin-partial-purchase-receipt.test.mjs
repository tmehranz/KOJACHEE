import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("purchase orders support partial receipt quantities per line without over-receiving", async () => {
  const [operations, data, styles] = await Promise.all([
    read("../src/components/AdminOperations.tsx"),
    read("../src/lib/adminData.ts"),
    read("../src/styles.css")
  ]);

  assert.match(data, /export async function receivePurchaseOrder/);
  assert.match(operations, /purchaseReceiptDrafts/);
  assert.match(operations, /receivePurchaseSelection/);
  assert.match(operations, /!Number\.isSafeInteger\(receipt\.quantity\)/);\n  assert.match(operations, /receipt\.quantity>line\.quantity_ordered-line\.quantity_received/);
  assert.match(operations, /ثبت رسید مقدار واردشده/);
  assert.match(operations, /دریافت این مرحله/);
  assert.match(operations, /رسید مرحله‌ای ثبت شد/);
  assert.match(operations, /فقط همین تعداد به موجودی انبار اضافه می‌شود/);
  assert.match(operations, /purchase-order-lines/);
  assert.match(styles, /\.purchase-order-line/);
  assert.match(operations, /max={remaining}/);\n  assert.match(operations, /purchaseReceiptDrafts\\[item\\.id\\]\\?\\?"0"/);
});
