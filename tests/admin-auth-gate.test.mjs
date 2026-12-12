import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/components/AdminAuthGate.tsx", import.meta.url), "utf8");

test("admin gate does not re-enter role checking on a token refresh for the same user", () => {
  assert.match(source, /const identityChanged = currentUserId\.current !== nextUserId/);
  assert.match(source, /identityChanged \|\| event === "SIGNED_IN" \|\| event === "SIGNED_OUT" \|\| event === "PASSWORD_RECOVERY"/);
  assert.match(source, /event === "INITIAL_SESSION" && !sessionResolved/);
  assert.match(source, /Token refreshes keep the same user/);
});

test("session restoration and administrator role checks have bounded timeouts", () => {
  assert.match(source, /withTimeout\([\s\S]{0,180}supabase\.auth\.getSession\(\)[\s\S]{0,140}10000/);
  assert.match(source, /supabase\.from\("profiles"\)[\s\S]{0,180}8000/);
  assert.match(source, /بازیابی نشست بیش از ۱۰ ثانیه طول کشید/);
  assert.match(source, /مهلت بررسی نقش مدیر به پایان رسید/);
});
