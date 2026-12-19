import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const data = await readFile(new URL("../src/lib/adminData.ts", import.meta.url), "utf8");
const admin = await readFile(new URL("../src/components/AdminOperations.tsx", import.meta.url), "utf8");

test("supplier approval requires a traceable source and independently verified contact", () => {
  assert.match(data, /contactVerification === "verified" && \(!sourceUrl \|\| !\(phone \|\| email \|\| website\)\)/);
  assert.match(data, /verificationStatus === "verified" && \(contactVerification !== "verified" \|\| !sourceUrl/);
  assert.match(data, /last_verified_at: verificationStatus === "verified" \? new Date\(\)\.toISOString\(\) : null/);
});

test("supplier editor exposes supplier type, source and separate contact verification", () => {
  assert.match(admin, /supplier_type/);
  assert.match(admin, /source_url/);
  assert.match(admin, /contact_verification_status/);
  assert.match(admin, /تماس مستقیماً تأیید شده/);
  assert.match(admin, /تأیید نهایی/);
});
