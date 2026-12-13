import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseBulkProductSpecifications, settleInBatches } from "../src/lib/bulk-product-specs.ts";

test("bulk specifications parse Persian labels, preserve input order and trim values", () => {
  const result = parseBulkProductSpecifications(" جنس بدنه : آلومینیوم \nظرفیت: ۴ نفر\nوزن： ۲٫۵ کیلوگرم ");
  assert.equal(result.error, null);
  assert.deepEqual(result.specs, [
    { label: "جنس بدنه", value: "آلومینیوم", sort_order: 0 },
    { label: "ظرفیت", value: "۴ نفر", sort_order: 1 },
    { label: "وزن", value: "۲٫۵ کیلوگرم", sort_order: 2 }
  ]);
});

test("bulk specifications reject malformed, duplicate, oversized and excessive entries", () => {
  assert.match(parseBulkProductSpecifications("ظرفیت چهار نفر").error, /عنوان: مقدار/);
  assert.match(parseBulkProductSpecifications("وزن: ۲\n وزن : ۳").error, /تکراری/);
  assert.match(parseBulkProductSpecifications("الف: " + "x".repeat(301)).error, /۳۰۰/);
  assert.match(parseBulkProductSpecifications(Array.from({ length: 31 }, (_, i) => "ویژگی" + i + ": مقدار").join("\n")).error, /۳۰/);
  assert.match(parseBulkProductSpecifications("x".repeat(12001)).error, /۱۲٬۰۰۰/);
});

test("bulk update worker respects concurrency and preserves result order", async () => {
  let active = 0;
  let peak = 0;
  const results = await settleInBatches([0,1,2,3,4,5,6,7,8,9], async value => {
    active++;
    peak = Math.max(peak, active);
    await new Promise(resolve => setTimeout(resolve, (9 - value) % 3));
    active--;
    if (value === 4) throw new Error("failed");
    return value * 2;
  }, 3);
  assert.equal(peak, 3);
  assert.equal(results.length, 10);
  assert.deepEqual(results[0], { status: "fulfilled", value: 0 });
  assert.equal(results[4].status, "rejected");
  assert.deepEqual(results[9], { status: "fulfilled", value: 18 });
});

test("admin bulk editor persists sort order and limits concurrent Supabase writes", async () => {
  const admin = await readFile(new URL("../src/components/AdminServerCatalog.tsx", import.meta.url), "utf8");
  assert.match(admin, /parseBulkProductSpecifications\(bulkSpecifications\)/);
  assert.match(admin, /specs\.map\(spec => \(\{ product_id: item\.id, \.\.\.spec \}\)\)/);
  assert.match(admin, /settleInBatches\(selected,[\s\S]*?, 5\)/);
  assert.match(admin, /AbortSignal\.timeout\(15000\)/);
  assert.match(admin, /maxLength=\{12000\}/);
  assert.match(admin, /حداکثر ۳۰ مشخصه/);
});
