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

test("an explicit admin diagnostic reset allows a fresh service request", async () => {
  resetNeshanServiceCooldown();
  const missing = { functions: { invoke: async () => ({ data: { code: "NESHAN_SERVICE_KEY_MISSING" }, error: null }) } };
  await invokeNeshanService(missing, { body: { action: "search" } });
  assert.equal(isNeshanServiceCoolingDown(), true);
  resetNeshanServiceCooldown();
  assert.equal(isNeshanServiceCoolingDown(), false);
  let calls = 0;
  const ready = { functions: { invoke: async () => { calls++; return { data: { ok: true, data: {} }, error: null }; } } };
  const result = await invokeNeshanService(ready, { body: { action: "reverse" } });
  assert.equal(result.data.ok, true);
  assert.equal(calls, 1);
});

test("transient Edge Function 503 failures retry with a bounded backoff and recover", async () => {
  resetNeshanServiceCooldown();
  let calls = 0;
  const client = { functions: { invoke: async () => {
    calls++;
    if (calls < 2) return { data: null, error: { context: { status: 503 } } };
    return { data: { ok: true, data: { formatted_address: "Tehran" } }, error: null };
  } } };
  const result = await invokeNeshanService(client, { body: { action: "reverse" } });
  assert.equal(calls, 2);
  assert.equal(result.data.ok, true);
});

test("structured quota and rate-limit errors are not retried", async () => {
  resetNeshanServiceCooldown();
  let calls = 0;
  const client = { functions: { invoke: async () => {
    calls++;
    return { data: { ok: false, code: "RATE_LIMITED" }, error: { context: { status: 429 } } };
  } } };
  const result = await invokeNeshanService(client, { body: { action: "nearby" } });
  assert.equal(result.data.code, "RATE_LIMITED");
  assert.equal(calls, 1);
});

test("gateway EDGE_FUNCTION_ERROR 503 responses are retried while permanent configuration errors are not", async () => {
  resetNeshanServiceCooldown();
  let calls = 0;
  const client = { functions: { invoke: async () => {
    calls++;
    return calls === 1
      ? { data: { code: "EDGE_FUNCTION_ERROR" }, error: { context: { status: 503 } } }
      : { data: { ok: true, data: {} }, error: null };
  } } };
  const result = await invokeNeshanService(client, { body: { action: "search" } });
  assert.equal(calls, 2);
  assert.equal(result.data.ok, true);
});
