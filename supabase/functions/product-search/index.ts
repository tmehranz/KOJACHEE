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
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=15, stale-while-revalidate=30",
    },
  });
}

function normalizeQuery(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/[\u200c\u200e\u200f]/g, " ")
    .replace(/[%,()*"\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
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
    const requestApiKey = req.headers.get("apikey") || "";
    const suppliedAuthorization = req.headers.get("authorization") || "";
    const suppliedToken = suppliedAuthorization.startsWith("Bearer ") ? suppliedAuthorization.slice(7) : "";
    const authorization = suppliedToken && !suppliedToken.startsWith("sb_publishable_") ? suppliedAuthorization : (anonKey ? `Bearer ${anonKey}` : "");

    if (!supabaseUrl || !anonKey) {
      return json({ error: "Supabase server configuration is incomplete.", code: "SUPABASE_CONFIG_MISSING" }, 503, origin);
    }
    const allowedKeys = new Set([anonKey, publishableKey].filter(Boolean));
    if (!requestApiKey || !allowedKeys.has(requestApiKey)) {
      return json({ error: "Invalid KOJACHEE application API key.", code: "INVALID_API_KEY" }, 401, origin);
    }

    const body = await req.json();
    const query = normalizeQuery(body?.query);
    const limit = Math.max(1, Math.min(100, Math.round(Number(body?.limit) || 60)));
    if (query.length < 2) return json({ ids: [], provider: "none", query }, 200, origin);

    const meiliHost = Deno.env.get("MEILISEARCH_HOST");
    const meiliSearchKey = Deno.env.get("MEILISEARCH_SEARCH_KEY");
    if (meiliHost && meiliSearchKey && meiliHost.startsWith("https://")) {
      try {
        const endpoint = new URL("/indexes/kojachee_products/search", meiliHost);
        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${meiliSearchKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            q: query,
            limit,
            filter: 'status = "published"',
            attributesToRetrieve: ["id"],
          }),
          signal: AbortSignal.timeout(4500),
        });
        if (response.ok) {
          const result = await response.json();
          const ids = Array.isArray(result?.hits)
            ? result.hits.map((hit: Record<string, unknown>) => String(hit.id || "")).filter(Boolean)
            : [];
          return json({ ids, provider: "meilisearch", query }, 200, origin);
        }
      } catch {
        // Keep storefront search available when the optional search service is offline.
      }
    }

    const endpoint = new URL("/rest/v1/products", supabaseUrl);
    endpoint.searchParams.set("select", "id");
    endpoint.searchParams.set("status", "eq.published");
    endpoint.searchParams.set("or", `(name.ilike.*${query}*,brand.ilike.*${query}*,category_label.ilike.*${query}*,description.ilike.*${query}*,sku.ilike.*${query}*,barcode.ilike.*${query}*)`);
    endpoint.searchParams.set("order", "name.asc");
    endpoint.searchParams.set("limit", String(limit));
    const fallback = await fetch(endpoint, {
      headers: {
        "apikey": anonKey,
        "Authorization": authorization,
      },
      signal: AbortSignal.timeout(6500),
    });
    if (!fallback.ok) {
      return json({ error: "Product search is temporarily unavailable.", code: "POSTGRES_SEARCH_FAILED" }, 502, origin);
    }
    const rows = await fallback.json();
    const ids = Array.isArray(rows) ? rows.map((row: Record<string, unknown>) => String(row.id || "")).filter(Boolean) : [];
    return json({ ids, provider: "postgres", query }, 200, origin);
  } catch {
    return json({ error: "Invalid search request.", code: "INVALID_SEARCH_REQUEST" }, 400, origin);
  }
});
