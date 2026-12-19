import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/AdminAuthGate.tsx", import.meta.url), "utf8");

test("admin role verification can be retried without signing out after a transient network failure", () => {
  assert.match(source, /const \[roleCheckAttempt, setRoleCheckAttempt\] = useState\(0\)/);
  assert.match(source, /\[session\?\.user\.id, roleCheckAttempt\]/);
  assert.match(source, /const retryRoleCheck = \(\) =>/);
  assert.match(source, /setRoleCheckAttempt\(attempt => attempt \+ 1\)/);
  assert.match(source, /تلاش مجدد بررسی دسترسی/);
});

test("retry never bypasses the server-side admin role check", () => {
  assert.match(source, /from\("profiles"\)\.select\("role"\)\.eq\("id", session\.user\.id\)\.abortSignal\(AbortSignal\.timeout\(7000\)\)\.maybeSingle\(\)/);
  assert.match(source, /if \(data\?\.role === "admin"\) setState\("allowed"\)/);
  assert.match(source, /if \(!supabase \|\| !session\?\.user\) return/);
});
