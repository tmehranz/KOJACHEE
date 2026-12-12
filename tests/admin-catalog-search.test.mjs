import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const admin = await readFile(new URL("../src/components/AdminServerCatalog.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

test("admin product catalog supports search across product identity fields and status filtering", () => {
  assert.ok(admin.includes('const [productSearch, setProductSearch] = useState("")'));
  assert.ok(admin.includes('const [productStatusFilter, setProductStatusFilter] = useState("all")'));
  for (const field of ["item.name", "item.brand", "item.sku", "item.barcode", "item.categories?.name"]) {
    assert.ok(admin.includes(field), "product search is missing " + field);
  }
  assert.ok(admin.includes("visibleProducts.map(item =>"));
  assert.ok(admin.includes("filteredProducts.slice(0, visibleProductCount)"));
  assert.ok(admin.includes("نمایش ۵۰ محصول بیشتر"));
  assert.ok(admin.includes('item.status === productStatusFilter'));
  assert.ok(admin.includes("نمایش {visibleProducts.length.toLocaleString"));
});

test("admin destination catalog supports search, publication and source verification filters", () => {
  assert.ok(admin.includes('const [destinationSearch, setDestinationSearch] = useState("")'));
  assert.ok(admin.includes('const [destinationStatusFilter, setDestinationStatusFilter] = useState("all")'));
  assert.ok(admin.includes('const [destinationVerificationFilter, setDestinationVerificationFilter] = useState("all")'));
  for (const field of ["item.name", "item.province", "item.region", "...(item.tags || [])"]) {
    assert.ok(admin.includes(field), "destination search is missing " + field);
  }
  assert.ok(admin.includes("visibleDestinations.map(item =>"));
  assert.ok(admin.includes("filteredDestinations.slice(0, visibleDestinationCount)"));
  assert.ok(admin.includes("نمایش ۵۰ مقصد بیشتر"));
  assert.ok(admin.includes("item.verification_status === destinationVerificationFilter"));
});

test("catalog shows useful empty states and responsive filter controls", () => {
  assert.ok(admin.includes("محصولی با این جست‌وجو و فیلتر پیدا نشد."));
  assert.ok(admin.includes("مقصدی با این جست‌وجو و فیلتر پیدا نشد."));
  assert.ok(styles.includes(".admin-catalog-filters"));
  assert.ok(styles.includes(".admin-destination-filters"));
  assert.ok(styles.includes("@media(max-width:600px){.admin-catalog-filters"));
});
