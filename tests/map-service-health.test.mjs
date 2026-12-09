import test from "node:test";
import assert from "node:assert/strict";
import { invokeNeshanService, isNeshanServiceCoolingDown, resetNeshanServiceCooldown } from "../src/lib/map-service-health.ts";

test("missing Neshan key triggers a cooldown and suppresses repeated upstream calls", async () => {
  resetNeshanServiceCooldown();
  let calls = 0;
  const client = { functions: { invoke: async () => { calls++; return { data: { ok: false, code: "NESHAN_SERVICE_KEY_MISSING" }, error: null }; } } };
  const first = await invokeNeshanService(client, { body: { action: "search" } });
  const second = await invokeNeshanService(client, { body: { action: "nearby" } });
  assert.equal(first.data.code, "NESHAN_SERVICE_KEY_MISSING");
  assert.equal(second.data.code, "NESHAN_SERVICE_KEY_MISSING");
  assert.equal(calls, 1);
  assert.equal(isNeshanServiceCoolingDown(), true);
});

test("successful service response clears the missing-key cooldown", async () => {
  resetNeshanServiceCooldown();
  const missing = { functions: { invoke: async () => ({ data: { code: "NESHAN_SERVICE_KEY_MISSING" }, error: null }) } };
  await invokeNeshanService(missing, { body: { action: "search" } });
  const ready = { functions: { invoke: async () => ({ data: { ok: true, data: {} }, error: null }) } };
  await invokeNeshanService(ready, { body: { action: "reverse" } });
  assert.equal(isNeshanServiceCoolingDown(), false);
});

test("explicit reset allows a fresh diagnostic request", async () => {
  resetNeshanServiceCooldown();
  const missing = { functions: { invoke: async () => ({ data: { code: "NESHAN_SERVICE_KEY_MISSING" }, error: null }) } };
  await invokeNeshanService(missing, { body: { action: "search" } });
  resetNeshanServiceCooldown();
  assert.equal(isNeshanServiceCoolingDown(), false);
});
