import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/AdminAuthGate.tsx", import.meta.url), "utf8");

test("admin gate does not re-enter role checking on token refresh for the same user", () => {
  assert.match(source, /const identityChanged = currentUserId\.current !== nextUserId/);
  assert.match(source, /identityChanged \|\| event === "SIGNED_OUT"/);
  assert.match(source, /event === "INITIAL_SESSION" && !sessionResolved/);
  assert.match(source, /Token refreshes keep the same user/);
});

test("session restoration and administrator role checks have bounded timeouts", () => {
  assert.match(source, /withTimeout\([\s\S]{0,180}supabase\.auth\.getSession\(\)[\s\S]{0,140}10000/);
  assert.match(source, /supabase\.from\("profiles"\)[\s\S]{0,180}8000/);
  assert.match(source, /بررسی نشست بیش از ۱۰ ثانیه طول کشید/);
  assert.match(source, /مهلت بررسی نقش مدیر به پایان رسید/);
});


test("INITIAL_SESSION resolves the session watchdog and prevents a late getSession result from overwriting it", () => {
  assert.match(source, /const initialSessionEvent = event === "INITIAL_SESSION" && !sessionResolved/);
  assert.match(source, /sessionResolved = true;\s*window\.clearTimeout\(sessionTimer\);/);
  assert.equal((source.match(/if \(!alive \|\| sessionResolved\) return;/g) || []).length, 2);
  assert.match(source, /identityChanged \|\| event === "SIGNED_OUT" \|\| initialSessionEvent/);
});


test("role lookup is abortable and interactive authentication actions have bounded waits", () => {
  assert.match(source, /maybeSingle\(\)\.abortSignal\(AbortSignal\.timeout\(7000\)\)/);
  assert.match(source, /withTimeout\(supabase\.auth\.signInWithPassword/);
  assert.match(source, /withTimeout\(supabase\.auth\.resetPasswordForEmail/);
  assert.match(source, /withTimeout\(supabase\.auth\.signOut\(\)/);
  assert.match(source, /withTimeout\(supabase\.auth\.updateUser/);
});
