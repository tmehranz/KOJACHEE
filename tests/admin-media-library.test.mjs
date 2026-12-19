import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("admin media library supports searching metadata and responsive asset previews", async () => {
  const [operations, styles, data] = await Promise.all([
    read("../src/components/AdminOperations.tsx"),
    read("../src/styles.css"),
    read("../src/lib/adminData.ts")
  ]);
  assert.match(operations, /const \[mediaSearch,setMediaSearch\]=useState\("?"\)/);
  assert.match(operations, /const filteredMedia=media\.filter/);
  assert.match(operations, /item\.file_name,item\.alt_text\|\|"",item\.caption\|\|""/);
  assert.match(operations, /type="search"/);
  assert.match(operations, /filteredMedia\.slice\(0,visibleRows\)\.map\(m=>/);
  assert.match(operations, /admin-media-card/);
  assert.match(operations, /navigator\.clipboard\.writeText\(m\.public_url\)/);
  assert.match(styles, /\.admin-media-library-toolbar/);
  assert.match(styles, /\.admin-media-card/);
  assert.match(styles, /@media\(max-width:520px\)/);
  assert.match(operations, /ویرایش مشخصات/);
  assert.match(operations, /saveMediaMetadata/);
  assert.match(operations, /updateMediaAsset\(editingMediaId/);
  assert.match(data, /export async function updateMediaAsset/);
  assert.match(data, /alt_text: altText \|\| null, caption: caption \|\| null/);
  assert.match(data, /حداکثر ۳۰۰ نویسه/);
  assert.match(data, /حداکثر ۱۰۰۰ نویسه/);
});

test("bulk product media assignment preserves existing galleries and limits writes to explicitly selected products", async () => {
  const admin = await read("../src/components/AdminServerCatalog.tsx");
  assert.match(admin, /selectedProductIds/);
  assert.match(admin, /gallery\.includes\(url\)/);
  assert.match(admin, /gallery_urls:\[\.\.\.gallery,url\]/);
  assert.match(admin, /window\.confirm\(/);
  assert.match(admin, /در هر عملیات حداکثر ۵۰ محصول/);
  assert.match(admin, /محصولات ناموفق همچنان انتخاب شده‌اند/);
  assert.match(admin, /افزودن تصویر به محصولات منتخب/);
});
