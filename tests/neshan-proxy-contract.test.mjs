import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const proxy = await readFile(new URL("../supabase/functions/kojachee-neshan-services/index.ts", import.meta.url), "utf8");
const config = await readFile(new URL("../supabase/config.toml", import.meta.url), "utf8");

test("Neshan Edge Function disables gateway JWT checks only because the handler validates apikey and user sessions", () => {
  assert.match(config, /\[functions\.kojachee-neshan-services\]\s*verify_jwt = false/);
  assert.ok(proxy.includes("allowedApiKeys.has(requestApiKey)"));
  assert.ok(proxy.includes('/auth/v1/user'));
});

test("Neshan proxy validates the public application key inside the handler", () => {
  assert.ok(proxy.includes('req.headers.get("apikey")'));
  assert.ok(proxy.includes("const allowedApiKeys = new Set([anonKey, configuredPublishableKey])"));
  assert.ok(proxy.includes("allowedApiKeys.has(requestApiKey)"));
  assert.ok(proxy.includes("INVALID_API_KEY"));
  assert.ok(proxy.includes('"sb_publishable_Xk-kFY_E5SAj3MxRHLYc5Q_Fl_OrZIu"'));
});

test("Neshan proxy only accepts configured origins and POST requests", () => {
  assert.ok(proxy.includes('const allowedOrigins = new Set(['));
  assert.ok(proxy.includes('"https://tmehranz.github.io"'));
  assert.ok(proxy.includes("if (origin && !allowedOrigins.has(origin))"));
  assert.ok(proxy.includes('if (req.method !== "POST")'));
  assert.ok(proxy.includes('"Access-Control-Allow-Methods": "POST, OPTIONS"'));
});

test("Neshan proxy validates signed-in sessions and keeps advanced services account-only", () => {
  assert.ok(proxy.includes('/auth/v1/user'));
  assert.ok(proxy.includes('if (authorization?.startsWith("Bearer ") && !authorization.slice(7).startsWith("sb_publishable_"))'));
  assert.ok(proxy.includes("user?.id && user?.is_anonymous !== true"));
  assert.ok(proxy.includes("if (!authenticatedUserId && !publicActions.has(action))"));
  assert.ok(proxy.includes('Deno.env.get("NESHAN_SERVICE_KEY")'));
  assert.ok(proxy.includes("if (!neshanKey)"));
});

test("signed-in Neshan requests use an atomic per-user quota", () => {
  assert.ok(proxy.includes('"consume_map_neshan_quota"'));
  assert.ok(proxy.includes("p_user_id: authenticatedUserId, p_limit: 50"));
  assert.ok(proxy.includes("if (allowed !== true)"));
  assert.ok(proxy.includes("RATE_LIMITED"));
  assert.ok(proxy.indexOf("consume_map_neshan_quota") < proxy.indexOf("const upstream = await fetch(neshanUrl"));
});

test("signed-out map discovery uses a stricter hashed-IP quota", () => {
  assert.ok(proxy.includes("const publicActions = new Set(["));
  for (const action of ["search", "reverse", "geocode", "nearby", "directions", "pedestrian_directions", "direction_no_traffic", "direction_typical"]) {
    assert.ok(proxy.includes('"'+action+'"'), "missing public action: " + action);
  }
  assert.ok(proxy.includes('"consume_public_map_neshan_quota"'));
  assert.ok(proxy.includes("p_client_hash: clientHash, p_limit: 20"));
  assert.ok(proxy.includes('crypto.subtle.importKey('));
  assert.ok(proxy.includes('crypto.subtle.sign("HMAC", hmacKey'));
  assert.ok(proxy.includes('req.headers.get("cf-connecting-ip")'));
});

test("expensive Neshan analysis remains account-only", () => {
  assert.ok(proxy.includes("publicActions.has(action)"));
  for (const action of ["optimize_stops", "distance_matrix", "isochrone", "map_matching", "direction_historical"]) {
    assert.ok(proxy.includes('"'+action+'"'), "missing account-only action: " + action);
  }
});

test("nearby search validates supported layers and clamps the search radius", () => {
  assert.ok(proxy.includes('action === "nearby"'));
  assert.ok(proxy.includes("const allowedLayers = new Set(["));
  assert.ok(proxy.includes('"campground"'));
  assert.ok(proxy.includes('"natural_feature"'));
  assert.ok(proxy.includes('"restaurant"'));
  assert.ok(proxy.includes("Math.max(100, Math.min(10000"));
});

test("route analysis endpoints retain bounded coordinate and timeout contracts", () => {
  assert.ok(proxy.includes('action === "direction_historical"'));
  assert.ok(proxy.includes("7 * 86400000"));
  assert.ok(proxy.includes('action === "optimize_stops"'));
  assert.ok(proxy.includes("points.length > 12"));
  assert.ok(proxy.includes('action === "map_matching"'));
  assert.ok(proxy.includes("points.length > 1000"));
  assert.ok(proxy.includes("AbortSignal.timeout(18000)"));
});
