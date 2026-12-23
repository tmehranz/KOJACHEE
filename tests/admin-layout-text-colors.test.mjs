import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read=path=>readFile(new URL(path,import.meta.url),"utf8");

test("admin text colors are persisted settings with validated hex values", async()=>{
 const [data,app,consoleSource]=await Promise.all([
  read("../src/lib/adminData.ts"),read("../src/App.tsx"),read("../src/components/AdminConsole.tsx")
 ]);
 assert.match(data,/adminTextColor\?: string/);
 assert.match(data,/adminMutedTextColor\?: string/);
 assert.match(data,/متن اصلی پنل مدیریت/);
 assert.match(data,/متن فرعی پنل مدیریت/);
 assert.match(app,/adminTextColor: "#202b23"/);
 assert.match(app,/--kojachee-admin-text/);
 assert.match(app,/--kojachee-admin-muted-text/);
 assert.match(consoleSource,/رنگ متن اصلی پنل مدیریت/);
 assert.match(consoleSource,/رنگ متن فرعی و توضیحات پنل/);
 assert.match(consoleSource,/admin-admin-text-preview/);
});

test("admin navigation, dashboard and editor grids adapt to mobile widths", async()=>{
 const css=await read("../src/styles-admin-fixes.css");
 assert.match(css,/\.admin-navigation\s*\{/);
 assert.match(css,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
 assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/--kojachee-admin-text/);
 assert.match(css,/--kojachee-admin-muted-text/);
 assert.match(css,/color:var\(--kojachee-admin-text,#202b23\) !important/);
});
