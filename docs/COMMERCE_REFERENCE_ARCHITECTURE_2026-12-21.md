# KOJACHEE commerce reference architecture review — 2026-12-21

## Decision

**Keep KOJACHEE on its current React + TypeScript + Supabase/PostgreSQL architecture. Do not install a second commerce engine into production.** The current application already has a meaningful commerce domain: products, variants/specifications/media, seller stores, order items, stock movement ledger, procurement, supplier price history, purchase orders, commissions, seller settlements, returns, verified-purchase reviews, and role-guarded RPC workflows.

Adopt proven domain and engineering patterns incrementally. Re-platforming to Medusa, Mercur, Saleor, or Vendure would duplicate order, inventory, customer, authentication, and financial records before the current live database has even one seller store or order.

## Reference comparison

| Reference | Architecture and strengths | License / deployment implications | KOJACHEE decision |
|---|---|---|---|
| Medusa | TypeScript commerce modules, API → workflow → module layers, transactional workflows with retries/compensation, events/subscribers, pluggable payment/fulfillment/file/notification providers, admin extensions. | Core is MIT; specific enterprise packages such as RBAC/OIDC/audit are separately licensed. Requires a separate Node/Postgres backend and commonly Redis for infrastructure modules. | Adopt workflow boundaries, compensation, event/outbox and provider interfaces. Do not run a second Medusa backend beside Supabase. |
| Mercur | Built on Medusa; marketplace modules for sellers, members, commissions, payouts, offers, product change requests, order groups/splitting, seller-scoped Admin/Vendor/Store APIs, workflow rollback, typed SDK and TanStack-powered dashboards. | Public core is MIT; some advanced features such as Buy Box, master-data governance, KYC, advanced ledger/reconciliation and integrations are Enterprise-licensed. It is a full Medusa-based runtime. | Most relevant marketplace reference. Adopt master catalog + seller offer model, seller team roles, commission rules, per-seller fulfillment, order-group semantics and auditable change requests incrementally. Do not import its runtime. |
| Sellbase | Supabase-first commerce kit: own Postgres schema and Edge Functions, product/variant catalog, Stripe checkout, orders/inventory, discounts, abandoned carts, email/outbox, typed Zod API contract, SDK, admin, MCP operations, idempotency, integer money and owner-confirmed destructive/financial actions. | MIT. Young v0.3 project; Stripe-oriented and not a full multi-vendor marketplace. Uses Supabase and can be embedded into an existing React/HTML app. | Strongest fit for implementation patterns. Reuse webhook verification, outbox/retry, schema-first API contracts, integer-money discipline, audit logging and explicit approval for financial agent actions. Do not install its Stripe checkout in place of Iran-ready payments. |
| Saleor | Python/Django headless commerce, GraphQL, extensible apps, multichannel catalog, dashboard extension points, custom models for vendor marketplace recipes. | Core and dashboard are BSD-3-Clause; some storefront starter assets have different licensing. Requires a separate Python service and database. | Adopt GraphQL/app extension ideas only if an external integration later needs them. No backend migration. |
| Vendure | TypeScript/NestJS/GraphQL, plugin and strategy extension points, server/worker split, event/job queue, channels, multi-location stock and extensible React/TanStack dashboard. | Current core is GPLv3 (last MIT major was v2.3); plugin exception applies to separate plugins. A commercial license is available. | Adopt plugin/strategy boundaries, worker/job queue and channel modeling. Avoid embedding Vendure core into KOJACHEE's distributed code without a deliberate GPL/commercial-license decision. |

## Current KOJACHEE baseline verified in Supabase

- 50 public tables; RLS enabled across the public table inventory.
- 201 product rows and 50 destination rows at the last audit.
- Current production seller store count: **0**.
- Current production order count: **0**.
- Existing marketplace entities include `seller_stores`, `seller_order_events`, `seller_settlement_batches`, `seller_settlement_items`, and `marketplace_commission_settings`.
- Existing commerce entities include `products`, `product_specifications`, `product_media`, `orders`, `order_items`, `inventory_movements`, `product_reviews`, `product_questions`, `suppliers`, `supplier_product_price_history`, `purchase_orders`, and `order_item_return_requests`.
- Checkout locks products, reads price and stock from the database, rejects unpublished/demo products, and writes stock changes through the inventory ledger. Checkout retries use a per-user idempotency key.
- COD collection is finance-role guarded and only after delivery. Returns require the customer to own a paid, delivered order item; refunds are manually reconciled and recorded, not transferred automatically.
- Product reviews can now attach a delivered order item; the database computes the verified-purchase flag.
- Seller reputation metrics now derive from fulfillment, cancellations, approved verified-purchase ratings and question response history. Public score is withheld until at least five paid seller order items exist.

