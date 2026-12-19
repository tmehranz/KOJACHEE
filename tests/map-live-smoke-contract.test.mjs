import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("map live smoke test checks the actual base style, SDK CDNs, routing and search fallbacks", async () => {
  const script = await read("../scripts/map-live-smoke.mjs");
  const workflow = await read("../.github/workflows/kojachee-map-smoke.yml");
  assert.match(script, /const styles = \["liberty", "bright", "positron", "fiord", "dark"\]/);
  assert.match(script, /esm\.sh\/maplibre-gl@6\.21\.0/);
  assert.match(script, /unpkg\.com\/maplibre-gl@5\.16\.0\/dist\/maplibre-gl\.js/);
  assert.match(script, /cdn\.jsdelivr\.net\/npm\/maplibre-gl@4\.7\.1\/dist\/maplibre-gl\.js/);
  assert.match(script, /valhalla1\.openstreetmap\.de\/route/);
  assert.match(script, /router\.project-osrm\.org\/route/);
  assert.match(script, /photon\.komoot\.io\/api/);
  assert.match(script, /kojachee-neshan-services/);
  assert.match(script, /NESHAN_SERVICE_KEY_MISSING/);
  assert.match(workflow, /workflow_dispatch/);
  assert.match(workflow, /node scripts\/map-live-smoke\.mjs/);
});
