import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/AdminOperations.tsx", import.meta.url), "utf8");

test("admin operations workspace bounds every active-tab request and clears its timeout", () => {
  assert.match(source, /const withAdminTimeout=<T,>\(task:Promise<T>,label:string\)/);
  assert.match(source, /new Error\("بارگذاری "\+label\+" بیش از ۱۲ ثانیه طول کشید\."\)/);
  assert.match(source, /task\.then\(value=>\{window\.clearTimeout\(timer\);resolve\(value\);\},error=>\{window\.clearTimeout\(timer\);reject\(error\);\}\)/);
  assert.match(source, /Promise\.allSettled\(requests\.map\(item=>withAdminTimeout\(item\.run\(\),item\.label\)\)\)/);
});
