import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const admin = await readFile(new URL("../src/components/AdminServerCatalog.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

test("admin unified search spans products, destinations and content pages", () => {
  assert.match(admin, /const \[unifiedSearch, setUnifiedSearch\] = useState\(""\)/);
  assert.match(admin, /from\("content_pages"\)\.select\("id,title,slug,summary,status,updated_at"\)/);
  assert.match(admin, /products\.filter\(item => \[item\.name,item\.brand,item\.sku,item\.barcode,item\.categories\?\.name\]/);
  assert.match(admin, /destinations\.filter\(item => \[item\.name,item\.province,item\.region/);
  assert.match(admin, /contentPages\.filter\(item => \[item\.title,item\.slug,item\.summary\]/);
  assert.match(admin, /حداکثر ۴۰ مورد/);
});

test("unified admin search normalizes Persian and Arabic letter variants and Persian digits", () => {
  assert.match(admin, /replace\(\/\\[يى\\]\/g,"ی"\)/);
  assert.match(admin, /replace\(\/ك\/g,"ک"\)/);
  assert.match(admin, /replace\(\/\\[۰-۹\\]\/g/);
  assert.match(admin, /replace\(\/\\s\+\/g," "\)/);
});

test("unified search results can navigate directly to matching product or destination filters", () => {
  assert.match(admin, /setSection\("products"\);setProductSearch\(item\.title\)/);
  assert.match(admin, /setSection\("destinations"\);setDestinationSearch\(item\.title\)/);
  assert.match(styles, /\.admin-unified-search/);
  assert.match(styles, /\.admin-unified-result/);
});
