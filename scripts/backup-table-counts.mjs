import { createClient } from "@supabase/supabase-js";
import { readFile, writeFile } from "node:fs/promises";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");

const TABLES = [
  "profiles", "customers", "site_settings", "admin_data_bank", "content_pages",
  "categories", "destinations", "destination_media", "products", "product_media",
  "product_specifications", "product_reviews", "product_questions", "product_ideas",
  "suppliers", "supplier_products", "seller_stores", "orders", "order_items",
  "purchase_orders", "purchase_order_items", "inventory_movements", "expenses",
  "financial_accounts", "financial_transactions", "trips", "trip_stops",
  "user_trip_planner_state", "map_places", "map_reports", "seller_settlement_batches",
  "seller_settlement_items", "order_item_return_requests"
];

const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const counts = { version: 1, capturedAt: new Date().toISOString(), tables: {} };
for (const table of TABLES) {
  const { count, error } = await supabase.from(table).select("*", { count: "exact", head: true });
  if (error) throw new Error("Could not count " + table + ": " + error.message);
  counts.tables[table] = count ?? 0;
}

const expectedPath = process.env.EXPECTED_COUNTS_FILE;
if (expectedPath) {
  const expected = JSON.parse(await readFile(expectedPath, "utf8"));
  const mismatches = [];
  for (const table of TABLES) {
    const before = expected.tables?.[table];
    const after = counts.tables[table];
    if (typeof before !== "number" || before !== after) mismatches.push(table + ": backup=" + before + ", restored=" + after);
  }
  if (mismatches.length) throw new Error("Database restore row-count mismatch:\n" + mismatches.join("\n"));
  process.stdout.write("Database restore row counts match for " + TABLES.length + " core tables.\n");
} else {
  const output = process.env.BACKUP_COUNTS_FILE || "backup/database/table-counts.json";
  await writeFile(output, JSON.stringify(counts, null, 2) + "\n");
  process.stdout.write("Database row-count manifest written for " + TABLES.length + " core tables.\n");
}
