import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const admin = await readFile(new URL("../src/components/AdminServerCatalog.tsx", import.meta.url), "utf8");

test("product and destination saves verify a returned row instead of trusting an error-free update", () => {
  assert.ok(admin.includes('await supabase.from("products").update(payload).eq("id", productId).select("id").single()'));
  assert.ok(admin.includes('await supabase.from("products").insert(payload).select("id").single()'));
  assert.ok(admin.includes('await supabase.from("destinations").update(payload).eq("id", destinationId).select("id").single()'));
  assert.ok(admin.includes('await supabase.from("destinations").insert(payload).select("id").single()'));
  assert.ok(admin.includes('if (!result.data?.id) throw new Error("رکورد محصول ذخیره نشد یا مجوز ویرایش آن وجود ندارد.")'));
  assert.ok(admin.includes('if (!result.data?.id) throw new Error("رکورد مقصد ذخیره نشد یا مجوز ویرایش آن وجود ندارد.")'));
});

test("archive operation verifies that an actual row was changed", () => {
  assert.ok(admin.includes('.update({ status: "archived" }).eq("id", id).select("id").single()'));
  assert.ok(admin.includes("if (!data?.id) throw new Error("));
  assert.ok(admin.includes("هیچ رکوردی بایگانی نشد"));
});
