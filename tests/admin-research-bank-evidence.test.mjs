import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const ui = await readFile(new URL("../src/components/AdminResearchBank.tsx", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261219162259_limit_idea_evidence_gate_to_approval.sql", import.meta.url), "utf8");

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

test("only MVP and roadmap approvals require complete research evidence", () => {
  assert.ok(migration.includes("status not in ('approved_for_mvp','approved_for_roadmap')"));
  for (const token of ["cardinality(source_urls) > 0", "report_date is not null", "length(trim(problem)) > 0", "length(trim(pilot_plan)) > 0", "length(trim(target_customers)) > 0", "jsonb_array_length(risks) > 0", "scores <> '{}'::jsonb", "length(trim(next_step)) > 0"]) {
    assert.ok(migration.includes(token), "missing approval evidence guard: " + token);
  }
});

test("existing ideas can be edited to add source URLs and research dates", () => {
  assert.match(ui, /const editIdea=\(idea:Idea\)=>/);
  assert.match(ui, /source_urls:\(idea\.source_urls\|\|\[\]\)\.join/);
  assert.match(ui, /report_date:idea\.report_date/);
  assert.match(ui, /const query=editingIdea\?/);
  assert.match(ui, /supabase\.from\("product_ideas"\)\.update\(payload\)/);
});

test("idea review statuses are editable and evidence is checked before leaving draft", () => {
  for (const token of ["needs_research", "parked", "rejected", "approved_for_mvp", "approved_for_roadmap"]) {
    assert.ok(ui.includes(token), "missing review status " + token);
  }
  assert.match(ui, /if\(status==="approved_for_mvp"\|\|status==="approved_for_roadmap"\)/);
  assert.match(ui, /منبع، تاریخ تحقیق، مسئله، پایلوت، مشتری هدف، ریسک، امتیاز و گام بعدی/);
  assert.match(ui, /onChange=\{e=>void changeIdeaStatus\(i,e\.target\.value\)\}/);
});
