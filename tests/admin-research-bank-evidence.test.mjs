import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const ui = await readFile(new URL("../src/components/AdminResearchBank.tsx", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261219161409_require_idea_evidence_before_approval.sql", import.meta.url), "utf8");

test("new production ideas require dated research sources before they can be saved", () => {
  assert.match(ui, /sourceUrls=parseJsonList\(ideaDraft\.source_urls\)/);
  assert.match(ui, /if\(!ideaDraft\.report_date\)/);
  assert.ok(ui.includes("sourceUrls.some(value=>!/^https?:\\/\\//i.test(value))"));
  assert.match(ui, /source_urls:sourceUrls,report_date:ideaDraft\.report_date/);
  assert.match(ui, /منابع تحقیق و نمونه‌های مرجع/);
});

test("supplier verification from research bank requires source, contact and timestamp", () => {
  assert.match(ui, /contactVerified&&\(!validUrl\(sourceUrl\)\|\|!\(phone\|\|email\|\|website\)\)/);
  assert.match(ui, /last_verified_at:contactVerified\?new Date\(\)\.toISOString\(\):null/);
});

test("supplier verification timestamp is loaded and visible in the research bank", () => {
  assert.match(ui, /contact_verification_status,last_verified_at/);
  assert.match(ui, /تاریخ تأیید:/);
  assert.match(ui, /toLocaleDateString\("fa-IR"\)/);
});

test("database rejects non-draft ideas without source, date, problem, pilot, risk, score and next step", () => {
  for (const token of ["status = 'draft'", "cardinality(source_urls) > 0", "report_date is not null", "length(trim(problem)) > 0", "length(trim(pilot_plan)) > 0", "length(trim(target_customers)) > 0", "jsonb_array_length(risks) > 0", "scores <> '{}'::jsonb", "length(trim(next_step)) > 0"]) {
    assert.ok(migration.includes(token), "missing idea approval guard: " + token);
  }
});
