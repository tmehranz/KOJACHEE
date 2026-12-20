const allowedOrigins = new Set([
  "https://tmehranz.github.io",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = origin && allowedOrigins.has(origin) ? origin : "https://tmehranz.github.io";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

function json(data: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

async function waitForMeiliTask(base: string, taskUid: number, headers: Record<string, string>): Promise<boolean> {
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const response = await fetch(`${base}/tasks/${taskUid}`, {
      headers,
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return false;
    const task = await response.json();
    if (task.status === "succeeded") return true;
    if (task.status === "failed" || task.status === "canceled") return false;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  return false;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    if (origin && !allowedOrigins.has(origin)) return json({ error: "Origin is not allowed." }, 403, origin);
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (origin && !allowedOrigins.has(origin)) return json({ error: "Origin is not allowed." }, 403, origin);
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405, origin);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const publishableKey = Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const meiliHost = Deno.env.get("MEILISEARCH_HOST");
    const meiliAdminKey = Deno.env.get("MEILISEARCH_ADMIN_KEY");
    const requestApiKey = req.headers.get("apikey") || "";
    const authorization = req.headers.get("authorization") || "";

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return json({ error: "Supabase server configuration is incomplete.", code: "SUPABASE_CONFIG_MISSING" }, 503, origin);
    }
    const allowedKeys = new Set([anonKey, publishableKey].filter(Boolean));
    if (!requestApiKey || !allowedKeys.has(requestApiKey)) {
      return json({ error: "Invalid KOJACHEE application API key.", code: "INVALID_API_KEY" }, 401, origin);
    }
    if (!authorization.startsWith("Bearer ")) return json({ error: "Admin authentication required." }, 401, origin);

    const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: authorization },
      signal: AbortSignal.timeout(8000),
    });
    if (!userResponse.ok) return json({ error: "Admin authentication required." }, 401, origin);
    const user = await userResponse.json();
    if (!user?.id) return json({ error: "Admin authentication required." }, 401, origin);

    const profileUrl = new URL("/rest/v1/profiles", supabaseUrl);
    profileUrl.searchParams.set("select", "role");
    profileUrl.searchParams.set("id", `eq.${user.id}`);
    profileUrl.searchParams.set("limit", "1");
    const profileResponse = await fetch(profileUrl, {
      headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!profileResponse.ok) return json({ error: "Could not verify admin role." }, 502, origin);
    const profiles = await profileResponse.json();
    if (profiles?.[0]?.role !== "admin") return json({ error: "Administrator access required." }, 403, origin);

    if (!meiliHost || !meiliAdminKey) {
      return json({
        error: "Meilisearch is not configured. PostgreSQL search remains active.",
        code: "MEILISEARCH_NOT_CONFIGURED",
        requiredSecrets: ["MEILISEARCH_HOST", "MEILISEARCH_ADMIN_KEY"],
      }, 503, origin);
    }
    const parsedHost = new URL(meiliHost);
    if (parsedHost.protocol !== "https:") return json({ error: "Meilisearch must use HTTPS.", code: "MEILI_HTTPS_REQUIRED" }, 400, origin);

    const base = meiliHost.replace(/\/$/, "");
    const headers = { Authorization: `Bearer ${meiliAdminKey}`, "Content-Type": "application/json" };
    const createIndex = await fetch(`${base}/indexes`, {
      method: "POST",
      headers,
      body: JSON.stringify({ uid: "kojachee_products", primaryKey: "id" }),
      signal: AbortSignal.timeout(8000),
    });
    if (!createIndex.ok && createIndex.status !== 409) {
      return json({ error: "Could not create or access the product index.", code: "MEILI_INDEX_CREATE_FAILED" }, 502, origin);
    }
    if (createIndex.ok) {
      const created = await createIndex.json();
      if (Number.isFinite(Number(created?.taskUid)) && !await waitForMeiliTask(base, Number(created.taskUid), headers)) {
        return json({ error: "Meilisearch index creation did not complete.", code: "MEILI_INDEX_TASK_FAILED" }, 502, origin);
      }
    }

    const settings = await fetch(`${base}/indexes/kojachee_products/settings`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        searchableAttributes: ["name", "brand", "category_label", "description", "sku", "barcode"],
        filterableAttributes: ["status", "is_demo", "category_label", "brand"],
        sortableAttributes: ["price_toman", "stock_quantity", "name"],
        displayedAttributes: ["id", "name", "brand", "category_label", "description", "sku", "barcode", "status", "is_demo", "price_toman", "stock_quantity"],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!settings.ok) return json({ error: "Could not configure the product index.", code: "MEILI_SETTINGS_FAILED" }, 502, origin);
    const settingsTask = await settings.json();
    if (Number.isFinite(Number(settingsTask?.taskUid)) && !await waitForMeiliTask(base, Number(settingsTask.taskUid), headers)) {
      return json({ error: "Meilisearch index settings did not complete.", code: "MEILI_SETTINGS_TASK_FAILED" }, 502, origin);
    }

    // Upsert current published catalog rows. Stale IDs are harmless because the storefront
    // intersects search IDs with the current public catalog before rendering.
    let offset = 0;
    let indexed = 0;
    const batchSize = 500;
    while (true) {
      const productsUrl = new URL("/rest/v1/products", supabaseUrl);
      productsUrl.searchParams.set("select", "id,name,brand,category_label,description,sku,barcode,status,is_demo,price_toman,stock_quantity");
      productsUrl.searchParams.set("status", "eq.published");
      productsUrl.searchParams.set("order", "id.asc");
      productsUrl.searchParams.set("limit", String(batchSize));
      productsUrl.searchParams.set("offset", String(offset));
      const productsResponse = await fetch(productsUrl, {
        headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
        signal: AbortSignal.timeout(12000),
      });
      if (!productsResponse.ok) return json({ error: "Could not read the published product catalog.", code: "PRODUCT_READ_FAILED", indexed }, 502, origin);
      const products = await productsResponse.json();
      if (!Array.isArray(products) || products.length === 0) break;
      const documents = products.map((product: Record<string, unknown>) => ({
        ...product,
        id: String(product.id),
        name: String(product.name || ""),
        status: String(product.status || ""),
        is_demo: Boolean(product.is_demo),
      }));
      const indexedResponse = await fetch(`${base}/indexes/kojachee_products/documents?primaryKey=id`, {
        method: "POST",
        headers,
        body: JSON.stringify(documents),
        signal: AbortSignal.timeout(12000),
      });
      if (!indexedResponse.ok) return json({ error: "Could not submit product documents to Meilisearch.", code: "MEILI_DOCUMENTS_FAILED", indexed }, 502, origin);
      indexed += products.length;
      offset += products.length;
      if (products.length < batchSize) break;
    }

    return json({ ok: true, indexed, index: "kojachee_products", message: "Indexing tasks have been queued in Meilisearch." }, 200, origin);
  } catch {
    return json({ error: "Product index rebuild failed.", code: "MEILI_REINDEX_FAILED" }, 500, origin);
  }
});
