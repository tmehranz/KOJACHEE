import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("Vite supports a root deployment without changing the GitHub Pages base path", async () => {
  const vite = await read("../vite.config.ts");
  assert.match(vite, /process\.env\.VITE_BASE_PATH\s*\?\?/);
  assert.match(vite, /process\.env\.GITHUB_ACTIONS\s*\?\s*"\/KOJACHEE\/"/);
});

test("Cloudflare Pages output is explicitly configured", async () => {
  const config = await read("../wrangler.toml");
  assert.match(config, /name\s*=\s*"kojachee"/);
  assert.match(config, /pages_build_output_dir\s*=\s*"\.\/dist"/);
});

test("Cloudflare caches hashed assets but revalidates PWA control files", async () => {
  const headers = await read("../public/_headers");
  assert.match(headers, /\/assets\/\*/);
  assert.match(headers, /max-age=31536000, immutable/);
  for (const path of ["/index.html", "/sw.js", "/manifest.webmanifest"]) {
    assert.match(headers, new RegExp(path.replaceAll("/", "\\/")));
  }
  assert.match(headers, /Cache-Control: no-cache/);
});

test("Cloudflare deployment guide protects the current production host", async () => {
  const guide = await read("../docs/DEPLOY_CLOUDFLARE_FA.md");
  assert.match(guide, /GitHub Pages دست‌نخورده باقی می‌ماند/);
  assert.match(guide, /VITE_BASE_PATH/);
  assert.match(guide, /service-role/);
});
