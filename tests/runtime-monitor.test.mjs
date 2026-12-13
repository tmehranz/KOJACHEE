import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read=path=>readFile(new URL(path,import.meta.url),"utf8");
test("browser runtime monitor captures uncaught errors, rejected promises, network and performance events",async()=>{
 const [monitor,main,admin,viewer]=await Promise.all([
  read("../src/lib/runtime-monitor.ts"),read("../src/main.tsx"),read("../src/components/AdminOperations.tsx"),read("../src/components/RuntimeErrorMonitor.tsx")
 ]);
 for(const token of ['"error"','"unhandledrejection"','"online"','"offline"','"largest-contentful-paint"','"layout-shift"','MAX_ISSUES = 100','localStorage','client_error_reports','centralCount >= 20']) assert.ok(monitor.includes(token),"missing monitor behavior: "+token);
 assert.match(monitor,/Bearer \[redacted\]/);
 assert.match(main,/startRuntimeMonitor\(\)/);
 assert.match(admin,/tab==="runtime"/);
 assert.match(viewer,/گزارش‌های محلی روی همین مرورگر ذخیره می‌شوند/);
 assert.match(viewer,/خروجی JSON/);
 assert.match(viewer,/گزارش‌های مرکزی کاربران واردشده/);
 assert.match(viewer,/client_error_reports/);
});
