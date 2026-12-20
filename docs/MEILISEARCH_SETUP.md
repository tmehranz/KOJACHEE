# Meilisearch setup for KOJACHEE

KOJACHEE keeps PostgreSQL as the authoritative catalog and fallback search provider. Meilisearch is optional and is called only from the Supabase Edge Function; no Meilisearch master/admin key is exposed to the browser.

## Required Supabase Edge Function secrets

- `MEILISEARCH_HOST`: HTTPS base URL of the Meilisearch service.
- `MEILISEARCH_SEARCH_KEY`: search-only key used by the public `product-search` function.
- `MEILISEARCH_ADMIN_KEY`: admin key used only by the admin-authenticated `meilisearch-sync` function.

Do not put any of these in `VITE_*` variables, source files, GitHub Pages assets or client storage.

## First-time setup

1. Provision a Meilisearch instance with TLS and persistent storage.
2. Add the three secrets in Supabase → Edge Functions → Secrets.
3. Deploy `product-search` and `meilisearch-sync` Edge Functions.
4. Sign in as a KOJACHEE administrator and use **بازسازی شاخص جست‌وجو** in the marketplace admin panel.
5. The reindex function creates `kojachee_products`, configures searchable/filterable/sortable attributes, and queues published product documents in batches of 500.
6. Confirm search results and then remove/rotate any temporary setup credentials.

## Runtime behavior

- Product search is debounced in the storefront.
- If the Meilisearch host and search-only key are configured and the index responds, the Edge Function returns ordered product IDs from Meilisearch.
- If Meilisearch is not configured or unavailable, the Edge Function falls back to a public PostgreSQL search query.
- If the Edge Function itself is unavailable, the storefront falls back to its existing local catalog search.
- Experimental/demo products remain discoverable if published, but existing cart/checkout rules continue to prevent demo products from being purchased.
- Reindex is an explicit administrator action. It upserts current published products without deleting the live index, so a failed batch cannot empty search. The storefront intersects returned IDs with its current published catalog, hiding stale IDs. Automatic incremental indexing/webhooks are a later step and must be added before treating Meilisearch as continuously synchronized.

## Security

The two Edge Functions have `verify_jwt = false` because they support the Supabase publishable API key. Both validate the application API key in the function body. The reindex function additionally validates the caller's Supabase user session and requires `profiles.role = 'admin'`. Only the server-side admin key can write to Meilisearch.
