import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/AdminResearchBank.tsx", import.meta.url), "utf8");

test("supplier and idea banks fetch bounded pages with request timeouts", () => {
  assert.match(source, /const PAGE_SIZE=100/);
  assert.equal((source.match(/\.range\(0,PAGE_SIZE-1\)\.abortSignal\(AbortSignal\.timeout\(12000\)\)/g) || []).length, 2);
  assert.match(source, /\.range\(from,from\+PAGE_SIZE-1\)\.abortSignal\(AbortSignal\.timeout\(12000\)\)/);
  assert.doesNotMatch(source, /\.limit\(300\)/);
  assert.doesNotMatch(source, /\.limit\(500\)/);
});

test("supplier and idea banks expose explicit load-more controls and deduplicate page overlaps", () => {
  assert.match(source, /loadMoreSuppliers=async/);
  assert.match(source, /loadMoreIdeas=async/);
  assert.match(source, /seen=new Set\(current\.map\(item=>item\.id\)\)/);
  assert.match(source, /بارگذاری ۱۰۰ تأمین‌کننده بعدی/);
  assert.match(source, /بارگذاری ۱۰۰ ایده بعدی/);
});