## Feature patterns to adopt in KOJACHEE

### 1. Marketplace catalog: master products and offers

Target model:
- Platform-managed master product: canonical title, brand, technical specs, images, taxonomy, EAN/GTIN where available.
- Seller offer: seller, master product, seller SKU, price, stock/stock location, shipping profile, condition, availability window, offer status and seller-specific warranty.
- Product detail page: compare offers by total landed price (item + shipping), stock, delivery estimate, seller reputation and warranty.
- Vendor edits to shared catalog fields become auditable product-change requests; seller-owned fields can be changed directly under policy.

Migration rule: do not auto-deduplicate existing products by name. Use EAN/GTIN or a reviewed match workflow; ambiguous matches remain separate. Existing seller-owned products continue to work until a reviewed migration is approved.

### 2. Order group and seller fulfillment

Keep one customer-visible order group while preserving separate seller fulfillment units. Each seller's lines need independent acceptance, preparation, tracking, delivery, returns and settlement. Platform-owned lines remain in the warehouse workflow. Mixed-cart cancellation/rejection must have an explicit customer-visible resolution and correct stock/discount/shipping recalculation before automatic partial cancellation is introduced.

### 3. Commission and payout ledger

Extend the existing commission setting from one global basis-point rate to ordered, auditable rules by seller/category/product. Resolve the most-specific matching rule deterministically. Snapshot the applied rule and commission on each order line; do not recalculate historical settlements when rates change. Keep gross, discount allocation, shipping, commission, refunds, reserves and net payable as separate integer-toman ledger values.

### 4. Seller teams and trust

Add seller members and role scopes only when real sellers exist: owner, manager, catalog editor, fulfillment operator, finance viewer. Add KYC/KYB status and payout eligibility gates before enabling automatic payouts. Never treat a submitted seller profile as verified identity.

### 5. Reliable workflows

For checkout, inventory reservation/release, coupon usage, return state changes, payout creation and refunds:
- perform state changes transactionally;
- use idempotency keys for retried commands;
- write an outbox event in the same transaction;
- deliver notifications/webhooks asynchronously with retries and deduplication;
- record actor, reason, previous state and resulting state;
- use compensating actions where a multi-step workflow can partially fail.

### 6. AI / MCP operations

AI agents may draft products, import supplier catalogs, summarize orders and prepare actions. Financial, destructive and externally visible operations require explicit approval, server-side authorization, idempotency and an audit record. Never expose service-role keys or payment secrets to the browser or agent context.

## Adoption order

1. Complete current order/stock/returns regression coverage and keep the live transactional invariants stable.
2. Finish role/permission audit and Supabase Auth leaked-password protection.
3. Add seller member roles and audited product change requests.
4. Prototype master-product/offer schema on a non-production branch with fixture data and migration/rollback tests.
5. Implement total-landed-price offer comparison and seller reputation display.
6. Extend commission rules and settlement ledger only after offer/order-group model is accepted.
7. Add transactional outbox and provider interfaces; integrate ZarinPal and Iran SMS through server-side adapters.
8. Add search provider abstraction (Postgres fallback + optional Meilisearch) and bulk import with mapping preview.

## Explicit non-goals

- No second Medusa/Saleor/Vendure runtime in production.
- No Stripe-only Sellbase or Mercur payment integration as the primary Iran checkout.
- No automatic product deduplication or destructive data migration.
- No automatic seller payout before identity and financial-provider readiness.
- No public score for sellers with insufficient transaction evidence.

## Source references

- Medusa architecture: https://docs.medusajs.com/learn/introduction/architecture
- Medusa repository and license: https://github.com/medusajs/medusa
- Mercur architecture: https://github.com/mercurjs/mercur/blob/main/docs/ARCHITECTURE.md
- Mercur product/domain model: https://github.com/mercurjs/mercur/blob/main/docs/PRODUCT.md
- Mercur feature/license boundary: https://www.mercurjs.com/features
- Sellbase README and safety model: https://github.com/jlgavel011/sellbase
- Saleor marketplace recipe: https://docs.saleor.io/recipes/marketplace
- Saleor open-source stack and licenses: https://saleor.io/open-source
- Vendure architecture: https://docs.vendure.io/current/framework/developer-guide/overview
- Vendure license: https://vendure.io/licensing
