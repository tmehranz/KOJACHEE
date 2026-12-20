# KOJACHEE commerce modernization — implementation branch

This branch is a staged, reviewable implementation track. It does not replace the current React/Supabase commerce stack.

## Architecture decisions

- Keep the existing React + TypeScript + Supabase/Postgres architecture as the production baseline.
- Treat Medusa and Mercur as isolated architecture references/prototypes until a measured migration case is proven. Do not mix a second order engine into production.
- Reuse the current product specifications, seller stores, supplier-product relations, supplier price history, purchase orders, stock movement ledger, orders, seller order events, settlements, returns, and review tables.
- Add trip-context product recommendations as a pure deterministic domain module. It must never mark demo or zero-stock products as purchasable.
- Keep checkout pricing, stock locking, coupon use, and idempotency in Postgres/RPC. The browser cart is a convenience cache, never an authority.
- Verified-purchase reviews now store an optional order-item reference. A database trigger recomputes the verified flag and accepts it only for the same customer/product on a paid, delivered order; seller items must also be delivered. Client-supplied booleans are ignored.
- Add Playwright smoke coverage in CI before expanding to checkout and seller workflows.
- TanStack Query/Table and shadcn/ui are candidates only after package-lock changes can be generated and CI-verified. Do not add floating/unlocked dependencies.
- Meilisearch requires a separately provisioned service and a server-side indexing key. Keep it optional and fall back to Postgres search.
- ZarinPal requires a merchant credential and verified callback configuration. Never put secrets in Vite variables or repository files.

## Live database audit (2026-12-20)

- Supabase project Kojachee is active and reports PostgreSQL 17.
- Public schema has 50 tables. All tables reported by the table inventory had RLS enabled.
- Product table currently contains 201 rows; destination table contains 50 rows.
- Supabase security checks report leaked-password protection disabled.
- Supabase reports 15 authenticated-executable SECURITY DEFINER functions. This is a review finding, not proof of exploitability: inspected functions include explicit auth/role/ownership checks, so blanket revocation would break legitimate workflows. Review each function and restrict grants only where the internal authorization contract is insufficient.
- Three RLS-enabled tables have no policies: map_api_usage, public_map_api_usage, product_replenishment_settings. These are deny-by-default at the table policy layer; verify intended service-role/edge access before adding policies.
- 68 indexes were flagged as unused. Do not drop them without workload evidence.
- Edge Function inventory currently includes kojachee-neshan-services; inspect secrets and runtime logs separately.

## Planned acceptance gates

1. Confirm schema and migration parity.
2. Review every SECURITY DEFINER function and its EXECUTE ACL.
3. Exercise checkout idempotency, stock contention, cancel/refund transitions and seller isolation.
4. Add browser smoke tests and run them against a built preview.
5. Provision ZarinPal and notification provider credentials before claiming live payment/notification readiness.
6. Only deploy to main after PR checks pass and a production smoke check succeeds.

## Open integration prerequisites

- ZarinPal merchant ID/API credential and callback URL allowlisting.
- SMS provider account/API credential and sender configuration.
- Meilisearch hosting endpoint and server-side master key, if selected.
- Owner decision on any separate Medusa/Mercur production migration after prototype comparison.
